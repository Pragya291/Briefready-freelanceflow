import type { Project, ProjectStatus, Task, TaskPriority, TaskStatus } from '../utils/demoData'
import { isSupabaseConfigured, supabase } from './api'

/**
 * Exact TypeScript mirrors of FreelanceFlow backend schemas in
 * backend/app/schemas/resources.py and database/schema.sql.
 *
 * NOTE: In the current backend repository, backend/app/api/routes/
 * (projects.py, tasks.py, clients.py, auth.py) are empty and not mounted
 * in backend/app/main.py. When Supabase is configured and a user is
 * authenticated, these methods operate directly against the RLS-enforced
 * Supabase tables defined in database/schema.sql so no fake REST routes
 * are called and no backend files are modified.
 */
export const isRestProjectsApiMounted = false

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

const CLIENT_FIELDS = 'id,user_id,name,company,email,phone,address,default_hourly_rate,notes,created_at,updated_at'
const PROJECT_FIELDS = 'id,user_id,client_id,name,description,status,budget,hourly_rate,start_date,deadline,shared_with_client,created_at,updated_at'
const TASK_FIELDS = 'id,user_id,project_id,title,description,status,priority,due_date,client_visible,phase,created_at,updated_at'

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('FreelanceFlow database is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect.')
  }
  return supabase
}

async function requireAuthenticatedUserId(): Promise<string> {
  const client = requireSupabase()
  const { data, error } = await client.auth.getUser()
  if (error || !data.user?.id) {
    throw new Error('Please sign in to access your FreelanceFlow workspace.')
  }
  return data.user.id
}

export async function isFreelanceFlowBackendReady(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false
  try {
    const { data } = await supabase.auth.getSession()
    return Boolean(data.session?.access_token && data.session.user?.id)
  } catch {
    return false
  }
}

// --- Clients ---

export async function listClients(limit = 50, offset = 0): Promise<ClientRecord[]> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { data, error } = await client
    .from('clients')
    .select(CLIENT_FIELDS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  if (error) throw new Error(error.message || 'Unable to load clients.')
  return (data ?? []) as ClientRecord[]
}

export async function getClient(clientId: string): Promise<ClientRecord> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { data, error } = await client
    .from('clients')
    .select(CLIENT_FIELDS)
    .eq('id', clientId)
    .eq('user_id', userId)
    .single()
  if (error || !data) throw new Error(error?.message || 'Client not found.')
  return data as ClientRecord
}

export async function createClient(payload: ClientCreate): Promise<ClientRecord> {
  const client = requireSupabase()
  await requireAuthenticatedUserId()
  const body = {
    name: payload.name.trim(),
    ...(payload.company !== undefined ? { company: payload.company } : {}),
    ...(payload.email !== undefined ? { email: payload.email } : {}),
    ...(payload.phone !== undefined ? { phone: payload.phone } : {}),
    ...(payload.address !== undefined ? { address: payload.address } : {}),
    default_hourly_rate: payload.default_hourly_rate ?? 0,
    ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
  }
  const { data, error } = await client.from('clients').insert(body).select(CLIENT_FIELDS).single()
  if (error || !data) throw new Error(error?.message || 'Unable to create client.')
  return data as ClientRecord
}

export async function updateClient(clientId: string, payload: ClientPatch): Promise<ClientRecord> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { data, error } = await client
    .from('clients')
    .update(payload)
    .eq('id', clientId)
    .eq('user_id', userId)
    .select(CLIENT_FIELDS)
    .single()
  if (error || !data) throw new Error(error?.message || 'Unable to update client.')
  return data as ClientRecord
}

// --- Projects ---

export async function listProjects(limit = 50, offset = 0): Promise<ProjectRecord[]> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { data, error } = await client
    .from('projects')
    .select(PROJECT_FIELDS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  if (error) throw new Error(error.message || 'Unable to load projects.')
  return (data ?? []) as ProjectRecord[]
}

export async function getProject(projectId: string): Promise<ProjectRecord> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { data, error } = await client
    .from('projects')
    .select(PROJECT_FIELDS)
    .eq('id', projectId)
    .eq('user_id', userId)
    .single()
  if (error || !data) throw new Error(error?.message || 'Project not found.')
  return data as ProjectRecord
}

export async function createProjectRecord(payload: ProjectCreate): Promise<ProjectRecord> {
  const client = requireSupabase()
  await requireAuthenticatedUserId()
  const body = {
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
  const { data, error } = await client.from('projects').insert(body).select(PROJECT_FIELDS).single()
  if (error || !data) throw new Error(error?.message || 'Unable to create project.')
  return data as ProjectRecord
}

export async function updateProjectRecord(projectId: string, payload: ProjectPatch): Promise<ProjectRecord> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { data, error } = await client
    .from('projects')
    .update(payload)
    .eq('id', projectId)
    .eq('user_id', userId)
    .select(PROJECT_FIELDS)
    .single()
  if (error || !data) throw new Error(error?.message || 'Unable to update project.')
  return data as ProjectRecord
}

// --- Tasks ---

export async function listTasks(projectId?: string, limit = 100, offset = 0): Promise<TaskRecord[]> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  let query = client
    .from('tasks')
    .select(TASK_FIELDS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (projectId) query = query.eq('project_id', projectId)
  const { data, error } = await query.range(offset, offset + limit - 1)
  if (error) throw new Error(error.message || 'Unable to load tasks.')
  return (data ?? []) as TaskRecord[]
}

export async function getTask(taskId: string): Promise<TaskRecord> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { data, error } = await client
    .from('tasks')
    .select(TASK_FIELDS)
    .eq('id', taskId)
    .eq('user_id', userId)
    .single()
  if (error || !data) throw new Error(error?.message || 'Task not found.')
  return data as TaskRecord
}

export async function createTaskRecord(payload: TaskCreate): Promise<TaskRecord> {
  const client = requireSupabase()
  await requireAuthenticatedUserId()
  const body = {
    project_id: payload.project_id,
    title: payload.title.trim(),
    description: payload.description ?? null,
    status: payload.status ?? 'TODO',
    priority: payload.priority ?? 'MEDIUM',
    due_date: payload.due_date ?? null,
    client_visible: payload.client_visible ?? false,
  }
  const { data, error } = await client.from('tasks').insert(body).select(TASK_FIELDS).single()
  if (error || !data) throw new Error(error?.message || 'Unable to create task.')
  return data as TaskRecord
}

export async function updateTaskRecord(taskId: string, payload: TaskPatch): Promise<TaskRecord> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { data, error } = await client
    .from('tasks')
    .update(payload)
    .eq('id', taskId)
    .eq('user_id', userId)
    .select(TASK_FIELDS)
    .single()
  if (error || !data) throw new Error(error?.message || 'Unable to update task.')
  return data as TaskRecord
}

export async function deleteTaskRecord(taskId: string): Promise<void> {
  const client = requireSupabase()
  const userId = await requireAuthenticatedUserId()
  const { error } = await client.from('tasks').delete().eq('id', taskId).eq('user_id', userId)
  if (error) throw new Error(error.message || 'Unable to delete task.')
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
