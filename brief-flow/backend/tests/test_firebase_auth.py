"""Unit and route tests for Firebase Authentication verification."""
from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.api.routes.brief import get_brief_service
from app.core.firebase import (
    EmailNotVerifiedError,
    FirebaseUser,
    InvalidFirebaseTokenError,
    derive_workspace_uuid,
    verify_firebase_id_token,
)
from app.main import create_app
from app.services.brief_service import BriefService, InMemoryBriefStore


class FirebaseAuthTests(unittest.TestCase):
    def setUp(self) -> None:
        self.store = InMemoryBriefStore()
        self.app = create_app()
        self.app.dependency_overrides[get_brief_service] = lambda: BriefService(store=self.store)
        self.client = TestClient(self.app, raise_server_exceptions=False)

    def tearDown(self) -> None:
        self.app.dependency_overrides.clear()

    def test_no_authorization_header_returns_401(self) -> None:
        res = self.client.get("/api/auth/session")
        self.assertEqual(res.status_code, 401)

    def test_invalid_token_returns_401(self) -> None:
        with (
            patch("app.api.dependencies.is_firebase_configured", return_value=True),
            patch("app.api.dependencies.verify_firebase_id_token", side_effect=InvalidFirebaseTokenError("bad")),
        ):
            res = self.client.get("/api/auth/session", headers={"Authorization": "Bearer bad-token"})
        self.assertEqual(res.status_code, 401)

    def test_expired_firebase_token_rejected_by_verifier(self) -> None:
        with (
            patch("app.core.firebase.get_firebase_app", return_value=object()),
            patch("app.core.firebase.firebase_auth.verify_id_token", side_effect=RuntimeError("expired")),
        ):
            with self.assertRaises(InvalidFirebaseTokenError):
                verify_firebase_id_token("expired-token")

    def test_wrong_project_audience_rejected_by_verifier(self) -> None:
        with (
            patch.dict(os.environ, {"FIREBASE_PROJECT_ID": "expected-proj"}, clear=False),
            patch("app.core.firebase.get_firebase_app", return_value=object()),
            patch(
                "app.core.firebase.firebase_auth.verify_id_token",
                return_value={"uid": "fb-1", "aud": "other-proj", "email_verified": True},
            ),
        ):
            with self.assertRaises(InvalidFirebaseTokenError):
                verify_firebase_id_token("wrong-aud-token")

    def test_unverified_firebase_user_rejected_with_401(self) -> None:
        with (
            patch.dict(os.environ, {"FIREBASE_PROJECT_ID": "my-proj"}, clear=False),
            patch("app.core.firebase.get_firebase_app", return_value=object()),
            patch(
                "app.core.firebase.firebase_auth.verify_id_token",
                return_value={
                    "uid": "fb-unverified",
                    "aud": "my-proj",
                    "email": "user@example.com",
                    "email_verified": False,
                },
            ),
        ):
            with self.assertRaises(EmailNotVerifiedError):
                verify_firebase_id_token("unverified-token")

        with (
            patch("app.api.dependencies.is_firebase_configured", return_value=True),
            patch(
                "app.api.dependencies.verify_firebase_id_token",
                side_effect=EmailNotVerifiedError("Please verify your email before accessing BriefFlow."),
            ),
        ):
            res = self.client.get("/api/auth/session", headers={"Authorization": "Bearer unverified-token"})
        self.assertEqual(res.status_code, 401)
        self.assertIn("verify your email", res.json()["detail"].lower())

    def test_verified_firebase_user_session_and_brief_save(self) -> None:
        verified = FirebaseUser(
            uid="firebase-uid-verified-123",
            email="verified@example.com",
            email_verified=True,
            display_name="Verified User",
        )
        with (
            patch.dict(os.environ, {"SUPABASE_URL": "", "SUPABASE_SERVICE_ROLE_KEY": ""}, clear=False),
            patch("app.api.dependencies.is_firebase_configured", return_value=True),
            patch("app.api.dependencies.verify_firebase_id_token", return_value=verified),
        ):
            session_res = self.client.get("/api/auth/session", headers={"Authorization": "Bearer valid-token"})
            self.assertEqual(session_res.status_code, 200)
            body = session_res.json()
            self.assertEqual(body["firebase_uid"], "firebase-uid-verified-123")
            self.assertEqual(body["email"], "verified@example.com")
            self.assertTrue(body["email_verified"])
            self.assertEqual(body["user_id"], str(derive_workspace_uuid("firebase-uid-verified-123")))
            self.assertFalse(body["workspace_linked"])

            # /api/brief/save works for verified Firebase user using deterministic owner_id
            save_res = self.client.post(
                "/api/brief/save",
                headers={"Authorization": "Bearer valid-token"},
                json={
                    "title": "Test Brief",
                    "original_request": "We need a marketing website with contact form and blog.",
                    "confirmed_requirements": ["Marketing website"],
                    "unclear_requirements": [],
                    "missing_decisions": [],
                    "deliverables": ["Responsive site"],
                    "client_questions": [],
                    "status": "draft",
                },
            )
            self.assertEqual(save_res.status_code, 201)
            brief_id = save_res.json()["id"]

            get_res = self.client.get(f"/api/brief/{brief_id}", headers={"Authorization": "Bearer valid-token"})
            self.assertEqual(get_res.status_code, 200)

            # PostgreSQL workspace routes fail closed with 403 when unlinked
            clients_res = self.client.get("/api/clients", headers={"Authorization": "Bearer valid-token"})
            self.assertEqual(clients_res.status_code, 403)

    def test_logout_revokes_firebase_refresh_tokens(self) -> None:
        verified = FirebaseUser(
            uid="firebase-uid-logout",
            email="verified@example.com",
            email_verified=True,
        )
        with (
            patch.dict(os.environ, {"SUPABASE_URL": "", "SUPABASE_SERVICE_ROLE_KEY": ""}, clear=False),
            patch("app.api.dependencies.is_firebase_configured", return_value=True),
            patch("app.api.dependencies.verify_firebase_id_token", return_value=verified),
            patch("app.api.routes.auth.revoke_firebase_refresh_tokens") as revoke_mock,
        ):
            res = self.client.post("/api/auth/logout", headers={"Authorization": "Bearer valid-token"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "signed_out"})
        revoke_mock.assert_called_once_with("firebase-uid-logout")

    def test_public_brief_analyze_endpoint_unchanged(self) -> None:
        res = self.client.post(
            "/api/brief/analyze",
            json={"request": "Build a responsive portfolio website with a contact form and fast loading."},
        )
        self.assertEqual(res.status_code, 200)
        self.assertIn("confirmed_requirements", res.json())
