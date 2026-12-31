import type { Project, ProjectStatus, Task, TaskPriority, TaskStatus } from '../utils/demoData'
import { api } from './api'
import { firebaseAuthClient, isFirebaseConfigured } from './firebase'

/**
 * Exact TypeScript mirrors of FreelanceFlow backend schemas in
 * backend/app/schemas/resources.py.
 *
 * Requests are sent through the authenticated FastAPI backend using
 * Firebase ID tokens (Authorization: Bearer <firebase-id-token>).
 */
export const isRestProjectsApiMounted = true

export type BackendProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ON_HOLD'
export type BackendTaskStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED'
export type BackendTaskPriority = 'LOW' | 'MEDIUM' | 'HIGH'

export type ClientRecord = {
  id: string
  user_id: string
  name: string
  company: string | null
  email: string | null
  phone: string | null
  address: string | null
  default_hourly_rate: number | string
  notes: string | null
  created_at: string
  updated_at: string
}

export type ClientCreate = {
  name: string
  company?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  default_hourly_rate?: number
  notes?: string | null
}

export type ClientPatch = Partial<ClientCreate>

export type ProjectRecord = {
  id: string
  user_id: string
  client_id: string
  name: string
  description: string | null
  status: BackendProjectStatus
  budget: number | string
  hourly_rate: number | string | null
  start_date: string | null
  deadline: string | null
  shared_with_client: boolean
  created_at: string
  updated_at: string
}

export type ProjectCreate = {
  client_id: string
  name: string
  description?: string | null
  status?: BackendProjectStatus
  budget: number
  hourly_rate?: number | null
  start_date?: string | null
  deadline?: string | null
  shared_with_client?: boolean
}

export type ProjectPatch = Partial<Omit<ProjectCreate, 'client_id'>>

export type TaskRecord = {
  id: string
  user_id: string
  project_id: string
  title: string
  description: string | null
  status: BackendTaskStatus
  priority: BackendTaskPriority
  due_date: string | null
  client_visible: boolean
  phase: string | null
  created_at: string
  updated_at: string
}

export type TaskCreate = {
  project_id: string
  title: string
  description?: string | null
  status?: BackendTaskStatus
  priority?: BackendTaskPriority
  due_date?: string | null
  client_visible?: boolean
}

export type TaskPatch = Partial<Omit<TaskCreate, 'project_id'>>

export async function isFreelanceFlowBackendReady(): Promise<boolean> {
  if (!isFirebaseConfigured || !firebaseAuthClient) return false
  const user = firebaseAuthClient.currentUser
  return Boolean(user && user.emailVerified)
}

// --- Clients ---

export async function listClients(limit = 50, offset = 0): Promise<ClientRecord[]> {
  const { data } = await api.get<ClientRecord[]>('/api/clients', { params: { limit, offset } })
  return Array.isArray(data) ? data : []
}

export async function getClient(clientId: string): Promise<ClientRecord> {
  const { data } = await api.get<ClientRecord>(`/api/clients/${encodeURIComponent(clientId)}`)
  return data
}

export async function createClient(payload: ClientCreate): Promise<ClientRecord> {
  const body: ClientCreate = {
    name: payload.name.trim(),
    ...(payload.company !== undefined ? { company: payload.company } : {}),
    ...(payload.email !== undefined ? { email: payload.email } : {}),
    ...(payload.phone !== undefined ? { phone: payload.phone } : {}),
    ...(payload.address !== undefined ? { address: payload.address } : {}),
    default_hourly_rate: payload.default_hourly_rate ?? 0,
    ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
  }
  const { data } = await api.post<ClientRecord>('/api/clients', body)
  return data
}

export async function updateClient(clientId: string, payload: ClientPatch): Promise<ClientRecord> {
  const { data } = await api.patch<ClientRecord>(`/api/clients/${encodeURIComponent(clientId)}`, payload)
  return data
}

// --- Projects ---

export async function listProjects(limit = 50, offset = 0): Promise<ProjectRecord[]> {
  const { data } = await api.get<ProjectRecord[]>('/api/projects', { params: { limit, offset } })
  return Array.isArray(data) ? data : []
}

export async function getProject(projectId: string): Promise<ProjectRecord> {
  const { data } = await api.get<ProjectRecord>(`/api/projects/${encodeURIComponent(projectId)}`)
  return data
}

export async function createProjectRecord(payload: ProjectCreate): Promise<ProjectRecord> {
  const body: ProjectCreate = {
    client_id: payload.client_id,
    name: payload.name.trim(),
    description: payload.description ?? null,
    status: payload.status ?? 'ON_HOLD',
    budget: payload.budget,
    hourly_rate: payload.hourly_rate ?? null,
    start_date: payload.start_date ?? null,
    deadline: payload.deadline ?? null,
    shared_with_client: payload.shared_with_client ?? false,
  }
  const { data } = await api.post<ProjectRecord>('/api/projects', body)
  return data
}

export async function updateProjectRecord(projectId: string, payload: ProjectPatch): Promise<ProjectRecord> {
  const { data } = await api.patch<ProjectRecord>(`/api/projects/${encodeURIComponent(projectId)}`, payload)
  return data
}

