"""Shared authenticated FastAPI dependencies."""
from __future__ import annotations

import os
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import create_client as create_supabase_client

from app.core.container import from_supabase
from app.models.user import Principal
from app.services.workspace import Workspace

bearer_scheme = HTTPBearer(auto_error=False)


def get_authenticated_client(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials.strip()
    url = (os.getenv("SUPABASE_URL") or "").strip()
    key = (os.getenv("SUPABASE_PUBLISHABLE_KEY") or "").strip()
    if not url or not key:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Supabase is not configured.")

    try:
        client = create_supabase_client(url, key)
        response = client.auth.get_user(jwt=token)
        user = getattr(response, "user", None)
        if user is None or not getattr(user, "id", None):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        client.postgrest.auth(token)
        role = client.rpc("my_role", {}).execute().data
        if role not in ("freelancer", "client"):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User role could not be verified.")
        return client, Principal(user_id=UUID(str(user.id)), role=role)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to verify authentication session.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_workspace(
    authenticated=Depends(get_authenticated_client),
) -> Workspace:
    client, principal = authenticated
    return from_supabase(client, principal)