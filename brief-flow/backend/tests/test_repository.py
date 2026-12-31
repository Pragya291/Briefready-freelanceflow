import unittest
from uuid import UUID
from types import SimpleNamespace
from app.database.supabase import SupabaseRepository
from app.models.user import Principal
from app.core.errors import AccessDenied,ValidationFailed,NotFound

OWNER=UUID("11111111-1111-4111-8111-111111111111")
OTHER=UUID("22222222-2222-4222-8222-222222222222")
RID=UUID("33333333-3333-4333-8333-333333333333")
class Client:
    def __init__(self,data):self.data=data;self.operations=[]
    def __getattr__(self,name):
        def operation(*args,**kwargs):
            self.operations.append((name,args,kwargs))
            return SimpleNamespace(data=self.data) if name=="execute" else self
        return operation

class RepoTests(unittest.TestCase):
    def setUp(self):self.user=Principal(user_id=OWNER,role="freelancer")
    def test_list_owner_bound(self):
        c=Client([{"id":str(RID),"user_id":str(OWNER)}]);repo=SupabaseRepository(c)
        repo.list("projects",self.user,limit=10,offset=20)
        self.assertIn(("eq",("user_id",str(OWNER)),{}),c.operations);self.assertIn(("range",(20,29),{}),c.operations)
    def test_cross_owner_result_rejected(self):
        c=Client([{"id":str(RID),"user_id":str(OTHER)}])
        with self.assertRaises(AccessDenied):SupabaseRepository(c).list("projects",self.user,limit=1,offset=0)
    def test_unknown_table_rejected(self):
        c=Client([])
        with self.assertRaises(ValidationFailed):SupabaseRepository(c).list("secrets",self.user,limit=1,offset=0)
        self.assertEqual(c.operations,[])
    def test_untrusted_owner_payload_rejected(self):
        c=Client([])
        with self.assertRaises(ValidationFailed):SupabaseRepository(c).insert("clients",self.user,{"user_id":str(OTHER)})
    def test_update_missing(self):
        with self.assertRaises(NotFound):SupabaseRepository(Client([])).update("projects",self.user,RID,{"name":"New"})
    def test_import_db_confirmed(self):
        c=Client(str(RID))
        self.assertEqual(SupabaseRepository(c).import_brief(self.user,{"_key":str(RID)}),str(RID))
        self.assertIn(("rpc",("import_briefready",{"_key":str(RID),"_user_id":str(OWNER)}),{}),c.operations)
    def test_import_untrusted_user_id_rejected(self):
        c=Client(str(RID))
        with self.assertRaises(ValidationFailed):
            SupabaseRepository(c).import_brief(self.user,{"_key":str(RID),"_user_id":str(OTHER)})
    def test_list_shared_passes_verified_user_id(self):
        client_user=Principal(user_id=OWNER,role="client")
        c=Client([{"id":str(RID)}])
        rows=SupabaseRepository(c).list_shared("projects",client_user)
        self.assertEqual(len(rows),1)
        self.assertIn(("rpc",("client_projects",{"_user_id":str(OWNER)}),{}),c.operations)
