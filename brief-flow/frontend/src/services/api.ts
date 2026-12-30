import { supabaseAuth } from './auth'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? '/api' : '/api')
).replace(/\/$/, '')

export interface StructuredBriefResponse {
  confirmed_requirements: string[]
  unclear_requirements: string[]
  missing_decisions: string[]
  original_request: string
  deliverables: string[]
  client_questions: string[]
  analysis_method: 'rule-based' | 'ai-enhanced'
  notice: string
}

export interface ApiClient {
  id: string
  name: string
  company?: string
  email?: string
}

export interface ApiProject {
  id: string
  name: string
  description?: string
  status: 'ACTIVE' | 'COMPLETED' | 'ON_HOLD'
  budget?: number
  start_date?: string
  deadline?: string
  client_id: string
  shared_with_client?: boolean
}

export interface ApiTask {
  id: string
  project_id: string
  title: string
  description?: string
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED'
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
  due_date?: string
  client_visible?: boolean
}

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let accessToken: string | undefined
  try {
    accessToken = (await supabaseAuth.getSession())?.access_token
  } catch {
    accessToken = undefined
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(init?.headers || {}),
    },
  })

  if (!response.ok) {
    if (response.status === 401) {
      try {
        await supabaseAuth.signOut()
      } catch {
        // Auth state is cleared below; do not replace the original API error.
      }
    }
    let message = `Request failed (${response.status})`
    try {
      const body = (await response.json()) as { detail?: string }
      if (body.detail) message = body.detail
    } catch {
      // Keep the status-based message when the error response is not JSON.
    }
    throw new ApiError(message, response.status)
  }

  return response.json() as Promise<T>
}

export const api = {
  analyzeBrief(requestText: string, signal?: AbortSignal) {
    return request<StructuredBriefResponse>('/brief/analyze', {
      method: 'POST',
      body: JSON.stringify({ request: requestText }),
      signal,
    })
  },
  saveBrief(body: Record<string, unknown>) {
    return request<Record<string, unknown>>('/brief/save', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  },
  getBrief(id: string) {
    return request<Record<string, unknown>>(`/brief/${encodeURIComponent(id)}`)
  },
  updateBrief(id: string, body: Record<string, unknown>) {
    return request<Record<string, unknown>>(`/brief/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  },
  listClients() {
    return request<ApiClient[]>('/clients')
  },
  listProjects() {
    return request<ApiProject[]>('/projects')
  },
  listTasks() {
    return request<ApiTask[]>('/tasks')
  },
}
