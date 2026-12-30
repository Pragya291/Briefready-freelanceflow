import type { Brief, BriefLifecycleStage } from '../utils/demoData'
import { api } from './api'

/**
 * Exact TypeScript mirrors of BriefReady FastAPI schemas in
 * backend/app/schemas/brief.py.
 */
export type BackendBriefStatus = 'draft' | 'approved' | 'converted'
export type BackendProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ON_HOLD'

export type BriefAnalyzeRequest = {
  request: string
}

export type StructuredBrief = {
  confirmed_requirements: string[]
  unclear_requirements: string[]
  missing_decisions: string[]
  original_request: string
  deliverables: string[]
  client_questions: string[]
  analysis_method?: 'rule-based' | 'ai-enhanced'
  notice?: string
  canonical_brief?: CanonicalBrief | null
}

export type CanonicalEvidence = { quote: string; start: number; end: number }
export type CanonicalFinding = {
  id: string
  status: 'confirmed' | 'unclear' | 'missing' | 'excluded'
  category: string
  title: string
  description: string
  priority?: 'critical' | 'important' | 'optional'
  evidence?: CanonicalEvidence | null
  question?: string | null
}
export type CanonicalDeliverable = {
  id: string
  title: string
  requirement_id: string
  complete?: boolean
}
export type CanonicalQuestion = {
  id: string
  text: string
  priority: 'critical' | 'important' | 'optional'
  finding_id: string
}
export type CanonicalBrief = {
  title: string
  original_request: string
  findings: CanonicalFinding[]
  deliverables: CanonicalDeliverable[]
  questions: CanonicalQuestion[]
  method: 'rule-based' | 'ai-enhanced'
  notice: string
}

export type BriefSaveRequest = StructuredBrief & {
  title?: string | null
  client_name?: string | null
  client_id?: string | null
  status?: BackendBriefStatus
  notes?: string | null
}

export type BriefUpdateRequest = {
  title?: string | null
  client_name?: string | null
  client_id?: string | null
  status?: BackendBriefStatus | null
  notes?: string | null
  confirmed_requirements?: string[] | null
  unclear_requirements?: string[] | null
  missing_decisions?: string[] | null
  original_request?: string | null
  deliverables?: string[] | null
  client_questions?: string[] | null
  canonical_brief?: CanonicalBrief | null
}

export type SavedBrief = StructuredBrief & {
  id: string
  source_brief_id: string
  title: string
  client_name: string | null
  client_id: string | null
  status: BackendBriefStatus
  notes: string | null
  created_at: string
  updated_at: string
}

export type ProjectTaskDraft = {
  title: string
  description?: string | null
  status: 'TODO'
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
}

export type ProjectPreparationRequest = {
  project_name?: string | null
  client?: string | null
  status?: BackendProjectStatus
}

export type PreparedProjectPayload = {
  project_name: string
  client: string | null
  description: string
  requirements: string[]
  deliverables: string[]
  tasks: ProjectTaskDraft[]
  client_questions: string[]
  source_brief_id: string
  status: BackendProjectStatus
}

export type ProjectCreationRequest = {
  project_name?: string | null
  client_id?: string | null
  client_name?: string | null
  client?: string | null
  description?: string | null
  status?: BackendProjectStatus
  budget?: number | string
  hourly_rate?: number | string | null
  start_date?: string | null
  deadline?: string | null
  shared_with_client?: boolean
  request_key?: string
  selected_deliverable_ids?: string[]
  edited_scope?: string
}

export type BackendProjectRecord = {
  id: string
  user_id?: string
  client_id?: string
  name: string
  description?: string | null
  status?: BackendProjectStatus | string
  budget?: number | string
  hourly_rate?: number | string | null
  start_date?: string | null
  deadline?: string | null
  shared_with_client?: boolean
  created_at?: string
  updated_at?: string
}

export type BackendTaskRecord = {
  id: string
  user_id?: string
  project_id?: string
  title: string
  description?: string | null
  status?: 'TODO' | 'IN_PROGRESS' | 'COMPLETED' | string
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | string
  due_date?: string | null
  client_visible?: boolean
  phase?: string | null
  created_at?: string
  updated_at?: string
}

export type CreatedProjectFromBriefResponse = {
  source_brief_id: string
  brief_status: BackendBriefStatus
  project: BackendProjectRecord
  tasks: BackendTaskRecord[]
  tasks_created: number
  prepared_payload: PreparedProjectPayload
}

const BRIEF_IDS_STORAGE_KEY = 'briefflow-backend-brief-ids-v1'

/**
 * Normalize string arrays before sending to FastAPI because backend Pydantic
 * validation rejects empty or whitespace-only entries.
 */
function sanitizeStringList(items?: string[]): string[] {
  if (!Array.isArray(items)) return []
  return items.map((item) => item.trim()).filter(Boolean)
}

/** POST /api/brief/analyze — sends { request } matching BriefAnalyzeRequest. */
export async function analyzeBrief(requestText: string): Promise<StructuredBrief> {
  const payload: BriefAnalyzeRequest = { request: requestText }
  const { data } = await api.post<StructuredBrief>('/api/brief/analyze', payload)
  return data
}

