"""Pure business authorization. Identity must come from the API teammate's verified auth session."""
from app.models.user import Principal
from .errors import AccessDenied

def freelancer(user: Principal):
    if user.role!="freelancer":raise AccessDenied("Only a freelancer can modify workspace records.")

def require_owner(record:dict,user:Principal):
    if str(record.get("user_id",""))!=str(user.user_id):
        raise AccessDenied("Record belongs to another account.")
    return record
