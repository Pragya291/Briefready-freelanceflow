"""Authenticated task routes."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_workspace
from app.core.errors import AccessDenied, DomainError, NotFound, ValidationFailed
from app.schemas.resources import TaskCreate, TaskPatch
from app.services.workspace import Workspace

router = APIRouter(prefix="/api/tasks", tags=["Tasks"])


def _raise(exc: Exception) -> None:
    if isinstance(exc, AccessDenied):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if isinstance(exc, NotFound):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    if isinstance(exc, (ValidationFailed, ValueError)):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Unable to process task request.")


@router.get("")
def list_tasks(project_id: UUID | None = None, limit: int = 50, offset: int = 0, workspace: Workspace = Depends(get_workspace)):
    try:
        return workspace.list_tasks(project_id=project_id, limit=limit, offset=offset)
    except DomainError as exc:
        _raise(exc)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_task(payload: TaskCreate, workspace: Workspace = Depends(get_workspace)):
    try:
        return workspace.create_task(payload)
    except DomainError as exc:
        _raise(exc)


@router.get("/{task_id}")
def get_task(task_id: UUID, workspace: Workspace = Depends(get_workspace)):
    try:
        return workspace.get_task(task_id)
    except DomainError as exc:
        _raise(exc)


@router.patch("/{task_id}")
def update_task(task_id: UUID, payload: TaskPatch, workspace: Workspace = Depends(get_workspace)):
    try:
        return workspace.update_task(task_id, payload)
    except DomainError as exc:
        _raise(exc)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: UUID, confirm: bool = False, workspace: Workspace = Depends(get_workspace)):
    try:
        workspace.delete_task(task_id, confirm=confirm)
    except DomainError as exc:
        _raise(exc)