/** POST /api/brief/save — persists a brief and returns the backend SavedBrief record. */
export async function saveBrief(payload: BriefSaveRequest): Promise<SavedBrief> {
  const body: BriefSaveRequest = {
    original_request: payload.original_request,
    confirmed_requirements: sanitizeStringList(payload.confirmed_requirements),
    unclear_requirements: sanitizeStringList(payload.unclear_requirements),
    missing_decisions: sanitizeStringList(payload.missing_decisions),
    deliverables: sanitizeStringList(payload.deliverables),
    client_questions: sanitizeStringList(payload.client_questions),
    status: payload.status ?? 'draft',
    canonical_brief: payload.canonical_brief,
  }
  const cleanTitle = payload.title?.trim()
  if (cleanTitle) body.title = cleanTitle.slice(0, 150)
  const cleanClientName = payload.client_name?.trim()
  if (cleanClientName) body.client_name = cleanClientName.slice(0, 150)
  const cleanClientId = payload.client_id?.trim()
  if (cleanClientId) body.client_id = cleanClientId.slice(0, 100)
  const cleanNotes = payload.notes?.trim()
  if (cleanNotes) body.notes = cleanNotes.slice(0, 8000)

  const { data } = await api.post<SavedBrief>('/api/brief/save', body)
  rememberBackendBriefId(data.id)
  return data
}

/** GET /api/brief/{brief_id} — fetches a saved brief from the backend. */
export async function getBrief(briefId: string): Promise<SavedBrief> {
  const { data } = await api.get<SavedBrief>(`/api/brief/${encodeURIComponent(briefId)}`)
  return data
}

/** PUT /api/brief/{brief_id} — updates editable fields while preserving original_request. */
export async function updateBriefRecord(briefId: string, payload: BriefUpdateRequest): Promise<SavedBrief> {
  const body: BriefUpdateRequest = {}

  if (payload.title !== undefined) {
    const cleanTitle = payload.title?.trim()
    if (cleanTitle) body.title = cleanTitle.slice(0, 150)
  }
  if (payload.client_name !== undefined) {
    body.client_name = payload.client_name?.trim().slice(0, 150) || null
  }
  if (payload.client_id !== undefined) {
    body.client_id = payload.client_id?.trim().slice(0, 100) || null
  }
  if (payload.status !== undefined && payload.status !== null) {
    body.status = payload.status
  }
  if (payload.notes !== undefined) {
    body.notes = payload.notes?.trim().slice(0, 8000) || null
  }
  if (payload.canonical_brief !== undefined) body.canonical_brief = payload.canonical_brief
  if (payload.confirmed_requirements !== undefined && payload.confirmed_requirements !== null) {
    body.confirmed_requirements = sanitizeStringList(payload.confirmed_requirements)
  }
  if (payload.unclear_requirements !== undefined && payload.unclear_requirements !== null) {
    body.unclear_requirements = sanitizeStringList(payload.unclear_requirements)
  }
  if (payload.missing_decisions !== undefined && payload.missing_decisions !== null) {
    body.missing_decisions = sanitizeStringList(payload.missing_decisions)
  }
  if (payload.deliverables !== undefined && payload.deliverables !== null) {
    body.deliverables = sanitizeStringList(payload.deliverables)
  }
  if (payload.client_questions !== undefined && payload.client_questions !== null) {
    body.client_questions = sanitizeStringList(payload.client_questions)
  }

  // Note: backend rejects any modification to original_request; omit it unless identical.
  const { data } = await api.put<SavedBrief>(`/api/brief/${encodeURIComponent(briefId)}`, body)
  rememberBackendBriefId(data.id)
  return data
}

/** POST /api/brief/{brief_id}/prepare-project — prepares an approved brief payload. */
export async function prepareProjectFromBrief(
  briefId: string,
  payload?: ProjectPreparationRequest,
): Promise<PreparedProjectPayload> {
  const { data } = await api.post<PreparedProjectPayload>(
    `/api/brief/${encodeURIComponent(briefId)}/prepare-project`,
    payload ?? {},
  )
  return data
}

/**
 * POST /api/brief/{brief_id}/create-project — creates a FreelanceFlow project
 * and its tasks from an approved brief in a single backend operation.
 */
