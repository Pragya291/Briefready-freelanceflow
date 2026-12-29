from datetime import datetime
from uuid import UUID
from pydantic import BaseModel
from typing import Any

class PrivateBriefRecord(BaseModel):
    user_id: UUID
    request_key: UUID
    project_id: UUID
    reviewed_brief: dict[str,Any]
    unresolved: list[dict[str,Any]]
    created_at: datetime | None = None
