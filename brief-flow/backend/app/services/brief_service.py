"""Pure BriefReady data validation and mapping. No AI calls."""
from app.schemas.brief import Brief

def validate_brief(payload:dict)->Brief:
    """Validate structured analysis from the AI or deterministic teammate."""
    return Brief.model_validate(payload)

def unresolved_decisions(brief:Brief)->list[dict]:
    return [f.model_dump(mode="json") for f in brief.findings if f.status in ("unclear","missing")]

def confirmed_deliverables(brief:Brief)->list[dict]:
    return [d.model_dump(mode="json") for d in brief.deliverables]
