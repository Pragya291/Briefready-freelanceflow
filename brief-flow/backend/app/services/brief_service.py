"""BriefReady business logic, persistence abstraction, and project handoff."""
from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import tempfile
import threading
from typing import Any, Protocol
from uuid import uuid4

from app.core.config import POLICY
from app.core.errors import NotFound, ValidationFailed
from app.schemas.brief import (
    Brief,
    BriefSaveRequest,
    BriefUpdateRequest,
    PreparedProjectPayload,
    ProjectPreparationRequest,
    ProjectTaskDraft,
    SavedBrief,
    StructuredBrief,
)
from app.services.ai_service import AIService


def validate_brief(payload: dict) -> Brief:
    """Validate structured analysis from the AI or deterministic teammate."""
    return Brief.model_validate(payload)


def unresolved_decisions(brief: Brief) -> list[dict]:
    return [f.model_dump(mode="json") for f in brief.findings if f.status in ("unclear", "missing")]


def confirmed_deliverables(brief: Brief) -> list[dict]:
    return [d.model_dump(mode="json") for d in brief.deliverables]


class BriefStorageError(Exception):
    """Raised when saving, reading, or updating a brief fails."""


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
