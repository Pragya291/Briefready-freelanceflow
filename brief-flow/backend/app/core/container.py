"""Composition root for the backend team. No HTTP server is started here."""
from app.database.supabase import Repository,SupabaseRepository
from app.models.user import Principal
from app.services.workspace import Workspace

def build_backend(repository:Repository,principal:Principal)->Workspace:
    """Build a domain workspace from a verified identity and database adapter."""
    return Workspace(repository,principal)

def from_supabase(authenticated_client,principal:Principal)->Workspace:
    """Use an existing user-scoped DB connection supplied by the API teammate."""
    return build_backend(SupabaseRepository(authenticated_client),principal)
