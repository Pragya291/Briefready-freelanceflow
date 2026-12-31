"""Firebase-backed authentication endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_authenticated_client
from app.core.firebase import revoke_firebase_refresh_tokens

router = APIRouter(prefix="/api/auth", tags=["Auth"])


@router.get("/session")
def session(authenticated=Depends(get_authenticated_client)):
    client, principal, firebase_user = authenticated
    return {
        "user_id": str(principal.user_id),
        "role": principal.role if client is not None else None,
        "firebase_uid": firebase_user.uid,
        "email": firebase_user.email,
        "email_verified": firebase_user.email_verified,
        "display_name": firebase_user.display_name,
        "workspace_linked": client is not None,
    }


@router.post("/logout")
def logout(authenticated=Depends(get_authenticated_client)):
    _client, _principal, firebase_user = authenticated
    try:
        revoke_firebase_refresh_tokens(firebase_user.uid)
        return {"status": "signed_out"}
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to revoke session.",
        ) from exc
