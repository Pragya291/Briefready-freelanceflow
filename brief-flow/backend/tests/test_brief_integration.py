"""Integration tests for BriefReady -> FreelanceFlow project and task creation."""
from __future__ import annotations

from decimal import Decimal
import os
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from app.api.routes.brief import get_brief_service, get_workspace
from app.core.container import build_backend
from app.core.errors import NotFound
from app.main import create_app
from app.models.user import Principal
from app.services.ai_service import AIConfig, AIService
from app.services.brief_service import BriefService, InMemoryBriefStore

FREELANCER_ID = UUID("11111111-1111-4111-8111-111111111111")
OTHER_USER_ID = UUID("22222222-2222-4222-8222-222222222222")
CLIENT_ID = UUID("33333333-3333-4333-8333-333333333333")
FOREIGN_CLIENT_ID = UUID("44444444-4444-4444-8444-444444444444")


class FakeWorkspaceRepo:
    """In-memory FreelanceFlow repository test double supporting simulated DB failures."""

    def __init__(
        self,
        *,
        fail_project_create: Exception | None = None,
        fail_task_on_index: int | None = None,
        task_error: Exception | None = None,
    ) -> None:
        self.tables: dict[str, dict[str, dict]] = {
            "clients": {
                str(CLIENT_ID): {
                    "id": str(CLIENT_ID),
                    "user_id": str(FREELANCER_ID),
                    "name": "Acme Corp",
                },
                str(FOREIGN_CLIENT_ID): {
                    "id": str(FOREIGN_CLIENT_ID),
                    "user_id": str(OTHER_USER_ID),
                    "name": "Other Client",
                },
            },
            "projects": {},
            "tasks": {},
            "briefready_imports": {},
        }
        self.fail_project_create = fail_project_create
        self.fail_task_on_index = fail_task_on_index
        self.task_error = task_error
        self._task_insert_calls = 0

    def list(self, table: str, user: Principal, *, limit: int, offset: int, filters: dict | None = None):
        rows = [
            row
            for row in self.tables[table].values()
            if str(row.get("user_id")) == str(user.user_id)
        ]
        if filters:
            rows = [
                row
                for row in rows
                if all(str(row.get(k)) == str(v) for k, v in filters.items())
            ]
        return rows[offset : offset + limit]

    def get(self, table: str, user: Principal, record_id: UUID):
        row = self.tables[table].get(str(record_id))
        if not row:
            raise NotFound("Record not found")
        return row

    def insert(self, table: str, user: Principal, payload: dict):
        if table == "projects" and self.fail_project_create is not None:
            raise self.fail_project_create
        if table == "tasks":
            self._task_insert_calls += 1
            if (
                self.fail_task_on_index is not None
                and self._task_insert_calls == self.fail_task_on_index
            ):
                raise (self.task_error or RuntimeError("Task database insert failed"))

        record_id = str(uuid4())
        row = {"id": record_id, "user_id": str(user.user_id), **payload}
        self.tables[table][record_id] = row
        return row

    def update(self, table: str, user: Principal, record_id: UUID, payload: dict):
        row = self.tables[table].get(str(record_id))
        if not row:
            raise NotFound("Record not found")
        row.update(payload)
        return row

    def delete(self, table: str, user: Principal, record_id: UUID):
        if str(record_id) not in self.tables[table]:
            raise NotFound("Record not found")
        if table == "projects":
            self.tables["tasks"] = {
                tid: task
                for tid, task in self.tables["tasks"].items()
                if str(task.get("project_id")) != str(record_id)
            }
        del self.tables[table][str(record_id)]

    def import_brief(self, user: Principal, payload: dict) -> str:
        project_id = str(uuid4())
        self.tables["projects"][project_id] = {
            "id": project_id,
            "user_id": str(user.user_id),
            "client_id": payload["_client"],
            "name": payload["_name"],
            "description": "Atomic import",
            "status": "ON_HOLD",
            "budget": payload["_budget"],
            "deadline": payload["_deadline"],
            "shared_with_client": False,
        }
        for title in payload["_tasks"]:
            task_id = str(uuid4())
            self.tables["tasks"][task_id] = {
                "id": task_id,
                "user_id": str(user.user_id),
                "project_id": project_id,
                "title": title,
                "status": "TODO",
                "priority": "MEDIUM",
                "client_visible": False,
            }
        return project_id

    def list_shared(self, table: str, user: Principal) -> list[dict]:
        return []


class BriefFreelanceFlowIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.app = create_app()
        self.store = InMemoryBriefStore()
        self.repo = FakeWorkspaceRepo()
        self.freelancer = Principal(user_id=FREELANCER_ID, role="freelancer")
        self.client_user = Principal(user_id=OTHER_USER_ID, role="client")

    def tearDown(self) -> None:
        self.app.dependency_overrides.clear()

    def _build_client(
        self,
        *,
        repo: FakeWorkspaceRepo | None = None,
        principal: Principal | None = None,
    ) -> TestClient:
        active_repo = repo or self.repo
        active_principal = principal or self.freelancer
        workspace = build_backend(active_repo, active_principal)
        ai_service = AIService(
            config=AIConfig(provider="openai", api_key="test-key-never-leak", model="gpt-4o-mini")
        )
        service = BriefService(ai_service=ai_service, store=self.store)
        self.app.dependency_overrides[get_brief_service] = lambda: service
        self.app.dependency_overrides[get_workspace] = lambda: workspace
        return TestClient(self.app, raise_server_exceptions=False)

    def _save_brief(
        self,
        client: TestClient,
        *,
        status: str = "approved",
        client_id: str | None = str(CLIENT_ID),
        client_name: str | None = "Acme Corp",
        deliverables: list[str] | None = None,
    ) -> str:
        payload = {
            "title": "Acme Portal",
            "client_name": client_name,
            "client_id": client_id,
            "status": status,
            "confirmed_requirements": [
                "Responsive client portal",
                "Contact form with email notifications",
            ],
            "unclear_requirements": ["Exact color palette"],
            "missing_decisions": ["Hosting provider"],
            "original_request": "Build a responsive client portal with a contact form.",
            "deliverables": deliverables if deliverables is not None else ["Responsive client portal"],
            "client_questions": ["Who will manage hosting?"],
        }
        if status == "approved":
            payload["canonical_brief"] = {
                "title": "Acme Portal",
                "original_request": payload["original_request"],
                "findings": [
                    {
                        "id": "r1",
                        "status": "confirmed",
                        "category": "scope",
                        "title": "Responsive client portal",
                        "description": "Explicitly requested.",
                        "evidence": {
                            "quote": "responsive client portal",
                            "start": payload["original_request"].lower().find("responsive client portal"),
                            "end": payload["original_request"].lower().find("responsive client portal") + len("responsive client portal"),
                        },
                    }
                ],
                "deliverables": [
                    {"id": "d1", "title": "Responsive client portal", "requirement_id": "r1"}
                ],
                "questions": [],
                "method": "rule-based",
                "notice": "Test fixture.",
            }
        res = client.post("/api/brief/save", json=payload)
        self.assertEqual(res.status_code, 201, res.text)
        return res.json()["id"]

    def test_1_approved_brief_creates_project_successfully(self) -> None:
        client = self._build_client()
        brief_id = self._save_brief(client, status="approved")

        res = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={"budget": 1500, "deadline": "2027-03-01"},
        )
        self.assertEqual(res.status_code, 201, res.text)
        body = res.json()
        self.assertEqual(body["source_brief_id"], brief_id)
        self.assertEqual(body["brief_status"], "converted")
        self.assertEqual(body["tasks_created"], 1)
        self.assertEqual(body["project"]["name"], "Acme Portal")
        self.assertEqual(body["project"]["client_id"], str(CLIENT_ID))
        self.assertEqual(body["project"]["status"], "ON_HOLD")
        self.assertEqual(Decimal(str(body["project"]["budget"])), Decimal("1500"))
        self.assertEqual(body["project"]["deadline"], "2027-03-01")
        self.assertFalse(body["project"]["shared_with_client"])
        self.assertIn(f"Source Brief ID: {brief_id}", body["project"]["description"])
        self.assertIn("Confirmed Requirements:", body["project"]["description"])

        # Brief status was transitioned to converted, preventing accidental duplicate creation
        get_brief_res = client.get(f"/api/brief/{brief_id}")
        self.assertEqual(get_brief_res.status_code, 200)
        self.assertEqual(get_brief_res.json()["status"], "converted")

        duplicate_res = client.post(f"/api/brief/{brief_id}/create-project")
        self.assertEqual(duplicate_res.status_code, 400)

    def test_atomic_import_requires_reviewed_budget_client_and_selection(self) -> None:
        client = self._build_client()
        save_res = client.post(
            "/api/brief/save",
            json={
                "title": "Acme Portal",
                "client_id": str(CLIENT_ID),
                "status": "approved",
                "canonical_brief": {
                    "title": "Acme Portal",
                    "original_request": "Build a Responsive client portal with a Contact form.",
                    "findings": [{
                        "id": "r1",
                        "status": "confirmed",
                        "category": "scope",
                        "title": "Responsive client portal",
                        "description": "Explicitly requested.",
                        "evidence": {
                            "quote": "Responsive client portal",
                            "start": 8,
                            "end": 32,
                        },
                    }],
                    "deliverables": [{
                        "id": "d1",
                        "title": "Responsive client portal",
                        "requirement_id": "r1",
                    }],
                    "questions": [],
                    "method": "rule-based",
                    "notice": "Test fixture.",
                },
                "confirmed_requirements": ["Responsive client portal", "Contact form"],
                "unclear_requirements": [],
                "missing_decisions": [],
                "original_request": "Build a Responsive client portal with a Contact form.",
                "deliverables": ["Responsive client portal"],
                "client_questions": [],
            },
        )
        self.assertEqual(save_res.status_code, 201, save_res.text)
        brief_id = save_res.json()["id"]
        res = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={
                "client_id": str(CLIENT_ID),
                "budget": 1500,
                "request_key": str(uuid4()),
                "selected_deliverable_ids": ["d1"],
                "edited_scope": "Human-reviewed scope",
                "deadline": "2027-03-01",
            },
        )
        self.assertEqual(res.status_code, 201, res.text)
        body = res.json()
        self.assertEqual(body["tasks_created"], 1)
        self.assertEqual(body["project"]["status"], "ON_HOLD")
        self.assertEqual(body["brief_status"], "converted")

    def test_2_approved_brief_with_multiple_deliverables_creates_project_and_tasks(self) -> None:
        client = self._build_client()
        deliverables = [
            "Homepage responsive layout",
            "Client authentication flow",
            "Contact inquiry form",
        ]
        brief_id = self._save_brief(
            client,
            status="approved",
            client_id=None,
            client_name="New Brand Studio",
            deliverables=deliverables,
        )

        # No body needed when client_name is already on the brief
        res = client.post(f"/api/brief/{brief_id}/create-project")
        self.assertEqual(res.status_code, 201, res.text)
        body = res.json()
        project_id = body["project"]["id"]

        self.assertEqual(body["tasks_created"], 3)
        self.assertEqual(len(body["tasks"]), 3)
        self.assertEqual([t["title"] for t in body["tasks"]], deliverables)
        for task in body["tasks"]:
            self.assertEqual(task["project_id"], project_id)
            self.assertEqual(task["status"], "TODO")
            self.assertEqual(task["priority"], "MEDIUM")
            self.assertFalse(task["client_visible"])

        # New client was created via FreelanceFlow Workspace
        self.assertEqual(len(self.repo.tables["clients"]), 3)
        self.assertEqual(len(self.repo.tables["projects"]), 1)
        self.assertEqual(len(self.repo.tables["tasks"]), 3)

    def test_3_invalid_brief_id_returns_404(self) -> None:
        client = self._build_client()
        res = client.post("/api/brief/nonexistent-brief-id/create-project")
        self.assertEqual(res.status_code, 404)

    def test_4_draft_brief_rejected(self) -> None:
        client = self._build_client()
        brief_id = self._save_brief(client, status="draft")

        res = client.post(f"/api/brief/{brief_id}/create-project", json={"budget": 500})
        self.assertEqual(res.status_code, 400)
        self.assertIn("approved", res.json()["detail"].lower())
        self.assertEqual(len(self.repo.tables["projects"]), 0)
        self.assertEqual(len(self.repo.tables["tasks"]), 0)

    def test_5_invalid_project_data_validation_error(self) -> None:
        client = self._build_client()
        brief_id = self._save_brief(client, status="approved")

        # Negative budget
        res_budget = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={"budget": -10},
        )
        self.assertEqual(res_budget.status_code, 422)

        # Deadline before start_date
        res_dates = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={"start_date": "2027-05-10", "deadline": "2027-05-01"},
        )
        self.assertEqual(res_dates.status_code, 422)

        # Empty project_name
        res_name = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={"project_name": "   "},
        )
        self.assertEqual(res_name.status_code, 422)

        # Missing client information on brief and request
        no_client_brief = self._save_brief(
            client,
            status="approved",
            client_id=None,
            client_name=None,
        )
        res_missing_client = client.post(
            f"/api/brief/{no_client_brief}/create-project",
            json={"budget": 500},
        )
        self.assertEqual(res_missing_client.status_code, 400)
        self.assertIn("client", res_missing_client.json()["detail"].lower())

        # Foreign client ownership rejected
        res_foreign = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={
                "client_id": str(FOREIGN_CLIENT_ID),
                "budget": 500,
                "request_key": str(uuid4()),
                "selected_deliverable_ids": ["d1"],
                "edited_scope": "Human-reviewed scope",
            },
        )
        self.assertEqual(res_foreign.status_code, 403)
        self.assertEqual(len(self.repo.tables["projects"]), 0)

    def test_6_project_creation_failure_handled_safely(self) -> None:
        failing_repo = FakeWorkspaceRepo(
            fail_project_create=RuntimeError("postgres://user:secret_password@db.internal:5432/app")
        )
        client = self._build_client(repo=failing_repo)
        brief_id = self._save_brief(client, status="approved")

        res = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={"budget": 1000},
        )
        self.assertEqual(res.status_code, 502)
        self.assertNotIn("secret_password", res.text)
        self.assertNotIn("postgres://", res.text)
        self.assertEqual(len(failing_repo.tables["projects"]), 0)
        self.assertEqual(len(failing_repo.tables["tasks"]), 0)
        # Brief must remain approved so the user can retry
        self.assertEqual(client.get(f"/api/brief/{brief_id}").json()["status"], "approved")

    def test_7_task_creation_failure_rolls_back_project_safely(self) -> None:
        failing_repo = FakeWorkspaceRepo(
            fail_task_on_index=2,
            task_error=RuntimeError("supabase_secret_key_leaked_in_exception"),
        )
        client = self._build_client(repo=failing_repo)
        brief_id = self._save_brief(
            client,
            status="approved",
            deliverables=["Deliverable 1", "Deliverable 2", "Deliverable 3"],
        )

        res = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={"budget": 2000},
        )
        self.assertEqual(res.status_code, 502)
        self.assertNotIn("supabase_secret_key_leaked_in_exception", res.text)
        self.assertIn("rolled back", res.json()["detail"].lower())
        # Rollback removed the partially created project and task 1
        self.assertEqual(len(failing_repo.tables["projects"]), 0)
        self.assertEqual(len(failing_repo.tables["tasks"]), 0)
        # Brief remains approved
        self.assertEqual(client.get(f"/api/brief/{brief_id}").json()["status"], "approved")

    def test_auth_dependency_requires_bearer_and_verifies_firebase_session(self) -> None:
        from app.core.firebase import FirebaseAuthError, FirebaseUser

        service = BriefService(store=self.store)
        self.app.dependency_overrides[get_brief_service] = lambda: service
        client = TestClient(self.app, raise_server_exceptions=False)

        # Missing Authorization header -> 401
        unauth_res = client.post("/api/brief/any-id/create-project")
        self.assertEqual(unauth_res.status_code, 401)

        # Invalid Firebase token -> 401 (does not return 503 even when Supabase is unconfigured)
        with (
            patch.dict(os.environ, {"SUPABASE_URL": "", "SUPABASE_PUBLISHABLE_KEY": ""}, clear=False),
            patch(
                "app.api.dependencies.verify_firebase_id_token",
                side_effect=FirebaseAuthError("Invalid token"),
            ),
        ):
            invalid_res = client.post(
                "/api/brief/any-id/create-project",
                headers={"Authorization": "Bearer invalid-firebase-token"},
            )
            self.assertEqual(invalid_res.status_code, 401)

        # Valid mocked Firebase user resolves Workspace even without Supabase Auth
        firebase_user = FirebaseUser(
            uid="firebase-uid-integration-1",
            email="freelancer@example.com",
            email_verified=True,
            sign_in_provider="google.com",
        )
        with (
            patch.dict(
                os.environ,
                {
                    "SUPABASE_URL": "",
                    "SUPABASE_SERVICE_ROLE_KEY": "",
                    "BRIEFFLOW_ALLOW_SQLITE_TEST_FALLBACK": "true",
                },
                clear=False,
            ),
            patch("app.api.dependencies.verify_firebase_id_token", return_value=firebase_user),
        ):
            # Brief does not exist -> passes auth and hits brief lookup -> 404
            auth_res = client.post(
                "/api/brief/missing-brief/create-project",
                headers={"Authorization": "Bearer valid-firebase-token"},
            )
            self.assertEqual(auth_res.status_code, 404)

    def test_client_role_cannot_create_project_from_brief(self) -> None:
        client = self._build_client(principal=self.client_user)
        brief_id = self._save_brief(client, status="approved")

        res = client.post(f"/api/brief/{brief_id}/create-project")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(len(self.repo.tables["projects"]), 0)

    def test_approved_brief_without_budget_creates_project_and_lists_in_projects(self) -> None:
        client = self._build_client()
        brief_id = self._save_brief(client, status="approved", client_id=None, client_name="Acme Corp")

        # Null/omitted budget should succeed without inventing a budget
        res = client.post(
            f"/api/brief/{brief_id}/create-project",
            json={"budget": None},
        )
        self.assertEqual(res.status_code, 201, res.text)
        body = res.json()
        self.assertEqual(body["brief_status"], "converted")
        self.assertEqual(Decimal(str(body["project"]["budget"])), Decimal("0"))
        # Reused existing "Acme Corp" client instead of creating a duplicate
        self.assertEqual(body["project"]["client_id"], str(CLIENT_ID))

        # Dashboard project query returns the newly created project
        projects_res = client.get("/api/projects")
        self.assertEqual(projects_res.status_code, 200)
        projects = projects_res.json()
        self.assertEqual(len(projects), 1)
        self.assertEqual(projects[0]["id"], body["project"]["id"])

        # Duplicate conversion attempt is rejected and only 1 project exists
        dup_res = client.post(f"/api/brief/{brief_id}/create-project", json={})
        self.assertEqual(dup_res.status_code, 400)
        self.assertEqual(len(self.repo.tables["projects"]), 1)


if __name__ == "__main__":
    unittest.main()