export async function createProjectFromBrief(
  briefId: string,
  payload?: ProjectCreationRequest,
): Promise<CreatedProjectFromBriefResponse> {
  const body: ProjectCreationRequest = {}
  if (payload?.project_name?.trim()) body.project_name = payload.project_name.trim().slice(0, 150)
  if (payload?.client_id?.trim()) body.client_id = payload.client_id.trim()
  if (payload?.client_name?.trim()) body.client_name = payload.client_name.trim().slice(0, 150)
  if (payload?.client?.trim()) body.client = payload.client.trim().slice(0, 150)
  if (payload?.description?.trim()) body.description = payload.description.trim().slice(0, 8000)
  if (payload?.status) body.status = payload.status
  if (payload?.budget !== undefined) body.budget = payload.budget
  if (payload?.hourly_rate !== undefined && payload.hourly_rate !== null) body.hourly_rate = payload.hourly_rate
  if (payload?.start_date) body.start_date = payload.start_date
  if (payload?.deadline) body.deadline = payload.deadline
  if (payload?.shared_with_client !== undefined) body.shared_with_client = payload.shared_with_client
  if (payload?.request_key) body.request_key = payload.request_key
  if (payload?.selected_deliverable_ids) body.selected_deliverable_ids = payload.selected_deliverable_ids
  if (payload?.edited_scope !== undefined) body.edited_scope = payload.edited_scope

  const { data } = await api.post<CreatedProjectFromBriefResponse>(
    `/api/brief/${encodeURIComponent(briefId)}/create-project`,
    body,
  )
  return data
}

/**
 * Persist only the list of backend-assigned brief IDs locally because the
 * current FastAPI backend exposes GET /api/brief/{brief_id} without a list route.
 * Brief contents are always hydrated from the backend API on refresh.
 */
export function getStoredBackendBriefIds(): string[] {
  try {
    const raw = localStorage.getItem(BRIEF_IDS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string' && Boolean(id.trim())) : []
  } catch {
    return []
  }
}

export function rememberBackendBriefId(briefId: string): void {
  const clean = briefId.trim()
  if (!clean) return
  try {
    const existing = getStoredBackendBriefIds()
    if (existing.includes(clean)) return
    localStorage.setItem(BRIEF_IDS_STORAGE_KEY, JSON.stringify([clean, ...existing].slice(0, 100)))
  } catch {
    // ignore storage errors
  }
}

export function forgetBackendBriefId(briefId: string): void {
  try {
    const next = getStoredBackendBriefIds().filter((id) => id !== briefId)
    localStorage.setItem(BRIEF_IDS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore storage errors
  }
}

export function clearStoredBackendBriefIds(): void {
  try {
    localStorage.removeItem(BRIEF_IDS_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

function backendStatusToLifecycle(status: BackendBriefStatus): BriefLifecycleStage {
  if (status === 'converted') return 'Project Created'
  if (status === 'approved') return 'Approved'
  return 'Analyzed'
}

export function toFrontendBrief(saved: SavedBrief, existing?: Partial<Brief>): Brief {
  const isApprovedOrConverted = saved.status === 'approved' || saved.status === 'converted'
  return {
    id: saved.id,
    backendId: saved.id,
    backendStatus: saved.status,
    isBackendSynced: true,
    title: saved.title,
    clientName: saved.client_name ?? existing?.clientName ?? 'Demo Client',
    clientId: saved.client_id ?? existing?.clientId,
    notes: saved.notes ?? existing?.notes,
    category: existing?.category ?? 'Website',
    deadline: existing?.deadline ?? '',
    original: saved.original_request,
    confirmed: saved.confirmed_requirements,
    unclear: saved.unclear_requirements,
    missing: saved.missing_decisions,
    deliverables: saved.deliverables,
    questions: saved.client_questions,
    canonicalBrief: saved.canonical_brief ?? existing?.canonicalBrief ?? null,
    status: isApprovedOrConverted ? 'Confirmed' : 'Draft',
    lifecycle: backendStatusToLifecycle(saved.status),
    projectId: existing?.projectId,
    createdAt: saved.created_at,
  }
}

export function toBriefSavePayload(
  brief: Brief,
  overrideStatus?: BackendBriefStatus,
): BriefSaveRequest {
  const status: BackendBriefStatus =
    overrideStatus ?? (brief.backendStatus ?? (brief.status === 'Confirmed' ? 'approved' : 'draft'))
  return {
    title: brief.title,
    client_name: brief.clientName || null,
    client_id: brief.clientId || null,
    status,
    notes: brief.notes || null,
    original_request: brief.original,
    confirmed_requirements: brief.confirmed,
    unclear_requirements: brief.unclear,
    missing_decisions: brief.missing,
    deliverables: brief.deliverables,
    client_questions: brief.questions,
    canonical_brief: brief.canonicalBrief ?? null,
  }
}

export function toBriefUpdatePayload(brief: Brief, changes?: Partial<Brief>): BriefUpdateRequest {
  const merged = changes ? { ...brief, ...changes } : brief
  const payload: BriefUpdateRequest = {
    title: merged.title,
    client_name: merged.clientName ?? null,
    client_id: merged.clientId ?? null,
    notes: merged.notes ?? null,
    confirmed_requirements: merged.confirmed,
    unclear_requirements: merged.unclear,
    missing_decisions: merged.missing,
    deliverables: merged.deliverables,
    client_questions: merged.questions,
  }
  if (merged.backendStatus) {
    payload.status = merged.backendStatus
  } else if (changes?.status) {
    payload.status = changes.status === 'Confirmed' ? 'approved' : 'draft'
  }
  return payload
}
