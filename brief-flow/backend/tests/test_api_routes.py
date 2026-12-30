"""Route tests using an injected mocked Workspace."""
from __future__ import annotations

from unittest import TestCase
from uuid import uuid4

from fastapi.testclient import TestClient

from app.api.dependencies import get_workspace
from app.main import create_app


class RouteWorkspace:
    def __init__(self) -> None:
        self.calls: list[tuple[str, object]] = []

    def list_clients(self, **kwargs):
        self.calls.append(("list_clients", kwargs))
        return []

    def create_client(self, payload):
        self.calls.append(("create_client", payload))
        return {"id": str(uuid4()), "name": payload.name}

    def get_client(self, client_id):
        self.calls.append(("get_client", client_id))
        return {"id": str(client_id), "name": "Client"}

    def update_client(self, client_id, payload):
        self.calls.append(("update_client", (client_id, payload)))
        return {"id": str(client_id), "name": payload.name}

    def delete_client(self, client_id, *, confirm):
        self.calls.append(("delete_client", (client_id, confirm)))

    def list_projects(self, **kwargs):
        self.calls.append(("list_projects", kwargs))
        return []

    def create_project(self, payload):
        self.calls.append(("create_project", payload))
        return {"id": str(uuid4()), "name": payload.name}

    def get_project(self, project_id):
        self.calls.append(("get_project", project_id))
        return {"id": str(project_id), "name": "Project"}

    def update_project(self, project_id, payload):
        self.calls.append(("update_project", (project_id, payload)))
        return {"id": str(project_id), "name": payload.name}

    def delete_project(self, project_id, *, confirm):
        self.calls.append(("delete_project", (project_id, confirm)))

    def list_tasks(self, **kwargs):
        self.calls.append(("list_tasks", kwargs))
        return []

    def create_task(self, payload):
        self.calls.append(("create_task", payload))
        return {"id": str(uuid4()), "title": payload.title}

    def get_task(self, task_id):
        self.calls.append(("get_task", task_id))
        return {"id": str(task_id), "title": "Task"}

    def update_task(self, task_id, payload):
        self.calls.append(("update_task", (task_id, payload)))
        return {"id": str(task_id), "title": payload.title}

    def delete_task(self, task_id, *, confirm):
        self.calls.append(("delete_task", (task_id, confirm)))


class ApiRouteTests(TestCase):
    def setUp(self) -> None:
        self.app = create_app()
        self.workspace = RouteWorkspace()
        self.app.dependency_overrides[get_workspace] = lambda: self.workspace
        self.client = TestClient(self.app, raise_server_exceptions=False)

    def tearDown(self) -> None:
        self.app.dependency_overrides.clear()

    def test_client_crud_routes_delegate_to_workspace(self) -> None:
        client_id = str(uuid4())
        created = self.client.post("/api/clients", json={"name": "Acme"})
        self.assertEqual(created.status_code, 201)
        fetched = self.client.get(f"/api/clients/{client_id}")
        self.assertEqual(fetched.status_code, 200)
        updated = self.client.patch(f"/api/clients/{client_id}", json={"name": "Acme Updated"})
        self.assertEqual(updated.status_code, 200)
        deleted = self.client.delete(f"/api/clients/{client_id}?confirm=true")
        self.assertEqual(deleted.status_code, 204)

    def test_project_routes_delegate_to_workspace(self) -> None:
        project_id = str(uuid4())
        client_id = str(uuid4())
        created = self.client.post(
            "/api/projects",
            json={"client_id": client_id, "name": "Project", "budget": "100"},
        )
        self.assertEqual(created.status_code, 201)
        fetched = self.client.get(f"/api/projects/{project_id}")
        self.assertEqual(fetched.status_code, 200)

    def test_task_routes_delegate_to_workspace(self) -> None:
        task_id = str(uuid4())
        project_id = str(uuid4())
        created = self.client.post(
            "/api/tasks",
            json={"project_id": project_id, "title": "Task"},
        )
        self.assertEqual(created.status_code, 201)
        fetched = self.client.get(f"/api/tasks/{task_id}")
        self.assertEqual(fetched.status_code, 200)

    def test_routes_require_workspace_dependency(self) -> None:
        app = create_app()
        app.dependency_overrides.clear()
        client = TestClient(app, raise_server_exceptions=False)
        response = client.get("/api/clients")
        self.assertEqual(response.status_code, 401)

    def test_invalid_uuid_returns_422(self) -> None:
        response = self.client.get("/api/clients/not-a-uuid")
        self.assertEqual(response.status_code, 422)
