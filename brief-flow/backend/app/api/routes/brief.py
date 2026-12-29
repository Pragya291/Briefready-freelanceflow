"""FastAPI routes for the BriefReady module."""
from __future__ import annotations

from functools import lru_cache
import os
from uuid import UUID

from fastapi import APIRouter, Body, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import create_client as create_supabase_client

from app.core.container import from_supabase
from app.core.errors import AccessDenied, Conflict, NotFound, ValidationFailed
from app.models.user import Principal
from app.schemas.brief import (
    BriefAnalyzeRequest,
    BriefSaveRequest,
    BriefUpdateRequest,
    CreatedProjectFromBriefResponse,
    PreparedProjectPayload,
    ProjectCreationRequest,
    ProjectPreparationRequest,
    SavedBrief,
    StructuredBrief,
)
from app.services.ai_service import AIServiceError
from app.services.brief_service import (
    BriefService,
    BriefStorageError,
    ProjectIntegrationError,
)
from app.services.workspace import Workspace

router = APIRouter(prefix="/api/brief", tags=["BriefReady"])


_bearer_scheme = HTTPBearer(auto_error=False)


@lru_cache(maxsize=1)
def get_brief_service() -> BriefService:
    """Dependency provider for BriefService."""
    return BriefService()


def get_workspace(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> Workspace:
    """Resolve an authenticated FreelanceFlow Workspace from a Supabase Bearer JWT."""
    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to create a FreelanceFlow project.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials.strip()
    supabase_url = (os.getenv("SUPABASE_URL") or "").strip()
    supabase_key = (os.getenv("SUPABASE_PUBLISHABLE_KEY") or "").strip()
    if not supabase_url or not supabase_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="FreelanceFlow database service is not configured.",
        )

    try:
        client = create_supabase_client(supabase_url, supabase_key)
        user_response = client.auth.get_user(jwt=token)
        user = getattr(user_response, "user", None) if user_response is not None else None
        if user is None or not getattr(user, "id", None):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        user_id = UUID(str(user.id))
        client.postgrest.auth(token)
        role_value = client.rpc("my_role", {}).execute().data
        if role_value not in ("freelancer", "client"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User role could not be verified.",
            )
        return from_supabase(client, Principal(user_id=user_id, role=role_value))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to verify authentication session.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def _raise_http_error(exc: Exception) -> None:
    if isinstance(exc, NotFound):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, AccessDenied):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if isinstance(exc, (ValidationFailed, ValueError)):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if isinstance(exc, Conflict):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, ProjectIntegrationError):
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    if isinstance(exc, AIServiceError):
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    if isinstance(exc, BriefStorageError):
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to access brief storage.",
        ) from exc
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="An unexpected error occurred while processing the brief.",
    ) from exc


@router.post("/analyze", response_model=StructuredBrief, status_code=status.HTTP_200_OK)
async def analyze_brief(
    payload: BriefAnalyzeRequest,
    service: BriefService = Depends(get_brief_service),
) -> StructuredBrief:
    """Convert a vague client request into a validated structured brief."""
    try:
        return await service.analyze_request(payload.request)
    except Exception as exc:
        _raise_http_error(exc)


@router.post("/save", response_model=SavedBrief, status_code=status.HTTP_201_CREATED)
def save_brief(
    payload: BriefSaveRequest,
    service: BriefService = Depends(get_brief_service),
) -> SavedBrief:
    """Save a generated or user-edited brief."""
    try:
        return service.save_brief(payload)
    except Exception as exc:
        _raise_http_error(exc)


@router.get("/{brief_id}", response_model=SavedBrief, status_code=status.HTTP_200_OK)
def get_brief(
    brief_id: str,
    service: BriefService = Depends(get_brief_service),
) -> SavedBrief:
    """Retrieve a saved brief by ID."""
    try:
        return service.get_brief(brief_id)
    except Exception as exc:
        _raise_http_error(exc)


@router.put("/{brief_id}", response_model=SavedBrief, status_code=status.HTTP_200_OK)
def update_brief(
    brief_id: str,
    payload: BriefUpdateRequest,
    service: BriefService = Depends(get_brief_service),
) -> SavedBrief:
    """Update an existing brief while preserving original_request."""
    try:
        return service.update_brief(brief_id, payload)
    except Exception as exc:
        _raise_http_error(exc)


@router.post(
    "/{brief_id}/prepare-project",
    response_model=PreparedProjectPayload,
    status_code=status.HTTP_200_OK,
)
def prepare_project_from_brief(
    brief_id: str,
    payload: ProjectPreparationRequest | None = Body(default=None),
    service: BriefService = Depends(get_brief_service),
) -> PreparedProjectPayload:
    """Prepare an approved brief for FreelanceFlow project creation without duplicating project CRUD."""
    try:
        return service.prepare_project_from_brief(brief_id, payload)
    except Exception as exc:
        _raise_http_error(exc)


@router.post(
    "/{brief_id}/create-project",
    response_model=CreatedProjectFromBriefResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project_from_brief(
    brief_id: str,
    payload: ProjectCreationRequest | None = Body(default=None),
    service: BriefService = Depends(get_brief_service),
    workspace: Workspace = Depends(get_workspace),
) -> CreatedProjectFromBriefResponse:
    """Create a FreelanceFlow project and tasks from an approved BriefReady brief."""
    try:
        return service.create_project_in_freelanceflow(brief_id, workspace, payload)
    except Exception as exc:
        _raise_http_error(exc)
