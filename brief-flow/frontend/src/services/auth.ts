import type { Session } from '@supabase/supabase-js'
import { supabase } from './api'

export interface AuthAdapter {
  getSession(): Promise<Session | null>
  signUp(email: string, password: string, name: string): Promise<void>
  signIn(email: string, password: string): Promise<Session>
  signOut(): Promise<void>
  onAuthStateChange(callback: (session: Session | null) => void): () => void
}

export function resolveWorkspaceState(
  session: Session | null,
  demoSession: boolean,
): { authenticated: boolean; demo: boolean } {
  if (session) return { authenticated: true, demo: false }
  return { authenticated: false, demo: demoSession }
}

export function authenticatedSessionClearsDemo(session: Session | null): boolean {
  return Boolean(session)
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
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: name } },
    })
    if (error) throw error
  },
  async signIn(email, password) {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    if (!data.session) throw new Error('Email verification may be required before sign-in.')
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
