import { describe, expect, it } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { authenticatedSessionClearsDemo, resolveWorkspaceState } from './auth'

const session = { user: { id: 'real-user' } } as Session

describe('workspace mode after authentication', () => {
  it('never enters demo mode after real sign-in', () => {
    expect(authenticatedSessionClearsDemo(session)).toBe(true)
    expect(resolveWorkspaceState(session, true)).toEqual({
      authenticated: true,
      demo: false,
    })
  })

  it('keeps explicit demo mode separate when no real session exists', () => {
    expect(resolveWorkspaceState(null, true)).toEqual({
      authenticated: false,
      demo: true,
    })
  })

  it('does not enter any workspace without authentication or explicit demo', () => {
    expect(resolveWorkspaceState(null, false)).toEqual({
      authenticated: false,
      demo: false,
    })
  })

  it('OAuth session also clears demo mode', () => {
    expect(authenticatedSessionClearsDemo(session)).toBe(true)
  })
})
