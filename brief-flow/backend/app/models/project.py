from datetime import date,datetime
from decimal import Decimal
from uuid import UUID
from pydantic import BaseModel
from typing import Literal

class ProjectRecord(BaseModel):
    id: UUID
    user_id: UUID
    client_id: UUID
    name: str
    description: str | None = None
    status: Literal["ACTIVE","COMPLETED","ON_HOLD"]
    budget: Decimal
    hourly_rate: Decimal | None = None
    start_date: date | None = None
    deadline: date | None = None
    shared_with_client: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None
