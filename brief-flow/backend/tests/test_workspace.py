"""Pure backend business-service tests. No web server, API provider, AI model or live DB."""
import unittest
from uuid import UUID,uuid4
from app.core.container import build_backend
from app.models.user import Principal
from app.core.errors import AccessDenied,NotFound,ValidationFailed
from app.schemas.resources import ClientCreate,ClientPatch,ProjectCreate,ProjectPatch,TaskCreate,TaskPatch,ImportBrief
from app.services.analyzer import analyze

A=UUID("11111111-1111-4111-8111-111111111111")
B=UUID("22222222-2222-4222-8222-222222222222")
C=UUID("33333333-3333-4333-8333-333333333333")
P=UUID("44444444-4444-4444-8444-444444444444")
T=UUID("55555555-5555-4555-8555-555555555555")
FOREIGN=UUID("66666666-6666-4666-8666-666666666666")

class MemoryRepo:
    """Synthetic test double only; does not represent production persistence."""
    def __init__(self):
        self.tables={
            "clients":{str(C):{"id":str(C),"user_id":str(A),"name":"Client"},str(FOREIGN):{"id":str(FOREIGN),"user_id":str(B),"name":"Other"}},
            "projects":{str(P):{"id":str(P),"user_id":str(A),"name":"Proj","client_id":str(C),"start_date":"2027-01-05","deadline":"2027-01-20"}},
            "tasks":{str(T):{"id":str(T),"user_id":str(A),"project_id":str(P),"title":"Task"}},
            "briefready_imports":{},
        }
        self.writes=[]
        self.shared={"projects":[{"id":str(P),"name":"Shared"}],"tasks":[{"id":str(T),"project_id":str(P),"title":"Shared task"}]}
    def list(self,table,user,limit,offset,filters=None):
        rows=[x for x in self.tables[table].values() if x["user_id"]==str(user.user_id)]
        if filters:
            rows=[r for r in rows if all(str(r.get(k))==str(v) for k,v in filters.items())]
        return rows[offset:offset+limit]
    def get(self,table,user,record_id):
        # Deliberately return any row, allowing domain owner check to be tested independently.
        row=self.tables[table].get(str(record_id))
        if not row:raise NotFound("Missing")
        return row
    def insert(self,table,user,payload):
        rid=str(uuid4());row={"id":rid,"user_id":str(user.user_id),**payload};self.tables[table][rid]=row
        self.writes.append(("insert",table,payload));return row
    def update(self,table,user,record_id,payload):
        self.tables[table][str(record_id)].update(payload)
        self.writes.append(("update",table,payload));return self.tables[table][str(record_id)]
    def delete(self,table,user,record_id):
        self.writes.append(("delete",table,str(record_id)));del self.tables[table][str(record_id)]
    def import_brief(self,user,payload):
        self.writes.append(("import","brief",payload));return str(P)
    def list_shared(self,table,user):return self.shared[table]

