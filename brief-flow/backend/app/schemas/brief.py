"""Structured BriefReady contracts and exact evidence validation."""
from __future__ import annotations
from typing import Literal
from pydantic import BaseModel, Field, model_validator

Priority = Literal["critical", "important", "optional"]
Status = Literal["confirmed", "unclear", "missing", "excluded"]

class Evidence(BaseModel):
    quote: str
    start: int = Field(ge=0)
    end: int = Field(gt=0)

class Finding(BaseModel):
    id: str
    status: Status
    category: str
    title: str
    description: str
    priority: Priority = "important"
    evidence: Evidence | None = None
    question: str | None = None

class Deliverable(BaseModel):
    id: str
    title: str
    requirement_id: str
    complete: bool = False

class Question(BaseModel):
    id: str
    text: str
    priority: Priority
    finding_id: str

class Brief(BaseModel):
    title: str
    original_request: str
    findings: list[Finding]
    deliverables: list[Deliverable]
    questions: list[Question]
    method: Literal["rule-based", "ai-enhanced"]
    notice: str
    @model_validator(mode="after")
    def verify_evidence(self):
        if len(self.original_request) > POLICY.max_request_chars:
            raise ValueError("Original request exceeds maximum length")
        ids = set()
        deliverable_ids = set()
        question_ids = set()
        for f in self.findings:
            if f.id in ids: raise ValueError("Duplicate finding id")
            ids.add(f.id)
            if f.status != "missing" and not f.evidence:
                raise ValueError("Evidence required for explicit findings")
            if f.status == "missing" and f.evidence:
                raise ValueError("Missing decisions must not pretend evidence")
            if f.evidence:
                e = f.evidence
                if (
                    e.end <= e.start
                    or e.end > len(self.original_request)
                    or self.original_request[e.start:e.end] != e.quote
                ):
                    raise ValueError("Invalid source quotation")
        for d in self.deliverables:
            if d.id in deliverable_ids:
                raise ValueError("Duplicate deliverable id")
            deliverable_ids.add(d.id)
        for q in self.questions:
            if q.id in question_ids:
                raise ValueError("Duplicate question id")
            question_ids.add(q.id)
            if q.finding_id not in ids:
                raise ValueError("Question references unknown finding")
        confirmed = {f.id for f in self.findings if f.status == "confirmed"}
        if any(d.requirement_id not in confirmed for d in self.deliverables):
            raise ValueError("Deliverable is not confirmed")
        return self



class AnalysisInput(BaseModel):
    request: str = Field(min_length=3,max_length=12000)
    use_ai: bool = False
    @model_validator(mode="after")
    def valid_request(self):
        if len(self.request.strip())<3: raise ValueError("Paste a meaningful request")
        return self


# --- BriefReady API & Integration Schemas ---

from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID
from pydantic import ConfigDict, field_validator
from app.core.config import POLICY

BriefStatus = Literal["draft", "approved", "converted"]
ProjectStatus = Literal["ACTIVE", "COMPLETED", "ON_HOLD"]


def _validate_string_list(values: object, field_name: str) -> list[str]:
    """Ensure AI/user list fields contain only non-empty strings."""
    if not isinstance(values, list):
        raise ValueError(f"{field_name} must be a list of strings")
    cleaned: list[str] = []
    for item in values:
        if not isinstance(item, str):
            raise ValueError(f"All items in {field_name} must be strings")
        stripped = item.strip()
        if not stripped:
            raise ValueError(f"Items in {field_name} cannot be empty")
        cleaned.append(stripped)
    return cleaned


class BriefAnalyzeRequest(BaseModel):
    """Input payload for POST /api/brief/analyze."""

    model_config = ConfigDict(extra="forbid")

    request: str

    @field_validator("request")
    @classmethod
    def validate_request_text(cls, value: str) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Client request cannot be empty.")
        if len(value) > POLICY.max_request_chars:
            raise ValueError(
                f"Client request exceeds maximum length of {POLICY.max_request_chars} characters."
            )
        return value


class StructuredBrief(BaseModel):
    """Validated BriefReady structured brief returned by AI analysis and editing."""

    model_config = ConfigDict(extra="forbid")

    confirmed_requirements: list[str] = Field(default_factory=list)
    unclear_requirements: list[str] = Field(default_factory=list)
    missing_decisions: list[str] = Field(default_factory=list)
    original_request: str
    deliverables: list[str] = Field(default_factory=list)
    client_questions: list[str] = Field(default_factory=list)
    analysis_method: Literal["rule-based", "ai-enhanced"] = "ai-enhanced"
    notice: str = ""
    canonical_brief: Brief | None = None

    @field_validator("original_request")
    @classmethod
    def validate_original_request(cls, value: str) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("original_request must be a non-empty string.")
        return value

    @field_validator(
        "confirmed_requirements",
        "unclear_requirements",
        "missing_decisions",
        "deliverables",
        "client_questions",
        mode="before",
    )
    @classmethod
    def validate_lists(cls, value: object, info) -> list[str]:
        return _validate_string_list(value, info.field_name)


