import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { firebaseAuthClient } from './firebase'

export interface AuthUser {
  id: string
  email: string | null
  displayName: string | null
  emailVerified: boolean
  providerId?: string
}

export interface AuthSession {
  accessToken: string
  user: AuthUser
}

export interface AuthAdapter {
  getSession(): Promise<AuthSession | null>
  signUp(email: string, password: string, name: string): Promise<null>
  signIn(email: string, password: string): Promise<AuthSession>
  signInWithGoogle(): Promise<AuthSession>
  resendVerificationEmail(email: string, password: string): Promise<'sent' | 'already-verified'>
  signOut(): Promise<void>
  onAuthStateChange(callback: (session: AuthSession | null) => void): () => void
}

export class EmailNotVerifiedError extends Error {
  readonly code = 'auth/email-not-verified'

  constructor(message = 'Please verify your email before signing in.') {
    super(message)
    this.name = 'EmailNotVerifiedError'
  }
}

export type AuthFormValues = {
  name: string
  email: string
  password: string
  confirmPassword: string
}

function getActionCodeSettings() {
  if (typeof window === 'undefined') return undefined
  return { url: `${window.location.origin}/auth?mode=login` }
}

export function isGoogleUser(user: Pick<User, 'providerData'> | null | undefined): boolean {
  return Boolean(user?.providerData?.some((provider) => provider.providerId === 'google.com'))
}

export function isUserVerifiedOrGoogle(user: Pick<User, 'emailVerified' | 'providerData'> | null | undefined): boolean {
  return Boolean(user && (user.emailVerified || isGoogleUser(user)))
}

async function toAuthSession(user: User, forceRefresh = false): Promise<AuthSession> {
  const accessToken = await user.getIdToken(forceRefresh)
  return {
    accessToken,
    user: {
      id: user.uid,
      email: user.email,
      displayName: user.displayName,
      emailVerified: user.emailVerified,
      providerId: isGoogleUser(user) ? 'google.com' : user.providerData?.[0]?.providerId,
    },
  }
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

function extractErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code.toLowerCase()
  }
  return ''
}

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  const code = extractErrorCode(error)
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
        ? error.message
        : ''
  const normalized = message.toLowerCase()

  if (
    code === 'auth/email-not-verified' ||
    /email not confirmed|verify your email/.test(normalized)
  ) {
    return 'Please verify your email before signing in.'
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    /invalid login credentials|invalid (email|password)|incorrect password|user not found/.test(normalized)
  ) {
    return 'Invalid email or password.'
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid email address.'
  }
  if (code === 'auth/email-already-in-use' || /already registered|already exists|email.*already/.test(normalized)) {
    return 'An account with this email already exists. Sign in instead.'
  }
  if (code === 'auth/weak-password') {
    return 'Your password must be at least 8 characters.'
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled. Contact support for help.'
  }
  if (code === 'auth/too-many-requests' || /rate limit|too many requests/.test(normalized)) {
    return 'Too many attempts. Please wait a minute and try again.'
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled.'
  }
  if (code === 'auth/popup-blocked') {
    return 'Please allow popups to sign in with Google.'
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email. Please sign in using your existing method.'
  }
  if (code === 'auth/network-request-failed' || /failed to fetch|networkerror|network request failed/.test(normalized)) {
    return 'Unable to reach the authentication service. Check your connection and try again.'
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password authentication is not enabled in Firebase Console.'
  }
  if (code === 'auth/unauthorized-continue-uri') {
    return 'This app domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains).'
  }
  if (code === 'auth/invalid-continue-uri' || code === 'auth/missing-continue-uri') {
    return 'The email verification redirect URL is invalid. Check your Firebase configuration.'
  }
  return message || fallback
}

function requireFirebaseAuth() {
  if (!firebaseAuthClient) {
    throw new Error('Firebase is not configured.')
  }
  return firebaseAuthClient
}

export const firebaseAuth: AuthAdapter = {
  async getSession() {
    const auth = requireFirebaseAuth()
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady()
    }
    const user = auth.currentUser
    if (!user) return null
    await user.reload()
    const refreshedUser = auth.currentUser ?? user
    if (!isUserVerifiedOrGoogle(refreshedUser)) {
      await signOut(auth)
      return null
    }
    return toAuthSession(refreshedUser)
  },

  async signUp(email, password, name) {
    const auth = requireFirebaseAuth()
    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
    try {
      const displayName = name.trim()
      if (displayName) {
        await updateProfile(credential.user, { displayName })
      }
      await sendEmailVerification(credential.user, getActionCodeSettings())
    } finally {
      // Never leave an unverified user signed in after registration.
      await signOut(auth)
    }
    return null
  },

  async signIn(email, password) {
    const auth = requireFirebaseAuth()
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password)
    await credential.user.reload()
    const refreshedUser = auth.currentUser ?? credential.user
    if (!refreshedUser.emailVerified) {
      await signOut(auth)
      throw new EmailNotVerifiedError()
    }
    // Force-refresh the ID token so the backend sees email_verified: true immediately.
    return toAuthSession(refreshedUser, true)
  },

  async signInWithGoogle() {
    const auth = requireFirebaseAuth()
    const provider = new GoogleAuthProvider()
    const result = await signInWithPopup(auth, provider)
    const user = result.user
    if (!user) {
      throw new Error('Unable to complete Google sign-in.')
    }
    if (typeof user.reload === 'function') {
      await user.reload()
    }
    const refreshedUser = auth.currentUser ?? user
    if (!refreshedUser) {
      throw new Error('Unable to complete Google sign-in.')
    }
    return toAuthSession(refreshedUser, true)
  },

  async resendVerificationEmail(email, password) {
    const auth = requireFirebaseAuth()
    const normalizedEmail = email.trim().toLowerCase()
    const current = auth.currentUser
    const user =
      current && current.email?.toLowerCase() === normalizedEmail
        ? current
        : (await signInWithEmailAndPassword(auth, email.trim(), password)).user
    try {
      await user.reload()
      const refreshedUser = auth.currentUser ?? user
      if (refreshedUser.emailVerified) {
        return 'already-verified'
      }
      await sendEmailVerification(refreshedUser, getActionCodeSettings())
      return 'sent'
    } finally {
      // Keep unverified users signed out until they click the verification link.
      await signOut(auth)
    }
  },

  async signOut() {
    const auth = requireFirebaseAuth()
    await signOut(auth)
  },

  onAuthStateChange(callback) {
    const auth = requireFirebaseAuth()
    return onAuthStateChanged(auth, (user) => {
      if (!user || !isUserVerifiedOrGoogle(user)) {
        callback(null)
        return
      }
      void toAuthSession(user)
        .then((session) => callback(session))
        .catch(() => callback(null))
    })
  },
}

export async function signInWithGoogle(): Promise<AuthSession> {
  return firebaseAuth.signInWithGoogle()
}
