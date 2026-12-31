"""Supabase-backed authentication endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_authenticated_client

router = APIRouter(prefix="/api/auth", tags=["Auth"])


@router.get("/session")
def session(authenticated=Depends(get_authenticated_client)):
    _, principal = authenticated
    return {
        "user_id": str(principal.user_id),
        "role": principal.role,
    }


@router.post("/logout")
def logout(authenticated=Depends(get_authenticated_client)):
    client, _ = authenticated
    try:
        client.auth.sign_out()
        return {"status": "signed_out"}
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Unable to revoke session.") from exc