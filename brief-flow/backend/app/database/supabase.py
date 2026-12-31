"""Database access adapter: caller injects an already authenticated USER-scoped Supabase client.
No API routing, key/session handling, HTTP setup, credential loading or third-party integration.
Do not supply a service-role client. Existing Supabase RLS is the final authorization boundary.
"""
from __future__ import annotations
from typing import Protocol,Any
from uuid import UUID
from app.models.user import Principal
from app.core.errors import NotFound,ValidationFailed
from app.core.security import require_owner

class Repository(Protocol):
    def list(self,table:str,user:Principal,*,limit:int,offset:int,filters:dict|None=None)->list[dict]:...
    def get(self,table:str,user:Principal,record_id:UUID)->dict:...
    def insert(self,table:str,user:Principal,payload:dict)->dict:...
    def update(self,table:str,user:Principal,record_id:UUID,payload:dict)->dict:...
    def delete(self,table:str,user:Principal,record_id:UUID)->None:...
    def import_brief(self,user:Principal,payload:dict)->str:...
    def list_shared(self,table:str,user:Principal)->list[dict]:...

# No free-form tables or columns; data access scoped to these domain entities only.
TABLES={"clients","projects","tasks","briefready_imports"}
TABLE_FIELDS={
    "clients":"id,user_id,name,company,email,phone,address,default_hourly_rate,notes,created_at,updated_at",
    "projects":"id,user_id,client_id,name,description,status,budget,hourly_rate,start_date,deadline,shared_with_client,created_at,updated_at",
    "tasks":"id,user_id,project_id,title,description,status,priority,due_date,client_visible,phase,created_at,updated_at",
    "briefready_imports":"user_id,project_id,reviewed_brief,unresolved,created_at,request_key",
}
def _table(table:str):
    if table not in TABLES:raise ValidationFailed("Unknown workspace table")
    return table

class SupabaseRepository:
    """Database adapter for an injected SDK client. The API owner authenticates/configures it."""
    def __init__(self,client:Any,*,inject_owner:bool=False):
        self.client=client
        self.inject_owner=inject_owner
    def list(self,table,user,*,limit,offset,filters=None):
        table=_table(table)
        query=self.client.table(table).select(TABLE_FIELDS[table]).eq("user_id",str(user.user_id))
        for k,v in (filters or {}).items():
            if k not in {"id","project_id"}:raise ValidationFailed("Invalid filter")
            query=query.eq(k,str(v))
        rows=query.order("created_at",desc=True).range(offset,offset+limit-1).execute().data
        return [require_owner(row,user) for row in (rows or [])]
    def get(self,table,user,record_id):
        rows=self.list(table,user,limit=1,offset=0,filters={"id":record_id})
        if not rows:raise NotFound("Record not found")
        return rows[0]
    def insert(self,table,user,payload):
        table=_table(table)
        if "user_id" in payload:raise ValidationFailed("Owner cannot be provided in payload")
        insert_payload={**payload,"user_id":str(user.user_id)} if self.inject_owner else payload
        rows=self.client.table(table).insert(insert_payload).execute().data
        if not rows or len(rows)!=1:raise ValidationFailed("Database did not confirm insertion")
        return require_owner(rows[0],user)
    def update(self,table,user,record_id,payload):
        table=_table(table)
        if "user_id" in payload:raise ValidationFailed("Owner cannot be changed")
        rows=self.client.table(table).update(payload).eq("id",str(record_id)).eq("user_id",str(user.user_id)).execute().data
        if not rows or len(rows)!=1:raise NotFound("Record not found")
        return require_owner(rows[0],user)
    def delete(self,table,user,record_id):
        table=_table(table)
        rows=self.client.table(table).delete().eq("id",str(record_id)).eq("user_id",str(user.user_id)).execute().data
        if not rows or len(rows)!=1:raise NotFound("Record not found")
    def import_brief(self,user,payload):
        result=self.client.rpc("import_briefready",payload).execute().data
        try:return str(UUID(str(result)))
        except (ValueError,TypeError):raise ValidationFailed("Database did not confirm project import")
    def list_shared(self,table,user):
        if user.role!="client" or table not in ("projects","tasks"):raise ValidationFailed("Invalid shared view")
        # Existing secured database functions return only explicitly shared records to the authenticated client.
        return self.client.rpc("client_"+table,{}).execute().data or []
