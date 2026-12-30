"""FastAPI routes for the BriefReady module."""
from __future__ import annotations

from functools import lru_cache

from fastapi import APIRouter, Body, Depends, HTTPException, status
from app.core.errors import AccessDenied, Conflict, NotFound, ValidationFailed
from app.api.dependencies import get_workspace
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


@lru_cache(maxsize=1)
def get_brief_service() -> BriefService:
    """Dependency provider for BriefService."""
    return BriefService()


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
    workspace: Workspace = Depends(get_workspace),
) -> SavedBrief:
    """Save a generated or user-edited brief."""
    try:
        return service.save_brief(payload, owner_id=str(workspace.user.user_id))
    except Exception as exc:
        _raise_http_error(exc)


@router.get("/{brief_id}", response_model=SavedBrief, status_code=status.HTTP_200_OK)
def get_brief(
    brief_id: str,
    service: BriefService = Depends(get_brief_service),
    workspace: Workspace = Depends(get_workspace),
) -> SavedBrief:
    """Retrieve a saved brief by ID."""
    try:
        return service.get_brief(brief_id, owner_id=str(workspace.user.user_id))
    except Exception as exc:
        _raise_http_error(exc)


@router.put("/{brief_id}", response_model=SavedBrief, status_code=status.HTTP_200_OK)
def update_brief(
    brief_id: str,
    payload: BriefUpdateRequest,
    service: BriefService = Depends(get_brief_service),
    workspace: Workspace = Depends(get_workspace),
) -> SavedBrief:
    """Update an existing brief while preserving original_request."""
    try:
        return service.update_brief(brief_id, payload, owner_id=str(workspace.user.user_id))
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
    workspace: Workspace = Depends(get_workspace),
) -> PreparedProjectPayload:
    """Prepare an approved brief for FreelanceFlow project creation without duplicating project CRUD."""
    try:
        return service.prepare_project_from_brief(brief_id, payload, owner_id=str(workspace.user.user_id))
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
