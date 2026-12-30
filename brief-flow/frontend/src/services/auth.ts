import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'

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

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

let client: SupabaseClient | null = null
function getClient(): SupabaseClient {
  if (!url || !key) throw new Error('Supabase is not configured.')
  client ??= createClient(url, key)
  return client
}

export const supabaseAuth: AuthAdapter = {
  async getSession() {
    const { data, error } = await getClient().auth.getSession()
    if (error) throw error
    return data.session
  },
  async signUp(email, password, name) {
    const { error } = await getClient().auth.signUp({
      email,
      password,
      options: { data: { display_name: name } },
    })
    if (error) throw error
  },
  async signIn(email, password) {
    const { data, error } = await getClient().auth.signInWithPassword({ email, password })
    if (error) throw error
    if (!data.session) throw new Error('Email verification may be required before sign-in.')
    return data.session
  },
  async signOut() {
    const { error } = await getClient().auth.signOut()
    if (error) throw error
  },
  onAuthStateChange(callback) {
    const { data } = getClient().auth.onAuthStateChange((_event, session) => callback(session))
    return () => data.subscription.unsubscribe()
  },
}
