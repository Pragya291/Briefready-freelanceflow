# BriefReady Module Documentation

BriefReady converts a vague client request into a structured, editable project brief and prepares approved briefs for FreelanceFlow project creation.

## Architecture & Team Boundary

- `app/api/routes/brief.py`: FastAPI endpoints under `/api/brief`
- `app/schemas/brief.py`: Pydantic request/response and strict AI validation schemas
- `app/services/ai_service.py`: Provider-independent AI service (`openai` / OpenAI-compatible and `gemini`)
- `app/services/brief_service.py`: Brief business logic, storage abstraction, and Brief -> Project handoff preparation
- `app/main.py`: FastAPI app entrypoint with CORS configured for the frontend

FreelanceFlow's project/task/client/auth routes and Supabase layer (`database/supabase.py`) are intentionally left untouched.

---

## Environment Variables

Configure these in `backend/.env` (see `backend/.env.example`):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `AI_PROVIDER` | No | Auto (`gemini` if `AI_MODEL` starts with `gemini`, else `openai`) | AI provider adapter (`openai`, `openai_compatible`, `gemini`) |
| `AI_API_KEY` | Yes (for `/analyze`) | `""` | Provider API key (never hardcoded or logged) |
| `AI_MODEL` | No | `gpt-4o-mini` | Model identifier |
| `AI_BASE_URL` | No | Provider default | Optional base URL override for OpenAI-compatible endpoints |
| `AI_TIMEOUT_SECONDS` | No | `30` | HTTP request timeout in seconds |
| `CORS_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed frontend origins |
| `BRIEFREADY_STORAGE_PATH` | No | `<system temp>/briefready_briefs.json` | Optional path for persisted briefs JSON file |

---

## AI Output Schema

Every AI analysis response is strictly validated with Pydantic (`StructuredBrief`) before reaching the frontend:

```json
{
  "confirmed_requirements": ["string"],
  "unclear_requirements": ["string"],
  "missing_decisions": ["string"],
  "original_request": "exact original request string",
  "deliverables": ["string"],
  "client_questions": ["string"]
}
```

Rules enforced:
- No invented requirements or assumed details
- Missing details are placed in `missing_decisions` or `unclear_requirements`
- `original_request` is always preserved verbatim
- Malformed JSON, extra/missing keys, or non-string list entries are rejected with HTTP `502`

---

## API Endpoints

### `POST /api/brief/analyze`

Analyze a raw client request using the configured AI provider.

**Request:**
```json
{
  "request": "I need a website for my business but I don't know exactly what pages I need."
}
```

**Response (`200 OK`):**
```json
{
  "confirmed_requirements": ["Business website"],
  "unclear_requirements": ["Required pages are not specified"],
  "missing_decisions": ["Target launch date", "Approved budget"],
  "original_request": "I need a website for my business but I don't know exactly what pages I need.",
  "deliverables": ["Business website"],
  "client_questions": [
    "Which pages do you need (e.g., Home, About, Services, Contact)?",
    "What is your target budget and launch date?"
  ]
}
```

### `POST /api/brief/save`

Save a generated or user-edited brief.

**Request:** `StructuredBrief` fields plus optional `title`, `client_name`, `client_id`, `status` (`"draft" | "approved" | "converted"`, default `"approved"`), and `notes`.

**Response (`201 Created`):** Saved brief with `id`, `source_brief_id`, `created_at`, and `updated_at`.

### `GET /api/brief/{id}`

Retrieve a saved brief by ID (`200 OK`, or `404 Not Found`).

### `PUT /api/brief/{id}`

Update an existing brief (partial or full editable fields). `original_request` cannot be altered (`400 Bad Request` if modified).

### `POST /api/brief/{id}/prepare-project`

Convert an approved brief (`status != "draft"`) into a FreelanceFlow project-creation payload containing:

- `project_name`
- `client`
- `description`
- `requirements`
- `deliverables`
- `tasks`
- `client_questions`
- `source_brief_id`
- `status`

Optional body:
```json
{
  "project_name": "Custom Project Name",
  "client": "Client Name or ID",
  "status": "ON_HOLD"
}
```

---

## Running & Testing

From `brief-flow/backend`:

```powershell
# Run all backend tests (no real AI API key needed)
.\venv\Scripts\python.exe -m unittest discover -s tests -v

# Start the BriefReady FastAPI server
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
