"""Firebase-backed authentication session endpoints."""
from fastapi import APIRouter, Depends

from app.api.dependencies import get_current_firebase_user, get_current_workspace_user
from app.core.firebase import FirebaseUser
from app.models.user import Principal

router = APIRouter(prefix="/api/auth", tags=["Auth"])


@router.get("/session")
def session(
    firebase_user: FirebaseUser = Depends(get_current_firebase_user),
    principal: Principal = Depends(get_current_workspace_user),
):
    return {
        "user_id": str(principal.user_id),
        "role": principal.role,
        "firebase_uid": firebase_user.uid,
        "email": firebase_user.email,
    }


@router.post("/logout")
def logout(_firebase_user: FirebaseUser = Depends(get_current_firebase_user)):
    return {"status": "signed_out"}
