import axios, { AxiosError } from 'axios'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim()
export const API_BASE_URL = (RAW_API_URL || 'http://localhost:8000').replace(/\/+$/, '')

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || ''
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || ''

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

type TokenGetter = () => Promise<string | null> | string | null

let customTokenGetter: TokenGetter | null = null

/**
 * Register an optional dynamic token provider used by the Axios request interceptor.
 * Never pass hardcoded JWTs or secrets.
 */
export function setAuthTokenGetter(getter: TokenGetter | null): void {
  customTokenGetter = getter
}

export async function getAccessToken(): Promise<string | null> {
  if (customTokenGetter) {
    try {
      const token = await customTokenGetter()
      if (token && token.trim()) return token.trim()
    } catch {
      // fall through to Supabase session lookup
    }
  }
  if (!supabase) return null
  try {
    const { data, error } = await supabase.auth.getSession()
    if (error) return null
    return data.session?.access_token ?? null
  } catch {
    return null
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 35000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use(async (config) => {
  const token = await getAccessToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

type FastAPIValidationErrorItem = {
  loc?: Array<string | number>
  msg?: string
}

type FastAPIErrorBody = {
  detail?: string | FastAPIValidationErrorItem[]
}

/**
 * Convert API/network errors into safe, user-friendly messages without exposing
 * stack traces, raw exceptions, tokens, or credentials.
 */
export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<FastAPIErrorBody>
    const status = axiosErr.response?.status
    const detail = axiosErr.response?.data?.detail

    if (typeof detail === 'string' && detail.trim()) {
      const sanitized = detail.replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [redacted]').trim()
      if (sanitized.length <= 220 && !sanitized.includes('Traceback')) {
        return sanitized
      }
    }

    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0]
      if (first?.msg) {
        const field = Array.isArray(first.loc) ? first.loc.filter((part) => part !== 'body').join('.') : ''
        return field ? `${field}: ${first.msg}` : first.msg
      }
    }

    if (axiosErr.code === 'ECONNABORTED') {
      return 'The request timed out. Please try again.'
    }
    if (!axiosErr.response) {
      return `Unable to reach the BriefFlow backend at ${API_BASE_URL}. Make sure the server is running.`
    }
    if (status === 401) {
      return 'Authentication is required to complete this action. Please sign in first.'
    }
    if (status === 403) {
      return 'You do not have permission to perform this action.'
    }
    if (status === 404) {
      return 'The requested record could not be found.'
    }
    if (status === 409) {
      return 'This action conflicts with the current record state.'
    }
    if (status === 503) {
      return 'The backend service is not fully configured yet. Check your server environment settings.'
    }
    if (status === 504) {
      return 'The AI analysis service timed out. Please try again.'
    }
    if (status && status >= 500) {
      return 'The server encountered an error while processing your request.'
    }
    return fallback
  }

  if (error instanceof Error) {
    const message = error.message?.trim()
    if (message && message.length <= 200 && !message.includes('Traceback')) {
      return message
    }
  }

  return fallback
}

export async function checkBackendHealth(): Promise<{ status: string; module: string } | null> {
  try {
    const { data } = await api.get<{ status: string; module: string }>('/health', { timeout: 5000 })
    return data
  } catch {
    return null
  }
}
