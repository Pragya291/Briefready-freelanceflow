"""Core business services; no FastAPI handlers and no external AI dependency."""
from datetime import date
from uuid import UUID
import json
from app.models.user import Principal
from app.database.supabase import Repository
from app.core.config import POLICY
from app.core.security import freelancer,require_owner
from app.core.errors import NotFound,ValidationFailed
from app.schemas.resources import ClientCreate,ClientPatch,ProjectCreate,ProjectPatch,TaskCreate,TaskPatch,ImportBrief

class Workspace:
    def __init__(self,repo:Repository,user:Principal):
        self.repo=repo;self.user=user
    def _owned(self,table,record_id):
        return require_owner(self.repo.get(table,self.user,record_id),self.user)
    def _list(self,table,limit=50,offset=0,filters=None):
        if not 1<=limit<=POLICY.max_page_size or offset<0:raise ValidationFailed("Invalid pagination")
        return [require_owner(x,self.user) for x in self.repo.list(table,self.user,limit=limit,offset=offset,filters=filters)]
    def _delete(self,table,record_id,confirm):
        freelancer(self.user)
        if not confirm:raise ValidationFailed("Explicit deletion confirmation is required.")
        self._owned(table,record_id);self.repo.delete(table,self.user,record_id)
    # Clients are private to freelancers.
    def list_clients(self,limit=50,offset=0):
        freelancer(self.user);return self._list("clients",limit,offset)
    def get_client(self,client_id:UUID):
        freelancer(self.user);return self._owned("clients",client_id)
    def create_client(self,payload:ClientCreate):
        freelancer(self.user);return self.repo.insert("clients",self.user,payload.model_dump(mode="json",exclude_none=True))
    def update_client(self,client_id:UUID,payload:ClientPatch):
        freelancer(self.user);self._owned("clients",client_id)
        return self.repo.update("clients",self.user,client_id,payload.model_dump(mode="json",exclude_unset=True))
    def delete_client(self,client_id:UUID,*,confirm=False):
        self._delete("clients",client_id,confirm)
    # Projects; client sees only the RLS-scoped existing shared-project database function.
    def list_projects(self,limit=50,offset=0):
        if not 1<=limit<=POLICY.max_page_size or offset<0:raise ValidationFailed("Invalid pagination")
        if self.user.role=="client":return self.repo.list_shared("projects",self.user)[offset:offset+limit]
        return self._list("projects",limit,offset)
    def get_project(self,project_id:UUID):
        if self.user.role=="client":
            for item in self.repo.list_shared("projects",self.user):
                if str(item.get("id"))==str(project_id):return item
            raise NotFound("Project not shared with you.")
        return self._owned("projects",project_id)
    def create_project(self,payload:ProjectCreate):
        freelancer(self.user);self._owned("clients",payload.client_id)
        return self.repo.insert("projects",self.user,payload.model_dump(mode="json",exclude_none=True))
    def update_project(self,project_id:UUID,payload:ProjectPatch):
        freelancer(self.user);current=self._owned("projects",project_id)
        updates=payload.model_dump(mode="json",exclude_unset=True)
        start=updates.get("start_date",current.get("start_date"));end=updates.get("deadline",current.get("deadline"))
        if start and end and date.fromisoformat(str(end))<date.fromisoformat(str(start)):raise ValidationFailed("Deadline is before start date")
        return self.repo.update("projects",self.user,project_id,updates)
    def delete_project(self,project_id:UUID,*,confirm=False):
        self._delete("projects",project_id,confirm)
    # Tasks are created only in owned projects. No hidden client sharing.
    def list_tasks(self,project_id:UUID|None=None,limit=50,offset=0):
        if not 1<=limit<=POLICY.max_page_size or offset<0:raise ValidationFailed("Invalid pagination")
        if self.user.role=="client":
            rows=self.repo.list_shared("tasks",self.user)
            return [x for x in rows if not project_id or str(x.get("project_id"))==str(project_id)][offset:offset+limit]
        if project_id:self._owned("projects",project_id)
        return self._list("tasks",limit,offset,{"project_id":project_id} if project_id else None)
    def get_task(self,task_id:UUID):
        if self.user.role=="client":
            for item in self.repo.list_shared("tasks",self.user):
                if str(item.get("id"))==str(task_id):return item
            raise NotFound("Task not shared with you.")
        return self._owned("tasks",task_id)
    def create_task(self,payload:TaskCreate):
        freelancer(self.user);self._owned("projects",payload.project_id)
        return self.repo.insert("tasks",self.user,payload.model_dump(mode="json",exclude_none=True))
    def update_task(self,task_id:UUID,payload:TaskPatch):
        freelancer(self.user);self._owned("tasks",task_id)
        return self.repo.update("tasks",self.user,task_id,payload.model_dump(mode="json",exclude_unset=True))
    def delete_task(self,task_id:UUID,*,confirm=False):
        self._delete("tasks",task_id,confirm)
    # Import previously analyzed/edited data; no AI calls or application endpoint.
    def create_from_brief(self,payload:ImportBrief):
        freelancer(self.user);self._owned("clients",payload.client_id)
        tasks={d.id:d for d in payload.brief.deliverables}
        selected=[tasks[i].title.strip() for i in payload.selected_deliverable_ids]
        unresolved=[f.model_dump(mode="json") for f in payload.brief.findings if f.status in ("missing","unclear")]
        reviewed=payload.brief.model_dump(mode="json")
        reviewed.update({"edited_scope":payload.edited_scope,"edited_by_user":True})
        if len(json.dumps(reviewed,ensure_ascii=False).encode("utf8"))>POLICY.max_brief_bytes:
            raise ValidationFailed("Reviewed brief is too large.")
        import_data={"_key":str(payload.request_key),"_client":str(payload.client_id),"_name":payload.project_name,"_budget":str(payload.budget),"_deadline":str(payload.deadline) if payload.deadline else None,"_reviewed_brief":reviewed,"_tasks":selected,"_unresolved":unresolved}
        project_id=self.repo.import_brief(self.user,import_data)
        return {"project_id":project_id,"status":"ON_HOLD","selected_task_count":len(selected)}
    def private_briefs(self,project_id:UUID,limit=50,offset=0):
        freelancer(self.user);self._owned("projects",project_id)
        return self._list("briefready_imports",limit,offset,{"project_id":project_id})
