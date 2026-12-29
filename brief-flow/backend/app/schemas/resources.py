from pydantic import BaseModel,ConfigDict,Field,model_validator
from typing import Literal,Annotated
from uuid import UUID
from datetime import date
from decimal import Decimal
from app.schemas.brief import Brief

Name=Annotated[str,Field(min_length=1,max_length=150)]
Text=Annotated[str,Field(max_length=8000)]
Budget=Annotated[Decimal,Field(ge=0,le=9999999999.99,max_digits=12,decimal_places=2)]
ProjectStatus=Literal["ACTIVE","COMPLETED","ON_HOLD"]
TaskStatus=Literal["TODO","IN_PROGRESS","COMPLETED"]
TaskPriority=Literal["LOW","MEDIUM","HIGH"]

class Strict(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)

class ClientCreate(Strict):
    name:Name
    company:Annotated[str,Field(max_length=150)]|None=None
    email:Annotated[str,Field(max_length=254)]|None=None
    phone:Annotated[str,Field(max_length=60)]|None=None
    address:Text|None=None
    default_hourly_rate:Budget=Decimal("0")
    notes:Text|None=None
class ClientPatch(Strict):
    name:Name|None=None
    company:Annotated[str,Field(max_length=150)]|None=None
    email:Annotated[str,Field(max_length=254)]|None=None
    phone:Annotated[str,Field(max_length=60)]|None=None
    address:Text|None=None
    default_hourly_rate:Budget|None=None
    notes:Text|None=None
    @model_validator(mode="after")
    def patch_valid(self):
        if not self.model_fields_set:raise ValueError("Provide at least one field")
        if any(k in self.model_fields_set and getattr(self,k) is None for k in ("name","default_hourly_rate")):raise ValueError("Required fields cannot be null")
        return self
class ProjectCreate(Strict):
    client_id:UUID
    name:Name
    description:Text|None=None
    status:ProjectStatus="ON_HOLD"
    budget:Budget
    hourly_rate:Budget|None=None
    start_date:date|None=None
    deadline:date|None=None
    shared_with_client:bool=False
    @model_validator(mode="after")
    def dates(self):
        if self.start_date and self.deadline and self.deadline<self.start_date:raise ValueError("Deadline is before start date")
        return self
class ProjectPatch(Strict):
    name:Name|None=None
    description:Text|None=None
    status:ProjectStatus|None=None
    budget:Budget|None=None
    hourly_rate:Budget|None=None
    start_date:date|None=None
    deadline:date|None=None
    shared_with_client:bool|None=None
    @model_validator(mode="after")
    def patch_valid(self):
        if not self.model_fields_set:raise ValueError("Provide at least one field")
        if any(k in self.model_fields_set and getattr(self,k) is None for k in ("name","budget","status","shared_with_client")):raise ValueError("Required fields cannot be null")
        if self.start_date and self.deadline and self.deadline<self.start_date:raise ValueError("Deadline is before start date")
        return self
class TaskCreate(Strict):
    project_id:UUID
    title:Annotated[str,Field(min_length=1,max_length=500)]
    description:Text|None=None
    status:TaskStatus="TODO"
    priority:TaskPriority="MEDIUM"
    due_date:date|None=None
    client_visible:bool=False
class TaskPatch(Strict):
    title:Annotated[str,Field(min_length=1,max_length=500)]|None=None
    description:Text|None=None
    status:TaskStatus|None=None
    priority:TaskPriority|None=None
    due_date:date|None=None
    client_visible:bool|None=None
    @model_validator(mode="after")
    def patch_valid(self):
        if not self.model_fields_set:raise ValueError("Provide at least one field")
        if any(k in self.model_fields_set and getattr(self,k) is None for k in ("title","status","priority","client_visible")):raise ValueError("Required fields cannot be null")
        return self

class ImportBrief(Strict):
    request_key:UUID
    client_id:UUID
    project_name:Name
    budget:Budget
    deadline:date|None=None
    reviewed:Literal[True]
    brief:Brief
    edited_scope:Annotated[str,Field(max_length=60000)]
    selected_deliverable_ids:list[str]=Field(max_length=100)
    @model_validator(mode="after")
    def verified_tasks(self):
        if len(set(self.selected_deliverable_ids))!=len(self.selected_deliverable_ids):raise ValueError("Duplicate selected deliverables")
        known={d.id:d for d in self.brief.deliverables}
        if len(known)!=len(self.brief.deliverables):raise ValueError("Duplicate deliverable IDs")
        if any(i not in known for i in self.selected_deliverable_ids):raise ValueError("Selected deliverables must come from confirmed findings")
        if any(not 1<=len(known[i].title.strip())<=500 for i in self.selected_deliverable_ids):raise ValueError("Invalid task title")
        return self
