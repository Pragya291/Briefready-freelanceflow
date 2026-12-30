"""Unit and FastAPI integration tests for the BriefReady module (no real AI key required)."""
from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.api.routes.brief import get_brief_service, get_workspace
from app.core.config import POLICY
from app.core.errors import NotFound, ValidationFailed
from app.main import create_app
from app.schemas.brief import BriefSaveRequest, BriefUpdateRequest
from app.services.ai_service import (
    AIConfig,
    AIInvalidResponseError,
    AIMissingConfigError,
    AIProviderError,
    AIService,
    AITimeoutError,
    OpenAICompatibleProvider,
)
from app.services.brief_service import BriefService, FileBriefStore, InMemoryBriefStore


class MockAIProvider:
    """Mock provider returning deterministic or failing responses."""

    def __init__(self, response: str | Exception) -> None:
        self.response = response

    async def complete_json(self, system_prompt: str, user_prompt: str, *, timeout: float) -> str:
        if isinstance(self.response, Exception):
            raise self.response
        return self.response


class BriefReadyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.app = create_app()
        self.store = InMemoryBriefStore()
        self.app.dependency_overrides[get_workspace] = lambda: SimpleNamespace(
            user=SimpleNamespace(user_id="00000000-0000-0000-0000-000000000001")
        )

    def _client_with_ai_response(self, response: str | Exception) -> TestClient:
        ai_service = AIService(
            provider=MockAIProvider(response),
            config=AIConfig(provider="openai", api_key="test-secret-do-not-leak", model="gpt-4o-mini"),
        )
        service = BriefService(ai_service=ai_service, store=self.store)
        self.app.dependency_overrides[get_brief_service] = lambda: service
        return TestClient(self.app, raise_server_exceptions=False)

    def tearDown(self) -> None:
        self.app.dependency_overrides.clear()

    def test_1_normal_client_request(self) -> None:
        request_text = (
            "Build a responsive portfolio website with Home, About, and Contact pages. "
            "Budget is $1,500 and deadline is 2027-02-01."
        )
        ai_json = json.dumps(
            {
                "confirmed_requirements": [
                    "Responsive portfolio website",
                    "Include Home, About, and Contact pages",
                    "Budget of $1,500",
                    "Deadline of 2027-02-01",
                ],
                "unclear_requirements": [],
                "missing_decisions": [
                    "Who will provide page copy and images?",
                    "Where will the website be hosted?",
                ],
                "original_request": request_text,
                "deliverables": [
                    "Responsive portfolio website with Home, About, and Contact pages"
                ],
                "client_questions": [
                    "Will you provide the text and images for the pages?",
                    "Do you already have a domain and hosting provider?",
                ],
            }
        )
        client = self._client_with_ai_response(ai_json)
        res = client.post("/api/brief/analyze", json={"request": request_text})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["original_request"], request_text)
        self.assertEqual(len(body["confirmed_requirements"]), 4)
        self.assertEqual(len(body["deliverables"]), 1)

    def test_2_vague_client_request(self) -> None:
        request_text = "I need a modern website for my business ASAP, maybe with payments."
        ai_json = json.dumps(
            {
                "confirmed_requirements": ["Business website"],
                "unclear_requirements": [
                    "Modern design style is subjective",
                    "Timeline 'ASAP' has no exact date",
                    "Payments mentioned as 'maybe'",
                ],
                "missing_decisions": [
                    "Approved budget",
                    "Exact target launch date",
                    "Required pages and content",
                ],
                "original_request": request_text,
                "deliverables": ["Business website"],
                "client_questions": [
                    "What exact launch date are you targeting?",
                    "Do you require online payment integration in scope?",
                    "What budget range is approved?",
                ],
            }
        )
        client = self._client_with_ai_response(ai_json)
        res = client.post("/api/brief/analyze", json={"request": request_text})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["original_request"], request_text)
        self.assertTrue(body["unclear_requirements"])
        self.assertTrue(body["missing_decisions"])
        self.assertTrue(body["client_questions"])

    def test_3_missing_requirements(self) -> None:
        request_text = "Need help with something for my startup."
        ai_json = json.dumps(
            {
                "confirmed_requirements": [],
                "unclear_requirements": ["'Something for my startup' does not specify a product"],
                "missing_decisions": [
                    "Project scope and product type",
                    "Target users",
                    "Budget",
                    "Timeline",
                ],
                "original_request": request_text,
                "deliverables": [],
                "client_questions": [
                    "What specific product or service do you want built?",
                    "What is your target budget and timeline?",
                ],
            }
        )
        client = self._client_with_ai_response(ai_json)
        res = client.post("/api/brief/analyze", json={"request": request_text})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["confirmed_requirements"], [])
        self.assertEqual(body["deliverables"], [])
        self.assertEqual(len(body["missing_decisions"]), 4)

    def test_4_empty_and_overlong_request(self) -> None:
        client = self._client_with_ai_response("{}")
        res_empty = client.post("/api/brief/analyze", json={"request": "   "})
        self.assertEqual(res_empty.status_code, 422)

        res_long = client.post(
            "/api/brief/analyze",
            json={"request": "a" * (POLICY.max_request_chars + 1)},
        )
        self.assertEqual(res_long.status_code, 422)

        service = BriefService(store=self.store)
        with self.assertRaises(ValidationFailed):
            asyncio.run(service.analyze_request("   "))

    def test_5_invalid_ai_response(self) -> None:
        bad_outputs = [
            "not json at all",
            json.dumps({"confirmed_requirements": []}),  # missing keys
            json.dumps(
                {
                    "confirmed_requirements": [123],  # invalid item type
                    "unclear_requirements": [],
                    "missing_decisions": [],
                    "original_request": "Website",
                    "deliverables": [],
                    "client_questions": [],
                }
            ),
            json.dumps(
                {
                    "confirmed_requirements": [],
                    "unclear_requirements": [],
                    "missing_decisions": [],
                    "original_request": "Website",
                    "deliverables": [],
                    "client_questions": [],
                    "unexpected_extra": "bad",
                }
            ),
        ]
        for bad in bad_outputs:
            client = self._client_with_ai_response(bad)
            res = client.post("/api/brief/analyze", json={"request": "Website"})
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.json()["analysis_method"], "rule-based")
            self.assertNotIn("test-secret-do-not-leak", res.text)

    def test_6_ai_failure_timeout_and_missing_key(self) -> None:
        # Transient upstream failures are disclosed and use deterministic analysis.
        client = self._client_with_ai_response(AIProviderError("AI provider returned an error (HTTP 500)."))
        res_err = client.post("/api/brief/analyze", json={"request": "Build a website"})
        self.assertEqual(res_err.status_code, 200)
        self.assertEqual(res_err.json()["analysis_method"], "rule-based")
        self.assertIn("AI analysis was unavailable", res_err.json()["notice"])
        self.assertNotIn("test-secret-do-not-leak", res_err.text)

        # Timeout failure
        client_timeout = self._client_with_ai_response(AITimeoutError("AI analysis request timed out."))
        res_timeout = client_timeout.post("/api/brief/analyze", json={"request": "Build a website"})
        self.assertEqual(res_timeout.status_code, 200)
        self.assertEqual(res_timeout.json()["analysis_method"], "rule-based")

        # Missing API key
        with patch.dict(os.environ, {"AI_API_KEY": "", "AI_PROVIDER": "openai"}, clear=False):
            no_key_service = BriefService(
                ai_service=AIService(config=AIConfig(provider="openai", api_key="", model="gpt-4o-mini")),
                store=self.store,
            )
            self.app.dependency_overrides[get_brief_service] = lambda: no_key_service
            client_no_key = TestClient(self.app, raise_server_exceptions=False)
            res_no_key = client_no_key.post("/api/brief/analyze", json={"request": "Build a website"})
            self.assertEqual(res_no_key.status_code, 200)
            self.assertEqual(res_no_key.json()["analysis_method"], "rule-based")

    def test_7_8_9_save_retrieve_update_brief(self) -> None:
        client = self._client_with_ai_response("{}")
        original = "I need a website for my business but I don't know exactly what pages I need."

        # 7. Save brief
        save_res = client.post(
            "/api/brief/save",
            json={
                "title": "Acme Business Website",
                "client_name": "Acme Corp",
                "status": "draft",
                "confirmed_requirements": ["Business website"],
                "unclear_requirements": ["Page structure not defined"],
                "missing_decisions": ["Budget", "Timeline"],
                "original_request": original,
                "deliverables": ["Business website architecture"],
                "client_questions": ["Which pages do you want included?"],
            },
        )
        self.assertEqual(save_res.status_code, 201)
        saved = save_res.json()
        brief_id = saved["id"]
        self.assertEqual(saved["source_brief_id"], brief_id)
        self.assertEqual(saved["original_request"], original)
        self.assertEqual(saved["status"], "draft")

        # 8. Retrieve brief
        get_res = client.get(f"/api/brief/{brief_id}")
        self.assertEqual(get_res.status_code, 200)
        self.assertEqual(get_res.json()["title"], "Acme Business Website")

        not_found_res = client.get("/api/brief/does-not-exist")
        self.assertEqual(not_found_res.status_code, 404)

        # 9. Update brief
        update_res = client.put(
            f"/api/brief/{brief_id}",
            json={
                "status": "approved",
                "canonical_brief": {
                    "title": "Approved Brief",
                    "original_request": original,
                    "findings": [{
                        "id": "r1",
                        "status": "confirmed",
                        "category": "scope",
                        "title": "Business website",
                        "description": "Explicitly requested.",
                        "evidence": {"quote": "business", "start": original.lower().find("business"), "end": original.lower().find("business") + len("business")},
                    }],
                    "deliverables": [{"id": "d1", "title": "Business website", "requirement_id": "r1"}],
                    "questions": [],
                    "method": "rule-based",
                    "notice": "Test fixture.",
                },
                "confirmed_requirements": [
                    "Business website",
                    "Home, Services, and Contact pages",
                ],
                "deliverables": [
                    "Homepage design and build",
                    "Services page",
                    "Contact form page",
                ],
            },
        )
        self.assertEqual(update_res.status_code, 200, update_res.text)
        updated = update_res.json()
        self.assertEqual(updated["status"], "approved")
        self.assertEqual(updated["original_request"], original)
        self.assertEqual(len(updated["deliverables"]), 3)

        tamper_res = client.put(
            f"/api/brief/{brief_id}",
            json={"original_request": "Something completely different"},
        )
        self.assertEqual(tamper_res.status_code, 400)

    def test_private_brief_is_owner_bound(self) -> None:
        client = self._client_with_ai_response("{}")
        save_res = client.post(
            "/api/brief/save",
            json={
                "title": "Private Brief",
                "status": "draft",
                "confirmed_requirements": ["Contact form"],
                "unclear_requirements": [],
                "missing_decisions": [],
                "original_request": "Build a contact form.",
                "deliverables": ["Contact form"],
                "client_questions": [],
            },
        )
        brief_id = save_res.json()["id"]
        self.app.dependency_overrides[get_workspace] = lambda: SimpleNamespace(
            user=SimpleNamespace(user_id="00000000-0000-0000-0000-000000000002")
        )
        denied = client.get(f"/api/brief/{brief_id}")
        self.assertEqual(denied.status_code, 403)

    def test_editing_approved_brief_returns_it_to_draft(self) -> None:
        client = self._client_with_ai_response("{}")
        save_res = client.post(
            "/api/brief/save",
            json={
                "title": "Approved Brief",
                "status": "approved",
                "canonical_brief": {
                    "title": "Approved Brief",
                    "original_request": "Build a contact form.",
                    "findings": [{
                        "id": "r1",
                        "status": "confirmed",
                        "category": "scope",
                        "title": "Contact form",
                        "description": "Explicitly requested.",
                        "evidence": {"quote": "contact form", "start": 8, "end": 20},
                    }],
                    "deliverables": [{"id": "d1", "title": "Contact form", "requirement_id": "r1"}],
                    "questions": [],
                    "method": "rule-based",
                    "notice": "Test fixture.",
                },
                "confirmed_requirements": ["Contact form"],
                "unclear_requirements": [],
                "missing_decisions": [],
                "original_request": "Build a contact form.",
                "deliverables": ["Contact form"],
                "client_questions": [],
            },
        )
        brief_id = save_res.json()["id"]
        update_res = client.put(
            f"/api/brief/{brief_id}",
            json={"confirmed_requirements": ["Contact form", "Email notifications"]},
        )
        self.assertEqual(update_res.status_code, 200)
        self.assertEqual(update_res.json()["status"], "draft")

    def test_10_prepare_project_and_handoff(self) -> None:
        client = self._client_with_ai_response("{}")
        save_res = client.post(
            "/api/brief/save",
            json={
                "title": "Cafe Website",
                "client_name": "Bean & Co",
                "status": "draft",
                "confirmed_requirements": ["Website with menu page"],
                "unclear_requirements": [],
                "missing_decisions": ["Hosting provider"],
                "original_request": "Build a website with a menu page for Bean & Co.",
                "deliverables": ["Responsive website", "Menu page"],
                "client_questions": ["Who will manage domain and hosting?"],
            },
        )
        brief_id = save_res.json()["id"]

        # Draft brief cannot be prepared for project creation yet
        draft_prep = client.post(f"/api/brief/{brief_id}/prepare-project")
        self.assertEqual(draft_prep.status_code, 400)

        # Approve and prepare
        approval_res = client.put(
            f"/api/brief/{brief_id}",
            json={
                "status": "approved",
                "canonical_brief": {
                    "title": "Cafe Website",
                    "original_request": "Build a website with a menu page for Bean & Co.",
                    "findings": [{
                        "id": "r1",
                        "status": "confirmed",
                        "category": "scope",
                        "title": "Website with menu page",
                        "description": "Explicitly requested.",
                        "evidence": {
                            "quote": "website with a menu page",
                            "start": 8,
                            "end": 32,
                        },
                    }],
                    "deliverables": [
                        {"id": "d1", "title": "Responsive website", "requirement_id": "r1"},
                        {"id": "d2", "title": "Menu page", "requirement_id": "r1"},
                    ],
                    "questions": [],
                    "method": "rule-based",
                    "notice": "Test fixture.",
                },
            },
        )
        self.assertEqual(approval_res.status_code, 200, approval_res.text)
        self.assertEqual(approval_res.json()["status"], "approved")
        prep_res = client.post(
            f"/api/brief/{brief_id}/prepare-project",
            json={"project_name": "Bean & Co Launch", "status": "ON_HOLD"},
        )
        self.assertEqual(prep_res.status_code, 200, prep_res.text)
        project_data = prep_res.json()
        self.assertEqual(project_data["project_name"], "Bean & Co Launch")
        self.assertEqual(project_data["client"], "Bean & Co")
        self.assertEqual(project_data["source_brief_id"], brief_id)
        self.assertEqual(project_data["status"], "ON_HOLD")
        self.assertEqual(len(project_data["tasks"]), 2)
        self.assertEqual(project_data["deliverables"], ["Responsive website", "Menu page"])
        self.assertEqual(project_data["requirements"], ["Website with menu page"])
        self.assertEqual(project_data["client_questions"], ["Who will manage domain and hosting?"])

    def test_11_file_brief_store_persistence(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "briefs.json"
            service1 = BriefService(store=FileBriefStore(path))
            saved = service1.save_brief(
                BriefSaveRequest(
                    title="Persisted Brief",
                    original_request="Build a landing page.",
                    confirmed_requirements=["Landing page"],
                    deliverables=["Landing page"],
                )
            )
            service2 = BriefService(store=FileBriefStore(path))
            loaded = service2.get_brief(saved.id)
            self.assertEqual(loaded.id, saved.id)
            self.assertEqual(loaded.title, "Persisted Brief")

            updated = service2.update_brief(
                saved.id,
                BriefUpdateRequest(notes="Client confirmed copy delivery"),
            )
            self.assertEqual(updated.notes, "Client confirmed copy delivery")

    def test_12_cors_and_health(self) -> None:
        client = self._client_with_ai_response("{}")
        res = client.get("/health", headers={"Origin": "http://localhost:5173"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get("access-control-allow-origin"), "http://localhost:5173")

    def test_13_openai_provider_never_leaks_key_on_http_error(self) -> None:
        secret = "sk-super-secret-value-12345"
        provider = OpenAICompatibleProvider(api_key=secret, model="gpt-4o-mini")

        class FakeClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def post(self, *args, **kwargs):
                raise ValueError(f"Connection failed with key {secret}")

        with patch("app.services.ai_service.httpx.AsyncClient") as mock_cls:
            mock_cls.return_value.__aenter__.return_value.post.side_effect = __import__(
                "httpx"
            ).ConnectError(f"Failed calling upstream with {secret}")
            with self.assertRaises(AIProviderError) as ctx:
                asyncio.run(provider.complete_json("sys", "usr", timeout=5.0))
            self.assertNotIn(secret, str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
