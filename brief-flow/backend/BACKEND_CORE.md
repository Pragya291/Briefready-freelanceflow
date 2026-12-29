# BriefFlow backend core — Team Trillect

This branch adds the backend business logic and database foundation to the original team scaffold. API routes, app/main.py, frontend and services/ai_service.py are intentionally unchanged.

## Included

- Domain records in app/models, input/output validation in app/schemas.
- Service facade and workspace CRUD, date/budget validation, owner/role enforcement.
- Reviewed brief import contract; exact evidence, selected confirmed deliverables and unresolved decisions preserved.
- Deterministic analyzer as an optional local fallback; no LLM, network call or API key.
- Supabase database adapter takes an existing authenticated user-scoped SDK client. It does not initialize or authenticate one.
- Fresh Supabase schema in ../database/schema.sql and separate private reviewed-brief import migration.
- Pure Python and isolated PostgreSQL-compatible SQL fixture tests.

## Database setup

**Choose one route.**
- Fresh staging Supabase database: apply ../database/schema.sql once, then migrations/0008_briefready_import.sql once. The base schema refuses to overwrite an existing workspace.
- Existing compatible FreelanceFlow staging database: do not run the fresh schema. Inspect its tables, role functions and RLS; apply only the incremental migration if not already installed.

No production DB has been migrated. Do not run new schema over existing data. New sign-ups default to freelancer. A trusted administrator provisions an actual client role and explicit client_links membership after verifying authorization. No direct user-editable role or automatic email match. A project is on hold/private by default; tasks must be explicitly made visible. Client shared RPCs expose a narrow curated projection, not private budgets/notes.

## Run backend tests

From brief-flow/backend:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
```

Optional database fixture (disposable in-memory PostgreSQL; no network or real Supabase credentials) from backend/tests/sql:

```powershell
npm ci
npm test
```

Actual verification: 68 Python tests passed and 32 SQL fixture checks passed. SQL tests execute both the new database schema and migration, including a forced mid-transaction failure (rollback), row isolation, restricted client projections and idempotency. Live authenticated integration is still pending.

## Handoff to API and AI teammates

The API teammate owns app/main.py and app/api/*. It authenticates the Supabase session and fetches my_role using the verified user token, then invokes the backend core:

```python
from app.core.container import from_supabase
from app.models.user import Principal
from app.schemas.client import ClientCreate

principal = Principal(user_id=verified_user_id, role=verified_role)
workspace = from_supabase(authenticated_user_scoped_db_client, principal)
client = workspace.create_client(ClientCreate(name="Example"))
```

Core exposes client, project and task create/read/update/delete. All deletes require explicit confirmation; client/project deletions cascade. Projects require an owned client and explicitly reviewed numeric budget. Role never comes from frontend JSON. No service-role SDK client is permitted. The API teammate should map AccessDenied, NotFound, ValidationFailed, Conflict and validation errors to appropriate HTTP responses without leaking tokens/details.

AI teammate owns services/ai_service.py and external API setup. It returns data conforming to app.schemas.brief.Brief; validation rejects inconsistent evidence, missing quotations for explicit claims and deliverables linked to unresolved findings. It may optionally invoke the deterministic fallback without external services. Human edit review is required before Workspace.create_from_brief(ImportBrief(...)) and the selected IDs must reference confirmed findings. The Supabase import SQL creates a private on-hold project, selected tasks, and reviewed brief in a transaction. Same key plus same payload is idempotent, different payload with the same key rejected.

Hackathon disclosure: this branch adds new BriefFlow backend code from the Round 2 build window with ChatGPT coding assistance, scoped to backend. Existing FreelanceFlow domain conventions informed the schema; do not claim older source or teammate work as newly implemented.
