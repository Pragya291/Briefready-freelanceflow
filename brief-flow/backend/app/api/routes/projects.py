"""Authenticated project routes."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_workspace
from app.core.errors import AccessDenied, DomainError, NotFound, ValidationFailed
from app.schemas.resources import ProjectCreate, ProjectPatch
from app.services.workspace import Workspace

router = APIRouter(prefix="/api/projects", tags=["Projects"])


def _raise(exc: Exception) -> None:
    if isinstance(exc, AccessDenied):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if isinstance(exc, NotFound):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    if isinstance(exc, (ValidationFailed, ValueError)):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Unable to process project request.")


@router.get("")
def list_projects(limit: int = 50, offset: int = 0, workspace: Workspace = Depends(get_workspace)):
    try:
        return workspace.list_projects(limit=limit, offset=offset)
    except DomainError as exc:
        _raise(exc)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, workspace: Workspace = Depends(get_workspace)):
    try:
        return workspace.create_project(payload)
    except DomainError as exc:
        _raise(exc)


@router.get("/{project_id}")
def get_project(project_id: UUID, workspace: Workspace = Depends(get_workspace)):
    try:
        return workspace.get_project(project_id)
    except DomainError as exc:
        _raise(exc)


@router.patch("/{project_id}")
def update_project(project_id: UUID, payload: ProjectPatch, workspace: Workspace = Depends(get_workspace)):
    try:
        return workspace.update_project(project_id, payload)
    except DomainError as exc:
        _raise(exc)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: UUID, confirm: bool = False, workspace: Workspace = Depends(get_workspace)):
    try:
        workspace.delete_project(project_id, confirm=confirm)
    except DomainError as exc:
        _raise(exc)