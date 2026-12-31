"""Real PostgreSQL/Supabase integration tests (executed when SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY are set)."""
from __future__ import annotations

import os
import unittest
from uuid import UUID, uuid4

from dotenv import load_dotenv
from supabase import create_client

from app.core.errors import NotFound
from app.core.firebase import FirebaseUser
from app.database.supabase import SupabaseRepository
from app.database.workspace_store import SupabaseUserMappingStore
from app.schemas.resources import ClientCreate, ProjectCreate, TaskCreate
from app.services.workspace import Workspace

load_dotenv()


class RealPostgresIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.url = (os.getenv("SUPABASE_URL") or "").strip()
        self.key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
        if not self.url or not self.key:
            self.skipTest("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured.")
        self.client = create_client(self.url, self.key)
        self.store = SupabaseUserMappingStore(self.client)
        self.repo = SupabaseRepository(self.client)
        self._created_auth_users: list[str] = []

    def tearDown(self) -> None:
        for uid in self._created_auth_users:
            try:
                self.client.table("firebase_user_mapping").delete().eq("workspace_user_id", uid).execute()
            except Exception:
                pass
            try:
                self.client.auth.admin.delete_user(uid)
            except Exception:
                pass

    def test_firebase_provisioning_crud_and_isolation_on_real_postgres(self) -> None:
        suffix = uuid4().hex[:10]
        user_a_fb = FirebaseUser(
            uid=f"pg-test-a-{suffix}",
            email=f"pg-test-a-{suffix}@example.com",
            email_verified=True,
            sign_in_provider="google.com",
        )
        user_b_fb = FirebaseUser(
            uid=f"pg-test-b-{suffix}",
            email=f"pg-test-b-{suffix}@example.com",
            email_verified=True,
            sign_in_provider="password",
        )

        principal_a = self.store.resolve_or_provision_user(user_a_fb)
        self._created_auth_users.append(str(principal_a.user_id))
        principal_b = self.store.resolve_or_provision_user(user_b_fb)
        self._created_auth_users.append(str(principal_b.user_id))

        self.assertEqual(principal_a.role, "freelancer")
        self.assertEqual(principal_b.role, "freelancer")
        self.assertNotEqual(principal_a.user_id, principal_b.user_id)

        # Idempotent re-resolution preserves exact UUID
        principal_a_again = self.store.resolve_or_provision_user(user_a_fb)
        self.assertEqual(principal_a_again.user_id, principal_a.user_id)

        ws_a = Workspace(self.repo, principal_a)
        ws_b = Workspace(self.repo, principal_b)

        created_client = ws_a.create_client(ClientCreate(name=f"Client {suffix}"))
        client_id = UUID(created_client["id"])

        created_project = ws_a.create_project(
            ProjectCreate(client_id=client_id, name=f"Project {suffix}", budget="1500")
        )
        project_id = UUID(created_project["id"])

        created_task = ws_a.create_task(
            TaskCreate(project_id=project_id, title=f"Task {suffix}")
        )
        task_id = UUID(created_task["id"])

        # User B cannot see or access User A's records
        with self.assertRaises(NotFound):
            ws_b.get_client(client_id)
        with self.assertRaises(NotFound):
            ws_b.get_project(project_id)
        with self.assertRaises(NotFound):
            ws_b.get_task(task_id)
