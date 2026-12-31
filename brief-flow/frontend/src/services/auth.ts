import type { Session } from '@supabase/supabase-js'
import { supabase } from './api'

export interface AuthAdapter {
  getSession(): Promise<Session | null>
  signUp(email: string, password: string, name: string): Promise<Session | null>
  signIn(email: string, password: string): Promise<Session>
  signOut(): Promise<void>
  onAuthStateChange(callback: (session: Session | null) => void): () => void
}

export type AuthFormValues = {
  name: string
  email: string
  password: string
  confirmPassword: string
}

export function validateAuthForm(mode: 'signIn' | 'signUp', values: AuthFormValues): string | null {
  if (mode === 'signUp' && !values.name.trim()) return 'Enter your full name.'
  if (!values.email.trim()) return 'Enter your email address.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) return 'Enter a valid email address.'
  if (!values.password) return 'Enter your password.'
  if (mode === 'signUp') {
    if (values.password.length < 8) return 'Your password must be at least 8 characters.'
    if (values.password !== values.confirmPassword) return 'Passwords do not match.'
  }
  return null
}

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
        ? error.message
        : ''
  const normalized = message.toLowerCase()

  if (/invalid login credentials|invalid (email|password)|incorrect password|user not found/.test(normalized)) {
    return 'Invalid email or password.'
  }
  if (/email not confirmed|confirm your email/.test(normalized)) {
    return 'Confirm your email address before signing in. Check your inbox for the verification link.'
  }
  if (/already registered|already exists|email.*already/.test(normalized)) {
    return 'An account with this email already exists. Sign in instead.'
  }
  if (/rate limit|too many requests/.test(normalized)) {
    return 'Too many attempts. Please wait a minute and try again.'
  }
  if (/failed to fetch|networkerror|network request failed/.test(normalized)) {
    return 'Unable to reach the authentication service. Check your connection and try again.'
  }
  return message || fallback
}

export const supabaseAuth: AuthAdapter = {
  async getSession() {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    return data.session
  },
  async signUp(email, password, name) {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: name.trim() },
        ...(typeof window !== 'undefined'
          ? { emailRedirectTo: `${window.location.origin}/auth?mode=login` }
          : {}),
      },
    })
    if (error) throw error
    if (!data.session && Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Sign in instead.')
    }
    return data.session
  },
  async signIn(email, password) {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw error
    if (!data.session) throw new Error('Confirm your email address before signing in.')
    return data.session
  },
  async signOut() {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },
  onAuthStateChange(callback) {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session))
    return () => data.subscription.unsubscribe()
  },
}
