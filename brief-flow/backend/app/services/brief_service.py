"""BriefReady business logic, persistence abstraction, and project handoff."""
from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import tempfile
import threading
from typing import Any, Protocol
from uuid import UUID, uuid4

from pydantic import ValidationError

from app.core.config import POLICY
from app.core.errors import DomainError, NotFound, ValidationFailed
from app.schemas.brief import (
    Brief,
    BriefSaveRequest,
    BriefUpdateRequest,
    CreatedProjectFromBriefResponse,
    PreparedProjectPayload,
    ProjectCreationRequest,
    ProjectPreparationRequest,
    ProjectTaskDraft,
    SavedBrief,
    StructuredBrief,
)
from app.schemas.resources import ClientCreate, ProjectCreate, TaskCreate
from app.services.ai_service import AIService
from app.services.workspace import Workspace


def validate_brief(payload: dict) -> Brief:
    """Validate structured analysis from the AI or deterministic teammate."""
    return Brief.model_validate(payload)


def unresolved_decisions(brief: Brief) -> list[dict]:
    return [f.model_dump(mode="json") for f in brief.findings if f.status in ("unclear", "missing")]


def confirmed_deliverables(brief: Brief) -> list[dict]:
    return [d.model_dump(mode="json") for d in brief.deliverables]


class BriefStorageError(Exception):
    """Raised when saving, reading, or updating a brief fails."""


