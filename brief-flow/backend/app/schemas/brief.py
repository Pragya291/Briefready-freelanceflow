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
        ids = set()
        for f in self.findings:
            if f.id in ids: raise ValueError("Duplicate finding id")
            ids.add(f.id)
            if f.status != "missing" and not f.evidence:
                raise ValueError("Evidence required for explicit findings")
            if f.status == "missing" and f.evidence:
                raise ValueError("Missing decisions must not pretend evidence")
            if f.evidence:
                e = f.evidence
                if e.end <= e.start or self.original_request[e.start:e.end] != e.quote:
                    raise ValueError("Invalid source quotation")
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
