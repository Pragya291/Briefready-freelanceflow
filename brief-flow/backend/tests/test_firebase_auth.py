"""Tests for Firebase ID token verification, UID -> workspace UUID mapping, and route isolation."""
from __future__ import annotations

import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from app.api.routes.brief import get_brief_service
from app.core.firebase import FirebaseAuthError, FirebaseUser, get_firebase_app
from app.database.workspace_store import SqliteWorkspaceStore
from app.main import create_app
from app.services.brief_service import BriefService, InMemoryBriefStore


class FirebaseAuthAndMappingTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmpdir.name) / "test_workspace.db"
        self.store = SqliteWorkspaceStore(self.db_path)
        self.brief_store = InMemoryBriefStore()
        self.app = create_app()
        self.app.dependency_overrides[get_brief_service] = lambda: BriefService(store=self.brief_store)
        self.client = TestClient(self.app, raise_server_exceptions=False)

        self._env_patch = patch.dict(
            os.environ,
            {
                "SUPABASE_URL": "",
                "SUPABASE_PUBLISHABLE_KEY": "",
                "SUPABASE_SERVICE_ROLE_KEY": "",
                "BRIEFFLOW_ALLOW_SQLITE_TEST_FALLBACK": "true",
            },
            clear=False,
        )
        self._store_patch = patch("app.api.dependencies.get_default_sqlite_store", return_value=self.store)
        self._env_patch.start()
        self._store_patch.start()

    def tearDown(self) -> None:
        self._store_patch.stop()
        self._env_patch.stop()
        self.store._conn.close()
        self._tmpdir.cleanup()
        self.app.dependency_overrides.clear()

    def _mock_token_map(self, token_to_user: dict[str, FirebaseUser]):
        def _verify(token: str) -> FirebaseUser:
            user = token_to_user.get(token)
            if user is None:
                raise FirebaseAuthError("Invalid or expired Firebase authentication token.")
            return user

        return patch("app.api.dependencies.verify_firebase_id_token", side_effect=_verify)

    def test_missing_or_malformed_auth_header_returns_401(self) -> None:
        self.assertEqual(self.client.get("/api/projects").status_code, 401)
        self.assertEqual(
            self.client.get("/api/projects", headers={"Authorization": "Basic abc"}).status_code,
            401,
        )
        self.assertEqual(
            self.client.get("/api/projects", headers={"Authorization": "Bearer   "}).status_code,
            401,
        )

    def test_invalid_bearer_token_returns_401(self) -> None:
        with self._mock_token_map({}):
            res = self.client.get(
                "/api/projects",
                headers={"Authorization": "Bearer bad-token"},
            )
            self.assertEqual(res.status_code, 401)

    def test_unverified_email_password_user_is_rejected(self) -> None:
        unverified = FirebaseUser(
            uid="firebase-unverified-1",
            email="unverified@example.com",
            email_verified=False,
            sign_in_provider="password",
        )
        with self._mock_token_map({"tok-unverified": unverified}):
            res = self.client.get(
                "/api/projects",
                headers={"Authorization": "Bearer tok-unverified"},
            )
            self.assertEqual(res.status_code, 403)

    def test_google_user_authenticates_and_maps_string_uid_to_uuid(self) -> None:
        google_user = FirebaseUser(
            uid="googleFirebaseUidString987654321",
            email="google.user@example.com",
            email_verified=True,
            name="Google User",
            sign_in_provider="google.com",
        )
        with self._mock_token_map({"tok-google": google_user}):
            res = self.client.get(
                "/api/auth/session",
                headers={"Authorization": "Bearer tok-google"},
            )
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertEqual(body["firebase_uid"], "googleFirebaseUidString987654321")
            self.assertEqual(body["email"], "google.user@example.com")
            self.assertEqual(body["role"], "freelancer")
            # Workspace user_id must be a valid UUID, never the raw Firebase string UID
            parsed_uuid = UUID(body["user_id"])
            self.assertEqual(str(parsed_uuid), body["user_id"])

            # Re-authenticating with the same Firebase UID is idempotent (no duplicates)
            res2 = self.client.get(
                "/api/auth/session",
                headers={"Authorization": "Bearer tok-google"},
            )
            self.assertEqual(res2.status_code, 200)
            self.assertEqual(res2.json()["user_id"], body["user_id"])

        count_users = self.store._conn.execute("SELECT COUNT(*) FROM workspace_users").fetchone()[0]
        count_maps = self.store._conn.execute("SELECT COUNT(*) FROM firebase_user_mapping").fetchone()[0]
        self.assertEqual(count_users, 1)
        self.assertEqual(count_maps, 1)

    def test_existing_workspace_user_links_safely_by_verified_email(self) -> None:
        existing_uuid = str(uuid4())
        self.store._conn.execute(
            """
            INSERT INTO workspace_users (id, email, role, created_at, updated_at)
            VALUES (?, ?, 'freelancer', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
            """,
            (existing_uuid, "legacy@example.com"),
        )
        self.store._conn.commit()

        fb_user = FirebaseUser(
            uid="firebase-legacy-uid-1",
            email="legacy@example.com",
            email_verified=True,
            sign_in_provider="password",
        )
        with self._mock_token_map({"tok-legacy": fb_user}):
            res = self.client.get(
                "/api/auth/session",
                headers={"Authorization": "Bearer tok-legacy"},
            )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.json()["user_id"], existing_uuid)

        count_users = self.store._conn.execute("SELECT COUNT(*) FROM workspace_users").fetchone()[0]
        self.assertEqual(count_users, 1)

    def test_workspace_routes_and_user_isolation(self) -> None:
        user_a = FirebaseUser(
            uid="firebase-user-a",
            email="a@example.com",
            email_verified=True,
            sign_in_provider="google.com",
        )
        user_b = FirebaseUser(
            uid="firebase-user-b",
            email="b@example.com",
            email_verified=True,
            sign_in_provider="password",
        )
        tokens = {"tok-a": user_a, "tok-b": user_b}
        headers_a = {"Authorization": "Bearer tok-a"}
        headers_b = {"Authorization": "Bearer tok-b"}

        with self._mock_token_map(tokens):
            # User A creates client, project, task, and saves a brief
            c_res = self.client.post("/api/clients", json={"name": "Acme Corp"}, headers=headers_a)
            self.assertEqual(c_res.status_code, 201)
            client_id = c_res.json()["id"]

            p_res = self.client.post(
                "/api/projects",
                json={"client_id": client_id, "name": "Brand Redesign", "budget": "2500"},
                headers=headers_a,
            )
            self.assertEqual(p_res.status_code, 201)
            project_id = p_res.json()["id"]

            t_res = self.client.post(
                "/api/tasks",
                json={"project_id": project_id, "title": "Wireframes"},
                headers=headers_a,
            )
            self.assertEqual(t_res.status_code, 201)
            task_id = t_res.json()["id"]

            b_res = self.client.post(
                "/api/brief/save",
                json={
                    "confirmed_requirements": ["Logo"],
                    "unclear_requirements": [],
                    "missing_decisions": [],
                    "original_request": "Need a logo",
                    "deliverables": ["Logo SVG"],
                    "client_questions": [],
                },
                headers=headers_a,
            )
            self.assertEqual(b_res.status_code, 201)
            brief_id = b_res.json()["id"]

            # User A can list and read their own resources (no 503!)
            self.assertEqual(len(self.client.get("/api/clients", headers=headers_a).json()), 1)
            self.assertEqual(len(self.client.get("/api/projects", headers=headers_a).json()), 1)
            self.assertEqual(len(self.client.get("/api/tasks", headers=headers_a).json()), 1)
            self.assertEqual(self.client.get(f"/api/brief/{brief_id}", headers=headers_a).status_code, 200)

            # User B cannot see or access User A's clients, projects, tasks, or briefs
            self.assertEqual(self.client.get("/api/clients", headers=headers_b).json(), [])
            self.assertEqual(self.client.get("/api/projects", headers=headers_b).json(), [])
            self.assertEqual(self.client.get("/api/tasks", headers=headers_b).json(), [])
            self.assertEqual(self.client.get(f"/api/clients/{client_id}", headers=headers_b).status_code, 404)
            self.assertEqual(self.client.get(f"/api/projects/{project_id}", headers=headers_b).status_code, 404)
            self.assertEqual(self.client.get(f"/api/tasks/{task_id}", headers=headers_b).status_code, 404)
            self.assertEqual(self.client.get(f"/api/brief/{brief_id}", headers=headers_b).status_code, 403)

            # Logout works without Supabase
            logout_res = self.client.post("/api/auth/logout", headers=headers_a)
            self.assertEqual(logout_res.status_code, 200)
            self.assertEqual(logout_res.json(), {"status": "signed_out"})

    def test_real_firebase_admin_initialization_and_token_rejection(self) -> None:
        """Verify real Firebase Admin SDK initializes from backend/.env and rejects invalid tokens with 401."""
        # Only run real SDK check if credentials are configured in environment
        if not (os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH") or os.getenv("FIREBASE_CREDENTIALS_JSON")):
            self.skipTest("Firebase Admin credentials not configured in environment.")

        app_instance = get_firebase_app()
        self.assertIsNotNone(app_instance)

        # Real verification path with a malformed/fake JWT should return 401 (never 503)
        res = self.client.get(
            "/api/projects",
            headers={"Authorization": "Bearer not.a.real.firebase.jwt"},
        )
        self.assertEqual(res.status_code, 401)

    def test_missing_postgres_config_returns_503_without_sqlite_fallback(self) -> None:
        user = FirebaseUser(
            uid="firebase-prod-check",
            email="prod@example.com",
            email_verified=True,
            sign_in_provider="google.com",
        )
        with (
            patch.dict(
                os.environ,
                {
                    "SUPABASE_URL": "",
                    "SUPABASE_SERVICE_ROLE_KEY": "",
                    "BRIEFFLOW_ALLOW_SQLITE_TEST_FALLBACK": "",
                },
                clear=False,
            ),
            self._mock_token_map({"tok-prod": user}),
        ):
            res = self.client.get("/api/projects", headers={"Authorization": "Bearer tok-prod"})
            self.assertEqual(res.status_code, 503)
            self.assertIn("Supabase PostgreSQL is not configured", res.json()["detail"])

    def test_supabase_mapping_preserves_existing_user_and_provisions_new_user(self) -> None:
        from types import SimpleNamespace
        from app.database.workspace_store import SupabaseUserMappingStore

        existing_uuid = str(uuid4())
        created_uuid = str(uuid4())

        tables: dict[str, list[dict]] = {
            "firebase_user_mapping": [],
            "user_roles": [{"user_id": existing_uuid, "role": "client"}],
        }
        auth_users = [SimpleNamespace(id=existing_uuid, email="existing@example.com")]
        create_calls: list[dict] = []

        class _Query:
            def __init__(self, table_name: str) -> None:
                self._table = table_name
                self._op = "select"
                self._filters: list[tuple[str, object]] = []
                self._payload: dict | list | None = None
                self._limit: int | None = None

            def select(self, *_args):
                self._op = "select"
                return self

            def insert(self, payload):
                self._op = "insert"
                self._payload = payload
                return self

            def update(self, payload):
                self._op = "update"
                self._payload = payload
                return self

            def eq(self, col, val):
                self._filters.append((col, val))
                return self

            def limit(self, n: int):
                self._limit = n
                return self

            def execute(self):
                rows = tables[self._table]
                matched = [
                    r for r in rows if all(str(r.get(c)) == str(v) for c, v in self._filters)
                ]
                if self._op == "select":
                    return SimpleNamespace(data=matched[: self._limit] if self._limit else matched)
                if self._op == "insert":
                    row = dict(self._payload)
                    if self._table == "firebase_user_mapping":
                        for existing in rows:
                            if existing["firebase_uid"] == row["firebase_uid"] or existing["workspace_user_id"] == row["workspace_user_id"]:
                                raise RuntimeError("duplicate key")
                    rows.append(row)
                    return SimpleNamespace(data=[row])
                if self._op == "update":
                    for r in matched:
                        r.update(self._payload)
                    return SimpleNamespace(data=matched)
                return SimpleNamespace(data=[])

        class _Admin:
            def list_users(self, page=1, per_page=200):
                return auth_users if page == 1 else []

            def create_user(self, attrs):
                create_calls.append(attrs)
                new_u = SimpleNamespace(id=created_uuid, email=attrs["email"])
                auth_users.append(new_u)
                tables["user_roles"].append({"user_id": created_uuid, "role": "freelancer"})
                return SimpleNamespace(user=new_u)

        fake_client = SimpleNamespace(
            table=lambda name: _Query(name),
            auth=SimpleNamespace(admin=_Admin()),
        )
        store = SupabaseUserMappingStore(fake_client)

        # 1. Existing auth.users user matched by verified email -> preserves UUID & existing 'client' role
        p_existing = store.resolve_or_provision_user(
            FirebaseUser(
                uid="fb-existing-1",
                email="existing@example.com",
                email_verified=True,
                sign_in_provider="password",
            )
        )
        self.assertEqual(str(p_existing.user_id), existing_uuid)
        self.assertEqual(p_existing.role, "client")
        self.assertEqual(len(create_calls), 0)

        # 2. Re-login with same Firebase UID -> idempotent, no duplicate mapping
        p_again = store.resolve_or_provision_user(
            FirebaseUser(
                uid="fb-existing-1",
                email="existing@example.com",
                email_verified=True,
                sign_in_provider="password",
            )
        )
        self.assertEqual(str(p_again.user_id), existing_uuid)
        self.assertEqual(len(tables["firebase_user_mapping"]), 1)

        # 3. New Firebase user -> provisions auth.users via Admin API & default 'freelancer' role
        p_new = store.resolve_or_provision_user(
            FirebaseUser(
                uid="fb-new-1",
                email="newuser@example.com",
                email_verified=True,
                sign_in_provider="google.com",
            )
        )
        self.assertEqual(str(p_new.user_id), created_uuid)
        self.assertEqual(p_new.role, "freelancer")
        self.assertEqual(len(create_calls), 1)
        self.assertTrue(create_calls[0]["email_confirm"])
        self.assertEqual(len(tables["firebase_user_mapping"]), 2)
