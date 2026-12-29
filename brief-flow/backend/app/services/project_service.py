"""Shared backend workspace facade for the API teammate."""
from app.services.workspace import Workspace
from app.core.container import build_backend, from_supabase
__all__=["Workspace","build_backend","from_supabase"]
