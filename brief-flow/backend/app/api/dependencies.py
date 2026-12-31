"""Shared authenticated FastAPI dependencies using Firebase ID token verification."""
from __future__ import annotations

import os
import threading
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import create_client as create_supabase_client

from app.core.container import build_backend, from_supabase
from app.core.errors import AccessDenied, Conflict, ValidationFailed
from app.core.firebase import (
    FirebaseAuthError,
    FirebaseConfigError,
    FirebaseUser,
    verify_firebase_id_token,
)
from app.database.workspace_store import (
    SqliteRepository,
    SupabaseUserMappingStore,
    get_default_sqlite_store,
)
from app.models.user import Principal
from app.services.workspace import Workspace

bearer_scheme = HTTPBearer(auto_error=False)
_SUPABASE_CLIENT_LOCK = threading.Lock()
_SUPABASE_CLIENT_CACHE: tuple[str, str, Any] | None = None


def _allow_sqlite_for_tests() -> bool:
    return (os.getenv("BRIEFFLOW_ALLOW_SQLITE_TEST_FALLBACK") or "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


def _get_supabase_db_client() -> Any | None:
    """Return a Supabase service-role DB client, or fail clearly if unconfigured."""
    global _SUPABASE_CLIENT_CACHE
    url = (os.getenv("SUPABASE_URL") or "").strip()
    key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    if not url or not key:
        if _allow_sqlite_for_tests():
            return None
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase PostgreSQL is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
        )

    with _SUPABASE_CLIENT_LOCK:
        if (
            _SUPABASE_CLIENT_CACHE is not None
            and _SUPABASE_CLIENT_CACHE[0] == url
            and _SUPABASE_CLIENT_CACHE[1] == key
        ):
            return _SUPABASE_CLIENT_CACHE[2]
        client = create_supabase_client(url, key)
        _SUPABASE_CLIENT_CACHE = (url, key, client)
        return client


def get_current_firebase_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> FirebaseUser:
    """Verify the Bearer Firebase ID token and enforce email verification."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials.strip()
    try:
        firebase_user = verify_firebase_id_token(token)
    except FirebaseConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except FirebaseAuthError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if not firebase_user.email or (
        not firebase_user.email_verified and firebase_user.sign_in_provider != "google.com"
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email address must be verified before accessing the workspace.",
        )

    return firebase_user


def get_current_workspace_user(
    firebase_user: FirebaseUser = Depends(get_current_firebase_user),
) -> Principal:
    """Map the verified Firebase UID to the application workspace user UUID."""
    db_client = _get_supabase_db_client()
    if db_client is not None:
        try:
            return SupabaseUserMappingStore(db_client).resolve_or_provision_user(firebase_user)
        except AccessDenied as exc:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
        except Conflict as exc:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
        except ValidationFailed as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return get_default_sqlite_store().resolve_or_provision_user(firebase_user)


def get_workspace(
    principal: Principal = Depends(get_current_workspace_user),
) -> Workspace:
    """Provide a user-scoped Workspace backed by the configured database."""
    db_client = _get_supabase_db_client()
    if db_client is not None:
        return from_supabase(db_client, principal)
    return build_backend(SqliteRepository(get_default_sqlite_store()), principal)
