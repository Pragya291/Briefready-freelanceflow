import { beforeEach, describe, expect, it, vi } from 'vitest'

const firebaseAuthMocks = vi.hoisted(() => ({
  GoogleAuthProvider: vi.fn(function GoogleAuthProviderMock() {
    return { providerId: 'google.com' }
  }),
  createUserWithEmailAndPassword: vi.fn(),
  onAuthStateChanged: vi.fn(),
  sendEmailVerification: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  updateProfile: vi.fn(),
}))

const mockAuthState = vi.hoisted(() => ({
  currentUser: null as Record<string, unknown> | null,
  authStateReady: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('firebase/auth', () => firebaseAuthMocks)
vi.mock('./firebase', () => ({
  firebaseAuthClient: mockAuthState,
  isFirebaseConfigured: true,
}))

import {
  EmailNotVerifiedError,
  firebaseAuth,
  getAuthErrorMessage,
  validateAuthForm,
  type AuthFormValues,
} from './auth'

const validSignup: AuthFormValues = {
  name: 'Alex Creator',
  email: 'alex@example.com',
  password: 'StrongPass8',
  confirmPassword: 'StrongPass8',
}

describe('authentication form validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthState.currentUser = null
  })

  it('requires full name for signup', () => {
    expect(validateAuthForm('signUp', { ...validSignup, name: '  ' })).toBe('Enter your full name.')
  })

  it('rejects invalid email addresses', () => {
    expect(validateAuthForm('signUp', { ...validSignup, email: 'not-an-email' })).toBe('Enter a valid email address.')
  })

  it('requires passwords of at least eight characters for signup', () => {
    expect(validateAuthForm('signUp', { ...validSignup, password: 'short', confirmPassword: 'short' }))
      .toBe('Your password must be at least 8 characters.')
  })

  it('rejects mismatched signup passwords', () => {
    expect(validateAuthForm('signUp', { ...validSignup, confirmPassword: 'DifferentPass8' }))
      .toBe('Passwords do not match.')
  })

  it('requires email and password at sign-in', () => {
    expect(validateAuthForm('signIn', { ...validSignup, email: '', password: '' }))
      .toBe('Enter your email address.')
    expect(validateAuthForm('signIn', { ...validSignup, password: '' }))
      .toBe('Enter your password.')
  })

  it('normalizes common Firebase authentication errors for users', () => {
    expect(getAuthErrorMessage({ code: 'auth/invalid-credential' }, 'Sign in failed.'))
      .toBe('Invalid email or password.')
    expect(getAuthErrorMessage({ code: 'auth/wrong-password' }, 'Sign in failed.'))
      .toBe('Invalid email or password.')
    expect(getAuthErrorMessage({ code: 'auth/user-not-found' }, 'Sign in failed.'))
      .toBe('Invalid email or password.')
    expect(getAuthErrorMessage({ code: 'auth/email-already-in-use' }, 'Sign up failed.'))
      .toBe('An account with this email already exists. Sign in instead.')
    expect(getAuthErrorMessage(new EmailNotVerifiedError(), 'Sign in failed.'))
      .toBe('Please verify your email before signing in.')
    expect(getAuthErrorMessage({ code: 'auth/too-many-requests' }, 'Sign in failed.'))
      .toBe('Too many attempts. Please wait a minute and try again.')
    expect(getAuthErrorMessage({ code: 'auth/network-request-failed' }, 'Sign in failed.'))
      .toBe('Unable to reach the authentication service. Check your connection and try again.')
    expect(getAuthErrorMessage({ code: 'auth/operation-not-allowed' }, 'Sign in failed.'))
      .toBe('Email/Password authentication is not enabled in Firebase Console.')
    expect(getAuthErrorMessage({ code: 'auth/unauthorized-continue-uri' }, 'Sign up failed.'))
      .toBe('This app domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains).')
  })

  it('sends verification email and signs out immediately after signup', async () => {
    const user = { uid: 'u1', email: 'alex@example.com', emailVerified: false, displayName: null }
    firebaseAuthMocks.createUserWithEmailAndPassword.mockResolvedValue({ user })
    firebaseAuthMocks.updateProfile.mockResolvedValue(undefined)
    firebaseAuthMocks.sendEmailVerification.mockResolvedValue(undefined)
    firebaseAuthMocks.signOut.mockResolvedValue(undefined)

    const result = await firebaseAuth.signUp('alex@example.com', 'StrongPass8', 'Alex Creator')

    expect(result).toBeNull()
    expect(firebaseAuthMocks.updateProfile).toHaveBeenCalledWith(user, { displayName: 'Alex Creator' })
    expect(firebaseAuthMocks.sendEmailVerification).toHaveBeenCalledTimes(1)
    expect(firebaseAuthMocks.signOut).toHaveBeenCalledTimes(1)
  })

  it('reloads user on login, blocks unverified users, and signs them out', async () => {
    const user = {
      uid: 'u1',
      email: 'alex@example.com',
      displayName: 'Alex Creator',
      emailVerified: false,
      reload: vi.fn().mockResolvedValue(undefined),
      getIdToken: vi.fn().mockResolvedValue('tok-1'),
    }
    mockAuthState.currentUser = user
    firebaseAuthMocks.signInWithEmailAndPassword.mockResolvedValue({ user })
    firebaseAuthMocks.signOut.mockResolvedValue(undefined)

    await expect(firebaseAuth.signIn('alex@example.com', 'StrongPass8')).rejects.toBeInstanceOf(EmailNotVerifiedError)
    expect(user.reload).toHaveBeenCalledTimes(1)
    expect(firebaseAuthMocks.signOut).toHaveBeenCalledTimes(1)
    expect(user.getIdToken).not.toHaveBeenCalled()
  })

  it('uses refreshed currentUser and force-refreshes ID token after email verification', async () => {
    const staleUser = {
      uid: 'u1',
      email: 'alex@example.com',
      displayName: 'Alex Creator',
      emailVerified: false,
      reload: vi.fn().mockImplementation(async () => {
        mockAuthState.currentUser = refreshedUser
      }),
      getIdToken: vi.fn().mockResolvedValue('stale-token'),
    }
    const refreshedUser = {
      uid: 'u1',
      email: 'alex@example.com',
      displayName: 'Alex Creator',
      emailVerified: true,
      getIdToken: vi.fn().mockResolvedValue('fresh-verified-token'),
    }
    mockAuthState.currentUser = staleUser
    firebaseAuthMocks.signInWithEmailAndPassword.mockResolvedValue({ user: staleUser })

    const session = await firebaseAuth.signIn('alex@example.com', 'StrongPass8')

    expect(staleUser.reload).toHaveBeenCalledTimes(1)
    expect(refreshedUser.getIdToken).toHaveBeenCalledWith(true)
    expect(session.accessToken).toBe('fresh-verified-token')
    expect(session.user.emailVerified).toBe(true)
  })

  it('resends verification email and signs out when still unverified', async () => {
    const user = {
      uid: 'u1',
      email: 'alex@example.com',
      emailVerified: false,
      reload: vi.fn().mockResolvedValue(undefined),
    }
    mockAuthState.currentUser = null
    firebaseAuthMocks.signInWithEmailAndPassword.mockResolvedValue({ user })
    firebaseAuthMocks.sendEmailVerification.mockResolvedValue(undefined)
    firebaseAuthMocks.signOut.mockResolvedValue(undefined)

    const result = await firebaseAuth.resendVerificationEmail('alex@example.com', 'StrongPass8')

    expect(result).toBe('sent')
    expect(user.reload).toHaveBeenCalledTimes(1)
    expect(firebaseAuthMocks.sendEmailVerification).toHaveBeenCalledTimes(1)
    expect(firebaseAuthMocks.signOut).toHaveBeenCalledTimes(1)
  })

  it('reports already-verified when user verifies in another tab before clicking resend', async () => {
    const user = {
      uid: 'u1',
      email: 'alex@example.com',
      emailVerified: true,
      reload: vi.fn().mockResolvedValue(undefined),
    }
    mockAuthState.currentUser = null
    firebaseAuthMocks.signInWithEmailAndPassword.mockResolvedValue({ user })
    firebaseAuthMocks.signOut.mockResolvedValue(undefined)

    const result = await firebaseAuth.resendVerificationEmail('alex@example.com', 'StrongPass8')

    expect(result).toBe('already-verified')
    expect(firebaseAuthMocks.sendEmailVerification).not.toHaveBeenCalled()
    expect(firebaseAuthMocks.signOut).toHaveBeenCalledTimes(1)
  })

  it('signs out cleanly for logout', async () => {
    firebaseAuthMocks.signOut.mockResolvedValue(undefined)

    await firebaseAuth.signOut()

    expect(firebaseAuthMocks.signOut).toHaveBeenCalledWith(mockAuthState)
  })
})