class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.repo=MemoryRepo();self.w=build_backend(self.repo,Principal(user_id=A,role="freelancer"));self.client=build_backend(self.repo,Principal(user_id=B,role="client"));self.other=build_backend(self.repo,Principal(user_id=B,role="freelancer"))
    def test_clients_owner_only(self):self.assertEqual([r["id"] for r in self.w.list_clients()],[str(C)])
    def test_client_role_private_clients_denied(self):
        with self.assertRaises(AccessDenied):self.client.list_clients()
    def test_foreign_client_read_denied(self):
        with self.assertRaises(AccessDenied):self.w.get_client(FOREIGN)
    def test_create_client(self):self.assertEqual(self.w.create_client(ClientCreate(name="New"))["name"],"New")
    def test_edit_client(self):self.assertEqual(self.w.update_client(C,ClientPatch(name="Edited"))["name"],"Edited")
    def test_client_delete_confirmation(self):
        with self.assertRaises(ValidationFailed):self.w.delete_client(C)
        self.assertFalse(self.repo.writes)
    def test_foreign_delete_denied_even_confirmed(self):
        with self.assertRaises(AccessDenied):self.w.delete_client(FOREIGN,confirm=True)
        self.assertFalse(self.repo.writes)
    def test_client_delete_confirmed(self):self.w.delete_client(C,confirm=True);self.assertNotIn(str(C),self.repo.tables["clients"])
    def test_create_project_private(self):
        p=self.w.create_project(ProjectCreate(client_id=C,name="New",budget=100))
        self.assertEqual(p["status"],"ON_HOLD");self.assertFalse(p["shared_with_client"])
    def test_cross_owner_project_rejected(self):
        with self.assertRaises(AccessDenied):self.w.create_project(ProjectCreate(client_id=FOREIGN,name="New",budget=100))
        self.assertFalse(self.repo.writes)
    def test_project_budget_required(self):
        with self.assertRaises(ValueError):ProjectCreate(client_id=C,name="New")
    def test_project_patch_merged_date_guard(self):
        with self.assertRaises(ValidationFailed):self.w.update_project(P,ProjectPatch(deadline="2027-01-01"))
    def test_project_patch_valid(self):self.assertEqual(self.w.update_project(P,ProjectPatch(deadline="2027-02-01"))["deadline"],"2027-02-01")
    def test_client_read_only_projects(self):
        self.assertEqual(self.client.get_project(P)["name"],"Shared")
        with self.assertRaises(AccessDenied):self.client.create_project(ProjectCreate(client_id=C,name="New",budget=0))
    def test_client_shared_project_not_found(self):
        with self.assertRaises(NotFound):self.client.get_project(FOREIGN)
    def test_task_created_private(self):
        t=self.w.create_task(TaskCreate(project_id=P,title="New task"));self.assertFalse(t["client_visible"]);self.assertEqual(t["status"],"TODO")
    def test_task_foreign_project(self):
        with self.assertRaises(AccessDenied):self.other.create_task(TaskCreate(project_id=P,title="Forbidden"))
    def test_task_status_valid(self):self.assertEqual(self.w.update_task(T,TaskPatch(status="COMPLETED"))["status"],"COMPLETED")
    def test_task_status_invalid(self):
        with self.assertRaises(ValueError):TaskPatch(status="unknown")
    def test_client_shared_tasks(self):self.assertEqual(self.client.list_tasks(P)[0]["id"],str(T))
    def test_client_task_mutation_denied(self):
        with self.assertRaises(AccessDenied):self.client.update_task(T,TaskPatch(status="COMPLETED"))
    def test_private_brief_client_denied(self):
        with self.assertRaises(AccessDenied):self.client.private_briefs(P)
    def test_pagination_invalid(self):
        with self.assertRaises(ValidationFailed):self.w.list_clients(101)
    def test_ownership_change_not_accepted(self):
        with self.assertRaises(ValueError):ClientPatch(name="Changed",user_id=str(B))
    def payload(self,**change):
        b=analyze("Build a website with online booking ASAP. No payments.")
        x={"request_key":uuid4(),"client_id":C,"project_name":"Reviewed","budget":500,"reviewed":True,"brief":b,"edited_scope":"Approved website","selected_deliverable_ids":[b.deliverables[0].id]}
        x.update(change);return ImportBrief.model_validate(x)
    def test_import_confirmed_only(self):
        result=self.w.create_from_brief(self.payload());data=self.repo.writes[-1][2]
        self.assertEqual(result["selected_task_count"],1);self.assertEqual(data["_tasks"],["Website"])
        self.assertTrue(data["_unresolved"]);self.assertEqual(data["_reviewed_brief"]["edited_scope"],"Approved website")
    def test_import_manual_review_required(self):
        with self.assertRaises(ValueError):self.payload(reviewed=False)
    def test_import_unknown_task_rejected(self):
        with self.assertRaises(ValueError):self.payload(selected_deliverable_ids=["invented"])
    def test_import_no_duplicate_ids(self):
        with self.assertRaises(ValueError):self.payload(selected_deliverable_ids=["d1","d1"])
    def test_import_cross_account(self):
        with self.assertRaises(AccessDenied):self.w.create_from_brief(self.payload(client_id=FOREIGN))
    def test_import_client_role_denied(self):
        with self.assertRaises(AccessDenied):self.client.create_from_brief(self.payload())
    def test_bad_evidence(self):
        data=self.payload().model_dump(mode="json");data["brief"]["findings"][0]["evidence"]["quote"]="invented quote"
        with self.assertRaises(ValueError):ImportBrief.model_validate(data)
