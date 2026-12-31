"""Shared authenticated FastAPI dependencies backed by Firebase Authentication."""
from __future__ import annotations

import os
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import create_client as create_supabase_client

from app.core.container import build_backend
from app.core.errors import AccessDenied
from app.core.firebase import (
    EmailNotVerifiedError,
    FirebaseNotConfiguredError,
    FirebaseUser,
    InvalidFirebaseTokenError,
    derive_workspace_uuid,
    is_firebase_configured,
    verify_firebase_id_token,
)
from app.database.supabase import SupabaseRepository
from app.models.user import Principal
from app.services.workspace import Workspace

bearer_scheme = HTTPBearer(auto_error=False)


class UnlinkedWorkspaceRepository:
    """Fails closed for PostgreSQL operations when a Firebase user has no DB mapping yet."""

    def __init__(self, reason: str) -> None:
        self._reason = reason

    def _deny(self):
        raise AccessDenied(self._reason)

    def list(self, *_args, **_kwargs):
        self._deny()

    def get(self, *_args, **_kwargs):
        self._deny()

    def insert(self, *_args, **_kwargs):
        self._deny()

    def update(self, *_args, **_kwargs):
        self._deny()

    def delete(self, *_args, **_kwargs):
        self._deny()

    def import_brief(self, *_args, **_kwargs):
        self._deny()

    def list_shared(self, *_args, **_kwargs):
        self._deny()


def get_firebase_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> FirebaseUser:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not is_firebase_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Firebase authentication is not configured.",
        )

    token = credentials.credentials.strip()
    try:
        return verify_firebase_id_token(token)
    except FirebaseNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Firebase authentication is not configured.",
        ) from exc
    except EmailNotVerifiedError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except InvalidFirebaseTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def _resolve_database_workspace(firebase_user: FirebaseUser) -> tuple[object | None, Principal, str | None]:
    """Resolve a verified Firebase UID to an existing PostgreSQL user_id UUID via backend-only DB access.

    No Supabase Auth APIs are called. Mapping is read from public.firebase_user_identities
    (see backend/migrations/0009_firebase_user_identities.sql).
    """
    url = (os.getenv("SUPABASE_URL") or "").strip()
    service_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    if not url or not service_key:
        return (
            None,
            Principal(user_id=derive_workspace_uuid(firebase_user.uid), role="freelancer"),
            "PostgreSQL backend credentials (SUPABASE_SERVICE_ROLE_KEY) are not configured for workspace data.",
        )

    try:
        client = create_supabase_client(url, service_key)
        mapping_rows = (
            client.table("firebase_user_identities")
            .select("user_id")
            .eq("firebase_uid", firebase_user.uid)
            .limit(1)
            .execute()
            .data
        )
        if not mapping_rows or not mapping_rows[0].get("user_id"):
            return (
                None,
                Principal(user_id=derive_workspace_uuid(firebase_user.uid), role="freelancer"),
                "Firebase account is verified, but not yet linked to a PostgreSQL workspace user.",
            )

        mapped_user_id = UUID(str(mapping_rows[0]["user_id"]))
        role_rows = (
            client.table("user_roles")
            .select("role")
            .eq("user_id", str(mapped_user_id))
            .limit(1)
            .execute()
            .data
        )
        role = role_rows[0].get("role") if role_rows else None
        if role not in ("freelancer", "client"):
            return (
                None,
                Principal(user_id=mapped_user_id, role="freelancer"),
                "Workspace role could not be verified for the linked user account.",
            )

        return client, Principal(user_id=mapped_user_id, role=role), None
    except Exception:
        return (
            None,
            Principal(user_id=derive_workspace_uuid(firebase_user.uid), role="freelancer"),
            "Unable to resolve PostgreSQL workspace mapping for this Firebase account.",
        )


def get_authenticated_client(
    firebase_user: FirebaseUser = Depends(get_firebase_user),
):
    client, principal, _reason = _resolve_database_workspace(firebase_user)
    return client, principal, firebase_user


def get_workspace(
    firebase_user: FirebaseUser = Depends(get_firebase_user),
) -> Workspace:
    client, principal, reason = _resolve_database_workspace(firebase_user)
    if client is None:
        return build_backend(
            UnlinkedWorkspaceRepository(reason or "Workspace database is not linked for this Firebase account."),
            principal,
        )
    return build_backend(SupabaseRepository(client, inject_owner=True), principal)