// --- Tasks ---

export async function listTasks(projectId?: string, limit = 100, offset = 0): Promise<TaskRecord[]> {
  const params: Record<string, string | number> = { limit, offset }
  if (projectId) params.project_id = projectId
  const { data } = await api.get<TaskRecord[]>('/api/tasks', { params })
  return Array.isArray(data) ? data : []
}

export async function getTask(taskId: string): Promise<TaskRecord> {
  const { data } = await api.get<TaskRecord>(`/api/tasks/${encodeURIComponent(taskId)}`)
  return data
}

export async function createTaskRecord(payload: TaskCreate): Promise<TaskRecord> {
  const body: TaskCreate = {
    project_id: payload.project_id,
    title: payload.title.trim(),
    description: payload.description ?? null,
    status: payload.status ?? 'TODO',
    priority: payload.priority ?? 'MEDIUM',
    due_date: payload.due_date ?? null,
    client_visible: payload.client_visible ?? false,
  }
  const { data } = await api.post<TaskRecord>('/api/tasks', body)
  return data
}

export async function updateTaskRecord(taskId: string, payload: TaskPatch): Promise<TaskRecord> {
  const { data } = await api.patch<TaskRecord>(`/api/tasks/${encodeURIComponent(taskId)}`, payload)
  return data
}

export async function deleteTaskRecord(taskId: string): Promise<void> {
  await api.delete(`/api/tasks/${encodeURIComponent(taskId)}`, { params: { confirm: true } })
}

// --- Mappers between backend enums/records and frontend UI types ---

export function mapBackendProjectStatusToFrontend(status?: string | null): ProjectStatus {
  if (status === 'COMPLETED') return 'Completed'
  if (status === 'ON_HOLD') return 'On Hold'
  return 'On Track'
}

export function mapFrontendProjectStatusToBackend(status?: ProjectStatus): BackendProjectStatus {
  if (status === 'Completed') return 'COMPLETED'
  if (status === 'On Hold') return 'ON_HOLD'
  return 'ACTIVE'
}

export function mapBackendTaskStatusToFrontend(status?: string | null): TaskStatus {
  if (status === 'COMPLETED') return 'Completed'
  if (status === 'IN_PROGRESS') return 'In Progress'
  return 'To Do'
}

export function mapFrontendTaskStatusToBackend(status?: TaskStatus): BackendTaskStatus {
  if (status === 'Completed') return 'COMPLETED'
  if (status === 'In Progress') return 'IN_PROGRESS'
  return 'TODO'
}

export function mapBackendTaskPriorityToFrontend(priority?: string | null): TaskPriority {
  if (priority === 'HIGH') return 'High'
  if (priority === 'LOW') return 'Low'
  return 'Medium'
}

export function mapFrontendTaskPriorityToBackend(priority?: TaskPriority): BackendTaskPriority {
  if (priority === 'High') return 'HIGH'
  if (priority === 'Low') return 'LOW'
  return 'MEDIUM'
}

export function mapBackendTaskToFrontend(record: {
  id: string
  project_id?: string
  title: string
  status?: string | null
  priority?: string | null
  due_date?: string | null
  description?: string | null
}): Task {
  return {
    id: record.id,
    projectId: record.project_id,
    title: record.title,
    status: mapBackendTaskStatusToFrontend(record.status),
    priority: mapBackendTaskPriorityToFrontend(record.priority),
    deadline: record.due_date ?? undefined,
    sourceDeliverable: record.title,
    isBackendSynced: true,
  }
}

export function mapBackendProjectToFrontend(
  record: {
    id: string
    client_id?: string
    name: string
    description?: string | null
    status?: string | null
    budget?: number | string | null
    deadline?: string | null
  },
  tasks: Task[],
  clientLookup?: Map<string, ClientRecord>,
  fallback?: { clientName?: string; clientEmail?: string; briefId?: string },
): Project {
  const clientRow = record.client_id ? clientLookup?.get(record.client_id) : undefined
  const rawBudget = record.budget !== undefined && record.budget !== null ? Number(record.budget) : 0
  return {
    id: record.id,
    clientId: record.client_id,
    name: record.name,
    description: record.description ?? '',
    deadline: record.deadline ?? '',
    client: clientRow?.name ?? fallback?.clientName ?? 'Client',
    email: clientRow?.email ?? fallback?.clientEmail ?? '',
    status: mapBackendProjectStatusToFrontend(record.status),
    backendStatus:
      record.status === 'ACTIVE' || record.status === 'COMPLETED' || record.status === 'ON_HOLD'
        ? record.status
        : 'ON_HOLD',
    budgetTotal: Number.isFinite(rawBudget) && rawBudget > 0 ? rawBudget : undefined,
    budgetSpent: 0,
    briefId: fallback?.briefId,
    isBackendSynced: true,
    tasks,
    files: [],
    invoices: [],
    seconds: 0,
    sessionSeconds: 0,
    timeEntries: [],
  }
}
