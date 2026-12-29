"""Principal supplied by the authentication/API teammate after authenticating the user."""
from pydantic import BaseModel,ConfigDict
from typing import Literal
from uuid import UUID

class Principal(BaseModel):
    model_config=ConfigDict(frozen=True,extra="forbid")
    user_id:UUID
    role:Literal["freelancer","client"]
