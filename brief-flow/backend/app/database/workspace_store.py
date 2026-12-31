"""Workspace user mapping and database repository providers (Supabase PostgreSQL or local SQLite)."""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import threading
from typing import Any
from uuid import UUID, uuid4

from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.firebase import FirebaseUser
from app.core.security import require_owner
from app.database.supabase import Repository, TABLE_FIELDS, TABLES
from app.models.user import Principal

_BACKEND_ROOT = Path(__file__).resolve().parents[2]
_BOOL_COLUMNS = {"shared_with_client", "client_visible"}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_row(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    for col in _BOOL_COLUMNS:
        if col in data and data[col] is not None:
            data[col] = bool(data[col])
    return data


class SqliteWorkspaceStore:
    """Thread-safe local SQLite store for workspace data and Firebase UID -> UUID mapping."""

    def __init__(self, db_path: str | Path) -> None:
        self.db_path = str(db_path)
        self._lock = threading.RLock()
        if self.db_path != ":memory:":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.execute("PRAGMA foreign_keys = ON;")
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS workspace_users (
                    id TEXT PRIMARY KEY,
                    email TEXT UNIQUE,
                    role TEXT NOT NULL DEFAULT 'freelancer',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS firebase_user_mapping (
                    id TEXT PRIMARY KEY,
                    firebase_uid TEXT NOT NULL UNIQUE,
                    workspace_user_id TEXT NOT NULL UNIQUE REFERENCES workspace_users(id) ON DELETE CASCADE,
                    email TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_firebase_mapping_email
                    ON firebase_user_mapping(LOWER(email));

                CREATE TABLE IF NOT EXISTS clients (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    company TEXT,
                    email TEXT,
                    phone TEXT,
                    address TEXT,
                    default_hourly_rate REAL NOT NULL DEFAULT 0,
                    notes TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_clients_user
                    ON clients(user_id, created_at DESC);

                CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    description TEXT,
                    status TEXT NOT NULL DEFAULT 'ON_HOLD',
                    budget REAL NOT NULL,
                    hourly_rate REAL,
                    start_date TEXT,
                    deadline TEXT,
                    shared_with_client INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_projects_user
                    ON projects(user_id, created_at DESC);

                CREATE TABLE IF NOT EXISTS tasks (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    title TEXT NOT NULL,
                    description TEXT,
                    status TEXT NOT NULL DEFAULT 'TODO',
                    priority TEXT NOT NULL DEFAULT 'MEDIUM',
                    due_date TEXT,
                    client_visible INTEGER NOT NULL DEFAULT 0,
                    phase TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_tasks_user
                    ON tasks(user_id, created_at DESC);

                CREATE TABLE IF NOT EXISTS briefready_imports (
                    user_id TEXT NOT NULL,
                    request_key TEXT NOT NULL,
                    request_hash TEXT NOT NULL,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    reviewed_brief TEXT NOT NULL,
                    unresolved TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, request_key)
                );
                """
            )
            self._conn.commit()

    def resolve_or_provision_user(self, firebase_user: FirebaseUser) -> Principal:
        """Idempotently resolve a Firebase UID to a UUID-backed workspace Principal."""
        now = _utc_now_iso()
        with self._lock:
            row = self._conn.execute(
                """
                SELECT m.workspace_user_id, m.email, u.role
                FROM firebase_user_mapping m
                JOIN workspace_users u ON u.id = m.workspace_user_id
                WHERE m.firebase_uid = ?
                """,
                (firebase_user.uid,),
            ).fetchone()

            if row is not None:
                if firebase_user.email and row["email"] != firebase_user.email:
                    self._conn.execute(
                        "UPDATE firebase_user_mapping SET email = ?, updated_at = ? WHERE firebase_uid = ?",
                        (firebase_user.email, now, firebase_user.uid),
                    )
                    self._conn.commit()
                role = row["role"] if row["role"] in ("freelancer", "client") else "freelancer"
                return Principal(user_id=UUID(row["workspace_user_id"]), role=role)

            # Check if an existing workspace user safely matches by verified email.
            workspace_user_id: str | None = None
            role = "freelancer"
            if firebase_user.email and (firebase_user.email_verified or firebase_user.sign_in_provider == "google.com"):
                existing_user = self._conn.execute(
                    """
                    SELECT u.id, u.role
                    FROM workspace_users u
                    LEFT JOIN firebase_user_mapping m ON m.workspace_user_id = u.id
                    WHERE LOWER(u.email) = LOWER(?) AND m.id IS NULL
                    LIMIT 1
                    """,
                    (firebase_user.email,),
                ).fetchone()
                if existing_user is not None:
                    workspace_user_id = existing_user["id"]
                    role = existing_user["role"] if existing_user["role"] in ("freelancer", "client") else "freelancer"

            if workspace_user_id is None:
                workspace_user_id = str(uuid4())
                self._conn.execute(
                    """
                    INSERT INTO workspace_users (id, email, role, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (workspace_user_id, firebase_user.email, role, now, now),
                )

            try:
                self._conn.execute(
                    """
                    INSERT INTO firebase_user_mapping (id, firebase_uid, workspace_user_id, email, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (str(uuid4()), firebase_user.uid, workspace_user_id, firebase_user.email, now, now),
                )
                self._conn.commit()
            except sqlite3.IntegrityError:
                self._conn.rollback()
                existing = self._conn.execute(
                    """
                    SELECT m.workspace_user_id, u.role
                    FROM firebase_user_mapping m
                    JOIN workspace_users u ON u.id = m.workspace_user_id
                    WHERE m.firebase_uid = ?
                    """,
                    (firebase_user.uid,),
                ).fetchone()
                if existing is None:
                    raise
                workspace_user_id = existing["workspace_user_id"]
                role = existing["role"] if existing["role"] in ("freelancer", "client") else "freelancer"

            return Principal(user_id=UUID(workspace_user_id), role=role)


class SqliteRepository:
    """Repository implementation backed by SqliteWorkspaceStore."""

    def __init__(self, store: SqliteWorkspaceStore) -> None:
        self._store = store

    def _validate_table(self, table: str) -> str:
        if table not in TABLES:
            raise ValidationFailed("Unknown workspace table")
        return table

    def list(
        self,
        table: str,
        user: Principal,
        *,
        limit: int,
        offset: int,
        filters: dict | None = None,
    ) -> list[dict]:
        table = self._validate_table(table)
        fields = TABLE_FIELDS[table]
        clauses = ["user_id = ?"]
        params: list[Any] = [str(user.user_id)]
        for k, v in (filters or {}).items():
            if k not in {"id", "project_id"}:
                raise ValidationFailed("Invalid filter")
            clauses.append(f"{k} = ?")
            params.append(str(v))

        sql = (
            f"SELECT {fields} FROM {table} "
            f"WHERE {' AND '.join(clauses)} "
            f"ORDER BY created_at DESC LIMIT ? OFFSET ?"
        )
        params.extend([limit, offset])
        with self._store._lock:
            rows = self._store._conn.execute(sql, params).fetchall()
        return [require_owner(_normalize_row(r), user) for r in rows]

    def get(self, table: str, user: Principal, record_id: UUID) -> dict:
        rows = self.list(table, user, limit=1, offset=0, filters={"id": record_id})
        if not rows:
            raise NotFound("Record not found")
        return rows[0]

    def insert(self, table: str, user: Principal, payload: dict) -> dict:
        table = self._validate_table(table)
        if "user_id" in payload:
            raise ValidationFailed("Owner cannot be provided in payload")

        allowed_cols = set(TABLE_FIELDS[table].split(",")) - {"id", "user_id", "created_at", "updated_at"}
        now = _utc_now_iso()
        record_id = str(uuid4())
        record: dict[str, Any] = {
            "id": record_id,
            "user_id": str(user.user_id),
            "created_at": now,
            "updated_at": now,
        }
        for k, v in payload.items():
            if k not in allowed_cols:
                raise ValidationFailed(f"Invalid field: {k}")
            if isinstance(v, bool):
                record[k] = 1 if v else 0
            elif isinstance(v, UUID):
                record[k] = str(v)
            else:
                record[k] = v

        cols = list(record.keys())
        placeholders = ", ".join("?" for _ in cols)
        sql = f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({placeholders})"
        with self._store._lock:
            try:
                self._store._conn.execute(sql, [record[c] for c in cols])
                self._store._conn.commit()
            except sqlite3.IntegrityError as exc:
                self._store._conn.rollback()
                raise ValidationFailed("Database constraint failed during insert.") from exc
            row = self._store._conn.execute(
                f"SELECT {TABLE_FIELDS[table]} FROM {table} WHERE id = ? AND user_id = ?",
                (record_id, str(user.user_id)),
            ).fetchone()
        if row is None:
            raise ValidationFailed("Database did not confirm insertion")
        return require_owner(_normalize_row(row), user)

    def update(self, table: str, user: Principal, record_id: UUID, payload: dict) -> dict:
        table = self._validate_table(table)
        if "user_id" in payload:
            raise ValidationFailed("Owner cannot be changed")

        allowed_cols = set(TABLE_FIELDS[table].split(",")) - {"id", "user_id", "created_at", "updated_at"}
        updates: dict[str, Any] = {}
        for k, v in payload.items():
            if k not in allowed_cols:
                raise ValidationFailed(f"Invalid field: {k}")
            if isinstance(v, bool):
                updates[k] = 1 if v else 0
            elif isinstance(v, UUID):
                updates[k] = str(v)
            else:
                updates[k] = v

        updates["updated_at"] = _utc_now_iso()
        assignments = ", ".join(f"{col} = ?" for col in updates)
        params = [*updates.values(), str(record_id), str(user.user_id)]
        with self._store._lock:
            cur = self._store._conn.execute(
                f"UPDATE {table} SET {assignments} WHERE id = ? AND user_id = ?",
                params,
            )
            if cur.rowcount != 1:
                self._store._conn.rollback()
                raise NotFound("Record not found")
            self._store._conn.commit()
            row = self._store._conn.execute(
                f"SELECT {TABLE_FIELDS[table]} FROM {table} WHERE id = ? AND user_id = ?",
                (str(record_id), str(user.user_id)),
            ).fetchone()
        if row is None:
            raise NotFound("Record not found")
        return require_owner(_normalize_row(row), user)

    def delete(self, table: str, user: Principal, record_id: UUID) -> None:
        table = self._validate_table(table)
        with self._store._lock:
            cur = self._store._conn.execute(
                f"DELETE FROM {table} WHERE id = ? AND user_id = ?",
                (str(record_id), str(user.user_id)),
            )
            if cur.rowcount != 1:
                self._store._conn.rollback()
                raise NotFound("Record not found")
            self._store._conn.commit()

    def import_brief(self, user: Principal, payload: dict) -> str:
        key = str(payload.get("_key") or "")
        client_id = str(payload.get("_client") or "")
        name = str(payload.get("_name") or "").strip()
        budget = payload.get("_budget")
        deadline = payload.get("_deadline")
        reviewed_brief = payload.get("_reviewed_brief") or {}
        tasks = payload.get("_tasks") or []
        unresolved = payload.get("_unresolved") or []

        request_hash = hashlib.md5(
            json.dumps(
                [client_id, name, budget, deadline, reviewed_brief, tasks, unresolved],
                sort_keys=True,
                default=str,
            ).encode("utf-8")
        ).hexdigest()

        now = _utc_now_iso()
        with self._store._lock:
            existing = self._store._conn.execute(
                "SELECT project_id, request_hash FROM briefready_imports WHERE user_id = ? AND request_key = ?",
                (str(user.user_id), key),
            ).fetchone()
            if existing is not None:
                if existing["request_hash"] != request_hash:
                    raise ValidationFailed(
                        "A prior request used this key with different details."
                    )
                return str(UUID(existing["project_id"]))

            client_row = self._store._conn.execute(
                "SELECT id FROM clients WHERE id = ? AND user_id = ?",
                (client_id, str(user.user_id)),
            ).fetchone()
            if client_row is None:
                raise ValidationFailed("Choose a client in your workspace")

            project_id = str(uuid4())
            try:
                self._store._conn.execute(
                    """
                    INSERT INTO projects (id, user_id, client_id, name, description, status, budget, deadline, shared_with_client, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, 'ON_HOLD', ?, ?, 0, ?, ?)
                    """,
                    (
                        project_id,
                        str(user.user_id),
                        client_id,
                        name,
                        "Reviewed BriefReady brief saved in private import record.",
                        float(budget),
                        deadline,
                        now,
                        now,
                    ),
                )
                for title in tasks:
                    self._store._conn.execute(
                        """
                        INSERT INTO tasks (id, user_id, project_id, title, status, priority, client_visible, created_at, updated_at)
                        VALUES (?, ?, ?, ?, 'TODO', 'MEDIUM', 0, ?, ?)
                        """,
                        (str(uuid4()), str(user.user_id), project_id, str(title).strip(), now, now),
                    )
                self._store._conn.execute(
                    """
                    INSERT INTO briefready_imports (user_id, request_key, request_hash, project_id, reviewed_brief, unresolved, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(user.user_id),
                        key,
                        request_hash,
                        project_id,
                        json.dumps(reviewed_brief, ensure_ascii=False),
                        json.dumps(unresolved, ensure_ascii=False),
                        now,
                    ),
                )
                self._store._conn.commit()
            except Exception as exc:
                self._store._conn.rollback()
                raise ValidationFailed("Unable to import brief.") from exc
        return project_id

    def list_shared(self, table: str, user: Principal) -> list[dict]:
        if user.role != "client" or table not in ("projects", "tasks"):
            raise ValidationFailed("Invalid shared view")
        return []


class SupabaseUserMappingStore:
    """Resolve/provision Firebase UID -> workspace UUID against Supabase PostgreSQL."""

    def __init__(self, client: Any) -> None:
        self.client = client

    def resolve_or_provision_user(self, firebase_user: FirebaseUser) -> Principal:
        rows = (
            self.client.table("firebase_user_mapping")
            .select("workspace_user_id,email,role")
            .eq("firebase_uid", firebase_user.uid)
            .limit(1)
            .execute()
            .data
            or []
        )
        if rows:
            row = rows[0]
            workspace_user_id = str(row["workspace_user_id"])
            if firebase_user.email and row.get("email") != firebase_user.email:
                try:
                    self.client.table("firebase_user_mapping").update(
                        {"email": firebase_user.email}
                    ).eq("firebase_uid", firebase_user.uid).execute()
                except Exception:
                    pass
            role = self._lookup_role(workspace_user_id, fallback=row.get("role"))
            return Principal(user_id=UUID(workspace_user_id), role=role)

        is_verified = bool(firebase_user.email_verified or firebase_user.sign_in_provider == "google.com")
        if not firebase_user.email or not is_verified:
            raise ValidationFailed("Verified email address is required to provision a workspace account.")

        workspace_user_id = self._find_existing_user_by_email(firebase_user.email)
        if workspace_user_id is not None:
            existing_map = (
                self.client.table("firebase_user_mapping")
                .select("firebase_uid")
                .eq("workspace_user_id", workspace_user_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            if existing_map:
                raise Conflict("Workspace user is already mapped to another Firebase account.")
        else:
            workspace_user_id = self._create_supabase_auth_user(firebase_user)

        role = self._lookup_role(workspace_user_id)

        try:
            self.client.table("firebase_user_mapping").insert(
                {
                    "firebase_uid": firebase_user.uid,
                    "workspace_user_id": workspace_user_id,
                    "email": firebase_user.email,
                    "role": role,
                }
            ).execute()
        except Exception:
            retry_rows = (
                self.client.table("firebase_user_mapping")
                .select("workspace_user_id,role")
                .eq("firebase_uid", firebase_user.uid)
                .limit(1)
                .execute()
                .data
                or []
            )
            if not retry_rows:
                raise
            workspace_user_id = str(retry_rows[0]["workspace_user_id"])
            role = self._lookup_role(workspace_user_id, fallback=retry_rows[0].get("role"))

        return Principal(user_id=UUID(workspace_user_id), role=role)

    def _lookup_role(self, workspace_user_id: str, fallback: str | None = None) -> str:
        try:
            role_rows = (
                self.client.table("user_roles")
                .select("role")
                .eq("user_id", workspace_user_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            if role_rows and role_rows[0].get("role") in ("freelancer", "client"):
                return str(role_rows[0]["role"])
        except Exception:
            pass
        if fallback in ("freelancer", "client"):
            return str(fallback)
        return "freelancer"

    def _list_auth_users_page(self, page: int, per_page: int) -> list[Any]:
        try:
            users_resp = self.client.auth.admin.list_users(page=page, per_page=per_page)
        except TypeError:
            if page > 1:
                return []
            users_resp = self.client.auth.admin.list_users()
        return list(getattr(users_resp, "users", users_resp) or [])

    def _find_existing_user_by_email(self, email: str | None) -> str | None:
        if not email:
            return None
        target = email.strip().lower()
        per_page = 200
        page = 1
        while True:
            users = self._list_auth_users_page(page=page, per_page=per_page)
            if not users:
                break
            for u in users:
                u_email = getattr(u, "email", None)
                u_id = getattr(u, "id", None)
                if isinstance(u_email, str) and u_email.strip().lower() == target and u_id:
                    return str(u_id)
            if len(users) < per_page:
                break
            page += 1
        return None

    def _create_supabase_auth_user(self, firebase_user: FirebaseUser) -> str:
        """Provision a Supabase auth.users row so existing FK constraints & triggers work."""
        try:
            created = self.client.auth.admin.create_user(
                {
                    "email": firebase_user.email,
                    "email_confirm": True,
                    "user_metadata": {
                        "firebase_uid": firebase_user.uid,
                        "sign_in_provider": firebase_user.sign_in_provider or "firebase",
                    },
                }
            )
            user_obj = getattr(created, "user", created)
            user_id = getattr(user_obj, "id", None)
            if user_id:
                return str(user_id)
        except Exception:
            existing_id = self._find_existing_user_by_email(firebase_user.email)
            if existing_id is not None:
                return existing_id
            raise
        raise ValidationFailed("Supabase Admin API did not return a user ID.")


_STORE_LOCK = threading.Lock()
_DEFAULT_SQLITE_STORE: SqliteWorkspaceStore | None = None


def get_default_sqlite_store() -> SqliteWorkspaceStore:
    """Return the singleton local SQLite workspace store."""
    global _DEFAULT_SQLITE_STORE
    raw_path = (os.getenv("WORKSPACE_DB_PATH") or "").strip()
    target_path = Path(raw_path).expanduser() if raw_path else (_BACKEND_ROOT / "briefflow_workspace.db")
    with _STORE_LOCK:
        if _DEFAULT_SQLITE_STORE is None or str(target_path) != _DEFAULT_SQLITE_STORE.db_path:
            _DEFAULT_SQLITE_STORE = SqliteWorkspaceStore(target_path)
        return _DEFAULT_SQLITE_STORE
