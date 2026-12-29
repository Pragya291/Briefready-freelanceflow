from datetime import datetime
from decimal import Decimal
from uuid import UUID
from pydantic import BaseModel

class ClientRecord(BaseModel):
    id: UUID
    user_id: UUID
    name: str
    company: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    default_hourly_rate: Decimal = Decimal("0")
    notes: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