class BriefSaveRequest(StructuredBrief):
    """Input payload for POST /api/brief/save."""

    title: str | None = Field(default=None, max_length=150)
    client_name: str | None = Field(default=None, max_length=150)
    client_id: str | None = Field(default=None, max_length=100)
    status: BriefStatus = "draft"
    notes: str | None = Field(default=None, max_length=8000)


class BriefUpdateRequest(BaseModel):
    """Input payload for PUT /api/brief/{id}."""

    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, max_length=150)
    client_name: str | None = Field(default=None, max_length=150)
    client_id: str | None = Field(default=None, max_length=100)
    status: BriefStatus | None = None
    notes: str | None = Field(default=None, max_length=8000)
    confirmed_requirements: list[str] | None = None
    unclear_requirements: list[str] | None = None
    missing_decisions: list[str] | None = None
    original_request: str | None = None
    deliverables: list[str] | None = None
    client_questions: list[str] | None = None
    canonical_brief: Brief | None = None

    @field_validator(
        "confirmed_requirements",
        "unclear_requirements",
        "missing_decisions",
        "deliverables",
        "client_questions",
        mode="before",
    )
    @classmethod
    def validate_optional_lists(cls, value: object, info) -> list[str] | None:
        if value is None:
            return None
        return _validate_string_list(value, info.field_name)

    @field_validator("original_request")
    @classmethod
    def validate_optional_original_request(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("original_request cannot be empty.")
        return value

    @model_validator(mode="after")
    def require_at_least_one_field(self) -> "BriefUpdateRequest":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        return self


class SavedBrief(StructuredBrief):
    """Persisted BriefReady record returned by save, get, and update endpoints."""

    id: str
    source_brief_id: str
    owner_id: str | None = None
    title: str
    client_name: str | None = None
    client_id: str | None = None
    status: BriefStatus = "draft"
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


class ProjectTaskDraft(BaseModel):
    """Task payload prepared from an approved BriefReady deliverable."""

    title: str
    description: str | None = None
    status: Literal["TODO"] = "TODO"
    priority: Literal["LOW", "MEDIUM", "HIGH"] = "MEDIUM"


class ProjectPreparationRequest(BaseModel):
    """Optional overrides when preparing an approved brief for project creation."""

    model_config = ConfigDict(extra="forbid")

    project_name: str | None = Field(default=None, min_length=1, max_length=150)
    client: str | None = Field(default=None, max_length=150)
    status: ProjectStatus = "ON_HOLD"


class PreparedProjectPayload(BaseModel):
    """FreelanceFlow project-creation payload prepared from an approved brief."""

    project_name: str
    client: str | None = None
    description: str
    requirements: list[str]
    deliverables: list[str]
    tasks: list[ProjectTaskDraft]
    client_questions: list[str]
    source_brief_id: str
    status: ProjectStatus = "ON_HOLD"


class ProjectCreationRequest(BaseModel):
    """Optional overrides and FreelanceFlow parameters for creating a project from an approved brief."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    project_name: str | None = Field(default=None, min_length=1, max_length=150)
    client_id: UUID | None = None
    client_name: str | None = Field(default=None, min_length=1, max_length=150)
    client: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=8000)
    status: ProjectStatus = "ON_HOLD"
    budget: Decimal = Field(
        default=Decimal("0"),
        ge=0,
        le=Decimal("9999999999.99"),
        max_digits=12,
        decimal_places=2,
    )
    request_key: UUID | None = None
    selected_deliverable_ids: list[str] | None = Field(default=None, max_length=100)
    edited_scope: str | None = Field(default=None, max_length=60000)
    hourly_rate: Decimal | None = Field(
        default=None,
        ge=0,
        le=Decimal("9999999999.99"),
        max_digits=12,
        decimal_places=2,
    )
    start_date: date | None = None
    deadline: date | None = None
    shared_with_client: bool = False

    @model_validator(mode="after")
    def validate_dates(self) -> "ProjectCreationRequest":
        if self.start_date and self.deadline and self.deadline < self.start_date:
            raise ValueError("Deadline is before start date.")
        return self


class CreatedProjectFromBriefResponse(BaseModel):
    """Response returned after creating a FreelanceFlow project and tasks from an approved brief."""

    source_brief_id: str
    brief_status: BriefStatus
    project: dict[str, Any]
    tasks: list[dict[str, Any]]
    tasks_created: int
    prepared_payload: PreparedProjectPayload
