from datetime import date,datetime
from uuid import UUID
from pydantic import BaseModel
from typing import Literal

class TaskRecord(BaseModel):
    id: UUID
    user_id: UUID
    project_id: UUID
    title: str
    description: str | None = None
    status: Literal["TODO","IN_PROGRESS","COMPLETED"]
    priority: Literal["LOW","MEDIUM","HIGH"]
    due_date: date | None = None
    client_visible: bool = False
    phase: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