class ProjectIntegrationError(Exception):
    """Raised when creating a project or tasks in FreelanceFlow fails."""

    status_code: int = 502

    def __init__(self, message: str, *, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


class BriefStore(Protocol):
    """Storage abstraction for BriefReady saved briefs."""

    def save(self, brief: SavedBrief) -> SavedBrief: ...

    def get(self, brief_id: str) -> SavedBrief: ...

    def update(self, brief_id: str, brief: SavedBrief) -> SavedBrief: ...


class InMemoryBriefStore:
    """Thread-safe in-memory brief store (ideal for testing)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._items: dict[str, SavedBrief] = {}

    def save(self, brief: SavedBrief) -> SavedBrief:
        with self._lock:
            self._items[brief.id] = brief
            return brief

    def get(self, brief_id: str) -> SavedBrief:
        with self._lock:
            brief = self._items.get(brief_id)
            if brief is None:
                raise NotFound("Brief not found.")
            return brief

    def update(self, brief_id: str, brief: SavedBrief) -> SavedBrief:
        with self._lock:
            if brief_id not in self._items:
                raise NotFound("Brief not found.")
            self._items[brief_id] = brief
            return brief


class FileBriefStore:
    """Thread-safe JSON-file store for hackathon MVP persistence without altering DB schema."""

    def __init__(self, file_path: Path | str | None = None) -> None:
        default_path = Path(tempfile.gettempdir()) / "briefready_briefs.json"
        configured = (os.getenv("BRIEFREADY_STORAGE_PATH") or "").strip()
        self._path = Path(file_path) if file_path else (Path(configured) if configured else default_path)
        self._lock = threading.Lock()

    def _read_all(self) -> dict[str, dict[str, Any]]:
        if not self._path.exists():
            return {}
        try:
            raw = self._path.read_text(encoding="utf-8")
            if not raw.strip():
                return {}
            data = json.loads(raw)
            if not isinstance(data, dict):
                raise BriefStorageError("Brief storage file is corrupted.")
            return data
        except BriefStorageError:
            raise
        except (OSError, ValueError) as exc:
            raise BriefStorageError("Unable to read saved briefs.") from exc

    def _write_all(self, data: dict[str, dict[str, Any]]) -> None:
        try:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = self._path.with_suffix(".tmp")
            tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            tmp_path.replace(self._path)
        except OSError as exc:
            raise BriefStorageError("Unable to persist brief data.") from exc

    def save(self, brief: SavedBrief) -> SavedBrief:
        with self._lock:
            data = self._read_all()
            data[brief.id] = brief.model_dump(mode="json")
            self._write_all(data)
            return brief

    def get(self, brief_id: str) -> SavedBrief:
        with self._lock:
            data = self._read_all()
            record = data.get(brief_id)
            if record is None:
                raise NotFound("Brief not found.")
            return SavedBrief.model_validate(record)

    def update(self, brief_id: str, brief: SavedBrief) -> SavedBrief:
        with self._lock:
            data = self._read_all()
            if brief_id not in data:
                raise NotFound("Brief not found.")
            data[brief_id] = brief.model_dump(mode="json")
            self._write_all(data)
            return brief


class ProjectCreationClient(Protocol):
    """Integration interface for handing off an approved brief to FreelanceFlow's project API."""

    async def create_project_from_brief(self, payload: PreparedProjectPayload) -> dict[str, Any]: ...


class StubProjectCreationClient:
    """Stub integration client used when FreelanceFlow's HTTP project API is not yet wired."""

    async def create_project_from_brief(self, payload: PreparedProjectPayload) -> dict[str, Any]:
        return {
            "ready_for_project_api": True,
            "source_brief_id": payload.source_brief_id,
            "project_payload": payload.model_dump(mode="json"),
        }


def _derive_brief_title(payload: StructuredBrief) -> str:
    if payload.confirmed_requirements:
        candidate = payload.confirmed_requirements[0].strip()
        if candidate:
            return candidate[:150]
    if payload.deliverables:
        candidate = payload.deliverables[0].strip()
        if candidate:
            return candidate[:150]
    return "Project Brief"


def _build_project_description(brief: SavedBrief) -> str:
    parts = [f"Original Client Request:\n{brief.original_request}"]
    if brief.notes:
        parts.append(f"Freelancer Review Notes:\n{brief.notes}")
    if brief.unclear_requirements:
        unclear_lines = "\n".join(f"- {item}" for item in brief.unclear_requirements)
        parts.append(f"Unclear Requirements:\n{unclear_lines}")
    if brief.missing_decisions:
        missing_lines = "\n".join(f"- {item}" for item in brief.missing_decisions)
        parts.append(f"Missing Decisions:\n{missing_lines}")
    return "\n\n".join(parts)


def _format_freelanceflow_description(
    prepared: PreparedProjectPayload,
    override_description: str | None = None,
) -> str:
    """Format prepared brief details within FreelanceFlow's 8000-char description limit."""
    if override_description is not None:
        return override_description[:8000]

    parts = [f"Source Brief ID: {prepared.source_brief_id}", prepared.description]
    if prepared.requirements:
        req_lines = "\n".join(f"- {item}" for item in prepared.requirements)
        parts.append(f"Confirmed Requirements:\n{req_lines}")
    if prepared.deliverables:
        deliv_lines = "\n".join(f"- {item}" for item in prepared.deliverables)
        parts.append(f"Deliverables:\n{deliv_lines}")
    if prepared.client_questions:
        q_lines = "\n".join(f"- {item}" for item in prepared.client_questions)
        parts.append(f"Client Questions:\n{q_lines}")

    combined = "\n\n".join(parts)
    if len(combined) > 8000:
        return combined[:7997] + "..."
    return combined


def _parse_uuid(raw_value: str, *, field_name: str) -> UUID:
    try:
        return UUID(str(raw_value).strip())
    except (ValueError, TypeError) as exc:
        raise ValidationFailed(f"{field_name} must be a valid UUID.") from exc


class BriefService:
    """Coordinates BriefReady AI analysis, brief persistence, and project handoff."""

    def __init__(
        self,
        *,
        ai_service: AIService | None = None,
        store: BriefStore | None = None,
        project_client: ProjectCreationClient | None = None,
    ) -> None:
        self.ai_service = ai_service or AIService()
        self.store = store or FileBriefStore()
        self.project_client = project_client or StubProjectCreationClient()

    async def analyze_request(self, request_text: str) -> StructuredBrief:
        """Validate a raw client request and analyze it via the configured AI service."""
        if not isinstance(request_text, str) or not request_text.strip():
            raise ValidationFailed("Client request cannot be empty.")
        if len(request_text) > POLICY.max_request_chars:
            raise ValidationFailed(
                f"Client request exceeds maximum length of {POLICY.max_request_chars} characters."
            )
        return await self.ai_service.analyze_request(request_text)

    def save_brief(self, payload: BriefSaveRequest) -> SavedBrief:
        """Persist a newly generated or user-edited brief."""
        now = datetime.now(timezone.utc)
        brief_id = str(uuid4())
        title = (payload.title or "").strip() or _derive_brief_title(payload)
        saved = SavedBrief(
            id=brief_id,
            source_brief_id=brief_id,
            title=title,
            client_name=payload.client_name.strip() if payload.client_name else None,
            client_id=payload.client_id.strip() if payload.client_id else None,
            status=payload.status,
            notes=payload.notes.strip() if payload.notes else None,
            confirmed_requirements=payload.confirmed_requirements,
            unclear_requirements=payload.unclear_requirements,
            missing_decisions=payload.missing_decisions,
            original_request=payload.original_request,
            deliverables=payload.deliverables,
            client_questions=payload.client_questions,
            created_at=now,
            updated_at=now,
        )
        return self.store.save(saved)

    def get_brief(self, brief_id: str) -> SavedBrief:
        """Retrieve a saved brief by ID."""
        clean_id = (brief_id or "").strip()
        if not clean_id:
            raise ValidationFailed("Brief ID is required.")
        return self.store.get(clean_id)

    def update_brief(self, brief_id: str, payload: BriefUpdateRequest) -> SavedBrief:
        """Update an existing brief while preserving its original_request."""
        existing = self.get_brief(brief_id)
        if (
            payload.original_request is not None
            and payload.original_request != existing.original_request
        ):
            raise ValidationFailed("original_request must preserve the original client request.")

        updates = payload.model_dump(exclude_unset=True)
        updates.pop("original_request", None)
        if "title" in updates and updates["title"] is not None:
            stripped_title = updates["title"].strip()
            if not stripped_title:
                raise ValidationFailed("Brief title cannot be empty.")
            updates["title"] = stripped_title
        if "client_name" in updates and updates["client_name"] is not None:
            updates["client_name"] = updates["client_name"].strip() or None
        if "client_id" in updates and updates["client_id"] is not None:
            updates["client_id"] = updates["client_id"].strip() or None
        if "notes" in updates and updates["notes"] is not None:
            updates["notes"] = updates["notes"].strip() or None

        merged = existing.model_dump()
        merged.update(updates)
        merged["updated_at"] = datetime.now(timezone.utc)
        updated = SavedBrief.model_validate(merged)
        return self.store.update(existing.id, updated)

    def prepare_project_from_brief(
        self,
        brief_id: str,
        options: ProjectPreparationRequest | None = None,
    ) -> PreparedProjectPayload:
        """Convert an approved BriefReady brief into a FreelanceFlow project payload."""
        brief = self.get_brief(brief_id)
        if brief.status == "draft":
            raise ValidationFailed("Brief must be approved before preparing a project.")

        opts = options or ProjectPreparationRequest()
        project_name = (opts.project_name or "").strip() or brief.title
        client_ref = (opts.client or "").strip() or brief.client_name or brief.client_id

        tasks = [
            ProjectTaskDraft(
                title=deliverable[:500],
                description=f"Prepared from approved BriefReady brief {brief.source_brief_id}.",
                status="TODO",
                priority="MEDIUM",
            )
            for deliverable in brief.deliverables
        ]

        return PreparedProjectPayload(
            project_name=project_name,
            client=client_ref,
            description=_build_project_description(brief),
            requirements=list(brief.confirmed_requirements),
            deliverables=list(brief.deliverables),
            tasks=tasks,
            client_questions=list(brief.client_questions),
            source_brief_id=brief.source_brief_id,
            status=opts.status,
        )

    async def handoff_to_project_api(
        self,
        brief_id: str,
        options: ProjectPreparationRequest | None = None,
    ) -> dict[str, Any]:
        """Prepare an approved brief and forward it through the ProjectCreationClient interface."""
        prepared = self.prepare_project_from_brief(brief_id, options)
        return await self.project_client.create_project_from_brief(prepared)

    def _resolve_client_id(
        self,
        workspace: Workspace,
        brief: SavedBrief,
        opts: ProjectCreationRequest,
    ) -> UUID:
        """Resolve an owned FreelanceFlow client UUID from explicit ID, brief reference, or client name."""
        if opts.client_id is not None:
            workspace.get_client(opts.client_id)
            return opts.client_id

        client_name: str | None = None
        if opts.client:
            try:
                candidate_uuid = UUID(opts.client)
            except (ValueError, TypeError):
                client_name = opts.client
            else:
                workspace.get_client(candidate_uuid)
                return candidate_uuid
        elif opts.client_name:
            client_name = opts.client_name
        elif brief.client_id:
            candidate_uuid = _parse_uuid(brief.client_id, field_name="client_id")
            workspace.get_client(candidate_uuid)
            return candidate_uuid
        elif brief.client_name:
            client_name = brief.client_name

        if not client_name or not client_name.strip():
            raise ValidationFailed(
                "Missing required client information: provide client_id or client_name."
            )

        clean_name = client_name.strip()
        target_key = clean_name.casefold()
        offset = 0
        while True:
            batch = workspace.list_clients(limit=POLICY.max_page_size, offset=offset)
            for existing in batch:
                existing_name = str(existing.get("name") or "").strip()
                if existing_name.casefold() == target_key:
                    return _parse_uuid(str(existing.get("id", "")), field_name="client_id")
            if len(batch) < POLICY.max_page_size:
                break
            offset += POLICY.max_page_size

        created_client = workspace.create_client(ClientCreate(name=clean_name))
        return _parse_uuid(str(created_client.get("id", "")), field_name="client_id")

    def create_project_in_freelanceflow(
        self,
        brief_id: str,
        workspace: Workspace,
        options: ProjectCreationRequest | None = None,
    ) -> CreatedProjectFromBriefResponse:
        """Create a FreelanceFlow project and tasks from an approved BriefReady brief."""
        brief = self.get_brief(brief_id)
        if brief.status != "approved":
            raise ValidationFailed("Only an approved brief can be used to create a project.")

        opts = options or ProjectCreationRequest()
        prep_request = ProjectPreparationRequest(
            project_name=opts.project_name,
            client=opts.client or opts.client_name,
            status=opts.status,
        )
        prepared = self.prepare_project_from_brief(brief_id, prep_request)

        project_name = (prepared.project_name or "").strip()
        if not project_name:
            raise ValidationFailed("Missing required project name.")

        try:
            resolved_client_id = self._resolve_client_id(workspace, brief, opts)
        except DomainError:
            raise
        except ValidationError as exc:
            raise ValidationFailed("Invalid client data.") from exc
        except Exception as exc:
            raise ProjectIntegrationError(
                "Unable to resolve client in FreelanceFlow.",
                status_code=502,
            ) from exc

        try:
            project_payload = ProjectCreate(
                client_id=resolved_client_id,
                name=project_name[:150],
                description=_format_freelanceflow_description(prepared, opts.description),
                status=prepared.status,
                budget=opts.budget,
                hourly_rate=opts.hourly_rate,
                start_date=opts.start_date,
                deadline=opts.deadline,
                shared_with_client=opts.shared_with_client,
            )
        except ValidationError as exc:
            raise ValidationFailed("Invalid project data.") from exc

        try:
            created_project = workspace.create_project(project_payload)
            if not isinstance(created_project, dict) or not created_project.get("id"):
                raise ProjectIntegrationError(
                    "FreelanceFlow did not return a created project ID.",
                    status_code=502,
                )
            project_id = UUID(str(created_project["id"]))
        except (DomainError, ProjectIntegrationError):
            raise
        except Exception as exc:
            raise ProjectIntegrationError(
                "Failed to create project in FreelanceFlow.",
                status_code=502,
            ) from exc

        created_tasks: list[dict[str, Any]] = []
        try:
            for task_draft in prepared.tasks:
                task_payload = TaskCreate(
                    project_id=project_id,
                    title=task_draft.title.strip()[:500],
                    description=task_draft.description,
                    status=task_draft.status,
                    priority=task_draft.priority,
                    client_visible=False,
                )
                created_task = workspace.create_task(task_payload)
                if not isinstance(created_task, dict):
                    raise ProjectIntegrationError(
                        "FreelanceFlow returned an invalid task record.",
                        status_code=502,
                    )
                created_tasks.append(created_task)
        except Exception as exc:
            try:
                workspace.delete_project(project_id, confirm=True)
            except Exception:
                pass
            if isinstance(exc, DomainError):
                raise
            if isinstance(exc, ValidationError):
                raise ValidationFailed("Invalid task data generated from brief.") from exc
            raise ProjectIntegrationError(
                "Failed to create project tasks in FreelanceFlow; project creation was rolled back.",
                status_code=502,
            ) from exc

        try:
            updated_brief = self.update_brief(brief.id, BriefUpdateRequest(status="converted"))
        except Exception:
            try:
                workspace.delete_project(project_id, confirm=True)
            except Exception:
                pass
            raise

        return CreatedProjectFromBriefResponse(
            source_brief_id=updated_brief.source_brief_id,
            brief_status=updated_brief.status,
            project=created_project,
            tasks=created_tasks,
            tasks_created=len(created_tasks),
            prepared_payload=prepared,
        )