describe('Google authentication', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthState.currentUser = null
  })

  it('initializes GoogleAuthProvider, signs in with popup, reloads user, and gets a fresh ID token', async () => {
    const googleUser = {
      uid: 'g1',
      email: 'alex.google@example.com',
      displayName: 'Alex Google',
      emailVerified: true,
      providerData: [{ providerId: 'google.com' }],
      reload: vi.fn().mockResolvedValue(undefined),
      getIdToken: vi.fn().mockResolvedValue('fresh-google-token'),
    }
    mockAuthState.currentUser = googleUser
    firebaseAuthMocks.signInWithPopup.mockResolvedValue({ user: googleUser })

    const session = await firebaseAuth.signInWithGoogle()

    expect(firebaseAuthMocks.GoogleAuthProvider).toHaveBeenCalledTimes(1)
    expect(firebaseAuthMocks.signInWithPopup).toHaveBeenCalledWith(
      mockAuthState,
      expect.objectContaining({ providerId: 'google.com' }),
    )
    expect(googleUser.reload).toHaveBeenCalledTimes(1)
    expect(googleUser.getIdToken).toHaveBeenCalledWith(true)
    expect(firebaseAuthMocks.sendEmailVerification).not.toHaveBeenCalled()
    expect(session).toEqual({
      accessToken: 'fresh-google-token',
      user: {
        id: 'g1',
        email: 'alex.google@example.com',
        displayName: 'Alex Google',
        emailVerified: true,
        providerId: 'google.com',
      },
    })
  })

  it('restores Google user session and updates auth state via onAuthStateChange', async () => {
    const googleUser = {
      uid: 'g2',
      email: 'restored@example.com',
      displayName: 'Restored Google',
      emailVerified: false,
      providerData: [{ providerId: 'google.com' }],
      reload: vi.fn().mockResolvedValue(undefined),
      getIdToken: vi.fn().mockResolvedValue('restored-google-token'),
    }
    mockAuthState.currentUser = googleUser

    const restored = await firebaseAuth.getSession()
    expect(restored?.accessToken).toBe('restored-google-token')
    expect(restored?.user.providerId).toBe('google.com')
    expect(firebaseAuthMocks.signOut).not.toHaveBeenCalled()

    const unsubscribe = vi.fn()
    firebaseAuthMocks.onAuthStateChanged.mockImplementation((_auth, cb) => {
      cb(googleUser)
      return unsubscribe
    })

    const stateCallback = vi.fn()
    const unsub = firebaseAuth.onAuthStateChange(stateCallback)
    await vi.waitFor(() => {
      expect(stateCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          accessToken: 'restored-google-token',
          user: expect.objectContaining({ id: 'g2', providerId: 'google.com' }),
        }),
      )
    })
    expect(unsub).toBe(unsubscribe)
  })

  it('maps Google popup and account conflict errors to clear user messages', async () => {
    firebaseAuthMocks.signInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' })
    await expect(firebaseAuth.signInWithGoogle()).rejects.toMatchObject({ code: 'auth/popup-closed-by-user' })

    expect(getAuthErrorMessage({ code: 'auth/popup-closed-by-user' }, 'Google sign-in failed.'))
      .toBe('Google sign-in was cancelled.')
    expect(getAuthErrorMessage({ code: 'auth/popup-blocked' }, 'Google sign-in failed.'))
      .toBe('Please allow popups to sign in with Google.')
    expect(getAuthErrorMessage({ code: 'auth/account-exists-with-different-credential' }, 'Google sign-in failed.'))
      .toBe('An account already exists with this email. Please sign in using your existing method.')
    expect(getAuthErrorMessage({ code: 'auth/network-request-failed' }, 'Google sign-in failed.'))
      .toBe('Unable to reach the authentication service. Check your connection and try again.')
  })
})
