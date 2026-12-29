"""Stable client-schema imports for the API teammate."""
from .resources import ClientCreate, ClientPatch
from app.models.client import ClientRecord
__all__=["ClientCreate","ClientPatch","ClientRecord"]
