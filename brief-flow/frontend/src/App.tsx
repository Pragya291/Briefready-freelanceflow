import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import axios from 'axios'
import './App.css'
import {
  checkBackendHealth,
  getApiErrorMessage,
  isFirebaseConfigured,
} from './services/api'
import {
  EmailNotVerifiedError,
  firebaseAuth,
  getAuthErrorMessage,
  validateAuthForm,
  type AuthSession,
} from './services/auth'
import {
  analyzeBrief,
  clearStoredBackendBriefIds,
  createProjectFromBrief,
  forgetBackendBriefId,
  getBrief,
  getStoredBackendBriefIds,
  saveBrief,
  toBriefSavePayload,
  toBriefUpdatePayload,
  toFrontendBrief,
  updateBriefRecord,
} from './services/briefService'
import {
  createClient as createClientRecord,
  createTaskRecord,
  deleteTaskRecord,
  listClients,
  listProjects,
  listTasks,
  mapBackendProjectToFrontend,
  mapBackendTaskToFrontend,
  mapFrontendProjectStatusToBackend,
  mapFrontendTaskPriorityToBackend,
  mapFrontendTaskStatusToBackend,
  updateClient as updateClientRecord,
  updateProjectRecord,
  updateTaskRecord,
  type ClientRecord,
} from './services/projectService'
import {
  EXAMPLE_REQUEST,
  PREFS_KEY,
  THEME_KEY,
  formatCompactCurrency,
  formatCurrency,
  formatHms,
  formatHoursCompact,
  formatShortDate,
  getBriefLifecycle,
  type ActivityItem,
  type ActivityKind,
  type Brief,
  type InvoiceStatus,
  type Project,
  type ProjectStatus,
  type Store,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from './utils/demoData'

const iconPaths: Record<string, ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
  folder: <><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></>,
  tasks: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="m3.5 6 1.5 1.5 2.5-2.5M3.5 12 5 13.5 7.5 11M3.5 18 5 19.5 7.5 17" /></>,
  invoice: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M12 11v6M9.5 13.5h5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2z" /><path d="m19 14 1.1 2.9L23 18l-2.9 1.1L19 22l-1.1-2.9L15 18l2.9-1.1z" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  close: <><path d="m18 6-12 12M6 6l12 12" /></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
  chevron: <path d="m9 18 6-6-6-6" />,
  copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
  edit: <><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z" /></>,
  trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></>,
  play: <path d="m8 5 12 7-12 7z" />,
  pause: <><path d="M8 5h3v14H8zM15 5h3v14h-3z" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9a2.5 2.5 0 1 1 4.7 1.2c-.8 1.2-2.3 1.3-2.3 3M12 17h.01" /></>,
  bolt: <path d="m13 2-3 9H5l6 11 3-9h5z" />,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
  moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />,
  grip: <><circle cx="9" cy="5" r="1" /><circle cx="15" cy="5" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="19" r="1" /><circle cx="15" cy="19" r="1" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a14 14 0 0 1-3.1 3.9M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10.7 10.7 0 0 0 3-.4" /></>,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  alert: <><path d="M10.3 3.9 1.8 18.2A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>,
  message: <><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></>,
  box: <><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5M12 22V12" /></>,
  mail: <><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></>,
  refresh: <><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M8 16H3v5" /></>,
  shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></>,
  currency: <><path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a4.5 4.5 0 0 0 0-9" /></>,
  lock: <><rect width="18" height="11" x="3" y="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  rocket: <><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" /><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" /></>,
}

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {iconPaths[name] ?? iconPaths.file}
    </svg>
  )
}

function computeCompleteness(brief: Brief): number {
  const positive = brief.confirmed.length + brief.deliverables.length + brief.questions.length
  const gaps = brief.unclear.length + brief.missing.length
  const raw = Math.round((positive / Math.max(1, positive + gaps)) * 100)
  return brief.status === 'Confirmed' ? Math.max(88, Math.min(98, raw + 14)) : Math.max(58, Math.min(94, raw + 10))
}

function emptyStore(): Store {
  return { briefs: [], projects: [], activities: [] }
}

function readPreferences() {
  try {
    const saved = localStorage.getItem(PREFS_KEY)
    if (saved) {
      return {
        clientName: 'Demo Client',
        clientEmail: 'client@example.com',
        ...(JSON.parse(saved) as { clientName?: string; clientEmail?: string }),
      }
    }
  } catch (error) {
    console.error('Could not load saved BriefFlow preferences.', error)
  }
  return { clientName: 'Demo Client', clientEmail: 'client@example.com' }
}

function readTheme(): 'dark' | 'light' {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

function getProjectHealth(project: Project, currentDate: Date): { status: ProjectStatus; tone: 'green' | 'amber' | 'red' } {
  if (project.status === 'Completed') return { status: 'Completed', tone: 'green' }
  if (project.status === 'On Hold') return { status: 'On Hold', tone: 'amber' }
  if (project.status === 'At Risk') return { status: 'At Risk', tone: 'red' }
  const done = project.tasks.filter((t) => t.status === 'Completed').length
  const progress = project.tasks.length ? Math.round((done / project.tasks.length) * 100) : 0
  const overdue = project.tasks.some((t) => t.status === 'Overdue')
  const pastDue = project.deadline ? new Date(`${project.deadline}T23:59:59`) < currentDate && progress < 100 : false
  if (overdue || pastDue) return { status: 'At Risk', tone: 'red' }
  return { status: 'On Track', tone: 'green' }
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

function AppRoutes() {
  const location = useLocation()
  const navigate = useNavigate()
  const [authSession, setAuthSession] = useState<AuthSession | null>(null)
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured)
  const [store, setStore] = useState<Store>(emptyStore)
  const authenticatedUserId = useRef<string | null>(null)
  const [backendClients, setBackendClients] = useState<ClientRecord[]>([])
  const [theme, setTheme] = useState<'dark' | 'light'>(readTheme)
  const [activeProjectId, setActiveProjectId] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [readNotificationFingerprint, setReadNotificationFingerprint] = useState('')
  const [logoutDialog, setLogoutDialog] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [scopeModalOpen, setScopeModalOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [search, setSearch] = useState('')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Website')
  const [deadline, setDeadline] = useState('')
  const [request, setRequest] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisProgress, setAnalysisProgress] = useState(0)
  const [analysisError, setAnalysisError] = useState('')
  const [activeBriefId, setActiveBriefId] = useState('')
  const [briefLoading, setBriefLoading] = useState(false)
  const [savingBrief, setSavingBrief] = useState(false)
  const [approvingBrief, setApprovingBrief] = useState(false)
  const [creatingProject, setCreatingProject] = useState(false)
  const [reanalyzing, setReanalyzing] = useState(false)
  const [workspaceLoading, setWorkspaceLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [approvalStage, setApprovalStage] = useState<number | null>(null)
  const [draggingItem, setDraggingItem] = useState<{ field: string; index: number } | null>(null)
  const [workspaceTab, setWorkspaceTab] = useState('Overview')
  const [taskDraft, setTaskDraft] = useState('')
  const [taskPriorityDraft, setTaskPriorityDraft] = useState<TaskPriority>('Medium')
  const [editTaskId, setEditTaskId] = useState('')
  const [editTaskTitle, setEditTaskTitle] = useState('')
  const [invoiceOpen, setInvoiceOpen] = useState(false)
  const [invoiceProjectId, setInvoiceProjectId] = useState('')
  const [invoiceName, setInvoiceName] = useState('')
  const [invoiceAmount, setInvoiceAmount] = useState('')
  const [invoiceDue, setInvoiceDue] = useState('')
  const [preferences, setPreferences] = useState(readPreferences)
  const { clientName, clientEmail } = preferences
  const setClientName = (value: string) => setPreferences((current) => ({ ...current, clientName: value }))
  const setClientEmail = (value: string) => setPreferences((current) => ({ ...current, clientEmail: value }))
  const [settingsSaved, setSettingsSaved] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const isAuthenticated = Boolean(
    authSession?.accessToken &&
      (authSession.user.emailVerified || authSession.user.providerId === 'google.com'),
  )
  const activeAccountName =
    authSession?.user?.displayName ||
    authSession?.user?.email?.split('@')[0] ||
    'Account'
  const activeAccountEmail = authSession?.user?.email ?? ''
  const activeWorkspaceLabel = 'BriefFlow Workspace'
  const activeAccountInitials = activeAccountName.slice(0, 2).toUpperCase()

  useEffect(() => {
    if (!isAuthenticated) {
      authenticatedUserId.current = null
      return
    }
    const nextUserId = authSession?.user?.id ?? null
    if (authenticatedUserId.current === nextUserId) return
    const previousUserId = authenticatedUserId.current
    authenticatedUserId.current = nextUserId
    if (previousUserId !== null) {
      setStore(emptyStore())
      setBackendClients([])
      setActiveProjectId('')
      clearStoredBackendBriefIds()
    }
  }, [authSession?.user?.id, isAuthenticated])

  const refreshFreelanceFlowWorkspace = useCallback(async () => {
    if (!isFirebaseConfigured) return
    setWorkspaceLoading(true)
    try {
      const [clientsData, projectsData, tasksData] = await Promise.all([
        listClients(100, 0),
        listProjects(100, 0),
        listTasks(undefined, 100, 0),
      ])
      setBackendClients(clientsData)
      const clientLookup = new Map(clientsData.map((c) => [c.id, c]))
      const tasksByProject = new Map<string, Task[]>()
      tasksData.forEach((taskRow) => {
        const mapped = mapBackendTaskToFrontend(taskRow)
        const existing = tasksByProject.get(taskRow.project_id) ?? []
        existing.push(mapped)
        tasksByProject.set(taskRow.project_id, existing)
      })
      const mappedProjects = projectsData.map((projRow) => {
        const briefMatch = typeof projRow.description === 'string'
          ? projRow.description.match(/Source Brief ID:\s*([0-9a-f-]+)/i)
          : null
        return mapBackendProjectToFrontend(projRow, tasksByProject.get(projRow.id) ?? [], clientLookup, {
          briefId: briefMatch?.[1],
        })
      })
      setStore((prev) => ({
        ...prev,
        projects: mappedProjects,
      }))
      setActiveProjectId((prevId) =>
        mappedProjects.some((p) => p.id === prevId) ? prevId : (mappedProjects[0]?.id ?? ''),
      )
    } catch (error) {
      setToast(getApiErrorMessage(error, 'Unable to load FreelanceFlow workspace data.'))
    } finally {
      setWorkspaceLoading(false)
    }
  }, [])

  // Restore the persisted Firebase Auth session (verified users only) before rendering private routes.
  useEffect(() => {
    if (!isFirebaseConfigured) return
    let mounted = true
    let sessionUpdatedByListener = false
    const unsubscribe = firebaseAuth.onAuthStateChange((nextSession) => {
      if (!mounted) return
      sessionUpdatedByListener = true
      setAuthSession(nextSession)
      if (!nextSession) {
        setStore(emptyStore())
        setBackendClients([])
        setActiveProjectId('')
        clearStoredBackendBriefIds()
      }
      setAuthReady(true)
    })
    void firebaseAuth.getSession().then((session) => {
      if (!mounted || sessionUpdatedByListener) return
      setAuthSession(session)
      setAuthReady(true)
    }).catch((error: unknown) => {
      console.error('Could not restore the Firebase session.', error)
      if (!mounted || sessionUpdatedByListener) return
      setAuthSession(null)
      setAuthReady(true)
    })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  // Hydrate saved BriefReady briefs from GET /api/brief/{brief_id} on load/refresh when authenticated.
  useEffect(() => {
    if (!isAuthenticated && isFirebaseConfigured) return
    let cancelled = false
    const hydrateBackendBriefs = async () => {
      const health = await checkBackendHealth()
      if (cancelled || !health) return
      const storedIds = getStoredBackendBriefIds()
      if (storedIds.length === 0) return
      const results = await Promise.allSettled(storedIds.map((id) => getBrief(id)))
      if (cancelled) return
      const fetched: Brief[] = []
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          fetched.push(toFrontendBrief(result.value))
        } else if (axios.isAxiosError(result.reason) && result.reason.response?.status === 404) {
          forgetBackendBriefId(storedIds[index])
        }
      })
      if (fetched.length > 0) {
        setStore((prev) => {
          const fetchedById = new Map(fetched.map((b) => [b.id, b]))
          const remaining = prev.briefs.filter((b) => !fetchedById.has(b.id) && !fetchedById.has(b.backendId ?? ''))
          const mergedFetched = fetched.map((b) => {
            const prevMatch = prev.briefs.find((old) => old.id === b.id || old.backendId === b.id)
            return prevMatch
              ? {
                  ...b,
                  category: prevMatch.category || b.category,
                  deadline: prevMatch.deadline || b.deadline,
                  projectId: prevMatch.projectId ?? b.projectId,
                }
              : b
          })
          return {
            ...prev,
            briefs: [...mergedFetched, ...remaining],
          }
        })
      }
    }
    void hydrateBackendBriefs()
    return () => {
      cancelled = true
    }
  }, [isAuthenticated])

  // Hydrate FreelanceFlow projects, tasks, and clients when authenticated via Firebase.
  useEffect(() => {
    if (!isAuthenticated) {
      return
    }
    void refreshFreelanceFlowWorkspace()
  }, [isAuthenticated, refreshFreelanceFlowWorkspace])

  useEffect(() => {
    try {
      if (isAuthenticated) localStorage.setItem(PREFS_KEY, JSON.stringify(preferences))
    } catch (error) {
      console.error('Could not save BriefFlow preferences.', error)
    }
  }, [preferences, isAuthenticated])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#17171C' : '#FAF8F5')
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timeout)
  }, [toast])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const activeBrief = store.briefs.find((brief) => brief.id === activeBriefId)
  const currentProject = store.projects.find((project) => project.id === activeProjectId) ?? store.projects[0]
  const route = location.pathname

  const pageTitle = route.startsWith('/dashboard')
    ? 'Dashboard'
    : route.startsWith('/create')
      ? activeBrief
        ? 'Brief Review'
        : 'Create Brief'
      : route.startsWith('/briefs')
        ? 'My Briefs'
        : route.startsWith('/projects/workspace')
          ? currentProject?.name || 'Project Workspace'
          : route.startsWith('/projects')
            ? 'Projects'
            : route.startsWith('/tasks')
              ? 'Tasks'
              : route.startsWith('/clients')
                ? 'Clients'
                : route.startsWith('/time-tracking')
                  ? 'Time Tracking'
                  : route.startsWith('/invoices')
                    ? 'Invoices'
                    : 'Settings'

  const workspaceNav = [
    ['Dashboard', '/dashboard', 'grid'],
    ['Create Brief', '/create', 'plus'],
    ['My Briefs', '/briefs', 'file'],
  ] as const

  const freelanceFlowNav = [
    ['Projects', '/projects', 'folder'],
    ['Tasks', '/tasks', 'tasks'],
    ['Clients', '/clients', 'users'],
    ['Time Tracking', '/time-tracking', 'clock'],
    ['Invoices', '/invoices', 'invoice'],
  ] as const

  const notifications = [
    ...store.briefs.slice(0, 2).map((brief) => ({
      id: brief.id,
      title: brief.status === 'Confirmed' ? 'Brief approved' : 'Brief ready for review',
      detail: brief.title,
      path: '/briefs',
    })),
    ...store.projects.slice(0, 2).map((project) => ({
      id: project.id,
      title: 'FreelanceFlow project active',
      detail: project.name,
      path: '/projects',
    })),
  ]
  const notificationFingerprint = notifications.map((item) => item.id).join('|')

  useEffect(() => {
    const dismissOverlays = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false)
        setNotificationsOpen(false)
        setLogoutDialog(false)
        setInvoiceOpen(false)
        setScopeModalOpen(false)
      }
    }
    document.addEventListener('keydown', dismissOverlays)
    return () => document.removeEventListener('keydown', dismissOverlays)
  }, [])

  const recordActivity = (kind: ActivityKind, titleText: string, detail: string) => {
    const item: ActivityItem = {
      id: crypto.randomUUID(),
      kind,
      title: titleText,
      detail,
      timeLabel: 'Just now',
    }
    setStore((prev) => ({
      ...prev,
      activities: [item, ...(prev.activities ?? [])].slice(0, 12),
    }))
  }

  const kpis = useMemo(() => {
    const allTasks = store.projects.flatMap((p) => p.tasks)
    const completedTasks = allTasks.filter((t) => t.status === 'Completed').length
    const tasksDue = allTasks.filter((t) => t.status !== 'Completed').length
    const pendingBriefs = store.briefs.filter((b) => b.status === 'Draft').length
    const completionRate = allTasks.length
      ? Math.round((completedTasks / allTasks.length) * 100)
      : store.briefs.length
        ? Math.round((store.briefs.filter((b) => b.status === 'Confirmed').length / store.briefs.length) * 100)
        : 0

    return [
      { label: 'Active Projects', value: `${store.projects.length}`, icon: 'folder', tone: 'purple', foot: 'FreelanceFlow workspaces' },
      { label: 'Pending Briefs', value: `${pendingBriefs}`, icon: 'clock', tone: 'amber', foot: 'Awaiting review & approval' },
      { label: 'Tasks Due', value: `${tasksDue}`, icon: 'bolt', tone: 'lavender', foot: 'Across active deliverables' },
      { label: 'Completion Rate', value: `${completionRate}%`, icon: 'check', tone: 'green', foot: allTasks.length ? `${completedTasks} of ${allTasks.length} tasks done` : 'Overall progress' },
    ]
  }, [store.briefs, store.projects])

  const updateBrief = (id: string, changes: Partial<Brief>) =>
    setStore((prev) => ({
      ...prev,
      briefs: prev.briefs.map((brief) => (brief.id === id ? { ...brief, ...changes } : brief)),
    }))

  const updateProjectById = (projectId: string, changes: Partial<Project>, syncBackend = false) => {
    setStore((prev) => ({
      ...prev,
      projects: prev.projects.map((project) => (project.id === projectId ? { ...project, ...changes } : project)),
    }))
    if (!syncBackend || !isAuthenticated) return
    const target = store.projects.find((p) => p.id === projectId)
    if (!target?.isBackendSynced) return
    const patch: Record<string, unknown> = {}
    if (changes.name !== undefined) patch.name = changes.name
    if (changes.description !== undefined) patch.description = changes.description
    if (changes.deadline !== undefined) patch.deadline = changes.deadline || null
    if (changes.status !== undefined) patch.status = mapFrontendProjectStatusToBackend(changes.status)
    if (Object.keys(patch).length === 0) return
    void updateProjectRecord(projectId, patch).catch((error) => {
      setToast(getApiErrorMessage(error, 'Failed to update project.'))
      void refreshFreelanceFlowWorkspace()
    })
  }

  const updateProject = (changes: Partial<Project>, syncBackend = false) => {
    if (!currentProject) return
    updateProjectById(currentProject.id, changes, syncBackend)
  }

  const navigateTo = (path: string) => {
    setMobileOpen(false)
    navigate(path)
  }

  const openBriefById = async (id: string) => {
    setActiveBriefId(id)
    setEditing(false)
    setApprovalStage(null)
    navigateTo('/create')
    const localMatch = store.briefs.find((b) => b.id === id)
    const backendId = localMatch?.backendId ?? (getStoredBackendBriefIds().includes(id) ? id : undefined)
    if (!backendId) return
    setBriefLoading(true)
    try {
      const saved = await getBrief(backendId)
      const mapped = toFrontendBrief(saved, localMatch)
      setStore((prev) => ({
        ...prev,
        briefs: prev.briefs.some((b) => b.id === mapped.id || b.backendId === mapped.id)
          ? prev.briefs.map((b) => (b.id === mapped.id || b.backendId === mapped.id ? mapped : b))
          : [mapped, ...prev.briefs],
      }))
      setActiveBriefId(mapped.id)
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        forgetBackendBriefId(backendId)
      }
      setToast(getApiErrorMessage(error, 'Could not refresh brief from server.'))
    } finally {
      setBriefLoading(false)
    }
  }

  const analyze = async (event: FormEvent) => {
    event.preventDefault()
    if (analyzing) return
    if (request.trim().length < 20) {
      setAnalysisError('Add a little more detail to the client request (at least 20 characters).')
      setToast('Add a little more detail to the client request (at least 20 characters).')
      return
    }
    setAnalysisError('')
    setAnalyzing(true)
    setAnalysisProgress(12)
    const progressTimer = window.setInterval(
      () => setAnalysisProgress((current) => Math.min(current + 10, 88)),
      350,
    )
    try {
      const structured = await analyzeBrief(request)
      setAnalysisProgress(92)
      const derivedTitle =
        title.trim() ||
        structured.confirmed_requirements[0]?.slice(0, 120) ||
        `${category} Brief`

      let finalBrief: Brief
      try {
        const saved = await saveBrief({
          title: derivedTitle,
          client_name: clientName.trim() || null,
          status: 'draft',
          original_request: structured.original_request,
          confirmed_requirements: structured.confirmed_requirements,
          unclear_requirements: structured.unclear_requirements,
          missing_decisions: structured.missing_decisions,
          deliverables: structured.deliverables,
          client_questions: structured.client_questions,
          canonical_brief: structured.canonical_brief ?? null,
        })
        finalBrief = toFrontendBrief(saved, { category, deadline, clientName })
        setToast('BriefReady AI analyzed and saved your brief.')
      } catch (saveError) {
        finalBrief = {
          id: crypto.randomUUID(),
          isBackendSynced: false,
          backendStatus: 'draft',
          title: derivedTitle,
          clientName: clientName.trim() || 'Demo Client',
          category,
          deadline,
          original: structured.original_request,
          confirmed: structured.confirmed_requirements,
          unclear: structured.unclear_requirements,
          missing: structured.missing_decisions,
          deliverables: structured.deliverables,
          questions: structured.client_questions,
          status: 'Draft',
          lifecycle: 'Analyzed',
          createdAt: new Date().toISOString(),
        }
        setToast(getApiErrorMessage(saveError, 'Brief analyzed, but saving failed. Click Save brief to retry.'))
      }

      const clarifyItem: ActivityItem = {
        id: crypto.randomUUID(),
        kind: 'clarification',
        title: 'AI brief analyzed',
        detail: `${finalBrief.title} · ${finalBrief.unclear.length} unclear items flagged`,
        timeLabel: 'Just now',
      }
      setStore((prev) => ({
        ...prev,
        briefs: [finalBrief, ...prev.briefs],
        activities: [clarifyItem, ...(prev.activities ?? [])].slice(0, 12),
      }))
      setAnalysisProgress(100)
      setActiveBriefId(finalBrief.id)
      setEditing(false)
      setApprovalStage(null)
    } catch (error) {
      const message = getApiErrorMessage(error, 'BriefReady analysis failed. Please try again.')
      setAnalysisError(message)
      setToast(message)
      setAnalysisProgress(0)
    } finally {
      window.clearInterval(progressTimer)
      setAnalyzing(false)
    }
  }

  const startNewBrief = () => {
    setRequest('')
    setTitle('')
    setDeadline('')
    setAnalysisError('')
    setActiveBriefId('')
    setEditing(false)
    setApprovalStage(null)
    navigateTo('/create')
  }

  const saveActiveBrief = async () => {
    if (!activeBrief || savingBrief) return
    setSavingBrief(true)
    try {
      const saved = activeBrief.backendId
        ? await updateBriefRecord(activeBrief.backendId, toBriefUpdatePayload(activeBrief))
        : await saveBrief(toBriefSavePayload(activeBrief, activeBrief.status === 'Confirmed' ? 'approved' : 'draft'))
      const mapped = toFrontendBrief(saved, activeBrief)
      setStore((prev) => ({
        ...prev,
        briefs: prev.briefs.map((b) => (b.id === activeBrief.id ? mapped : b)),
      }))
      setActiveBriefId(mapped.id)
      setEditing(false)
      setToast('Brief changes saved.')
    } catch (error) {
      setToast(getApiErrorMessage(error, 'Unable to save brief changes.'))
    } finally {
      setSavingBrief(false)
    }
  }

  const confirmBrief = async () => {
    if (!activeBrief || approvingBrief || creatingProject) return
    const existingProject = store.projects.find(
      (p) =>
        p.briefId === activeBrief.id ||
        p.id === activeBrief.projectId ||
        (activeBrief.backendId && p.description.includes(`Source Brief ID: ${activeBrief.backendId}`)),
    )
    if (existingProject) {
      setActiveProjectId(existingProject.id)
      setWorkspaceTab('Overview')
      navigateTo('/projects/workspace')
      return
    }
    if (activeBrief.backendStatus === 'converted') {
      await refreshFreelanceFlowWorkspace()
      setToast('This brief has already been converted into a FreelanceFlow project.')
      return
    }

    setApprovingBrief(true)
    let approvedBrief: Brief | null = null
    try {
      const saved = activeBrief.backendId
        ? await updateBriefRecord(activeBrief.backendId, {
            ...toBriefUpdatePayload(activeBrief),
            status: 'approved',
          })
        : await saveBrief(toBriefSavePayload(activeBrief, 'approved'))
      approvedBrief = toFrontendBrief(saved, activeBrief)
      setStore((prev) => ({
        ...prev,
        briefs: prev.briefs.map((b) => (b.id === activeBrief.id ? approvedBrief! : b)),
      }))
      setActiveBriefId(approvedBrief.id)
      recordActivity('approved', 'Brief approved', `${approvedBrief.title} · ${approvedBrief.clientName || clientName}`)
    } catch (error) {
      setToast(getApiErrorMessage(error, 'Unable to approve brief. Please try again.'))
      setApprovingBrief(false)
      return
    }
    setApprovingBrief(false)
    await createProject(true, approvedBrief)
  }

  const regenerateBrief = async () => {
    if (!activeBrief || reanalyzing) return
    setReanalyzing(true)
    try {
      const structured = await analyzeBrief(activeBrief.original)
      if (activeBrief.backendId) {
        const saved = await updateBriefRecord(activeBrief.backendId, {
          confirmed_requirements: structured.confirmed_requirements,
          unclear_requirements: structured.unclear_requirements,
          missing_decisions: structured.missing_decisions,
          deliverables: structured.deliverables,
          client_questions: structured.client_questions,
        })
        const mapped = toFrontendBrief(saved, activeBrief)
        setStore((prev) => ({
          ...prev,
          briefs: prev.briefs.map((b) => (b.id === activeBrief.id ? mapped : b)),
        }))
        setActiveBriefId(mapped.id)
      } else {
        updateBrief(activeBrief.id, {
          confirmed: structured.confirmed_requirements,
          unclear: structured.unclear_requirements,
          missing: structured.missing_decisions,
          deliverables: structured.deliverables,
          questions: structured.client_questions,
          lifecycle: activeBrief.status === 'Confirmed' ? 'Approved' : 'Reviewed',
        })
      }
      setToast('BriefReady AI refreshed the analysis from your original request.')
    } catch (error) {
      setToast(getApiErrorMessage(error, 'Unable to re-analyze this brief.'))
    } finally {
      setReanalyzing(false)
    }
  }

  const createProject = async (showTransition = true, briefOverride?: Brief) => {
    const targetBrief = briefOverride ?? activeBrief
    if (!targetBrief || creatingProject) return
    const existingProject = store.projects.find(
      (p) =>
        p.briefId === targetBrief.id ||
        p.id === targetBrief.projectId ||
        (targetBrief.backendId && p.description.includes(`Source Brief ID: ${targetBrief.backendId}`)),
    )
    if (existingProject) {
      setActiveProjectId(existingProject.id)
      setWorkspaceTab('Overview')
      navigateTo('/projects/workspace')
      return
    }
    if (targetBrief.backendStatus === 'converted') {
      await refreshFreelanceFlowWorkspace()
      setToast('This brief has already been converted into a FreelanceFlow project.')
      return
    }

    setCreatingProject(true)
    try {
      let briefId = targetBrief.backendId
      const currentBackendStatus = targetBrief.backendStatus

      if (!briefId) {
        const saved = await saveBrief(toBriefSavePayload(targetBrief, 'approved'))
        briefId = saved.id
        const mappedSaved = toFrontendBrief(saved, targetBrief)
        setStore((prev) => ({
          ...prev,
          briefs: prev.briefs.map((b) => (b.id === targetBrief.id ? mappedSaved : b)),
        }))
        setActiveBriefId(saved.id)
      } else if (currentBackendStatus !== 'approved') {
        const approved = await updateBriefRecord(briefId, {
          ...toBriefUpdatePayload(targetBrief),
          status: 'approved',
        })
        const mappedApproved = toFrontendBrief(approved, targetBrief)
        setStore((prev) => ({
          ...prev,
          briefs: prev.briefs.map((b) => (b.id === targetBrief.id ? mappedApproved : b)),
        }))
      }

      const resolvedClientName = targetBrief.clientName?.trim() || clientName.trim()
      if (!targetBrief.clientId && !resolvedClientName) {
        setApprovalStage(null)
        setToast('Brief approved, but a client name or client ID is required to create the FreelanceFlow project.')
        return
      }

      const budgetMatch = targetBrief.original.match(/(?:₹|\$|€|£|INR\s*|USD\s*)\s*[0-9][0-9,]*(?:\.[0-9]+)?/i)
      const parsedBudget = budgetMatch
        ? Number(budgetMatch[0].replace(/[^\d.]/g, ''))
        : Number.NaN
      const explicitBudget = Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : undefined

      if (showTransition) setApprovalStage(1)
      const result = await createProjectFromBrief(briefId, {
        project_name: targetBrief.title,
        ...(targetBrief.clientId ? { client_id: targetBrief.clientId } : {}),
        ...(resolvedClientName ? { client_name: resolvedClientName } : {}),
        status: 'ON_HOLD',
        ...(explicitBudget !== undefined ? { budget: explicitBudget } : {}),
        deadline: targetBrief.deadline || null,
      })

      if (showTransition) setApprovalStage(2)
      const mappedTasks = result.tasks.map((taskRow) => mapBackendTaskToFrontend(taskRow))
      const mappedProject = mapBackendProjectToFrontend(result.project, mappedTasks, undefined, {
        clientName: resolvedClientName || 'Client',
        clientEmail: clientEmail || '',
        briefId,
      })

      setActiveProjectId(mappedProject.id)
      setWorkspaceTab('Overview')
      setStore((prev) => ({
        ...prev,
        briefs: prev.briefs.map((b) =>
          b.id === targetBrief.id || b.backendId === briefId
            ? {
                ...b,
                id: briefId,
                backendId: briefId,
                isBackendSynced: true,
                status: 'Confirmed',
                backendStatus: result.brief_status,
                lifecycle: 'Project Created',
                projectId: mappedProject.id,
              }
            : b,
        ),
        projects: [mappedProject, ...prev.projects.filter((p) => p.id !== mappedProject.id)],
        activities: [
          {
            id: crypto.randomUUID(),
            kind: 'project' as const,
            title: 'Project created',
            detail: `${mappedProject.name} · ${result.tasks_created} tasks generated`,
            timeLabel: 'Just now',
          },
          ...(prev.activities ?? []),
        ].slice(0, 12),
      }))

      await refreshFreelanceFlowWorkspace()

      if (showTransition) {
        window.setTimeout(() => setApprovalStage(3), 260)
        window.setTimeout(() => setApprovalStage(4), 560)
        setToast('Brief approved and FreelanceFlow project created.')
      } else {
        setToast('Brief approved and FreelanceFlow project created.')
        navigateTo('/projects/workspace')
      }
    } catch (error) {
      setApprovalStage(null)
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        setToast('Brief approved. Sign in with a connected account to create the FreelanceFlow project.')
      } else {
        setToast(
          getApiErrorMessage(
            error,
            briefOverride
              ? 'Brief was approved, but creating the FreelanceFlow project failed. Click retry to try again.'
              : 'Unable to create project from this brief.',
          ),
        )
      }
    } finally {
      setCreatingProject(false)
    }
  }

  const copyBrief = async () => {
    if (!activeBrief) return
    const text = `PROJECT BRIEF — ${activeBrief.title}\n\nConfirmed requirements\n${activeBrief.confirmed.map((item) => `• ${item}`).join('\n')}\n\nUnclear wording\n${activeBrief.unclear.map((item) => `• ${item}`).join('\n')}\n\nMissing decisions\n${activeBrief.missing.map((item) => `• ${item}`).join('\n')}\n\nDeliverables\n${activeBrief.deliverables.map((item) => `• ${item}`).join('\n')}\n\nQuestions for the client\n${activeBrief.questions.map((item) => `• ${item}`).join('\n')}\n\nOriginal request\n${activeBrief.original}`
    try {
      await navigator.clipboard.writeText(text)
      setToast('Brief copied to clipboard.')
    } catch {
      setToast('Clipboard access is unavailable in this browser.')
    }
  }

  const listEditor = (label: string, values: string[], field: 'confirmed' | 'unclear' | 'missing' | 'deliverables' | 'questions') => {
    if (!activeBrief) return null
    return (
      <div className={`editable-list editable-list-${field}`}>
        <div className="editable-list-head">
          <h4>{label}</h4>
          <span className="section-count-badge">{values.length}</span>
        </div>
        {values.map((value, index) => (
          <div
            className={`edit-line ${draggingItem?.field === field && draggingItem.index === index ? 'dragging-item' : ''}`}
            key={`${field}-${index}`}
            draggable
            onDragStart={() => setDraggingItem({ field, index })}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              if (!draggingItem || draggingItem.field !== field) return
              const reordered = [...values]
              const [moved] = reordered.splice(draggingItem.index, 1)
              reordered.splice(index, 0, moved)
              updateBrief(activeBrief.id, { [field]: reordered, lifecycle: activeBrief.status === 'Confirmed' ? 'Approved' : 'Reviewed' })
              setDraggingItem(null)
            }}
            onDragEnd={() => setDraggingItem(null)}
          >
            <span className="drag-handle" title="Drag to reorder">
              <Icon name="grip" size={15} />
            </span>
            <textarea
              aria-label={`${label} ${index + 1}`}
              value={value}
              onChange={(event) =>
                updateBrief(activeBrief.id, {
                  [field]: values.map((entry, i) => (i === index ? event.target.value : entry)),
                  lifecycle: activeBrief.status === 'Confirmed' ? 'Approved' : 'Reviewed',
                })
              }
            />
            <button
              className="icon-btn danger"
              aria-label={`Remove ${label} ${index + 1}`}
              title="Remove item"
              onClick={() => updateBrief(activeBrief.id, { [field]: values.filter((_, i) => i !== index) })}
            >
              <Icon name="trash" size={16} />
            </button>
          </div>
        ))}
        <button className="text-button" onClick={() => updateBrief(activeBrief.id, { [field]: [...values, ''] })}>
          <Icon name="plus" size={15} /> Add {label.toLowerCase().replace(/s$/, '')}
        </button>
      </div>
    )
  }

  const updateTask = (taskId: string, changes: Partial<Task>, targetProjectId?: string) => {
    const pid = targetProjectId ?? currentProject?.id
    if (!pid) return
    const targetProject = store.projects.find((p) => p.id === pid)
    if (!targetProject) return
    const existingTask = targetProject.tasks.find((t) => t.id === taskId)
    updateProjectById(pid, {
      tasks: targetProject.tasks.map((task) => (task.id === taskId ? { ...task, ...changes } : task)),
    })
    if (changes.status === 'Completed' && existingTask && existingTask.status !== 'Completed') {
      recordActivity('task', `${existingTask.title} completed`, targetProject.name)
    }
    if (isAuthenticated && existingTask?.isBackendSynced) {
      const patch: Record<string, unknown> = {}
      if (changes.title !== undefined) patch.title = changes.title
      if (changes.status !== undefined) patch.status = mapFrontendTaskStatusToBackend(changes.status)
      if (changes.priority !== undefined) patch.priority = mapFrontendTaskPriorityToBackend(changes.priority)
      if (changes.deadline !== undefined) patch.due_date = changes.deadline || null
      if (Object.keys(patch).length > 0) {
        void updateTaskRecord(taskId, patch).catch((error) => {
          setToast(getApiErrorMessage(error, 'Failed to update task.'))
          void refreshFreelanceFlowWorkspace()
        })
      }
    }
  }

  const addTask = async (event: FormEvent, targetProjectId?: string) => {
    event.preventDefault()
    const pid = targetProjectId ?? currentProject?.id
    const cleanTitle = taskDraft.trim()
    if (!cleanTitle || !pid) return
    const targetProject = store.projects.find((p) => p.id === pid)
    if (!targetProject) return

    if (isAuthenticated && targetProject.isBackendSynced) {
      try {
        const created = await createTaskRecord({
          project_id: pid,
          title: cleanTitle,
          status: 'TODO',
          priority: mapFrontendTaskPriorityToBackend(taskPriorityDraft),
          due_date: targetProject.deadline || null,
        })
        const mapped = mapBackendTaskToFrontend(created)
        updateProjectById(pid, {
          tasks: [mapped, ...targetProject.tasks],
        })
        setTaskDraft('')
        setToast('Task added to project.')
      } catch (error) {
        setToast(getApiErrorMessage(error, 'Unable to create task.'))
      }
      return
    }

    updateProjectById(pid, {
      tasks: [
        {
          id: crypto.randomUUID(),
          title: cleanTitle,
          status: 'To Do',
          priority: taskPriorityDraft,
          deadline: targetProject.deadline || undefined,
          assignee: activeAccountName,
        },
        ...targetProject.tasks,
      ],
    })
    setTaskDraft('')
    setToast('Task added to project.')
  }

  const deleteTask = async (projectId: string, taskId: string) => {
    const targetProject = store.projects.find((p) => p.id === projectId)
    if (!targetProject) return
    const existingTask = targetProject.tasks.find((t) => t.id === taskId)
    if (isAuthenticated && existingTask?.isBackendSynced) {
      try {
        await deleteTaskRecord(taskId)
        updateProjectById(projectId, { tasks: targetProject.tasks.filter((t) => t.id !== taskId) })
        setToast('Task deleted.')
      } catch (error) {
        setToast(getApiErrorMessage(error, 'Unable to delete task.'))
      }
      return
    }
    updateProjectById(projectId, { tasks: targetProject.tasks.filter((t) => t.id !== taskId) })
  }

  const openInvoiceModal = (targetProjectId?: string) => {
    setInvoiceProjectId(targetProjectId ?? currentProject?.id ?? store.projects[0]?.id ?? '')
    setInvoiceOpen(true)
  }

  const addInvoice = (event: FormEvent) => {
    event.preventDefault()
    const targetProject = store.projects.find((p) => p.id === (invoiceProjectId || currentProject?.id))
    if (!invoiceName.trim() || !Number(invoiceAmount) || !targetProject) {
      setToast('Select a project and enter an invoice title and amount.')
      return
    }
    const nextNum = `#INV-${String(store.projects.reduce((sum, p) => sum + p.invoices.length, 0) + 1).padStart(3, '0')}`
    const amountNum = Number(invoiceAmount)
    updateProjectById(targetProject.id, {
      invoices: [
        ...targetProject.invoices,
        {
          id: crypto.randomUUID(),
          number: nextNum,
          name: invoiceName.trim(),
          amount: amountNum,
          status: 'Draft',
          due: invoiceDue,
        },
      ],
    })
    recordActivity('invoice', 'Invoice created', `${nextNum} · ${formatCurrency(amountNum)} for ${targetProject.client}`)
    setInvoiceOpen(false)
    setInvoiceName('')
    setInvoiceAmount('')
    setInvoiceDue('')
    setToast(`Invoice ${nextNum} added.`)
  }

  const getSessionElapsed = (project?: Project) => {
    if (!project) return 0
    const baseSession = project.sessionSeconds ?? 0
    const liveDelta = project.timerStartedAt ? Math.max(0, Math.floor((now - Number(project.timerStartedAt)) / 1000)) : 0
    return baseSession + liveDelta
  }

  const startProjectTimer = (project: Project, taskTitle?: string) => {
    if (project.timerStartedAt) return
    updateProjectById(project.id, {
      timerStartedAt: String(Date.now()),
      activeTaskId: project.tasks.find((t) => t.title === taskTitle)?.id ?? project.activeTaskId,
    })
    setToast('Timer started.')
  }

  const pauseProjectTimer = (project: Project) => {
    if (!project.timerStartedAt) return
    const delta = Math.max(0, Math.floor((Date.now() - Number(project.timerStartedAt)) / 1000))
    updateProjectById(project.id, {
      sessionSeconds: (project.sessionSeconds ?? 0) + delta,
      timerStartedAt: undefined,
    })
    setToast('Timer paused.')
  }

  const stopAndSaveProjectTimer = (project: Project, taskTitle?: string) => {
    const sessionTotal = getSessionElapsed(project)
    if (sessionTotal <= 0) {
      updateProjectById(project.id, { timerStartedAt: undefined, sessionSeconds: 0 })
      return
    }
    const label = taskTitle || project.tasks.find((t) => t.id === project.activeTaskId)?.title || 'Project work'
    const entry = {
      id: crypto.randomUUID(),
      taskTitle: label,
      durationSeconds: sessionTotal,
      dateLabel: 'Today',
    }
    updateProjectById(project.id, {
      seconds: project.seconds + sessionTotal,
      sessionSeconds: 0,
      timerStartedAt: undefined,
      timeEntries: [entry, ...(project.timeEntries ?? [])],
    })
    recordActivity('time', `${formatHoursCompact(sessionTotal)} time tracked`, `${label} · ${project.name}`)
    setToast(`${formatHoursCompact(sessionTotal)} logged to ${project.name}.`)
  }

  const currentSessionSeconds = getSessionElapsed(currentProject)
  const currentTotalSeconds = (currentProject?.seconds ?? 0) + currentSessionSeconds
  const timerActive = Boolean(currentProject?.timerStartedAt)
  const shownSession = formatHms(currentSessionSeconds)
  const shownTotal = formatHms(currentTotalSeconds)

  const visibleBriefs = store.briefs.filter((brief) => `${brief.title} ${brief.category} ${brief.status} ${brief.clientName ?? ''}`.toLowerCase().includes(search.toLowerCase()))
  const visibleProjects = store.projects.filter((project) => `${project.name} ${project.client}`.toLowerCase().includes(search.toLowerCase()))

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))

  const signOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await firebaseAuth.signOut()
      setAuthSession(null)
      authenticatedUserId.current = null
      setStore(emptyStore())
      setBackendClients([])
      setActiveProjectId('')
      clearStoredBackendBriefIds()
      setLogoutDialog(false)
      navigateTo('/auth?mode=login')
    } catch (error) {
      setToast(getAuthErrorMessage(error, 'Unable to sign out. Please try again.'))
    } finally {
      setSigningOut(false)
    }
  }

  if (route === '/' || route === '/about') return <Landing navigateTo={navigateTo} theme={theme} toggleTheme={toggleTheme} />
  if (!authReady) return null
  if (route === '/auth') {
    if (authSession) return <Navigate to="/dashboard" replace />
    return (
      <AuthPage
        mode={new URLSearchParams(location.search).get('mode') === 'signup' ? 'signup' : 'login'}
        theme={theme}
        toggleTheme={toggleTheme}
        navigateTo={navigateTo}
        onAuthenticated={setAuthSession}
      />
    )
  }

  if (!authSession) {
    return <Navigate to="/auth?mode=login" replace />
  }

  const isRouteActive = (path: string) => {
    if (path === '/projects') return route === '/projects' || route.startsWith('/projects/workspace')
    return route === path
  }

  return (
    <div className="app-shell">
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <Link to="/dashboard" className="brand-lockup" onClick={() => setMobileOpen(false)}>
          <span className="brand-mark">
            <Icon name="spark" size={20} />
          </span>
          <span>
            Brief<span className="brand-strong">Flow</span>
            <small>AI Requirement Intelligence</small>
          </span>
        </Link>

        <div className="sidebar-scroll">
          <div className="workspace-label">WORKSPACE</div>
          <nav className="side-nav" aria-label="BriefReady Workspace Navigation">
            {workspaceNav.map(([label, path, icon]) => (
              <Link
                key={path}
                to={path}
                onClick={(event) => {
                  setMobileOpen(false)
                  if (label === 'Create Brief') {
                    event.preventDefault()
                    startNewBrief()
                  }
                }}
                className={`nav-link ${isRouteActive(path) ? 'nav-active' : ''}`}
              >
                <Icon name={icon} size={17} />
                <span>{label}</span>
                {label === 'My Briefs' && store.briefs.length > 0 && <span className="nav-count">{store.briefs.length}</span>}
              </Link>
            ))}
          </nav>

          <div className="workspace-label">FREELANCEFLOW</div>
          <nav className="side-nav" aria-label="FreelanceFlow Project Navigation">
            {freelanceFlowNav.map(([label, path, icon]) => (
              <Link
                key={path}
                to={path}
                onClick={() => setMobileOpen(false)}
                className={`nav-link ${isRouteActive(path) ? 'nav-active' : ''}`}
              >
                <Icon name={icon} size={17} />
                <span>{label}</span>
                {label === 'Projects' && store.projects.length > 0 && <span className="nav-count">{store.projects.length}</span>}
              </Link>
            ))}
          </nav>

          <div className="workspace-label">SETTINGS</div>
          <nav className="side-nav" aria-label="Settings Navigation">
            <Link to="/settings" onClick={() => setMobileOpen(false)} className={`nav-link ${isRouteActive('/settings') ? 'nav-active' : ''}`}>
              <Icon name="settings" size={17} />
              <span>Settings</span>
            </Link>
          </nav>
        </div>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="sidebar-layers">
              <div>
                <strong>BriefReady</strong>
                <small>AI Requirement Intelligence</small>
              </div>
              <span className="sidebar-layer-arrow" aria-hidden="true">→</span>
              <div>
                <strong>FreelanceFlow</strong>
                <small>Project Execution</small>
              </div>
            </div>
            <button
              className="help-link"
              onClick={() => navigateTo('/')}
            >
              Product overview <Icon name="arrow" size={14} />
            </button>
          </div>
          <div className="profile-row">
            <span className="avatar">{activeAccountInitials}</span>
            <span className="profile-info">
              <strong>{activeAccountName}</strong>
              <small>{activeWorkspaceLabel}</small>
            </span>
            <button className="icon-btn" title="Settings" aria-label="Open settings" onClick={() => navigateTo('/settings')}>
              <Icon name="settings" size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-btn" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
            <Icon name="menu" />
          </button>
          <div className="breadcrumb">
            {activeWorkspaceLabel} <Icon name="chevron" size={14} />
            <strong>{pageTitle}</strong>
          </div>
          <div className="topbar-right">
            <form
              className="topbar-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault()
                navigateTo(route.startsWith('/projects') ? '/projects' : '/briefs')
              }}
            >
              <Icon name="search" size={16} />
              <input
                aria-label="Search briefs and projects"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search briefs & projects..."
              />
              <kbd>↵</kbd>
            </form>
            <button
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
            </button>
            <div className="topbar-menu-wrap">
              <button
                className={`icon-btn notification-trigger ${notifications.length && readNotificationFingerprint !== notificationFingerprint ? 'has-notification' : ''}`}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  setNotificationsOpen((open) => !open)
                  setProfileOpen(false)
                }}
              >
                <Icon name="bell" size={18} />
                {notifications.length > 0 && readNotificationFingerprint !== notificationFingerprint && <span className="notification-dot" />}
              </button>
              {notificationsOpen && (
                <>
                  <button className="dropdown-dismiss" aria-label="Close notifications" onClick={() => setNotificationsOpen(false)} />
                  <section className="topbar-popover notification-popover">
                    <div className="popover-heading">
                      <span>
                        <strong>Workspace updates</strong>
                        <small>BriefReady &amp; FreelanceFlow</small>
                      </span>
                      <button className="text-button" onClick={() => setReadNotificationFingerprint(notificationFingerprint)}>
                        Mark read
                      </button>
                    </div>
                    {notifications.length ? (
                      notifications.map((item) => (
                        <button
                          className="notification-item"
                          key={`${item.path}-${item.id}`}
                          onClick={() => {
                            setNotificationsOpen(false)
                            navigateTo(item.path)
                          }}
                        >
                          <span className="notification-icon">
                            <Icon name={item.path === '/briefs' ? 'file' : 'folder'} size={15} />
                          </span>
                          <span>
                            <strong>{item.title}</strong>
                            <small>{item.detail}</small>
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="popover-empty">Brief and project updates will appear here.</div>
                    )}
                  </section>
                </>
              )}
            </div>
            <div className="topbar-menu-wrap">
              <button
                className="top-avatar profile-trigger"
                aria-label="Open profile menu"
                aria-expanded={profileOpen}
                onClick={() => {
                  setProfileOpen((open) => !open)
                  setNotificationsOpen(false)
                }}
              >
                {activeAccountInitials}
                <Icon name="chevronDown" size={13} />
              </button>
              {profileOpen && (
                <>
                  <button className="dropdown-dismiss" aria-label="Close profile menu" onClick={() => setProfileOpen(false)} />
                  <section className="topbar-popover profile-popover">
                    <div className="profile-popover-head">
                      <span className="top-avatar">{activeAccountInitials}</span>
                      <span>
                        <strong>{activeAccountName}</strong>
                        <small>{activeAccountEmail}</small>
                      </span>
                    </div>
                    <button
                      className="profile-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        navigateTo('/settings#profile')
                      }}
                    >
                      <Icon name="user" size={16} /> Workspace Profile
                    </button>
                    <button
                      className="profile-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        navigateTo('/settings#account')
                      }}
                    >
                      <Icon name="settings" size={16} /> Account
                    </button>
                    <button
                      className="profile-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        navigateTo('/settings#preferences')
                      }}
                    >
                      <Icon name="sun" size={16} /> Appearance &amp; Preferences
                    </button>
                    <button
                      className="profile-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        navigateTo('/')
                      }}
                    >
                      <Icon name="spark" size={16} /> Product Info Page
                    </button>
                    <div className="popover-divider" />
                    <button
                      className="profile-menu-item logout-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        setLogoutDialog(true)
                      }}
                    >
                      <Icon name="logout" size={16} /> Sign out
                    </button>
                  </section>
                </>
              )}
            </div>
          </div>
        </header>

        <div className="page-content page-transition">
          <Routes>
            <Route
              path="/dashboard"
              element={
                <DashboardPage
                  userName={activeAccountName}
                  kpis={kpis}
                  briefs={store.briefs}
                  projects={store.projects}
                  activities={store.activities ?? []}
                  currentDate={new Date(now)}
                  navigateTo={(path, projectId, tab) => {
                    if (projectId) {
                      setActiveProjectId(projectId)
                      setWorkspaceTab(tab ?? 'Overview')
                    }
                    navigateTo(path)
                  }}
                  openBrief={(id) => {
                    void openBriefById(id)
                  }}
                  startNewBrief={startNewBrief}
                />
              }
            />
            <Route
              path="/create"
              element={
                !activeBrief ? (
                  <CreatePage
                    title={title}
                    setTitle={setTitle}
                    category={category}
                    setCategory={setCategory}
                    deadline={deadline}
                    setDeadline={setDeadline}
                    request={request}
                    setRequest={setRequest}
                    analyze={analyze}
                    analyzing={analyzing}
                    analysisProgress={analysisProgress}
                    analysisError={analysisError}
                    clearAnalysisError={() => setAnalysisError('')}
                    setRequestExample={() => {
                      setTitle('Website Redesign')
                      setRequest(EXAMPLE_REQUEST)
                      setAnalysisError('')
                    }}
                  />
                ) : (
                  <BriefPage
                    brief={activeBrief}
                    projects={store.projects}
                    editing={editing}
                    setEditing={setEditing}
                    updateBrief={updateBrief}
                    listEditor={listEditor}
                    copyBrief={copyBrief}
                    saveBriefChanges={saveActiveBrief}
                    savingBrief={savingBrief}
                    briefLoading={briefLoading}
                    confirmBrief={confirmBrief}
                    approvingBrief={approvingBrief}
                    regenerateBrief={regenerateBrief}
                    reanalyzing={reanalyzing}
                    createProject={() => createProject(true)}
                    creatingProject={creatingProject}
                    approvalStage={approvalStage}
                    openWorkspace={() => {
                      const linkedProject = store.projects.find((p) => p.briefId === activeBrief.id || p.id === activeBrief.projectId)
                      if (linkedProject) setActiveProjectId(linkedProject.id)
                      setWorkspaceTab('Overview')
                      setApprovalStage(null)
                      navigateTo('/projects/workspace')
                    }}
                    clientName={clientName}
                    setClientName={setClientName}
                    clientEmail={clientEmail}
                    setClientEmail={setClientEmail}
                    goToBriefs={() => {
                      setApprovalStage(null)
                      navigateTo('/briefs')
                    }}
                  />
                )
              }
            />
            <Route
              path="/briefs"
              element={
                <BriefsPage
                  briefs={visibleBriefs}
                  projects={store.projects}
                  search={search}
                  setSearch={setSearch}
                  openBrief={(id) => {
                    void openBriefById(id)
                  }}
                  startNewBrief={startNewBrief}
                />
              }
            />
            <Route
              path="/projects"
              element={
                <ProjectsPage
                  projects={visibleProjects}
                  currentDate={new Date(now)}
                  search={search}
                  setSearch={setSearch}
                  navigateTo={(path, projectId) => {
                    if (projectId) {
                      setActiveProjectId(projectId)
                      setWorkspaceTab('Overview')
                    }
                    navigateTo(path)
                  }}
                  startNewBrief={startNewBrief}
                />
              }
            />
            <Route
              path="/projects/workspace"
              element={
                currentProject ? (
                  <Workspace
                    project={currentProject}
                    currentDate={new Date(now)}
                    tab={workspaceTab}
                    setTab={setWorkspaceTab}
                    updateProject={updateProject}
                    addTask={(e) => addTask(e, currentProject.id)}
                    taskDraft={taskDraft}
                    setTaskDraft={setTaskDraft}
                    taskPriorityDraft={taskPriorityDraft}
                    setTaskPriorityDraft={setTaskPriorityDraft}
                    editTaskId={editTaskId}
                    setEditTaskId={setEditTaskId}
                    editTaskTitle={editTaskTitle}
                    setEditTaskTitle={setEditTaskTitle}
                    updateTask={(id, changes) => updateTask(id, changes, currentProject.id)}
                    deleteTask={(taskId) => {
                      void deleteTask(currentProject.id, taskId)
                    }}
                    sessionElapsed={shownSession}
                    totalElapsed={shownTotal}
                    totalSeconds={currentTotalSeconds}
                    sessionSeconds={currentSessionSeconds}
                    timerActive={timerActive}
                    onStartTimer={() => startProjectTimer(currentProject)}
                    onPauseTimer={() => pauseProjectTimer(currentProject)}
                    onStopTimer={() => stopAndSaveProjectTimer(currentProject)}
                    setToast={setToast}
                    openInvoice={() => openInvoiceModal(currentProject.id)}
                    openScopeModal={() => setScopeModalOpen(true)}
                    navigateTo={navigateTo}
                  />
                ) : (
                  <EmptyState
                    title={workspaceLoading ? 'Loading workspace...' : 'No projects yet'}
                    body="Approve a brief to launch your first FreelanceFlow workspace."
                    action="Create Brief"
                    onAction={startNewBrief}
                  />
                )
              }
            />
            <Route
              path="/tasks"
              element={
                <GlobalTasksPage
                  projects={store.projects}
                  taskDraft={taskDraft}
                  setTaskDraft={setTaskDraft}
                  taskPriorityDraft={taskPriorityDraft}
                  setTaskPriorityDraft={setTaskPriorityDraft}
                  onAddTask={addTask}
                  onUpdateTask={updateTask}
                  onDeleteTask={(projectId, taskId) => {
                    void deleteTask(projectId, taskId)
                  }}
                  openProject={(projectId) => {
                    setActiveProjectId(projectId)
                    setWorkspaceTab('Tasks')
                    navigateTo('/projects/workspace')
                  }}
                  startNewBrief={startNewBrief}
                />
              }
            />
            <Route
              path="/clients"
              element={
                <ClientsPage
                  projects={store.projects}
                  backendClients={isAuthenticated ? backendClients : undefined}
                  isAuthenticated={isAuthenticated}
                  openProject={(projectId) => {
                    setActiveProjectId(projectId)
                    setWorkspaceTab('Client')
                    navigateTo('/projects/workspace')
                  }}
                  onCreateClient={async (name, email) => {
                    try {
                      const created = await createClientRecord({ name, email: email || null })
                      setBackendClients((prev) => [created, ...prev])
                      setToast('Client added.')
                    } catch (error) {
                      setToast(getApiErrorMessage(error, 'Unable to create client.'))
                    }
                  }}
                  onUpdateClient={async (prevClientName, newName, newEmail, clientId) => {
                    if (isAuthenticated && clientId) {
                      try {
                        const updated = await updateClientRecord(clientId, {
                          name: newName || prevClientName,
                          email: newEmail || null,
                        })
                        setBackendClients((prev) => prev.map((c) => (c.id === clientId ? updated : c)))
                        setStore((prev) => ({
                          ...prev,
                          projects: prev.projects.map((p) =>
                            p.clientId === clientId
                              ? { ...p, client: updated.name, email: updated.email ?? '' }
                              : p,
                          ),
                        }))
                        setToast('Client contact updated.')
                      } catch (error) {
                        setToast(getApiErrorMessage(error, 'Unable to update client.'))
                      }
                      return
                    }
                    setStore((prev) => ({
                      ...prev,
                      projects: prev.projects.map((p) =>
                        p.client === prevClientName ? { ...p, client: newName || p.client, email: newEmail } : p,
                      ),
                    }))
                    setToast('Client contact updated.')
                  }}
                  startNewBrief={startNewBrief}
                />
              }
            />
            <Route
              path="/time-tracking"
              element={
                <GlobalTimeTrackingPage
                  projects={store.projects}
                  selectedProjectId={currentProject?.id ?? ''}
                  onSelectProject={(id) => setActiveProjectId(id)}
                  getSessionElapsed={getSessionElapsed}
                  onStart={startProjectTimer}
                  onPause={pauseProjectTimer}
                  onStop={stopAndSaveProjectTimer}
                  onSelectTask={(projectId, taskId) => updateProjectById(projectId, { activeTaskId: taskId })}
                  startNewBrief={startNewBrief}
                />
              }
            />
            <Route
              path="/invoices"
              element={
                <GlobalInvoicesPage
                  projects={store.projects}
                  onCycleStatus={(projectId, invoiceIdx, nextStatus) => {
                    const target = store.projects.find((p) => p.id === projectId)
                    if (!target) return
                    updateProjectById(projectId, {
                      invoices: target.invoices.map((inv, idx) => (idx === invoiceIdx ? { ...inv, status: nextStatus } : inv)),
                    })
                  }}
                  onDeleteInvoice={(projectId, invoiceIdx) => {
                    const target = store.projects.find((p) => p.id === projectId)
                    if (!target) return
                    updateProjectById(projectId, {
                      invoices: target.invoices.filter((_, idx) => idx !== invoiceIdx),
                    })
                  }}
                  openInvoiceModal={openInvoiceModal}
                  openProject={(projectId) => {
                    setActiveProjectId(projectId)
                    setWorkspaceTab('Invoices')
                    navigateTo('/projects/workspace')
                  }}
                  startNewBrief={startNewBrief}
                />
              }
            />
            <Route
              path="/settings"
              element={
                <SettingsPage
                  accountName={activeAccountName}
                  accountEmail={activeAccountEmail}
                  accountInitials={activeAccountInitials}
                  saved={settingsSaved}
                  onSave={() => {
                    setSettingsSaved(true)
                    setToast('Preferences saved.')
                  }}
                  onName={setClientName}
                  name={clientName}
                  email={clientEmail}
                  onEmail={setClientEmail}
                  theme={theme}
                  onSelectTheme={setTheme}
                  onClearWorkspace={() => {
                    clearStoredBackendBriefIds()
                    setStore({ briefs: [], projects: [], activities: [] })
                    setActiveProjectId('')
                    setActiveBriefId('')
                    setToast('Workspace cleared. Create a brief to start fresh.')
                  }}
                />
              }
            />
            <Route
              path="*"
              element={<EmptyState title="Page not found" body="The page you’re looking for isn’t here." action="Go to dashboard" onAction={() => navigateTo('/dashboard')} />}
            />
          </Routes>
        </div>
      </main>

      {toast && (
        <div role="status" className="toast">
          <span className="toast-check">
            <Icon name="check" size={15} />
          </span>
          {toast}
          <button className="toast-close" aria-label="Dismiss notification" onClick={() => setToast('')}>
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      {invoiceOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setInvoiceOpen(false)
          }}
        >
          <form className="modal-card" onSubmit={addInvoice}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">FREELANCEFLOW BILLING</span>
                <h2>New invoice</h2>
              </div>
              <button type="button" className="icon-btn" aria-label="Close dialog" onClick={() => setInvoiceOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <label className="field-label">
              Project
              <select value={invoiceProjectId} onChange={(e) => setInvoiceProjectId(e.target.value)} required>
                {store.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.client})
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              Invoice description
              <input required value={invoiceName} onChange={(event) => setInvoiceName(event.target.value)} placeholder="e.g. Website Redesign — Milestone 2" />
            </label>
            <label className="field-label">
              Amount (INR ₹)
              <input required type="number" min="1" step="1" value={invoiceAmount} onChange={(event) => setInvoiceAmount(event.target.value)} placeholder="45000" />
            </label>
            <label className="field-label">
              Due date
              <input type="date" value={invoiceDue} onChange={(event) => setInvoiceDue(event.target.value)} />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-quiet" onClick={() => setInvoiceOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Create invoice <Icon name="arrow" size={16} />
              </button>
            </div>
          </form>
        </div>
      )}

      {scopeModalOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setScopeModalOpen(false)
          }}
        >
          <section className="modal-card scope-dialog" role="dialog" aria-modal="true" aria-labelledby="scope-title">
            <div className="modal-head">
              <div>
                <span className="eyebrow">BRIEFREADY SCOPE GUARD</span>
                <h2 id="scope-title">Potential scope change detected</h2>
              </div>
              <button type="button" className="icon-btn" aria-label="Close dialog" onClick={() => setScopeModalOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <div className="scope-dialog-callout">
              <span className="scope-callout-icon">
                <Icon name="alert" size={17} />
              </span>
              <div>
                <strong>“Add mobile application”</strong>
                <p>This item was not part of the approved Website Redesign brief. Flag it for client clarification or add it as a separate phase.</p>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-quiet" onClick={() => setScopeModalOpen(false)}>
                Dismiss
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setScopeModalOpen(false)
                  recordActivity('clarification', 'Client clarification requested', 'Out-of-scope mobile app request flagged')
                  setToast('Scope change flagged for client review.')
                }}
              >
                Flag for client review
              </button>
            </div>
          </section>
        </div>
      )}

      {logoutDialog && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLogoutDialog(false)
          }}
        >
          <section className="modal-card logout-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-title">
            <div className="modal-head">
              <div>
                <span className="eyebrow">BRIEFFLOW ACCOUNT</span>
                <h2 id="logout-title">Sign out?</h2>
              </div>
              <button type="button" className="icon-btn" aria-label="Close dialog" onClick={() => setLogoutDialog(false)}>
                <Icon name="close" />
              </button>
            </div>
            <p>
              Sign out of BriefFlow as <strong>{activeAccountName}</strong> ({activeAccountEmail})?
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-quiet" onClick={() => setLogoutDialog(false)}>
                Stay in workspace
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void signOut()}
                disabled={signingOut}
              >
                {signingOut ? 'Signing out...' : 'Sign out'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function CircularScore({ score, size = 76, stroke = 6, label = '/ 100', showPercent = false }: { score: number; size?: number; stroke?: number; label?: string; showPercent?: boolean }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, score))
  const offset = circumference - (clamped / 100) * circumference
  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`Completeness score ${clamped}${showPercent ? '%' : ' out of 100'}`}>
        <circle className="score-ring-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
        <circle
          className="score-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="score-ring-label">
        <strong>{clamped}{showPercent ? '%' : ''}</strong>
        {label && <span>{label}</span>}
      </div>
    </div>
  )
}

function Landing({ navigateTo, theme, toggleTheme }: { navigateTo: (path: string) => void; theme: 'dark' | 'light'; toggleTheme: () => void }) {
  const [activeNav, setActiveNav] = useState('home')
  return (
    <div className="landing-page" id="top">
      <div className="landing-nav-wrap">
        <header className="landing-nav">
          <Link to="/" className="brand-lockup" onClick={() => setActiveNav('home')}>
            <span className="brand-mark">
              <Icon name="spark" size={20} />
            </span>
            <span>
              Brief<span className="brand-strong">Flow</span>
              <small>AI Requirement Intelligence</small>
            </span>
          </Link>
          <nav aria-label="Landing navigation">
            <a href="#top" className={activeNav === 'home' ? 'is-active' : ''} onClick={() => setActiveNav('home')}>
              Home
            </a>
            <a href="#how-it-works" className={activeNav === 'how' ? 'is-active' : ''} onClick={() => setActiveNav('how')}>
              How It Works
            </a>
            <a href="#briefready" className={activeNav === 'briefready' ? 'is-active' : ''} onClick={() => setActiveNav('briefready')}>
              BriefReady
            </a>
            <a href="#freelanceflow" className={activeNav === 'freelanceflow' ? 'is-active' : ''} onClick={() => setActiveNav('freelanceflow')}>
              FreelanceFlow
            </a>
          </nav>
          <div className="landing-actions">
            <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
            <button className="btn btn-quiet landing-login" onClick={() => navigateTo('/auth?mode=login')}>
              Log in
            </button>
            <button className="btn btn-primary" onClick={() => navigateTo('/auth?mode=login')}>
              Sign In <Icon name="arrow" size={15} />
            </button>
          </div>
        </header>
      </div>

      <section className="landing-hero reveal-on-scroll">
        <div className="hero-bg-shape hero-shape-1" aria-hidden="true" />
        <div className="hero-bg-shape hero-shape-2" aria-hidden="true" />
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="eyebrow-spark">
              <Icon name="spark" size={14} />
            </span>
            BRIEFFLOW · AI-POWERED REQUIREMENT INTELLIGENCE
          </span>
          <h1>
            From client request to <span>project execution.</span>
          </h1>
          <p>
            BriefFlow turns vague client requests into structured, approved briefs and then carries them into FreelanceFlow for project execution.
          </p>
          <div className="hero-buttons">
            <button className="btn btn-primary btn-large" onClick={() => navigateTo('/auth?mode=login')}>
              Sign In <Icon name="arrow" size={17} />
            </button>
            <a className="btn btn-white btn-large" href="#how-it-works">
              See How It Works <Icon name="arrow" size={16} />
            </a>
          </div>
          <div className="hero-flow-strip" aria-label="BriefFlow core capabilities">
            <span>AI Requirement Analysis</span>
            <span className="flow-sep">·</span>
            <span className="flow-tag-ai">Scope Clarification</span>
            <span className="flow-sep">·</span>
            <span>Approved Briefs</span>
            <span className="flow-sep">·</span>
            <span>Project Execution</span>
          </div>
        </div>

        <div className="hero-art">
          <div className="art-glow" aria-hidden="true" />
          <div className="preview-window preview-window-lg">
            <div className="preview-top">
              <span className="preview-title">
                <span className="preview-ai-badge">
                  <Icon name="spark" size={13} />
                </span>
                BriefReady AI → FreelanceFlow
              </span>
              <span className="preview-live">Approved Brief</span>
            </div>
            <div className="preview-body">
              <div className="preview-stage-trail" aria-label="Product progression">
                <span className="stage-chip is-ai">BriefReady AI</span>
                <span>↓</span>
                <span className="stage-chip">Approved Brief</span>
                <span>↓</span>
                <span className="stage-chip is-flow">FreelanceFlow</span>
              </div>

              <div className="preview-project">
                <span className="preview-icon">
                  <Icon name="folder" size={18} />
                </span>
                <div>
                  <small className="preview-kicker">PROJECT EXECUTION</small>
                  <strong>Website Redesign · Demo Client</strong>
                </div>
                <span className="status-pill status-confirmed">Approved Brief</span>
              </div>

              <div className="preview-divider" />
              <div className="preview-requirement">
                <span className="mini-check">
                  <Icon name="check" size={12} />
                </span>
                <span>Requirements confirmed</span>
              </div>
              <div className="preview-requirement preview-question">
                <span className="mini-warning">
                  <Icon name="alert" size={12} />
                </span>
                <span>2 unclear requirements</span>
              </div>
              <div className="preview-requirement">
                <span className="mini-check">
                  <Icon name="check" size={12} />
                </span>
                <span>8 deliverables</span>
              </div>

              <div className="preview-completeness">
                <div className="preview-footer">
                  <span>Project Progress</span>
                  <strong>80%</strong>
                </div>
                <div className="preview-progress">
                  <i style={{ width: '80%' }} />
                </div>
              </div>

              <div className="preview-questions-pill">
                <Icon name="bolt" size={13} />
                <span>FreelanceFlow Active</span>
                <strong>Tasks · Timeline · Time · Invoices</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-why reveal-on-scroll" aria-labelledby="why-briefflow-heading">
        <div className="section-heading">
          <span className="eyebrow">WHY BRIEFFLOW?</span>
          <h2 id="why-briefflow-heading">One workspace. From clarity to execution.</h2>
        </div>
        <div className="why-grid">
          {[
            ['01 — Understand', 'AI Requirement Analysis', 'Turn vague client messages into structured requirements.', 'spark'],
            ['02 — Clarify', 'Find What’s Missing', 'Separate confirmed facts from unclear wording and missing decisions.', 'alert'],
            ['03 — Execute', 'Launch the Project', 'Turn the approved brief into a FreelanceFlow workspace.', 'folder'],
          ].map(([kicker, heading, body, icon], index) => (
            <article className={`why-card reveal-on-scroll stagger-${index + 1}`} key={kicker}>
              <div className="why-card-top">
                <span className="why-kicker">{kicker}</span>
                <span className="step-icon">
                  <Icon name={icon} size={17} />
                </span>
              </div>
              <h3>{heading}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-how reveal-on-scroll" id="how-it-works">
        <div className="section-heading">
          <span className="eyebrow">THE COMPLETE WORKFLOW</span>
          <h2>Brief clarity meets project execution.</h2>
          <p>Start with an unstructured client message and carry every approved deliverable straight into FreelanceFlow.</p>
          <div className="workflow-chain" aria-label="BriefFlow workflow">
            <span className="workflow-chip">Client Request</span>
            <Icon name="arrow" size={14} />
            <span className="workflow-chip workflow-chip-ai">BriefReady AI</span>
            <Icon name="arrow" size={14} />
            <span className="workflow-chip">Review &amp; Approve</span>
            <Icon name="arrow" size={14} />
            <span className="workflow-chip">FreelanceFlow</span>
            <Icon name="arrow" size={14} />
            <span className="workflow-chip">Tasks • Timeline • Time • Invoices</span>
          </div>
        </div>
        <div className="steps-grid">
          <div className="steps-connector" aria-hidden="true" />
          {[
            ['01', 'BriefReady AI Analysis', 'Paste any client request. BriefReady separates confirmed facts, unclear wording, missing decisions, and client questions.', 'spark'],
            ['02', 'Review & Approve Brief', 'Refine deliverables, resolve ambiguities, and approve the final scope.', 'check'],
            ['03', 'Execute in FreelanceFlow', 'Launch a full project workspace with tasks, timelines, client information, time tracking, and invoices.', 'folder'],
          ].map(([number, heading, body, icon], index) => (
            <article className={`step-card reveal-on-scroll stagger-${index + 1}`} key={number}>
              <div className="step-card-top">
                <span className="step-number-circle">{number}</span>
                <span className="step-icon">
                  <Icon name={icon} size={18} />
                </span>
              </div>
              <h3>{heading}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-compare reveal-on-scroll" aria-labelledby="compare-heading">
        <div className="section-heading">
          <span className="eyebrow">BEFORE &amp; AFTER BRIEFFLOW</span>
          <h2 id="compare-heading">From ambiguity to clarity.</h2>
          <p>See how BriefReady structures raw client messages before a single task begins.</p>
        </div>
        <div className="compare-grid">
          <article className="compare-card compare-before">
            <div className="compare-head">
              <span className="compare-badge badge-before">BEFORE</span>
              <small>Unstructured Client Message</small>
            </div>
            <blockquote className="compare-quote">
              “I need a modern website for my business. Maybe 5 pages, online ordering and a contact form. We can discuss the rest later.”
            </blockquote>
            <ul className="compare-warnings">
              <li>
                <span className="mini-warning">
                  <Icon name="alert" size={12} />
                </span>
                Unclear scope
              </li>
              <li>
                <span className="mini-warning">
                  <Icon name="alert" size={12} />
                </span>
                Missing decisions
              </li>
              <li>
                <span className="mini-warning">
                  <Icon name="alert" size={12} />
                </span>
                No structured deliverables
              </li>
            </ul>
          </article>

          <article className="compare-card compare-after">
            <div className="compare-head">
              <span className="compare-badge badge-after">AFTER · BRIEFREADY AI</span>
              <small>Structured Requirement Intelligence</small>
            </div>
            <ul className="compare-results">
              <li className="res-green">
                <span className="list-check">
                  <Icon name="check" size={12} />
                </span>
                <strong>Confirmed Requirements</strong>
                <span>Explicit client scope only</span>
              </li>
              <li className="res-yellow">
                <span className="list-question">
                  <Icon name="alert" size={12} />
                </span>
                <strong>Unclear Requirements</strong>
                <span>Ambiguous wording flagged</span>
              </li>
              <li className="res-red">
                <span className="list-missing">
                  <Icon name="close" size={11} />
                </span>
                <strong>Missing Decisions</strong>
                <span>Requires client input</span>
              </li>
              <li className="res-green">
                <span className="list-check">
                  <Icon name="check" size={12} />
                </span>
                <strong>Deliverables</strong>
                <span>Ready for FreelanceFlow tasks</span>
              </li>
              <li className="res-coral">
                <span className="list-ai">
                  <Icon name="message" size={12} />
                </span>
                <strong>Client Questions</strong>
                <span>Targeted clarification prompts</span>
              </li>
              <li className="res-green">
                <span className="list-check">
                  <Icon name="check" size={12} />
                </span>
                <strong>Approval-ready Brief</strong>
                <span>Source of truth before kickoff</span>
              </li>
            </ul>
          </article>
        </div>
      </section>

      <section className="landing-ai-showcase reveal-on-scroll" id="briefready">
        <div className="section-heading">
          <span className="eyebrow">BRIEFREADY REQUIREMENT INTELLIGENCE</span>
          <h2>
            No Assumptions. <span>Complete Clarity.</span>
          </h2>
          <p>BriefReady distinguishes confirmed client facts from ambiguous requests and missing decisions before work begins.</p>
        </div>

        <div className="ai-showcase-card">
          <div className="ai-showcase-header">
            <div className="ai-showcase-title">
              <span className="ai-showcase-badge">
                <Icon name="spark" size={18} />
              </span>
              <div>
                <h3>BriefReady AI Analysis</h3>
                <p>Website Redesign · Demo Client</p>
              </div>
            </div>
            <div className="ai-showcase-score-box">
              <CircularScore score={92} size={60} stroke={5} label="" showPercent />
              <div>
                <strong>Brief completeness</strong>
                <small>Ready for review</small>
              </div>
            </div>
          </div>

          <div className="ai-showcase-grid">
            <div className="ai-mini-card tone-green">
              <div className="ai-mini-head">
                <span className="ai-mini-icon">
                  <Icon name="check" size={15} />
                </span>
                <strong>Confirmed Requirements</strong>
                <span className="ai-count-pill">✓ 5 items</span>
              </div>
              <ul>
                <li>Responsive homepage, catalog &amp; services pages</li>
                <li>Mobile-first contact inquiry flow</li>
                <li>Target delivery milestone on Jan 15</li>
              </ul>
            </div>

            <div className="ai-mini-card tone-yellow">
              <div className="ai-mini-head">
                <span className="ai-mini-icon">
                  <Icon name="alert" size={15} />
                </span>
                <strong>Unclear Requirements</strong>
                <span className="ai-count-pill">⚠ 2 items</span>
              </div>
              <ul>
                <li>Preferred visual direction &amp; reference examples</li>
                <li>Online checkout vs. inquiry-only catalog</li>
              </ul>
            </div>

            <div className="ai-mini-card tone-red">
              <div className="ai-mini-head">
                <span className="ai-mini-icon">
                  <Icon name="close" size={15} />
                </span>
                <strong>Missing Decisions</strong>
                <span className="ai-count-pill">✕ 1 item</span>
              </div>
              <ul>
                <li>Final hosting credentials &amp; DNS owner</li>
              </ul>
            </div>

            <div className="ai-mini-card tone-neutral">
              <div className="ai-mini-head">
                <span className="ai-mini-icon">
                  <Icon name="box" size={15} />
                </span>
                <strong>Deliverables → Tasks</strong>
                <span className="ai-count-pill">8 deliverables</span>
              </div>
              <div className="deliverable-chips">
                <span>• Homepage Design</span>
                <span>• Product Catalog</span>
                <span>• Services Page</span>
                <span>• Contact Form</span>
                <span>• Mobile QA</span>
              </div>
            </div>
          </div>

          <div className="ai-questions-box">
            <div className="ai-mini-head">
              <span className="ai-mini-icon tone-neutral-icon">
                <Icon name="message" size={15} />
              </span>
              <strong>Client Questions</strong>
              <span className="ai-count-pill neutral-pill">3 open questions</span>
            </div>
            <div className="ai-questions-row">
              <span>01. Can Demo Client share final copy and photography before Jan 05?</span>
              <span>02. Should online catalog support checkout or inquiry only?</span>
              <span>03. Who owns hosting credentials for launch?</span>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-transition-section reveal-on-scroll" id="freelanceflow">
        <div className="section-heading">
          <span className="eyebrow">FROM BRIEF TO EXECUTION</span>
          <h2>An approved brief becomes the source of truth for execution.</h2>
          <p>Approve scope in BriefReady and launch directly into FreelanceFlow with tasks, timeline, client details, time tracking, and invoicing.</p>
        </div>

        <div className="transition-bridge">
          <article className="transition-card transition-brief">
            <span className="eyebrow">APPROVED BRIEF</span>
            <h3>Website Redesign</h3>
            <ul>
              <li>
                <Icon name="check" size={15} /> 8 Deliverables
              </li>
              <li>
                <Icon name="check" size={15} /> Client Questions Resolved
              </li>
              <li>
                <Icon name="check" size={15} /> Scope Approved
              </li>
            </ul>
            <button className="btn btn-primary" onClick={() => navigateTo('/auth?mode=login')}>
              Create Project <Icon name="arrow" size={15} />
            </button>
          </article>

          <div className="transition-arrow" aria-hidden="true">
            <span>
              <Icon name="arrow" size={20} />
            </span>
          </div>

          <article className="transition-card transition-flow">
            <span className="eyebrow">FREELANCEFLOW</span>
            <h3>Website Redesign Project</h3>
            <div className="transition-modules">
              <span>
                <Icon name="tasks" size={15} /> 8 Tasks
              </span>
              <span>
                <Icon name="calendar" size={15} /> Timeline
              </span>
              <span>
                <Icon name="users" size={15} /> Client
              </span>
              <span>
                <Icon name="clock" size={15} /> Time Tracking
              </span>
              <span>
                <Icon name="invoice" size={15} /> Invoice
              </span>
            </div>
          </article>
        </div>

        <article className="freelanceflow-preview-card">
          <div className="ff-preview-head">
            <div>
              <span className="eyebrow">FREELANCEFLOW PREVIEW</span>
              <h3>Website Redesign</h3>
              <p>Demo Client</p>
            </div>
            <div className="ff-preview-progress">
              <div className="ff-progress-label">
                <span>Project Progress</span>
                <strong>80%</strong>
              </div>
              <div className="progress-track">
                <i style={{ width: '80%' }} />
              </div>
            </div>
          </div>

          <div className="ff-metrics-grid">
            <div className="ff-metric">
              <span>Tasks</span>
              <strong>8 / 10</strong>
            </div>
            <div className="ff-metric">
              <span>Timeline</span>
              <strong className="ff-status-green">
                <span className="status-dot-green" /> On Track
              </strong>
            </div>
            <div className="ff-metric">
              <span>Time Tracked</span>
              <strong>18h</strong>
            </div>
            <div className="ff-metric">
              <span>Invoice</span>
              <strong>₹45,000</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="landing-cta reveal-on-scroll" id="about">
        <div className="cta-shape cta-shape-1" aria-hidden="true" />
        <div className="cta-shape cta-shape-2" aria-hidden="true" />
        <div className="cta-spark">
          <Icon name="spark" size={20} />
        </div>
        <h2>From client request to project execution. All in one workspace.</h2>
        <p>Get started with BriefFlow and experience the complete BriefReady → FreelanceFlow workflow.</p>
        <button className="btn btn-white btn-large" onClick={() => navigateTo('/auth?mode=login')}>
          Sign In <Icon name="arrow" size={17} />
        </button>
      </section>

      <footer className="landing-footer" id="contact">
        <div className="footer-top">
          <div className="footer-brand">
            <Link to="/" className="brand-lockup">
              <span className="brand-mark">
                <Icon name="spark" size={19} />
              </span>
              <span>
                Brief<span className="brand-strong">Flow</span>
                <small>AI Requirement Intelligence</small>
              </span>
            </Link>
          </div>
          <nav aria-label="Footer navigation">
            <a href="#top">Home</a>
            <a href="#how-it-works">How It Works</a>
            <a href="#briefready">BriefReady</a>
            <a href="#freelanceflow">FreelanceFlow</a>
          </nav>
          <button className="btn btn-primary" onClick={() => navigateTo('/auth?mode=login')}>
            Sign In <Icon name="arrow" size={14} />
          </button>
        </div>
        <div className="footer-bottom">
          <small>© 2026 BriefFlow · BriefReady + FreelanceFlow</small>
        </div>
      </footer>
    </div>
  )
}

function ThemeToggle({ theme, toggleTheme }: { theme: 'dark' | 'light'; toggleTheme: () => void }) {
  return (
    <button
      className="theme-toggle"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
      title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
    </button>
  )
}

function BriefStepper({ step }: { step: 1 | 2 | 3 | 4 }) {
  const steps = [
    { num: '01', label: 'Request' },
    { num: '02', label: 'AI Analysis' },
    { num: '03', label: 'Review' },
    { num: '04', label: 'Create Project' },
  ]
  return (
    <nav className="brief-stepper" aria-label="BriefReady workflow progress">
      {steps.map((item, idx) => {
        const index = idx + 1
        const state = index < step ? 'step-done' : index === step ? 'step-active' : 'step-upcoming'
        return (
          <div className="stepper-unit" key={item.num}>
            <div className={`stepper-pill ${state}`} aria-current={index === step ? 'step' : undefined}>
              <span className="stepper-num">{index < step ? <Icon name="check" size={12} /> : item.num}</span>
              <span className="stepper-label">{item.label}</span>
            </div>
            {idx < steps.length - 1 && (
              <span className={`stepper-connector ${index < step ? 'connector-done' : ''}`} aria-hidden="true" />
            )}
          </div>
        )
      })}
    </nav>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.15 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.02c-.25-.73-.39-1.52-.39-2.32 0-.8.14-1.59.39-2.32V6.24H1.02C.37 7.53 0 8.98 0 11.7c0 2.72.37 4.17 1.02 5.46l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.85 1.02 6.84l4.01 3.14C6.01 7.04 8.76 4.75 12 4.75Z"
      />
    </svg>
  )
}

function AuthPage({
  mode,
  theme,
  toggleTheme,
  navigateTo,
  onAuthenticated,
}: {
  mode: 'login' | 'signup'
  theme: 'dark' | 'light'
  toggleTheme: () => void
  navigateTo: (path: string) => void
  onAuthenticated: (session: AuthSession) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [messageState, setMessageState] = useState<{ mode: typeof mode; text: string; kind: 'error' | 'success' }>({
    mode,
    text: '',
    kind: 'error',
  })
  const message = messageState.mode === mode ? messageState.text : ''
  const messageKind = messageState.mode === mode ? messageState.kind : 'error'
  const setMessage = (text: string) => setMessageState((current) => ({ ...current, mode, text }))
  const setMessageKind = (kind: 'error' | 'success') => setMessageState((current) => ({ ...current, mode, kind }))
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [googleSubmitting, setGoogleSubmitting] = useState(false)
  const [showResend, setShowResend] = useState(false)
  const [resending, setResending] = useState(false)
  const signup = mode === 'signup'

  const switchMode = (nextMode: 'login' | 'signup') => {
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowResend(false)
    setMessageState({ mode: nextMode, text: '', kind: 'error' })
    navigateTo(`/auth?mode=${nextMode}`)
  }

  const resendVerification = async () => {
    if (resending || submitting) return
    if (!email.trim() || !password) {
      setMessageKind('error')
      setMessage('Enter your email address and password to resend the verification email.')
      return
    }
    setResending(true)
    try {
      const result = await firebaseAuth.resendVerificationEmail(email.trim(), password)
      if (result === 'already-verified') {
        setShowResend(false)
        setMessageKind('success')
        setMessage('Your email is already verified. You can sign in now.')
      } else {
        setMessageKind('success')
        setMessage('Verification email sent. Please check your inbox.')
      }
    } catch (error) {
      setMessageKind('error')
      setMessage(getAuthErrorMessage(error, 'Unable to resend verification email. Please try again.'))
    } finally {
      setResending(false)
    }
  }

  const checkVerifiedAndSignIn = async () => {
    if (submitting || resending) return
    if (!email.trim() || !password) {
      setMessageKind('error')
      setMessage('Enter your email address and password to check verification and sign in.')
      return
    }
    setSubmitting(true)
    setMessage('')
    try {
      const session = await firebaseAuth.signIn(email.trim(), password)
      setShowResend(false)
      onAuthenticated(session)
      navigateTo('/dashboard')
    } catch (error) {
      if (error instanceof EmailNotVerifiedError) {
        setShowResend(true)
      }
      setMessageKind('error')
      setMessage(getAuthErrorMessage(error, 'Unable to sign in. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    const validationError = validateAuthForm(signup ? 'signUp' : 'signIn', {
      name,
      email,
      password,
      confirmPassword,
    })
    if (validationError) {
      setMessageKind('error')
      setMessage(validationError)
      return
    }

    if (!isFirebaseConfigured) {
      setMessageKind('error')
      setMessage('Account access is not configured. Set the VITE_FIREBASE_* environment variables to enable sign in and sign up.')
      return
    }

    setSubmitting(true)
    setMessage('')
    setShowResend(false)
    try {
      if (signup) {
        await firebaseAuth.signUp(email.trim(), password, name.trim())
        setConfirmPassword('')
        setShowResend(true)
        setMessageKind('success')
        setMessage('Account created. Please verify your email before logging in.')
      } else {
        const session = await firebaseAuth.signIn(email.trim(), password)
        onAuthenticated(session)
        navigateTo('/dashboard')
      }
    } catch (error) {
      if (error instanceof EmailNotVerifiedError) {
        setShowResend(true)
      }
      setMessageKind('error')
      setMessage(getAuthErrorMessage(error, signup ? 'Unable to create account. Please try again.' : 'Unable to sign in. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleSignIn = async () => {
    if (submitting || resending || googleSubmitting) return
    if (!isFirebaseConfigured) {
      setMessageKind('error')
      setMessage('Account access is not configured. Set the VITE_FIREBASE_* environment variables to enable sign in and sign up.')
      return
    }
    setGoogleSubmitting(true)
    setMessage('')
    setShowResend(false)
    try {
      const session = await firebaseAuth.signInWithGoogle()
      onAuthenticated(session)
      navigateTo('/dashboard')
    } catch (error) {
      setMessageKind('error')
      setMessage(getAuthErrorMessage(error, 'Unable to sign in with Google. Please try again.'))
    } finally {
      setGoogleSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <header className="auth-nav">
        <Link to="/" className="brand-lockup">
          <span className="brand-mark">
            <Icon name="spark" size={20} />
          </span>
          <span>
            Brief<span className="brand-strong">Flow</span>
            <small>AI Requirement Intelligence</small>
          </span>
        </Link>
        <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
      </header>

      <div className="auth-layout">
        <section className="auth-showcase" aria-label="BriefFlow product showcase">
          <div className="auth-showcase-glow" aria-hidden="true" />
          <div className="auth-showcase-grid">
            <div className="auth-showcase-copy">
              <span className="showcase-pill">
                <Icon name="spark" size={13} /> Your AI Workspace
              </span>
              <h1>
                Work Smarter.
                <br />
                <span>Deliver Faster.</span>
              </h1>
              <p>
                From client messages to project delivery — BriefFlow brings everything together in one powerful workspace.
              </p>

              <ul className="showcase-features">
                <li>
                  <span className="showcase-feat-icon">
                    <Icon name="spark" size={13} />
                  </span>
                  <span>AI requirement analysis</span>
                </li>
                <li>
                  <span className="showcase-feat-icon">
                    <Icon name="check" size={13} />
                  </span>
                  <span>Approved brief → project</span>
                </li>
                <li>
                  <span className="showcase-feat-icon">
                    <Icon name="clock" size={13} />
                  </span>
                  <span>Tasks, time &amp; invoices</span>
                </li>
              </ul>

            </div>

            <div className="auth-showcase-visual" aria-hidden="true">
              <div className="showcase-float-badge badge-top">
                <span className="float-dot-green" />
                <span>Project On Track</span>
              </div>

              <div className="showcase-mock-card">
                <div className="mock-card-head">
                  <span className="mock-card-brand">
                    <Icon name="spark" size={12} /> BriefFlow Workspace
                  </span>
                  <span className="mock-card-pct">80%</span>
                </div>
                <strong>Website Redesign</strong>
                <small className="mock-card-sub">Demo Client · BriefReady AI → FreelanceFlow</small>
                <div className="mock-progress-track">
                  <i style={{ width: '80%' }} />
                </div>
                <ul className="mock-card-list">
                  <li>
                    <Icon name="check" size={12} /> Brief approved
                  </li>
                  <li>
                    <Icon name="check" size={12} /> 8/10 tasks completed
                  </li>
                  <li>
                    <Icon name="check" size={12} /> Project on track
                  </li>
                </ul>
                <div className="mock-card-modules">
                  <span>Tasks</span>
                  <span>Timeline</span>
                  <span>Invoices</span>
                </div>
              </div>

              <div className="showcase-float-row">
                <div className="showcase-float-badge">
                  <Icon name="file" size={12} /> Client Brief
                </div>
                <div className="showcase-float-badge">
                  <Icon name="spark" size={12} /> AI Analysis
                </div>
              </div>
            </div>
          </div>

          <div className="showcase-bottom-strip">
            <div>
              <Icon name="spark" size={15} />
              <span>
                <strong>BriefReady AI</strong>
                <small>AI-Powered Requirement Intelligence</small>
              </span>
            </div>
            <div>
              <Icon name="check" size={15} />
              <span>
                <strong>Approved Brief</strong>
                <small>Confirmed scope before kickoff</small>
              </span>
            </div>
            <div>
              <Icon name="folder" size={15} />
              <span>
                <strong>FreelanceFlow</strong>
                <small>Tasks, timeline &amp; invoices</small>
              </span>
            </div>
          </div>
        </section>

        <section className="auth-card" aria-labelledby="auth-heading">
          <div className="auth-heading">
            <span className="auth-badge-pill">
              <Icon name="spark" size={13} /> {signup ? 'Get Started' : 'Welcome Back'}
            </span>
            <h2 id="auth-heading">{signup ? 'Create your BriefFlow account' : 'Sign in to BriefFlow'}</h2>
            <p>Access your briefs, projects, tasks, and invoices from one workspace.</p>
          </div>

          <form className="auth-form" onSubmit={submit} noValidate>
            {signup && (
              <label className="field-label">
                Full Name
                <span className="input-icon-wrap">
                  <span className="input-left-icon">
                    <Icon name="user" size={15} />
                  </span>
                  <input
                    autoComplete="name"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value)
                      setMessage('')
                    }}
                    placeholder="Your name"
                    required
                  />
                </span>
              </label>
            )}
            <label className="field-label">
              Email Address
              <span className="input-icon-wrap">
                <span className="input-left-icon">
                  <Icon name="mail" size={15} />
                </span>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    setMessage('')
                  }}
                  placeholder="you@example.com"
                  required
                />
              </span>
            </label>
            <label className="field-label">
              Password
              <span className="input-icon-wrap password-input-wrap">
                <span className="input-left-icon">
                  <Icon name="lock" size={15} />
                </span>
                <input
                  aria-label="Password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setMessage('')
                  }}
                  placeholder="Enter your password"
                  minLength={signup ? 8 : undefined}
                  required
                />
                <button
                  className="password-visibility"
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
                </button>
              </span>
            </label>

            {signup && (
              <label className="field-label">
                Confirm Password
                <span className="input-icon-wrap">
                  <span className="input-left-icon">
                    <Icon name="lock" size={15} />
                  </span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value)
                      setMessage('')
                    }}
                    placeholder="Re-enter your password"
                    minLength={8}
                    required
                  />
                </span>
              </label>
            )}

            {!isFirebaseConfigured && (
              <p role="alert" className="auth-message">
                <Icon name="help" size={15} />
                Firebase Authentication is not configured. Set the VITE_FIREBASE_* environment variables to enable account access.
              </p>
            )}

            {message && (
              <p role={messageKind === 'error' ? 'alert' : 'status'} className={`auth-message ${messageKind === 'success' ? 'is-success' : ''}`}>
                <Icon name="help" size={15} />
                {message}
              </p>
            )}

            {showResend && isFirebaseConfigured && (
              <>
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={resending || submitting}
                  onClick={resendVerification}
                >
                  {resending ? 'Resending verification email...' : 'Resend verification email'}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={resending || submitting}
                  onClick={checkVerifiedAndSignIn}
                >
                  Already verified? Sign in again
                </button>
              </>
            )}

            <button type="submit" className="btn btn-white auth-submit" disabled={submitting || googleSubmitting || !isFirebaseConfigured}>
              {submitting ? (signup ? 'Creating account...' : 'Signing in...') : (signup ? 'Sign Up' : 'Sign In')} <Icon name="arrow" size={16} />
            </button>
          </form>

          <div className="auth-divider" role="separator" aria-label="or">
            <span>OR</span>
          </div>

          <button
            type="button"
            className="btn auth-google-btn"
            disabled={submitting || googleSubmitting || !isFirebaseConfigured}
            onClick={handleGoogleSignIn}
          >
            <GoogleIcon />
            <span>{googleSubmitting ? 'Signing in with Google...' : 'Continue with Google'}</span>
          </button>

          <div className="auth-signup-row">
            {signup ? (
              <>
                Already have an account?{' '}
                <button type="button" onClick={() => switchMode('login')}>
                  Sign In
                </button>
              </>
            ) : (
              <>
                Don&apos;t have an account?{' '}
                <button type="button" onClick={() => switchMode('signup')}>
                  Sign Up
                </button>
              </>
            )}
          </div>
        </section>
      </div>

      <footer className="auth-footer">
        <span>© 2026 BriefFlow · AI-Powered Requirement Intelligence</span>
        <button type="button" onClick={() => navigateTo('/')}>
          ← Back to home
        </button>
      </footer>
    </main>
  )
}

function DashboardPage({
  userName,
  kpis,
  briefs,
  projects,
  activities,
  currentDate,
  navigateTo,
  openBrief,
  startNewBrief,
}: {
  userName: string
  kpis: { label: string; value: string; icon: string; tone: string; foot: string }[]
  briefs: Brief[]
  projects: Project[]
  activities: ActivityItem[]
  currentDate: Date
  navigateTo: (path: string, projectId?: string, tab?: string) => void
  openBrief: (id: string) => void
  startNewBrief: () => void
}) {
  const pendingBrief = briefs.find((b) => b.status === 'Draft')
  const unclearCount = pendingBrief ? pendingBrief.unclear.length + pendingBrief.missing.length : 0
  const primaryProject = projects[0]
  const totalOpenTasks = projects.reduce((sum, p) => sum + p.tasks.filter((t) => t.status !== 'Completed').length, 0)
  const convertedBriefCount = briefs.filter((b) => {
    const stage = getBriefLifecycle(b, projects)
    return stage === 'Project Created' || stage === 'Approved'
  }).length
  const pendingBriefCount = briefs.length - convertedBriefCount

  const deadlineEntries = [
    ...projects.flatMap((p) => [
      ...p.tasks
        .filter((t) => t.status !== 'Completed' && t.deadline)
        .map((t) => ({
          id: `task-${t.id}`,
          title: t.title,
          sub: `${p.name} · Task`,
          deadline: t.deadline!,
          onClick: () => navigateTo('/projects/workspace', p.id, 'Tasks'),
        })),
      ...(p.deadline
        ? [
            {
              id: `proj-${p.id}`,
              title: 'Final Delivery',
              sub: `${p.name} · ${p.client}`,
              deadline: p.deadline,
              onClick: () => navigateTo('/projects/workspace', p.id, 'Timeline'),
            },
          ]
        : []),
      ...p.invoices
        .filter((inv) => inv.due && inv.status !== 'Paid')
        .map((inv, idx) => ({
          id: `inv-${p.id}-${idx}`,
          title: 'Invoice Due',
          sub: `${inv.number || inv.name} · ${formatCurrency(inv.amount)}`,
          deadline: inv.due,
          onClick: () => navigateTo('/projects/workspace', p.id, 'Invoices'),
        })),
    ]),
    ...briefs
      .filter((b) => b.status === 'Draft' && b.deadline)
      .map((b) => ({
        id: `brief-${b.id}`,
        title: `${b.title} Brief`,
        sub: `BriefReady · ${b.category}`,
        deadline: b.deadline,
        onClick: () => openBrief(b.id),
      })),
  ].sort((a, b) => a.deadline.localeCompare(b.deadline))

  const activityMeta = (kind: ActivityKind) => {
    switch (kind) {
      case 'approved':
      case 'task':
        return { icon: 'check', tone: 'activity-green' }
      case 'clarification':
        return { icon: 'alert', tone: 'activity-amber' }
      case 'invoice':
        return { icon: 'currency', tone: 'activity-coral' }
      case 'time':
        return { icon: 'clock', tone: 'activity-coral' }
      default:
        return { icon: 'arrow', tone: 'activity-coral' }
    }
  }

  return (
    <div className="dashboard-view">
      <div className="dash-header heading-row">
        <div className="dash-header-copy">
          <div className="dash-greeting-row">
            <h1>Good morning, {userName}</h1>
            <span className="dash-brand-badge" aria-hidden="true" title="BriefFlow AI Workspace">
              <Icon name="spark" size={14} />
            </span>
          </div>
          <p>Turn client requests into approved briefs and manage every project in one workspace.</p>
        </div>
        <button className="btn btn-primary dash-primary-cta" onClick={startNewBrief}>
          Create New Brief <Icon name="arrow" size={15} />
        </button>
      </div>

      <div className="kpi-grid">
        {kpis.map((kpi, index) => (
          <article className={`kpi-card kpi-card-${kpi.tone} reveal-on-scroll stagger-${(index % 3) + 1}`} key={kpi.label}>
            <div className="kpi-top">
              <span className="kpi-label">{kpi.label}</span>
              <span className={`stat-icon ${kpi.tone}`}>
                <Icon name={kpi.icon} size={16} />
              </span>
            </div>
            <strong className={`kpi-value kpi-${kpi.tone}`}>{kpi.value}</strong>
            <span className="kpi-foot">{kpi.foot}</span>
          </article>
        ))}
      </div>

      <section className="ai-insight-banner reveal-on-scroll" aria-label="AI Insight">
        <div className="ai-insight-left">
          <span className="ai-insight-icon" aria-hidden="true">
            <Icon name="spark" size={18} />
          </span>
          <div className="ai-insight-copy">
            <div className="ai-insight-eyebrow">
              <span>AI INSIGHT</span>
              {pendingBrief && unclearCount > 0 && <span className="ai-insight-pill">Needs attention</span>}
            </div>
            <strong className="ai-insight-headline">
              {pendingBrief ? (
                <>
                  <span className="ai-insight-bolt" aria-hidden="true">
                    <Icon name="bolt" size={14} />
                  </span>
                  <span>
                    {unclearCount} unclear or missing items detected in &ldquo;{pendingBrief.title}&rdquo;
                  </span>
                </>
              ) : (
                <span>Ready to analyze your next client request and flag scope gaps before kickoff.</span>
              )}
            </strong>
          </div>
        </div>
        <button
          className="btn btn-primary ai-insight-cta"
          onClick={() => (pendingBrief ? openBrief(pendingBrief.id) : startNewBrief())}
        >
          {pendingBrief ? 'Review Request' : 'Analyze Request'} <Icon name="arrow" size={15} />
        </button>
      </section>

      <div className="dashboard-grid">
        <section className="panel recent-panel reveal-on-scroll">
          <div className="panel-heading">
            <div>
              <h2>Recent Projects</h2>
              <p>Active workspaces launched from approved briefs</p>
            </div>
            <button className="text-button" onClick={() => navigateTo('/projects')}>
              All projects <Icon name="arrow" size={14} />
            </button>
          </div>
          {projects.length ? (
            <>
              <div className="dashboard-projects-list">
                {projects.slice(0, 3).map((project) => {
                  const done = project.tasks.filter((t) => t.status === 'Completed').length
                  const pct = project.tasks.length ? Math.round((done / project.tasks.length) * 100) : 0
                  const health = getProjectHealth(project, currentDate)
                  const statusPillClass =
                    health.tone === 'red' ? 'status-overdue' : health.tone === 'amber' ? 'status-draft' : 'status-confirmed'
                  return (
                    <button
                      className="dash-project-card"
                      key={project.id}
                      onClick={() => navigateTo('/projects/workspace', project.id, 'Overview')}
                    >
                      <div className="dash-project-top">
                        <div>
                          <strong>{project.name}</strong>
                          <small>{project.client}</small>
                        </div>
                        <span className={`status-pill ${statusPillClass}`}>
                          <span />
                          {health.status}
                        </span>
                      </div>
                      <div className="dash-project-progress-row">
                        <div className="progress-track">
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <strong>{pct}%</strong>
                      </div>
                      <div className="dash-project-meta">
                        <span>
                          {done} / {project.tasks.length} tasks · {formatHoursCompact(project.seconds)} tracked
                        </span>
                        <span>
                          {project.deadline ? `Due ${formatShortDate(project.deadline)}` : 'Flexible deadline'}
                          {project.budgetTotal ? ` · ${formatCompactCurrency(project.budgetSpent ?? 0)} / ${formatCompactCurrency(project.budgetTotal)}` : ''}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
              {primaryProject && (
                <div className="panel-foot-bar">
                  <span>
                    {projects.length} active {projects.length === 1 ? 'workspace' : 'workspaces'} · {totalOpenTasks} open{' '}
                    {totalOpenTasks === 1 ? 'task' : 'tasks'} remaining
                  </span>
                  <button
                    className="text-button"
                    onClick={() => navigateTo('/projects/workspace', primaryProject.id, 'Overview')}
                  >
                    Open workspace <Icon name="arrow" size={14} />
                  </button>
                </div>
              )}
            </>
          ) : (() => {
            const approvedBrief = briefs.find((b) => b.status === 'Confirmed')
            return approvedBrief ? (
              <div className="empty-inline">
                <span className="empty-icon">
                  <Icon name="folder" size={21} />
                </span>
                <strong>Approved brief ready for FreelanceFlow</strong>
                <p>&ldquo;{approvedBrief.title}&rdquo; is approved. Open it to finish launching your project workspace.</p>
                <button className="text-button" onClick={() => openBrief(approvedBrief.id)}>
                  Open Approved Brief <Icon name="arrow" size={15} />
                </button>
              </div>
            ) : (
              <div className="empty-inline">
                <span className="empty-icon">
                  <Icon name="folder" size={21} />
                </span>
                <strong>Your next project starts with an approved brief.</strong>
                <p>Create and approve a brief to launch your first FreelanceFlow workspace.</p>
                <button className="text-button" onClick={startNewBrief}>
                  Create a Brief <Icon name="arrow" size={15} />
                </button>
              </div>
            )
          })()}
        </section>

        <section className="panel recent-panel reveal-on-scroll">
          <div className="panel-heading">
            <div>
              <h2>Upcoming Deadlines</h2>
              <p>Deliverables, project milestones, and invoices</p>
            </div>
            <span className="insight-icon" aria-hidden="true">
              <Icon name="calendar" size={16} />
            </span>
          </div>
          {deadlineEntries.length ? (
            <div className="deadline-list">
              {deadlineEntries.slice(0, 4).map((item) => (
                <button className="deadline-row" key={item.id} onClick={item.onClick}>
                  <span className="deadline-date-badge">{formatShortDate(item.deadline).toUpperCase()}</span>
                  <span className="project-row-copy">
                    <strong>{item.title}</strong>
                    <small>{item.sub}</small>
                  </span>
                  <span className="row-chevron" aria-hidden="true">
                    <Icon name="chevron" size={15} />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-inline">
              <span className="empty-icon">
                <Icon name="calendar" size={20} />
              </span>
              <strong>No deadlines scheduled</strong>
              <p>Add a target date to your brief or tasks to track upcoming milestones.</p>
            </div>
          )}
        </section>
      </div>

      <div className="dashboard-grid dashboard-lower-grid">
        <section className="panel recent-panel reveal-on-scroll">
          <div className="panel-heading">
            <div>
              <h2>Recent Briefs</h2>
              <p>BriefReady scope analysis &amp; approval status</p>
            </div>
            <button className="text-button" onClick={() => navigateTo('/briefs')}>
              All briefs <Icon name="arrow" size={14} />
            </button>
          </div>
          {briefs.length ? (
            <>
              <div className="brief-dash-list">
                {briefs.slice(0, 4).map((brief) => {
                  const lifecycle = getBriefLifecycle(brief, projects)
                  const needsAttention = brief.status !== 'Confirmed' && brief.unclear.length + brief.missing.length > 0
                  const label =
                    lifecycle === 'Project Created'
                      ? 'Converted'
                      : lifecycle === 'Approved'
                        ? 'Approved'
                        : lifecycle === 'Draft'
                          ? 'Draft'
                          : 'Ready for Review'
                  const badgeClass =
                    label === 'Converted' || label === 'Approved'
                      ? 'status-confirmed'
                      : needsAttention
                        ? 'status-draft'
                        : 'status-progress'
                  return (
                    <button className="brief-dash-row" key={brief.id} onClick={() => openBrief(brief.id)}>
                      <span className="project-monogram">{brief.title.slice(0, 1).toUpperCase()}</span>
                      <span className="project-row-copy">
                        <strong>{brief.title}</strong>
                        <small>
                          {brief.clientName || 'Demo Client'} · {computeCompleteness(brief)}% complete · {formatShortDate(brief.createdAt.slice(0, 10))}
                        </small>
                      </span>
                      <span className={`status-pill status-pill-compact ${badgeClass}`}>
                        <span />
                        {label}
                      </span>
                      <span className="row-chevron" aria-hidden="true">
                        <Icon name="chevron" size={15} />
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="panel-foot-bar">
                <span>
                  {briefs.length} {briefs.length === 1 ? 'brief' : 'briefs'} · {convertedBriefCount} converted, {pendingBriefCount} pending review
                </span>
                <button className="text-button" onClick={startNewBrief}>
                  New brief <Icon name="arrow" size={14} />
                </button>
              </div>
            </>
          ) : (
            <div className="empty-inline">
              <span className="empty-icon">
                <Icon name="file" size={20} />
              </span>
              <strong>Your first brief is one request away.</strong>
              <p>Paste a client message to generate a structured BriefReady plan.</p>
              <button className="text-button" onClick={startNewBrief}>
                Create a Brief <Icon name="arrow" size={15} />
              </button>
            </div>
          )}
        </section>

        <section className="panel activity-panel reveal-on-scroll">
          <div className="panel-heading">
            <div>
              <h2>Recent Activity</h2>
              <p>Timeline across BriefReady and FreelanceFlow</p>
            </div>
          </div>
          {activities.length ? (
            <div className="activity-timeline">
              {activities.slice(0, 6).map((item) => {
                const meta = activityMeta(item.kind)
                return (
                  <div className="activity-item" key={item.id}>
                    <span className={`activity-dot ${meta.tone}`} aria-hidden="true">
                      <Icon name={meta.icon} size={12} />
                    </span>
                    <div className="activity-body">
                      <div className="activity-title-row">
                        <strong>{item.title}</strong>
                        <small>{item.timeLabel}</small>
                      </div>
                      <p>{item.detail}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="activity-empty">
              <span className="empty-icon">
                <Icon name="clock" size={20} />
              </span>
              <strong>No activity yet</strong>
              <p>Create a brief to start tracking your BriefFlow workflow.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function CreatePage(props: {
  title: string
  setTitle: (value: string) => void
  category: string
  setCategory: (value: string) => void
  deadline: string
  setDeadline: (value: string) => void
  request: string
  setRequest: (value: string) => void
  analyze: (event: FormEvent) => void
  analyzing: boolean
  analysisProgress: number
  analysisError: string
  clearAnalysisError: () => void
  setRequestExample: () => void
}) {
  const [formError, setFormError] = useState('')
  const stages = [
    'Extracting confirmed requirements',
    'Flagging unclear wording',
    'Identifying missing decisions',
    'Generating deliverables & client questions',
  ]
  const activeStage = Math.min(stages.length - 1, Math.floor(props.analysisProgress / 25))
  const trimmedLen = props.request.trim().length
  const isReady = trimmedLen >= 20
  const displayedError = formError || props.analysisError

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (props.analyzing) return
    if (trimmedLen < 20) {
      setFormError(
        trimmedLen === 0
          ? 'Paste a client message, email, or discovery note to start requirement analysis.'
          : `Add a little more detail (${20 - trimmedLen} more characters needed) so BriefReady can separate confirmed scope from unclear items.`,
      )
      return
    }
    setFormError('')
    props.clearAnalysisError()
    props.analyze(event)
  }

  const handleLoadSample = () => {
    setFormError('')
    props.clearAnalysisError()
    props.setRequestExample()
  }

  return (
    <div className="create-page-view">
      <div className="create-header">
        <div className="create-brand-eyebrow">
          <Icon name="spark" size={13} />
          <span>BriefReady</span>
        </div>
        <h1>Turn a client request into a structured brief.</h1>
        <p>
          Paste the client&apos;s original message. BriefFlow separates confirmed requirements, unclear wording, missing
          decisions, and deliverables before you approve the scope.
        </p>
        <div className="create-flow-strip" aria-label="BriefReady to FreelanceFlow process">
          <span>Client Input</span>
          <Icon name="arrow" size={12} />
          <span className="flow-highlight">BriefReady AI</span>
          <Icon name="arrow" size={12} />
          <span>Structured Brief</span>
          <Icon name="arrow" size={12} />
          <span>Review &amp; Approve</span>
          <Icon name="arrow" size={12} />
          <span>FreelanceFlow</span>
        </div>
      </div>

      <BriefStepper step={props.analyzing ? 2 : 1} />

      <div className="create-layout">
        <form className="panel request-panel" onSubmit={handleSubmit} noValidate>
          <div className="form-section-head">
            <span className="form-step" aria-hidden="true">01</span>
            <div>
              <h2>Client request</h2>
              <p>Paste the original message exactly as the client sent it.</p>
            </div>
          </div>

          <div className="form-fields-row">
            <label className="field-label field-secondary" htmlFor="brief-title">
              <span className="label-row">
                Project title <span className="label-optional">Optional</span>
              </span>
              <input
                id="brief-title"
                value={props.title}
                disabled={props.analyzing}
                onChange={(event) => props.setTitle(event.target.value)}
                placeholder="e.g. Website Redesign"
              />
            </label>
            <label className="field-label field-secondary" htmlFor="brief-category">
              <span className="label-row">Category</span>
              <select
                id="brief-category"
                value={props.category}
                disabled={props.analyzing}
                onChange={(event) => props.setCategory(event.target.value)}
              >
                {['Website', 'Branding', 'Design', 'Development', 'Marketing', 'Writing', 'Other'].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="field-label field-secondary" htmlFor="brief-deadline">
              <span className="label-row">
                Deadline <span className="label-optional">Optional</span>
              </span>
              <input
                id="brief-deadline"
                type="date"
                value={props.deadline}
                disabled={props.analyzing}
                onChange={(event) => props.setDeadline(event.target.value)}
              />
            </label>
          </div>

          <div className="request-field-group">
            <label className="field-label request-label" htmlFor="brief-request">
              <span className="label-row">
                Client&apos;s original request <span className="required-label">Required</span>
              </span>
              <span className="field-support">
                Paste the exact message, email, or discovery notes from your client.
              </span>
            </label>
            <div className={`request-box ${props.request.trim().length > 0 ? 'has-value' : ''} ${formError ? 'has-error' : ''}`}>
              <textarea
                id="brief-request"
                value={props.request}
                disabled={props.analyzing}
                onChange={(event) => {
                  props.setRequest(event.target.value)
                  if (formError && event.target.value.trim().length >= 20) setFormError('')
                  if (props.analysisError) props.clearAnalysisError()
                }}
                placeholder="Paste an email, chat message, or discovery note from your client..."
                aria-required="true"
                aria-invalid={Boolean(displayedError)}
                aria-describedby={displayedError ? 'brief-request-error' : 'brief-request-meta'}
                rows={6}
              />
              <div className="request-bottom" id="brief-request-meta">
                <span className="request-char-meta">
                  <strong>{props.request.length}</strong> characters
                  <span className="meta-sep" aria-hidden="true">·</span>
                  Original wording stays preserved
                </span>
                <button
                  type="button"
                  className="sample-request-btn"
                  disabled={props.analyzing}
                  onClick={handleLoadSample}
                >
                  Try a sample request <Icon name="arrow" size={13} />
                </button>
              </div>
            </div>
          </div>

          {displayedError && (
            <div className="create-error-banner" role="alert" id="brief-request-error">
              <span className="create-error-icon" aria-hidden="true">
                <Icon name="alert" size={16} />
              </span>
              <div className="create-error-copy">
                <strong>We couldn&apos;t analyze this request.</strong>
                <p>{displayedError}</p>
              </div>
              <button type="button" className="create-error-action" onClick={handleLoadSample}>
                Try sample request →
              </button>
            </div>
          )}

          <div className="ai-callout">
            <span className="ai-callout-icon" aria-hidden="true">
              <Icon name="spark" size={15} />
            </span>
            <div className="ai-callout-copy">
              <div className="ai-callout-head">
                <strong>BriefReady AI</strong>
                <span className="ai-ready-tag">AI READY</span>
              </div>
              <p>
                Turns your raw client message into structured requirements.{' '}
                <strong className="ai-callout-emphasis">
                  Confirmed facts stay separate from unclear wording and missing decisions.
                </strong>
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={!isReady || props.analyzing}
            className={`btn btn-primary analyze-button ${props.analyzing ? 'is-analyzing' : ''}`}
          >
            {props.analyzing ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Analyzing request...
              </>
            ) : (
              <>
                <Icon name="spark" size={16} /> Analyze Brief <Icon name="arrow" size={16} />
              </>
            )}
          </button>

          {!props.analyzing && !displayedError && (
            <p className={`analyze-hint ${isReady ? 'is-ready' : ''}`}>
              {isReady ? 'Ready to analyze your request.' : 'Add a client request to start the analysis.'}
            </p>
          )}

          {props.analyzing && (
            <div className="analysis-progress-card" role="status" aria-live="polite">
              <div className="analysis-progress-title">
                <span className="analysis-spark-pulse" aria-hidden="true">
                  <Icon name="spark" size={17} />
                </span>
                <div>
                  <strong>Analyzing your request...</strong>
                  <small>Separating confirmed facts from unclear items and missing decisions</small>
                </div>
                <span className="analysis-pct">{props.analysisProgress}%</span>
              </div>
              <div className="analysis-progress-track">
                <i style={{ width: `${props.analysisProgress}%` }} />
              </div>
              <div className="analysis-stages">
                {stages.map((stage, index) => (
                  <div
                    className={`analysis-stage ${index < activeStage ? 'stage-done' : index === activeStage ? 'stage-current' : ''}`}
                    key={stage}
                  >
                    <span>{index < activeStage ? <Icon name="check" size={12} /> : index + 1}</span>
                    {stage}
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>

        <aside className="create-aside" aria-label="Why BriefReady">
          <div className="why-briefready-card">
            <span className="eyebrow">WHY BRIEFREADY?</span>
            <ol className="why-list">
              <li>
                <span className="why-num">01</span>
                <div>
                  <strong>Understand</strong>
                  <p>AI extracts what the client explicitly requested.</p>
                </div>
              </li>
              <li>
                <span className="why-num">02</span>
                <div>
                  <strong>Clarify</strong>
                  <p>Unclear requirements and missing decisions are flagged.</p>
                </div>
              </li>
              <li>
                <span className="why-num">03</span>
                <div>
                  <strong>Execute</strong>
                  <p>Approved deliverables become FreelanceFlow tasks.</p>
                </div>
              </li>
            </ol>
          </div>

          <div className="no-assumptions-card">
            <span className="no-assumptions-icon" aria-hidden="true">
              <Icon name="shield" size={15} />
            </span>
            <div>
              <span className="no-assumptions-label">NO ASSUMPTIONS</span>
              <p>BriefFlow never presents unclear client wording as confirmed scope.</p>
            </div>
          </div>

          <div className="aside-workflow-note">
            <span className="aside-workflow-label">OUTPUT</span>
            <div className="aside-workflow-tags">
              <span>Confirmed scope</span>
              <span>Client questions</span>
              <span>Deliverables</span>
              <span>Tasks</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

function BriefPage(props: {
  brief: Brief
  projects: Project[]
  editing: boolean
  setEditing: (value: boolean) => void
  updateBrief: (id: string, changes: Partial<Brief>) => void
  listEditor: (label: string, values: string[], field: 'confirmed' | 'unclear' | 'missing' | 'deliverables' | 'questions') => ReactNode
  copyBrief: () => void
  saveBriefChanges: () => void
  savingBrief: boolean
  briefLoading: boolean
  confirmBrief: () => void
  approvingBrief: boolean
  regenerateBrief: () => void
  reanalyzing: boolean
  createProject: () => void
  creatingProject: boolean
  approvalStage: number | null
  openWorkspace: () => void
  clientName: string
  setClientName: (value: string) => void
  clientEmail: string
  setClientEmail: (value: string) => void
  goToBriefs: () => void
}) {
  const { brief, projects, approvalStage } = props
  const completeness = computeCompleteness(brief)
  const lifecycle = getBriefLifecycle(brief, projects)
  const hasProject = lifecycle === 'Project Created'

  const transitionSteps = [
    { label: 'Brief Approved', icon: 'check' },
    { label: 'Creating Project', icon: 'spark' },
    { label: 'Tasks Generated', icon: 'tasks' },
    { label: 'Workspace Ready', icon: 'folder' },
  ]

  return (
    <>
      <div className="page-heading heading-row brief-heading">
        <div>
          <button className="back-link" onClick={props.goToBriefs}>
            MY BRIEFS <Icon name="chevron" size={12} /> {lifecycle.toUpperCase()}
          </button>
          <h1>{brief.title}</h1>
          <p>
            {brief.clientName || props.clientName} <span>·</span> {brief.category} <span>·</span> Created {new Date(brief.createdAt).toLocaleDateString()}
            {brief.deadline && (
              <>
                <span>·</span> Due {formatShortDate(brief.deadline)}
              </>
            )}
          </p>
        </div>
        <span className={`status-pill ${brief.status === 'Confirmed' ? 'status-confirmed' : 'status-draft'}`}>
          <span />
          {props.briefLoading ? 'Syncing...' : lifecycle}
        </span>
      </div>

      <BriefStepper step={brief.status === 'Confirmed' || approvalStage !== null ? 4 : 3} />

      {approvalStage !== null && (
        <section className="panel approval-transition-card" role="status" aria-live="polite">
          <div className="approval-transition-head">
            <span className="eyebrow">FREELANCEFLOW WORKSPACE</span>
            <h2>{approvalStage >= 4 ? '✓ Project Created' : 'Launching your FreelanceFlow workspace...'}</h2>
            <p className="approval-subcopy">
              {approvalStage >= 4
                ? 'Your FreelanceFlow workspace is ready with tasks, timeline, client details, and billing.'
                : 'Converting approved deliverables into project tasks and timeline milestones.'}
            </p>
          </div>
          <div className="approval-flow-steps">
            {transitionSteps.map((item, idx) => {
              const stepNum = idx + 1
              const done = approvalStage >= stepNum
              return (
                <div className="approval-flow-unit" key={item.label}>
                  <div className={`approval-flow-pill ${done ? 'is-done' : ''}`}>
                    <span className="approval-flow-icon">
                      <Icon name={item.icon} size={14} />
                    </span>
                    <strong>{item.label}</strong>
                  </div>
                  {idx < transitionSteps.length - 1 && <span className="approval-flow-arrow">→</span>}
                </div>
              )
            })}
          </div>
          {approvalStage >= 4 && (
            <div className="approval-transition-cta">
              <button className="btn btn-primary btn-large" onClick={props.openWorkspace}>
                Open Project <Icon name="arrow" size={16} />
              </button>
            </div>
          )}
        </section>
      )}

      {brief.status === 'Confirmed' && !hasProject && approvalStage === null && (
        <section className="panel approval-ready-banner">
          <div className="approval-ready-copy">
            <span className="approval-check-circle">
              <Icon name="check" size={18} />
            </span>
            <div>
              <strong>✓ Brief Approved</strong>
              <p>Your requirements are ready to become a FreelanceFlow project workspace.</p>
            </div>
          </div>
          <button className="btn btn-primary btn-large" disabled={props.creatingProject} onClick={props.createProject}>
            {props.creatingProject ? 'Creating Project...' : 'Create FreelanceFlow Project'} <Icon name="arrow" size={16} />
          </button>
        </section>
      )}

      {hasProject && approvalStage === null && (
        <section className="panel approval-ready-banner is-launched">
          <div className="approval-ready-copy">
            <span className="approval-check-circle">
              <Icon name="folder" size={18} />
            </span>
            <div>
              <strong>✓ Project Created</strong>
              <p>Your FreelanceFlow workspace is active for this approved brief.</p>
            </div>
          </div>
          <button className="btn btn-primary btn-large" onClick={props.openWorkspace}>
            Open Project <Icon name="arrow" size={16} />
          </button>
        </section>
      )}

      <section className="panel brief-milestone-card">
        <div className="brief-milestone-left">
          <CircularScore score={completeness} size={64} stroke={6} label="" showPercent />
          <div>
            <span className="eyebrow">{brief.status === 'Confirmed' ? 'BRIEFREADY · APPROVED' : 'BRIEFREADY · AI ANALYZED'}</span>
            <h2>Brief completeness · {brief.status === 'Confirmed' ? 'Approved' : 'Ready for review'}</h2>
            <div className="milestone-counts">
              <span className="count-pill tone-green">✓ {brief.confirmed.length} Confirmed</span>
              <span className="count-pill tone-yellow">⚠ {brief.unclear.length} Unclear</span>
              <span className="count-pill tone-red">✕ {brief.missing.length} Missing</span>
              <span className="count-pill tone-coral">{brief.deliverables.length} Deliverables</span>
            </div>
          </div>
        </div>
        <div className="brief-milestone-actions">
          <button className="btn btn-white" onClick={() => props.setEditing(!props.editing)}>
            <Icon name="edit" size={15} /> {props.editing ? 'Preview Brief' : 'Edit Brief'}
          </button>
          {brief.status !== 'Confirmed' ? (
            <button className="btn btn-primary" disabled={props.approvingBrief} onClick={props.confirmBrief}>
              <Icon name="check" size={15} /> {props.approvingBrief ? 'Approving...' : 'Approve Brief'}
            </button>
          ) : !hasProject ? (
            <button className="btn btn-primary" disabled={props.creatingProject} onClick={props.createProject}>
              {props.creatingProject ? 'Launching...' : 'Launch FreelanceFlow Project'} <Icon name="arrow" size={16} />
            </button>
          ) : (
            <button className="btn btn-primary" onClick={props.openWorkspace}>
              Open Project <Icon name="arrow" size={16} />
            </button>
          )}
        </div>
      </section>

      {props.editing ? (
        <div className="panel editor-panel">
          <div className="panel-heading">
            <div>
              <h2>Edit Project Brief</h2>
              <p>Reorder items by dragging, clarify requirements, or refine deliverables before approval.</p>
            </div>
            <span className="edit-badge">
              <Icon name="edit" size={14} /> EDITING MODE
            </span>
          </div>
          <label className="field-label">
            Project title
            <input value={brief.title} onChange={(event) => props.updateBrief(brief.id, { title: event.target.value })} />
          </label>
          <div className="editor-grid">
            {props.listEditor('Confirmed Requirements', brief.confirmed, 'confirmed')}
            {props.listEditor('Unclear Requirements', brief.unclear, 'unclear')}
            {props.listEditor('Missing Decisions', brief.missing, 'missing')}
            {props.listEditor('Deliverables', brief.deliverables, 'deliverables')}
            {props.listEditor('Client Questions', brief.questions, 'questions')}
          </div>
          <label className="field-label">
            Original client request{brief.isBackendSynced ? ' (preserved)' : ''}
            <textarea
              className="original-edit"
              readOnly={Boolean(brief.isBackendSynced)}
              value={brief.original}
              onChange={(event) => {
                if (brief.isBackendSynced) return
                props.updateBrief(brief.id, { original: event.target.value })
              }}
            />
          </label>
          <div className="editor-footer">
            <button
              className="btn btn-primary"
              disabled={props.savingBrief}
              onClick={props.saveBriefChanges}
            >
              <Icon name="check" size={16} /> {props.savingBrief ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="brief-cards">
            <BriefCard
              icon="check"
              title="Confirmed Requirements"
              badge={`${brief.confirmed.length} from request`}
              caption="Explicitly stated in the client’s message — verified scope"
              tone="green"
              onEdit={() => props.setEditing(true)}
            >
              {brief.confirmed.length ? (
                <ul className="brief-list">
                  {brief.confirmed.map((item, index) => (
                    <li key={index}>
                      <span className="list-check">
                        <Icon name="check" size={12} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted-copy">Nothing confirmed yet — edit your brief to add verified requirements.</p>
              )}
            </BriefCard>

            <BriefCard
              icon="alert"
              title="Unclear Requirements"
              badge={`${brief.unclear.length} needs review`}
              caption="Ambiguous wording flagged by AI — do not assume as fact"
              tone="amber"
              onEdit={() => props.setEditing(true)}
            >
              {brief.unclear.length ? (
                <ul className="brief-list">
                  {brief.unclear.map((item, index) => (
                    <li key={index}>
                      <span className="list-question">
                        <Icon name="alert" size={12} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted-copy">No unclear requirements flagged.</p>
              )}
            </BriefCard>

            <BriefCard
              icon="close"
              title="Missing Decisions"
              badge={`${brief.missing.length} requires input`}
              caption="Critical decisions missing from the request — needs client input"
              tone="rose"
              onEdit={() => props.setEditing(true)}
            >
              {brief.missing.length ? (
                <ul className="brief-list">
                  {brief.missing.map((item, index) => (
                    <li key={index}>
                      <span className="list-missing">
                        <Icon name="close" size={11} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted-copy">No missing decisions flagged.</p>
              )}
            </BriefCard>

            <BriefCard
              icon="box"
              title="Deliverables"
              badge={`${brief.deliverables.length} deliverables`}
              caption="Becomes your FreelanceFlow task list when the project launches"
              tone="blue"
              onEdit={() => props.setEditing(true)}
            >
              {brief.deliverables.length ? (
                <ul className="brief-list">
                  {brief.deliverables.map((item, index) => (
                    <li key={index}>
                      <span className="deliverable-dot" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted-copy">Add deliverables with Edit brief.</p>
              )}
            </BriefCard>

            <BriefCard
              icon="message"
              title="Client Questions"
              badge={`${brief.questions.length} questions`}
              caption="Ready-to-send questions to confirm open items before kickoff"
              tone="lavender"
              onEdit={() => props.setEditing(true)}
            >
              {brief.questions.length ? (
                <ul className="brief-list question-list">
                  {brief.questions.map((item, index) => (
                    <li key={index}>
                      <span className="question-number">{String(index + 1).padStart(2, '0')}</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted-copy">Add client questions with Edit brief.</p>
              )}
            </BriefCard>

            <BriefCard icon="file" title="Original Client Request" badge="Source" caption="The client’s exact message, preserved for reference" tone="slate">
              <blockquote className="original-quote">{brief.original}</blockquote>
            </BriefCard>
          </div>

          <div className="brief-toolbar">
            <div>
              <span className="toolbar-ai">
                <Icon name="spark" size={14} />
              </span>
              <span>
                <strong>BriefReady Analysis Complete.</strong> Review items above, copy questions for your client, or approve to launch FreelanceFlow.
              </span>
            </div>
            <div className="toolbar-actions">
              <button className="btn btn-white" onClick={() => props.setEditing(true)}>
                <Icon name="edit" size={15} /> Edit
              </button>
              <button className="btn btn-white" disabled={props.reanalyzing} onClick={props.regenerateBrief}>
                <Icon name="refresh" size={15} /> {props.reanalyzing ? 'Analyzing...' : 'Re-analyze'}
              </button>
              <button className="btn btn-white" onClick={props.copyBrief}>
                <Icon name="copy" size={15} /> Copy
              </button>
            </div>
          </div>

          <details className="client-details">
            <summary>
              Client details for FreelanceFlow project ({brief.clientName || props.clientName}) <Icon name="chevron" size={15} />
            </summary>
            <div className="client-fields">
              <label className="field-label">
                Client name
                <input
                  value={brief.clientName ?? props.clientName}
                  onChange={(event) => {
                    props.updateBrief(brief.id, { clientName: event.target.value })
                    props.setClientName(event.target.value)
                  }}
                  placeholder="Demo Client"
                />
              </label>
              <label className="field-label">
                Client email <span>OPTIONAL</span>
                <input type="email" value={props.clientEmail} onChange={(event) => props.setClientEmail(event.target.value)} placeholder="client@example.com" />
              </label>
            </div>
          </details>
        </>
      )}
    </>
  )
}

function BriefCard({
  icon,
  title,
  badge,
  caption,
  tone,
  onEdit,
  children,
}: {
  icon: string
  title: string
  badge?: string
  caption: string
  tone: string
  onEdit?: () => void
  children: ReactNode
}) {
  return (
    <article className={`brief-card brief-card-${tone}`}>
      <div className="brief-card-head">
        <span className={`brief-card-icon ${tone}`}>
          <Icon name={icon} size={17} />
        </span>
        <div className="brief-card-title-wrap">
          <div className="brief-card-title-row">
            <h3>{title}</h3>
            {badge && <span className={`brief-section-badge tone-${tone}`}>{badge}</span>}
          </div>
          <p>{caption}</p>
        </div>
        {onEdit && (
          <button className="icon-btn" title={`Edit ${title}`} aria-label={`Edit ${title}`} onClick={onEdit}>
            <Icon name="edit" size={15} />
          </button>
        )}
      </div>
      <div className="brief-card-content">{children}</div>
    </article>
  )
}

function BriefsPage({
  briefs,
  projects,
  search,
  setSearch,
  openBrief,
  startNewBrief,
}: {
  briefs: Brief[]
  projects: Project[]
  search: string
  setSearch: (value: string) => void
  openBrief: (id: string) => void
  startNewBrief: () => void
}) {
  const lifecycleStages = ['Draft', 'Analyzed', 'Reviewed', 'Approved', 'Project Created'] as const

  return (
    <>
      <div className="page-heading heading-row">
        <div>
          <span className="eyebrow">BRIEFREADY · REQUIREMENT INTELLIGENCE</span>
          <h1>My Briefs</h1>
          <p>Structured client requests tracked from AI analysis through approval and project creation.</p>
        </div>
        <button className="btn btn-primary" onClick={startNewBrief}>
          <Icon name="plus" size={17} /> Create Brief
        </button>
      </div>
      <div className="list-toolbar panel">
        <label className="search-field">
          <Icon name="search" size={17} />
          <input aria-label="Search briefs" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search briefs by title or client..." />
        </label>
        <span>
          {briefs.length} {briefs.length === 1 ? 'brief' : 'briefs'}
        </span>
      </div>
      {briefs.length ? (
        <div className="brief-list-grid">
          {briefs.map((brief) => {
            const lifecycle = getBriefLifecycle(brief, projects)
            const stageIdx = lifecycleStages.indexOf(lifecycle)
            const displayStatus =
              lifecycle === 'Project Created'
                ? 'Converted'
                : lifecycle === 'Approved'
                  ? 'Approved'
                  : lifecycle === 'Draft'
                    ? 'Draft'
                    : 'Ready for Review'
            const statusClass =
              displayStatus === 'Converted' || displayStatus === 'Approved' ? 'status-confirmed' : 'status-draft'
            return (
              <button className="brief-list-card" key={brief.id} onClick={() => openBrief(brief.id)}>
                <div className="brief-list-card-head">
                  <div>
                    <h3>{brief.title}</h3>
                    <small className="brief-client-sub">{brief.clientName || 'Demo Client'}</small>
                  </div>
                  <span className={`status-pill ${statusClass}`}>
                    <span />
                    {displayStatus}
                  </span>
                </div>

                <div className="brief-metrics-chips">
                  <span>{brief.confirmed.length} requirements</span>
                  <span className="chip-amber">{brief.unclear.length} unclear items</span>
                  <span className="chip-red">{brief.missing.length} missing decisions</span>
                  <span>{brief.deliverables.length} deliverables</span>
                </div>

                <div className="brief-lifecycle-bar" aria-label={`Brief lifecycle: ${lifecycle}`}>
                  {lifecycleStages.map((stage, idx) => (
                    <span key={stage} className={`lifecycle-step ${idx <= stageIdx ? 'is-reached' : ''} ${idx === stageIdx ? 'is-current' : ''}`}>
                      <i>{idx < stageIdx ? '✓' : idx + 1}</i>
                      <span>{stage}</span>
                    </span>
                  ))}
                </div>

                <div className="brief-list-card-foot">
                  <span>
                    {computeCompleteness(brief)}% completeness · Created {new Date(brief.createdAt).toLocaleDateString()}
                  </span>
                  <span className="open-link">
                    {displayStatus === 'Converted' ? 'Open Brief' : 'Review Brief'} <Icon name="arrow" size={15} />
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title={search ? 'No matching briefs' : 'Your first brief is one request away.'}
          body={
            search
              ? 'Try a different search, or clear the search box.'
              : 'Paste a client request and let BriefReady turn it into a structured plan.'
          }
          action={search ? 'Clear search' : 'Create a Brief'}
          onAction={search ? () => setSearch('') : startNewBrief}
        />
      )}
    </>
  )
}

function ProjectsPage({
  projects,
  currentDate,
  search,
  setSearch,
  navigateTo,
  startNewBrief,
}: {
  projects: Project[]
  currentDate: Date
  search: string
  setSearch: (value: string) => void
  navigateTo: (path: string, projectId?: string) => void
  startNewBrief: () => void
}) {
  return (
    <>
      <div className="page-heading heading-row">
        <div>
          <span className="eyebrow">FREELANCEFLOW · PROJECT EXECUTION</span>
          <h1>Your Projects</h1>
          <p>Manage approved briefs with tasks, timelines, clients, time tracking, and invoices.</p>
        </div>
        <button className="btn btn-primary" onClick={startNewBrief}>
          <Icon name="plus" size={17} /> Create Brief
        </button>
      </div>
      <div className="list-toolbar panel">
        <label className="search-field">
          <Icon name="search" size={17} />
          <input aria-label="Search projects" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a project or client..." />
        </label>
        <span>
          {projects.length} {projects.length === 1 ? 'project' : 'projects'}
        </span>
      </div>
      {projects.length ? (
        <div className="project-cards">
          {projects.map((project) => {
            const done = project.tasks.filter((task) => task.status === 'Completed').length
            const percent = project.tasks.length ? Math.round((done / project.tasks.length) * 100) : 0
            const health = getProjectHealth(project, currentDate)
            const statusClass =
              health.tone === 'red' ? 'status-overdue' : health.tone === 'amber' ? 'status-draft' : 'status-confirmed'
            return (
              <button className="project-card panel" key={project.id} onClick={() => navigateTo('/projects/workspace', project.id)}>
                <div className="project-card-top">
                  <span className="project-monogram">{project.name.slice(0, 1).toUpperCase()}</span>
                  <span className={`status-pill ${statusClass}`}>
                    <span />
                    {health.status}
                  </span>
                </div>
                <h3>{project.name}</h3>
                <p>
                  {project.description.slice(0, 108)}
                  {project.description.length > 108 ? '…' : ''}
                </p>
                <div className="project-meta">
                  <span>
                    <Icon name="users" size={14} />
                    {project.client}
                  </span>
                  <span>
                    <Icon name="calendar" size={14} />
                    {project.deadline ? `Due ${formatShortDate(project.deadline)}` : 'Flexible'}
                  </span>
                  <span>
                    <Icon name="clock" size={14} />
                    {formatHoursCompact(project.seconds)}
                  </span>
                </div>
                <div className="project-progress-copy">
                  <span>{done} / {project.tasks.length} tasks completed</span>
                  <strong>{percent}%</strong>
                </div>
                <div className="progress-track">
                  <i style={{ width: `${percent}%` }} />
                </div>
                <div className="project-card-bottom">
                  <span>
                    Budget: {project.budgetTotal ? `${formatCompactCurrency(project.budgetSpent ?? 0)} / ${formatCompactCurrency(project.budgetTotal)}` : 'Not set'}
                  </span>
                  <span className="open-link">
                    Open Workspace <Icon name="arrow" size={15} />
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title={search ? 'No matching projects' : 'Your next project starts with an approved brief.'}
          body={search ? 'Try another search term.' : 'Approve a brief to launch your first FreelanceFlow workspace.'}
          action={search ? 'Clear search' : 'Create a Brief'}
          onAction={search ? () => setSearch('') : startNewBrief}
        />
      )}
    </>
  )
}

function Workspace({
  project,
  currentDate,
  tab,
  setTab,
  updateProject,
  addTask,
  taskDraft,
  setTaskDraft,
  taskPriorityDraft,
  setTaskPriorityDraft,
  editTaskId,
  setEditTaskId,
  editTaskTitle,
  setEditTaskTitle,
  updateTask,
  deleteTask,
  sessionElapsed,
  totalElapsed,
  totalSeconds,
  sessionSeconds,
  timerActive,
  onStartTimer,
  onPauseTimer,
  onStopTimer,
  setToast,
  openInvoice,
  openScopeModal,
  navigateTo,
}: {
  project: Project
  currentDate: Date
  tab: string
  setTab: (value: string) => void
  updateProject: (changes: Partial<Project>, syncBackend?: boolean) => void
  addTask: (event: FormEvent) => void
  taskDraft: string
  setTaskDraft: (value: string) => void
  taskPriorityDraft: TaskPriority
  setTaskPriorityDraft: (value: TaskPriority) => void
  editTaskId: string
  setEditTaskId: (value: string) => void
  editTaskTitle: string
  setEditTaskTitle: (value: string) => void
  updateTask: (id: string, changes: Partial<Task>) => void
  deleteTask: (taskId: string) => void
  sessionElapsed: string
  totalElapsed: string
  totalSeconds: number
  sessionSeconds: number
  timerActive: boolean
  onStartTimer: () => void
  onPauseTimer: () => void
  onStopTimer: () => void
  setToast: (value: string) => void
  openInvoice: () => void
  openScopeModal: () => void
  navigateTo: (path: string) => void
}) {
  const tabs = ['Overview', 'Tasks', 'Timeline', 'Client', 'Files', 'Time Tracking', 'Invoices']
  const [editingClient, setEditingClient] = useState(false)
  const [clientDraftName, setClientDraftName] = useState(project.client)
  const [clientDraftEmail, setClientDraftEmail] = useState(project.email)

  const completed = project.tasks.filter((task) => task.status === 'Completed').length
  const progress = project.tasks.length ? Math.round((completed / project.tasks.length) * 100) : 0
  const health = getProjectHealth(project, currentDate)
  const statusPillClass = health.tone === 'red' ? 'status-overdue' : health.tone === 'amber' ? 'status-draft' : 'status-confirmed'

  const selectFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (files.length) {
      updateProject({ files: [...project.files, ...files.map((file) => file.name)] })
      setToast(`${files.length} file${files.length === 1 ? '' : 's'} added to workspace.`)
    }
    event.target.value = ''
  }

  const statusClass = (status: TaskStatus) => {
    if (status === 'Completed') return 'task-status-completed'
    if (status === 'In Progress') return 'task-status-progress'
    if (status === 'Overdue') return 'task-status-overdue'
    return 'task-status-todo'
  }

  const priorityClass = (priority: TaskPriority) => {
    if (priority === 'High') return 'priority-high'
    if (priority === 'Low') return 'priority-low'
    return 'priority-medium'
  }

  const invoiceStatusClass = (status: string) => {
    if (status === 'Paid') return 'status-confirmed'
    if (status === 'Overdue') return 'status-overdue'
    if (status === 'Sent') return 'status-progress'
    return 'status-draft'
  }

  return (
    <>
      <div className="page-heading workspace-heading">
        <button className="back-link" onClick={() => navigateTo('/projects')}>
          PROJECTS <Icon name="chevron" size={12} /> FREELANCEFLOW WORKSPACE
        </button>
        <div className="workspace-header-card panel">
          <div className="workspace-header-main">
            <div className="workspace-title-block">
              <div className="workspace-badges-row">
                <select
                  aria-label="Project status"
                  className={`status-select ${statusPillClass}`}
                  value={project.status ?? health.status}
                  onChange={(e) => updateProject({ status: e.target.value as ProjectStatus }, true)}
                >
                  <option value="On Track">On Track</option>
                  <option value="At Risk">At Risk</option>
                  <option value="Completed">Completed</option>
                  <option value="On Hold">On Hold</option>
                </select>
                <span className="workspace-pct-badge">{progress}% Complete</span>
                {project.deadline && (
                  <span className="workspace-deadline-badge">
                    <Icon name="calendar" size={13} /> Due {formatShortDate(project.deadline)}
                  </span>
                )}
                {project.budgetTotal && (
                  <span className="workspace-deadline-badge">
                    Budget: {formatCompactCurrency(project.budgetSpent ?? 0)} / {formatCompactCurrency(project.budgetTotal)}
                  </span>
                )}
              </div>
              <h1>{project.name}</h1>
              <p>
                {project.client} <span>·</span> {completed} / {project.tasks.length} tasks completed <span>·</span> {formatHoursCompact(totalSeconds)} tracked
              </p>
            </div>
            <div className="workspace-header-progress">
              <div className="project-progress-copy">
                <span>Completion</span>
                <strong>{progress}%</strong>
              </div>
              <div className="large-progress">
                <i style={{ width: `${progress}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="workspace-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item}
            role="tab"
            aria-selected={tab === item}
            className={tab === item ? 'workspace-tab active' : 'workspace-tab'}
            onClick={() => setTab(item)}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <>
          <div className="workspace-overview-grid">
            <section className="panel overview-main">
              <span className="eyebrow">PROJECT OVERVIEW</span>
              <h2>Approved brief in active delivery.</h2>
              <p>{project.description}</p>
              <div className="overview-meta">
                <span>
                  <Icon name="calendar" size={16} />
                  <span>
                    <small>DEADLINE</small>
                    <strong>{formatShortDate(project.deadline)}</strong>
                  </span>
                </span>
                <span>
                  <Icon name="users" size={16} />
                  <span>
                    <small>CLIENT</small>
                    <strong>{project.client}</strong>
                  </span>
                </span>
                <span>
                  <Icon name="clock" size={16} />
                  <span>
                    <small>TRACKED TIME</small>
                    <strong>{formatHoursCompact(totalSeconds)}</strong>
                  </span>
                </span>
                <span>
                  <Icon name="currency" size={16} />
                  <span>
                    <small>BUDGET</small>
                    <strong>
                      {project.budgetTotal
                        ? `${formatCompactCurrency(project.budgetSpent ?? 0)} / ${formatCompactCurrency(project.budgetTotal)}`
                        : 'Not set'}
                    </strong>
                  </span>
                </span>
              </div>
            </section>

            <section className="panel health-card">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">PROJECT HEALTH</span>
                  <h3 className={`health-status health-${health.tone}`}>
                    <span className="health-dot" />
                    {health.status}
                  </h3>
                </div>
                <span className={`health-shield tone-${health.tone}`}>
                  <Icon name="shield" size={18} />
                </span>
              </div>
              <div className="health-metrics">
                <div>
                  <span>Progress</span>
                  <strong>{progress}%</strong>
                </div>
                <div>
                  <span>Tasks</span>
                  <strong>
                    {completed} / {project.tasks.length}
                  </strong>
                </div>
                <div>
                  <span>Time</span>
                  <strong>{formatHoursCompact(totalSeconds)}</strong>
                </div>
                <div>
                  <span>Deadline</span>
                  <strong>{formatShortDate(project.deadline)}</strong>
                </div>
                <div>
                  <span>Budget</span>
                  <strong>
                    {project.budgetTotal
                      ? `${formatCompactCurrency(project.budgetSpent ?? 0)} / ${formatCompactCurrency(project.budgetTotal)}`
                      : 'Not set'}
                  </strong>
                </div>
              </div>
            </section>
          </div>

          <section className="scope-alert-card" aria-label="Scope change indicator">
            <div className="scope-alert-left">
              <span className="scope-alert-icon">
                <Icon name="alert" size={19} />
              </span>
              <div>
                <span className="scope-alert-kicker">⚠ BriefReady Scope Guard</span>
                <strong>“Add mobile application”</strong>
                <p>This request was not included in the approved brief. Review before adding to project scope.</p>
              </div>
            </div>
            <button className="btn btn-white" onClick={openScopeModal}>
              Review Change
            </button>
          </section>

          <div className="workspace-overview-grid lower-overview">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Active Tasks</h3>
                  <p>Next deliverables on your plate.</p>
                </div>
                <button className="text-button" onClick={() => setTab('Tasks')}>
                  All tasks <Icon name="arrow" size={15} />
                </button>
              </div>
              {project.tasks
                .filter((task) => task.status !== 'Completed')
                .slice(0, 4)
                .map((task) => (
                  <div className="next-task" key={task.id}>
                    <span className="task-unchecked" />
                    <span>{task.title}</span>
                    {task.deadline && <small className="task-date-muted">{formatShortDate(task.deadline)}</small>}
                    <span className={`status-pill ${statusClass(task.status)}`}>{task.status.toUpperCase()}</span>
                  </div>
                ))}
              {project.tasks.every((task) => task.status === 'Completed') && <p className="muted-copy">All tasks complete. Nice work!</p>}
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Workspace Actions</h3>
                  <p>Jump straight into delivery tools.</p>
                </div>
              </div>
              <div className="quick-action-list">
                <button onClick={() => setTab('Tasks')}>
                  <span className="quick-action-icon">
                    <Icon name="tasks" size={16} />
                  </span>
                  Manage tasks &amp; deliverables
                  <Icon name="chevron" size={15} />
                </button>
                <button onClick={() => setTab('Time Tracking')}>
                  <span className="quick-action-icon">
                    <Icon name="clock" size={16} />
                  </span>
                  Track billable time ({totalElapsed})
                  <Icon name="chevron" size={15} />
                </button>
                <button onClick={() => setTab('Invoices')}>
                  <span className="quick-action-icon">
                    <Icon name="invoice" size={16} />
                  </span>
                  Manage project invoices
                  <Icon name="chevron" size={15} />
                </button>
              </div>
            </section>
          </div>
        </>
      )}

      {tab === 'Tasks' && (
        <section className="panel workspace-panel">
          <div className="panel-heading">
            <div>
              <h2>Project Tasks</h2>
              <p>
                {completed} of {project.tasks.length} completed. Derived from approved brief deliverables.
              </p>
            </div>
            <span className="status-pill status-confirmed">{progress}% complete</span>
          </div>
          <form className="add-task-form" onSubmit={addTask}>
            <input aria-label="New task" placeholder="Add a task to this project..." value={taskDraft} onChange={(event) => setTaskDraft(event.target.value)} />
            <select
              aria-label="New task priority"
              className="task-priority-select"
              value={taskPriorityDraft}
              onChange={(event) => setTaskPriorityDraft(event.target.value as TaskPriority)}
            >
              <option value="High">High priority</option>
              <option value="Medium">Medium priority</option>
              <option value="Low">Low priority</option>
            </select>
            <button type="submit" className="btn btn-primary" disabled={!taskDraft.trim()}>
              <Icon name="plus" size={16} /> Add task
            </button>
          </form>
          {project.tasks.length ? (
            <div className="task-table">
              {project.tasks.map((task) => {
                const priority: TaskPriority = task.priority ?? 'Medium'
                return (
                  <div className={`task-row ${task.status === 'Completed' ? 'task-done' : ''}`} key={task.id}>
                    {editTaskId === task.id ? (
                      <input
                        aria-label="Edit task title"
                        autoFocus
                        value={editTaskTitle}
                        onChange={(event) => setEditTaskTitle(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            updateTask(task.id, { title: editTaskTitle.trim() || task.title })
                            setEditTaskId('')
                          }
                        }}
                      />
                    ) : (
                      <>
                        <button
                          className={`task-check ${task.status === 'Completed' ? 'task-checked' : ''}`}
                          aria-label={task.status === 'Completed' ? 'Mark task To Do' : 'Mark task Completed'}
                          onClick={() => updateTask(task.id, { status: task.status === 'Completed' ? 'To Do' : 'Completed' })}
                        >
                          {task.status === 'Completed' && <Icon name="check" size={13} />}
                        </button>
                        <div className="task-main-copy">
                          <span className="task-title">{task.title}</span>
                          <div className="task-sub-meta">
                            {task.sourceDeliverable && <span className="deliverable-tag">Deliverable: {task.sourceDeliverable}</span>}
                            {task.assignee && <span>{task.assignee}</span>}
                            {task.deadline && <span>Due {formatShortDate(task.deadline)}</span>}
                          </div>
                        </div>
                      </>
                    )}
                    <button
                      type="button"
                      className={`priority-pill ${priorityClass(priority)}`}
                      title="Click to cycle priority"
                      onClick={() => {
                        const next: TaskPriority = priority === 'High' ? 'Medium' : priority === 'Medium' ? 'Low' : 'High'
                        updateTask(task.id, { priority: next })
                      }}
                    >
                      {priority.toUpperCase()}
                    </button>
                    <select
                      aria-label={`Status for ${task.title}`}
                      className={`task-status-select ${statusClass(task.status)}`}
                      value={task.status}
                      onChange={(event) => updateTask(task.id, { status: event.target.value as TaskStatus })}
                    >
                      <option value="To Do">To Do</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                    <button
                      className="icon-btn"
                      title="Edit task"
                      aria-label={`Edit ${task.title}`}
                      onClick={() => {
                        if (editTaskId === task.id) {
                          updateTask(task.id, { title: editTaskTitle.trim() || task.title })
                          setEditTaskId('')
                        } else {
                          setEditTaskId(task.id)
                          setEditTaskTitle(task.title)
                        }
                      }}
                    >
                      <Icon name={editTaskId === task.id ? 'check' : 'edit'} size={16} />
                    </button>
                    <button
                      className="icon-btn danger"
                      title="Delete task"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => deleteTask(task.id)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState
              title="No tasks yet"
              body="Tasks will appear here when a project is created from an approved brief."
              action="Switch to Overview"
              onAction={() => setTab('Overview')}
            />
          )}
        </section>
      )}

      {tab === 'Timeline' && (
        <section className="panel workspace-panel">
          <div className="panel-heading">
            <div>
              <h2>Project Timeline</h2>
              <p>From approved brief through milestone delivery.</p>
            </div>
            {project.deadline && (
              <span className="workspace-deadline-badge">
                <Icon name="calendar" size={13} /> Final Delivery: {formatShortDate(project.deadline)}
              </span>
            )}
          </div>
          <div className="timeline">
            <div className="timeline-item">
              <span className="timeline-mark done">
                <Icon name="check" size={14} />
              </span>
              <div className="timeline-card">
                <div className="timeline-card-top">
                  <span className="timeline-date">STEP 01 · BRIEFREADY</span>
                  <span className="status-pill status-confirmed">Approved</span>
                </div>
                <h3>Brief approved &amp; project created</h3>
                <p>Structured requirements approved and converted into FreelanceFlow deliverables.</p>
              </div>
            </div>
            {project.tasks.map((task) => {
              const markState = task.status === 'Completed' ? 'done' : task.status === 'In Progress' ? 'active' : task.status === 'Overdue' ? 'overdue' : ''
              return (
                <div className="timeline-item" key={task.id}>
                  <span className={`timeline-mark ${markState}`}>
                    {task.status === 'Completed' ? (
                      <Icon name="check" size={14} />
                    ) : task.status === 'In Progress' ? (
                      <span className="timeline-active-dot" />
                    ) : null}
                  </span>
                  <div className="timeline-card">
                    <div className="timeline-card-top">
                      <span className="timeline-date">
                        {task.deadline ? `Due ${formatShortDate(task.deadline)}` : 'Deliverable'}
                      </span>
                      <span className={`status-pill ${statusClass(task.status)}`}>{task.status}</span>
                    </div>
                    <h3>{task.title}</h3>
                    <p>
                      Priority: {task.priority ?? 'Medium'}
                      {task.assignee ? ` · Assignee: ${task.assignee}` : ''}
                    </p>
                  </div>
                </div>
              )
            })}
            {project.deadline && (
              <div className="timeline-item">
                <span className="timeline-mark deadline-mark">
                  <Icon name="calendar" size={14} />
                </span>
                <div className="timeline-card timeline-deadline-card">
                  <div className="timeline-card-top">
                    <span className="timeline-date">TARGET LAUNCH</span>
                    <span className="workspace-deadline-badge">{formatShortDate(project.deadline)}</span>
                  </div>
                  <h3>Final Delivery</h3>
                  <p>Complete final review and handoff with {project.client}.</p>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'Client' && (
        <section className="panel workspace-panel">
          <div className="panel-heading">
            <div>
              <h2>Client Details</h2>
              <p>Primary stakeholder and approved project scope.</p>
            </div>
            <span className="status-pill status-confirmed">
              <span />
              Active Client
            </span>
          </div>
          <div className="client-card-shell">
            <div className="client-profile">
              <span className="client-avatar">{project.client.slice(0, 1).toUpperCase()}</span>
              <div>
                <h3>{project.client}</h3>
                <p>{project.email || 'No email address added yet'}</p>
              </div>
              <div className="client-actions">
                {project.email && (
                  <a className="btn btn-primary" href={`mailto:${project.email}`}>
                    <Icon name="mail" size={15} /> Email Client
                  </a>
                )}
                <button
                  className="btn btn-white"
                  onClick={() => {
                    setClientDraftName(project.client)
                    setClientDraftEmail(project.email)
                    setEditingClient((open) => !open)
                  }}
                >
                  <Icon name="edit" size={15} /> {editingClient ? 'Cancel' : 'Edit details'}
                </button>
              </div>
            </div>

            {editingClient && (
              <form
                className="client-inline-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  updateProject({ client: clientDraftName.trim() || project.client, email: clientDraftEmail.trim() })
                  setEditingClient(false)
                  setToast('Client details updated.')
                }}
              >
                <div className="client-fields">
                  <label className="field-label">
                    Client name
                    <input value={clientDraftName} onChange={(event) => setClientDraftName(event.target.value)} required />
                  </label>
                  <label className="field-label">
                    Client email
                    <input type="email" value={clientDraftEmail} onChange={(event) => setClientDraftEmail(event.target.value)} placeholder="client@example.com" />
                  </label>
                </div>
                <button type="submit" className="btn btn-primary">
                  <Icon name="check" size={15} /> Save client details
                </button>
              </form>
            )}

            <div className="client-project-info">
              <span className="eyebrow">APPROVED SCOPE SUMMARY</span>
              <p>{project.description}</p>
              <div className="client-meta-footer">
                <span className="project-info-meta">
                  <Icon name="folder" size={14} />
                  {project.name}
                </span>
                <span className="project-info-meta">
                  <Icon name="check" size={14} />
                  {project.tasks.length} deliverables
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {tab === 'Files' && (
        <section className="panel workspace-panel">
          <div className="panel-heading">
            <div>
              <h2>Project Files</h2>
              <p>Brief exports, design assets, and client handoff documents.</p>
            </div>
            <label className="btn btn-white file-picker">
              <Icon name="upload" size={15} /> Upload files
              <input type="file" multiple onChange={selectFiles} />
            </label>
          </div>
          <label className="upload-drop">
            <input type="file" multiple onChange={selectFiles} />
            <span className="upload-icon">
              <Icon name="upload" size={21} />
            </span>
            <strong>Drop files here, or browse to attach</strong>
            <small>Attachments are stored in your workspace session.</small>
          </label>
          {project.files.length ? (
            <div className="file-list">
              {project.files.map((file, index) => (
                <div className="file-item" key={`${file}-${index}`}>
                  <span className="file-type">
                    <Icon name="file" size={17} />
                  </span>
                  <span>
                    <strong>{file}</strong>
                    <small>Attached to {project.name}</small>
                  </span>
                  <button
                    className="icon-btn danger"
                    aria-label={`Remove ${file}`}
                    title={`Remove ${file}`}
                    onClick={() => updateProject({ files: project.files.filter((_, i) => i !== index) })}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="file-empty">
              <Icon name="folder" size={19} />
              <span>No files attached yet.</span>
            </div>
          )}
        </section>
      )}

      {tab === 'Time Tracking' && (
        <section className="panel timer-panel">
          <span className="timer-icon">
            <Icon name="clock" size={23} />
          </span>
          <span className="eyebrow">CURRENT TIMER</span>
          <h2>{project.name}</h2>
          <p>{project.tasks.find((t) => t.id === project.activeTaskId)?.title ?? project.tasks[0]?.title ?? 'Active deliverable'}</p>
          <div className={`timer-display ${timerActive ? 'timer-display-active' : ''}`} aria-live="polite">
            {sessionElapsed}
          </div>
          <span className={`timer-status ${timerActive ? 'timer-running' : ''}`}>
            <i />
            {timerActive ? 'Recording session' : sessionSeconds > 0 ? 'Session paused' : 'Ready to track time'}
          </span>
          <div className="timer-controls-row">
            {!timerActive ? (
              <button className="btn btn-primary btn-large" onClick={onStartTimer}>
                <Icon name="play" size={16} /> Start
              </button>
            ) : (
              <button className="btn btn-white btn-large" onClick={onPauseTimer}>
                <Icon name="pause" size={16} /> Pause
              </button>
            )}
            <button className="btn btn-stop btn-large" disabled={!timerActive && sessionSeconds === 0} onClick={onStopTimer}>
              <Icon name="stop" size={16} /> Stop &amp; Log
            </button>
          </div>
          <div className="timer-metrics-grid">
            <div className="timer-metric-box">
              <small>TODAY’S TIME</small>
              <strong>{formatHoursCompact(9000 + sessionSeconds)}</strong>
            </div>
            <div className="timer-metric-box">
              <small>THIS WEEK</small>
              <strong>{formatHoursCompact(totalSeconds)}</strong>
            </div>
            <div className="timer-metric-box">
              <small>TOTAL PROJECT TIME</small>
              <strong>{totalElapsed}</strong>
            </div>
          </div>
        </section>
      )}

      {tab === 'Invoices' && (
        <section className="panel workspace-panel">
          <div className="panel-heading">
            <div>
              <h2>Invoices</h2>
              <p>Project billing connected to {project.client}.</p>
            </div>
            <button className="btn btn-primary" onClick={openInvoice}>
              <Icon name="plus" size={16} /> Create Invoice
            </button>
          </div>
          {project.invoices.length ? (
            <div className="table-scroll">
              <div className="invoice-table">
              <div className="invoice-table-head">
                <span>INVOICE</span>
                <span>CLIENT</span>
                <span>AMOUNT</span>
                <span>DUE DATE</span>
                <span>STATUS</span>
                <span />
              </div>
              {project.invoices.map((invoice, index) => (
                <div className="invoice-row" key={`${invoice.name}-${index}`}>
                  <span>
                    <span className="file-type">
                      <Icon name="invoice" size={15} />
                    </span>
                    <span className="invoice-name-stack">
                      <strong>{invoice.number || `#INV-00${index + 1}`}</strong>
                      <small>{invoice.name}</small>
                    </span>
                  </span>
                  <span className="invoice-client-cell">{project.client}</span>
                  <strong>{formatCurrency(invoice.amount)}</strong>
                  <span>{formatShortDate(invoice.due)}</span>
                  <select
                    aria-label={`Invoice status for ${invoice.number || invoice.name}`}
                    className={`status-select ${invoiceStatusClass(invoice.status)}`}
                    value={invoice.status}
                    onChange={(e) =>
                      updateProject({
                        invoices: project.invoices.map((entry, i) => (i === index ? { ...entry, status: e.target.value as InvoiceStatus } : entry)),
                      })
                    }
                  >
                    <option value="Draft">Draft</option>
                    <option value="Sent">Sent</option>
                    <option value="Paid">Paid</option>
                    <option value="Overdue">Overdue</option>
                  </select>
                  <button
                    className="icon-btn danger"
                    aria-label={`Delete ${invoice.number || invoice.name}`}
                    title="Delete invoice"
                    onClick={() => updateProject({ invoices: project.invoices.filter((_, i) => i !== index) })}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              ))}
              </div>
            </div>
          ) : (
            <EmptyState
              title="No invoices yet"
              body="Create an invoice linked to this project to track deposits and milestone payments."
              action="Create Invoice"
              onAction={openInvoice}
            />
          )}
        </section>
      )}
    </>
  )
}

function GlobalTasksPage({
  projects,
  taskDraft,
  setTaskDraft,
  taskPriorityDraft,
  setTaskPriorityDraft,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  openProject,
  startNewBrief,
}: {
  projects: Project[]
  taskDraft: string
  setTaskDraft: (value: string) => void
  taskPriorityDraft: TaskPriority
  setTaskPriorityDraft: (value: TaskPriority) => void
  onAddTask: (event: FormEvent, projectId?: string) => void
  onUpdateTask: (taskId: string, changes: Partial<Task>, projectId?: string) => void
  onDeleteTask: (projectId: string, taskId: string) => void
  openProject: (projectId: string) => void
  startNewBrief: () => void
}) {
  const [statusFilter, setStatusFilter] = useState<'All' | 'To Do' | 'In Progress' | 'Completed'>('All')
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? '')

  const activePid = projects.some((p) => p.id === selectedProjectId) ? selectedProjectId : projects[0]?.id ?? ''
  const allTasks = projects.flatMap((p) => p.tasks.map((t) => ({ ...t, projectId: p.id, projectName: p.name })))
  const filteredTasks = allTasks.filter((t) => {
    if (statusFilter !== 'All' && t.status !== statusFilter) return false
    return true
  })

  const statusClass = (status: TaskStatus) => {
    if (status === 'Completed') return 'task-status-completed'
    if (status === 'In Progress') return 'task-status-progress'
    return 'task-status-todo'
  }

  return (
    <>
      <div className="page-heading heading-row">
        <div>
          <span className="eyebrow">FREELANCEFLOW · DELIVERABLES</span>
          <h1>Tasks</h1>
          <p>Track To Do, In Progress, and Completed deliverables generated from approved briefs.</p>
        </div>
        {projects.length > 0 && (
          <div className="filter-pills" role="tablist" aria-label="Filter tasks by status">
            {(['All', 'To Do', 'In Progress', 'Completed'] as const).map((status) => (
              <button
                key={status}
                role="tab"
                aria-selected={statusFilter === status}
                className={`filter-pill ${statusFilter === status ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>
        )}
      </div>

      {projects.length ? (
        <section className="panel workspace-panel">
          <form className="add-task-form" onSubmit={(e) => onAddTask(e, activePid)}>
            <select
              aria-label="Target project"
              className="task-priority-select"
              value={activePid}
              onChange={(e) => setSelectedProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              aria-label="New task"
              placeholder="Add a deliverable or task..."
              value={taskDraft}
              onChange={(e) => setTaskDraft(e.target.value)}
            />
            <select
              aria-label="Task priority"
              className="task-priority-select"
              value={taskPriorityDraft}
              onChange={(e) => setTaskPriorityDraft(e.target.value as TaskPriority)}
            >
              <option value="High">High priority</option>
              <option value="Medium">Medium priority</option>
              <option value="Low">Low priority</option>
            </select>
            <button type="submit" className="btn btn-primary" disabled={!taskDraft.trim()}>
              <Icon name="plus" size={16} /> Add task
            </button>
          </form>

          {filteredTasks.length ? (
            <div className="task-table">
              {filteredTasks.map((task) => {
                const priority = task.priority ?? 'Medium'
                return (
                  <div className={`task-row ${task.status === 'Completed' ? 'task-done' : ''}`} key={task.id}>
                    <button
                      className={`task-check ${task.status === 'Completed' ? 'task-checked' : ''}`}
                      aria-label={task.status === 'Completed' ? 'Mark task To Do' : 'Mark task Completed'}
                      onClick={() => onUpdateTask(task.id, { status: task.status === 'Completed' ? 'To Do' : 'Completed' }, task.projectId)}
                    >
                      {task.status === 'Completed' && <Icon name="check" size={13} />}
                    </button>
                    <div className="task-main-copy">
                      <span className="task-title">{task.title}</span>
                      <div className="task-sub-meta">
                        <button type="button" className="text-button task-project-link" onClick={() => openProject(task.projectId)}>
                          {task.projectName}
                        </button>
                        {task.sourceDeliverable && <span className="deliverable-tag">Deliverable: {task.sourceDeliverable}</span>}
                        {task.assignee && <span>{task.assignee}</span>}
                        {task.deadline && <span>Due {formatShortDate(task.deadline)}</span>}
                      </div>
                    </div>
                    <span className={`priority-pill priority-${priority.toLowerCase()}`}>{priority.toUpperCase()}</span>
                    <select
                      aria-label={`Status for ${task.title}`}
                      className={`task-status-select ${statusClass(task.status)}`}
                      value={task.status}
                      onChange={(e) => onUpdateTask(task.id, { status: e.target.value as TaskStatus }, task.projectId)}
                    >
                      <option value="To Do">To Do</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                    <button
                      className="icon-btn danger"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => onDeleteTask(task.projectId, task.id)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState
              title="No matching tasks"
              body="No tasks match the selected status filter."
              action="Show all tasks"
              onAction={() => setStatusFilter('All')}
            />
          )}
        </section>
      ) : (
        <EmptyState
          title="No tasks yet"
          body="Tasks will appear here when a project is created from an approved brief."
          action="Create Brief"
          onAction={startNewBrief}
        />
      )}
    </>
  )
}

function ClientsPage({
  projects,
  backendClients,
  isAuthenticated,
  openProject,
  onCreateClient,
  onUpdateClient,
  startNewBrief,
}: {
  projects: Project[]
  backendClients?: ClientRecord[]
  isAuthenticated: boolean
  openProject: (projectId: string) => void
  onCreateClient: (name: string, email: string) => Promise<void>
  onUpdateClient: (prevClientName: string, newName: string, newEmail: string, clientId?: string) => Promise<void>
  startNewBrief: () => void
}) {
  const [editingClient, setEditingClient] = useState<{ name: string; id?: string } | null>(null)
  const [creatingClient, setCreatingClient] = useState(false)
  const [newClientName, setNewClientName] = useState('')
  const [newClientEmail, setNewClientEmail] = useState('')
  const [draftName, setDraftName] = useState('')
  const [draftEmail, setDraftEmail] = useState('')

  const clients = useMemo(() => {
    const map = new Map<
      string,
      {
        id?: string
        name: string
        email: string
        activeProjects: number
        totalProjects: number
        lastActivity: string
        primaryProjectId?: string
      }
    >()
    if (backendClients) {
      backendClients.forEach((c) => {
        map.set(c.id, {
          id: c.id,
          name: c.name,
          email: c.email ?? '',
          activeProjects: 0,
          totalProjects: 0,
          lastActivity: c.updated_at ? `Updated ${formatShortDate(c.updated_at.slice(0, 10))}` : 'Active client',
        })
      })
    }
    projects.forEach((p) => {
      const key = p.clientId && map.has(p.clientId) ? p.clientId : p.client
      const existing = map.get(key)
      const isCompleted = p.status === 'Completed'
      if (existing) {
        existing.totalProjects += 1
        if (!isCompleted) existing.activeProjects += 1
        if (!existing.email && p.email) existing.email = p.email
        if (!existing.primaryProjectId) existing.primaryProjectId = p.id
      } else {
        map.set(key, {
          id: p.clientId,
          name: p.client,
          email: p.email || 'client@example.com',
          activeProjects: isCompleted ? 0 : 1,
          totalProjects: 1,
          lastActivity: p.deadline ? `Milestone due ${formatShortDate(p.deadline)}` : 'Active workspace',
          primaryProjectId: p.id,
        })
      }
    })
    return Array.from(map.values())
  }, [projects, backendClients])

  return (
    <>
      <div className="page-heading heading-row">
        <div>
          <span className="eyebrow">FREELANCEFLOW · CLIENT DIRECTORY</span>
          <h1>Clients</h1>
          <p>Active client relationships connected to your approved briefs and projects.</p>
        </div>
        <div className="toolbar-actions">
          {isAuthenticated && (
            <button className="btn btn-white" onClick={() => setCreatingClient((open) => !open)}>
              <Icon name="plus" size={16} /> Add Client
            </button>
          )}
          <button className="btn btn-primary" onClick={startNewBrief}>
            <Icon name="plus" size={17} /> Create Brief
          </button>
        </div>
      </div>

      {creatingClient && (
        <section className="panel workspace-panel">
          <form
            className="client-inline-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!newClientName.trim()) return
              void onCreateClient(newClientName.trim(), newClientEmail.trim()).then(() => {
                setNewClientName('')
                setNewClientEmail('')
                setCreatingClient(false)
              })
            }}
          >
            <div className="client-fields">
              <label className="field-label">
                Client name
                <input value={newClientName} onChange={(e) => setNewClientName(e.target.value)} required />
              </label>
              <label className="field-label">
                Client email
                <input type="email" value={newClientEmail} onChange={(e) => setNewClientEmail(e.target.value)} placeholder="client@example.com" />
              </label>
            </div>
            <div className="toolbar-actions">
              <button type="submit" className="btn btn-primary">
                Save client
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setCreatingClient(false)}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {clients.length ? (
        <section className="panel workspace-panel">
          <div className="clients-table">
            <div className="clients-table-head">
              <span>CLIENT NAME</span>
              <span>EMAIL</span>
              <span>ACTIVE PROJECTS</span>
              <span>TOTAL PROJECTS</span>
              <span>LAST ACTIVITY</span>
              <span />
            </div>
            {clients.map((client) => (
              <div className="clients-table-row" key={client.id ?? client.name}>
                <span className="client-name-cell">
                  <span className="project-monogram">{client.name.slice(0, 1).toUpperCase()}</span>
                  <strong>{client.name}</strong>
                </span>
                <span>{client.email || '—'}</span>
                <span>
                  <span className="status-pill status-confirmed">{client.activeProjects} active</span>
                </span>
                <strong>{client.totalProjects}</strong>
                <span>{client.lastActivity}</span>
                <div className="client-row-actions">
                  <button
                    className="btn btn-white btn-sm"
                    onClick={() => {
                      setEditingClient({ name: client.name, id: client.id })
                      setDraftName(client.name)
                      setDraftEmail(client.email)
                    }}
                  >
                    Edit
                  </button>
                  {client.primaryProjectId && (
                    <button className="btn btn-primary btn-sm" onClick={() => openProject(client.primaryProjectId!)}>
                      Workspace
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {editingClient && (
            <form
              className="client-inline-form"
              onSubmit={(e) => {
                e.preventDefault()
                void onUpdateClient(editingClient.name, draftName.trim(), draftEmail.trim(), editingClient.id)
                setEditingClient(null)
              }}
            >
              <div className="client-fields">
                <label className="field-label">
                  Client name
                  <input value={draftName} onChange={(e) => setDraftName(e.target.value)} required />
                </label>
                <label className="field-label">
                  Client email
                  <input type="email" value={draftEmail} onChange={(e) => setDraftEmail(e.target.value)} />
                </label>
              </div>
              <div className="toolbar-actions">
                <button type="submit" className="btn btn-primary">
                  Save client
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setEditingClient(null)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      ) : (
        <EmptyState
          title="No clients yet"
          body="Clients appear here automatically when you create a project from an approved brief."
          action="Create Brief"
          onAction={startNewBrief}
        />
      )}
    </>
  )
}

function GlobalTimeTrackingPage({
  projects,
  selectedProjectId,
  onSelectProject,
  getSessionElapsed,
  onStart,
  onPause,
  onStop,
  onSelectTask,
  startNewBrief,
}: {
  projects: Project[]
  selectedProjectId: string
  onSelectProject: (id: string) => void
  getSessionElapsed: (project?: Project) => number
  onStart: (project: Project, taskTitle?: string) => void
  onPause: (project: Project) => void
  onStop: (project: Project, taskTitle?: string) => void
  onSelectTask: (projectId: string, taskId: string) => void
  startNewBrief: () => void
}) {
  const project = projects.find((p) => p.id === selectedProjectId) ?? projects[0]
  if (!project) {
    return (
      <>
        <div className="page-heading">
          <span className="eyebrow">FREELANCEFLOW · TIME TRACKING</span>
          <h1>Time Tracking</h1>
          <p>Log billable hours directly against approved project deliverables.</p>
        </div>
        <EmptyState
          title="No active projects to track"
          body="Approve a brief to launch a project workspace and start tracking time."
          action="Create Brief"
          onAction={startNewBrief}
        />
      </>
    )
  }

  const sessionSec = getSessionElapsed(project)
  const totalSec = project.seconds + sessionSec
  const timerActive = Boolean(project.timerStartedAt)
  const activeTask = project.tasks.find((t) => t.id === project.activeTaskId) ?? project.tasks[0]

  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">FREELANCEFLOW · TIME TRACKING</span>
        <h1>Time Tracking</h1>
        <p>Track focused work across active projects and deliverables.</p>
      </div>

      <section className="panel timer-panel">
        <span className="timer-icon">
          <Icon name="clock" size={23} />
        </span>
        <span className="eyebrow">CURRENT TIMER</span>
        <div className={`timer-display ${timerActive ? 'timer-display-active' : ''}`} aria-live="polite">
          {formatHms(sessionSec)}
        </div>
        <div className="timer-selectors">
          <label className="field-label">
            Project
            <select value={project.id} onChange={(e) => onSelectProject(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Task / Deliverable
            <select
              value={activeTask?.id ?? ''}
              onChange={(e) => onSelectTask(project.id, e.target.value)}
            >
              {project.tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <span className={`timer-status ${timerActive ? 'timer-running' : ''}`}>
          <i />
          {timerActive ? `Tracking: ${activeTask?.title ?? project.name}` : sessionSec > 0 ? 'Paused — resume or stop to log' : 'Ready to track'}
        </span>
        <div className="timer-controls-row">
          <button className="btn btn-primary btn-large" disabled={timerActive} onClick={() => onStart(project, activeTask?.title)}>
            <Icon name="play" size={16} /> Start
          </button>
          <button className="btn btn-white btn-large" disabled={!timerActive} onClick={() => onPause(project)}>
            <Icon name="pause" size={16} /> Pause
          </button>
          <button className="btn btn-stop btn-large" disabled={!timerActive && sessionSec === 0} onClick={() => onStop(project, activeTask?.title)}>
            <Icon name="stop" size={16} /> Stop
          </button>
        </div>

        <div className="timer-metrics-grid">
          <div className="timer-metric-box">
            <small>TODAY’S TIME</small>
            <strong>{formatHoursCompact(9000 + sessionSec)}</strong>
          </div>
          <div className="timer-metric-box">
            <small>THIS WEEK</small>
            <strong>{formatHoursCompact(totalSec)}</strong>
          </div>
          <div className="timer-metric-box">
            <small>TOTAL PROJECT TIME</small>
            <strong>{formatHms(totalSec)}</strong>
          </div>
        </div>
      </section>

      {(project.timeEntries?.length ?? 0) > 0 && (
        <section className="panel workspace-panel time-entries-panel">
          <div className="panel-heading">
            <div>
              <h2>Recent Time Entries</h2>
              <p>Logged sessions for {project.name}.</p>
            </div>
          </div>
          <div className="time-entry-list">
            {project.timeEntries?.map((entry) => (
              <div className="time-entry-row" key={entry.id}>
                <div>
                  <strong>{entry.taskTitle}</strong>
                  <small>{project.name} · {entry.dateLabel}</small>
                </div>
                <strong className="time-entry-duration">{formatHoursCompact(entry.durationSeconds)}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

function GlobalInvoicesPage({
  projects,
  onCycleStatus,
  onDeleteInvoice,
  openInvoiceModal,
  openProject,
  startNewBrief,
}: {
  projects: Project[]
  onCycleStatus: (projectId: string, invoiceIdx: number, nextStatus: InvoiceStatus) => void
  onDeleteInvoice: (projectId: string, invoiceIdx: number) => void
  openInvoiceModal: (projectId?: string) => void
  openProject: (projectId: string) => void
  startNewBrief: () => void
}) {
  const allInvoices = projects.flatMap((p) =>
    p.invoices.map((inv, idx) => ({
      ...inv,
      idx,
      projectId: p.id,
      projectName: p.name,
      clientName: p.client,
    })),
  )

  const invoiceStatusClass = (status: string) => {
    if (status === 'Paid') return 'status-confirmed'
    if (status === 'Overdue') return 'status-overdue'
    if (status === 'Sent') return 'status-progress'
    return 'status-draft'
  }

  return (
    <>
      <div className="page-heading heading-row">
        <div>
          <span className="eyebrow">FREELANCEFLOW · BILLING</span>
          <h1>Invoices</h1>
          <p>Project invoices connected directly to clients and approved milestones.</p>
        </div>
        {projects.length > 0 && (
          <button className="btn btn-primary" onClick={() => openInvoiceModal()}>
            <Icon name="plus" size={16} /> Create Invoice
          </button>
        )}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          body="Approve a brief to launch a FreelanceFlow project before creating invoices."
          action="Create Brief"
          onAction={startNewBrief}
        />
      ) : allInvoices.length ? (
        <section className="panel workspace-panel">
          <div className="table-scroll">
            <div className="invoice-table">
            <div className="invoice-table-head">
              <span>INVOICE</span>
              <span>PROJECT &amp; CLIENT</span>
              <span>AMOUNT</span>
              <span>DUE DATE</span>
              <span>STATUS</span>
              <span />
            </div>
            {allInvoices.map((invoice) => (
              <div className="invoice-row" key={`${invoice.projectId}-${invoice.idx}`}>
                <span>
                  <span className="file-type">
                    <Icon name="invoice" size={15} />
                  </span>
                  <span className="invoice-name-stack">
                    <strong>Invoice {invoice.number || `#INV-00${invoice.idx + 1}`}</strong>
                    <small>{invoice.name}</small>
                  </span>
                </span>
                <span className="invoice-project-cell">
                  <button type="button" className="text-button" onClick={() => openProject(invoice.projectId)}>
                    {invoice.projectName}
                  </button>
                  <small>{invoice.clientName}</small>
                </span>
                <strong>{formatCurrency(invoice.amount)}</strong>
                <span>{formatShortDate(invoice.due)}</span>
                <select
                  aria-label={`Status for ${invoice.number || invoice.name}`}
                  className={`status-select ${invoiceStatusClass(invoice.status)}`}
                  value={invoice.status}
                  onChange={(e) => onCycleStatus(invoice.projectId, invoice.idx, e.target.value as InvoiceStatus)}
                >
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Paid">Paid</option>
                  <option value="Overdue">Overdue</option>
                </select>
                <button
                  className="icon-btn danger"
                  aria-label={`Delete ${invoice.number || invoice.name}`}
                  onClick={() => onDeleteInvoice(invoice.projectId, invoice.idx)}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            ))}
            </div>
          </div>
        </section>
      ) : (
        <EmptyState
          title="No invoices yet"
          body="Create an invoice linked to your active FreelanceFlow project."
          action="Create Invoice"
          onAction={() => openInvoiceModal()}
        />
      )}
    </>
  )
}

function SettingsPage({
  accountName,
  accountEmail,
  accountInitials,
  saved,
  onSave,
  onName,
  name,
  email,
  onEmail,
  theme,
  onSelectTheme,
  onClearWorkspace,
}: {
  accountName: string
  accountEmail: string
  accountInitials: string
  saved: boolean
  onSave: () => void
  onName: (value: string) => void
  name: string
  email: string
  onEmail: (value: string) => void
  theme: 'dark' | 'light'
  onSelectTheme: (nextTheme: 'dark' | 'light') => void
  onClearWorkspace: () => void
}) {
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [hash])
  return (
    <div className="settings-layout">
      <div className="page-heading settings-page-heading">
        <span className="eyebrow">WORKSPACE SETTINGS</span>
        <h1>Settings</h1>
        <p>Manage your workspace profile, account details, appearance, and default preferences.</p>
      </div>

      <section className="panel settings-panel" id="profile">
        <div className="panel-heading">
          <div>
            <h2>Workspace Profile</h2>
            <p>Active workspace identity and default client contact.</p>
          </div>
          <span className="settings-badge">
            <Icon name="settings" size={14} /> PROFILE
          </span>
        </div>
        <div className="settings-profile">
          <span className="settings-avatar">{accountInitials}</span>
          <span>
            <strong>BriefFlow Workspace</strong>
            <small>{accountName} · {accountEmail}</small>
          </span>
        </div>
        <div className="settings-form-grid">
          <label className="field-label">
            Default client name
            <input value={name} onChange={(event) => onName(event.target.value)} placeholder="Demo Client" />
          </label>
          <label className="field-label">
            Default client email
            <input type="email" value={email} onChange={(event) => onEmail(event.target.value)} placeholder="client@example.com" />
          </label>
        </div>
        <div className="settings-save">
          <span>{saved ? 'Preferences saved.' : 'Customize defaults for new briefs and projects.'}</span>
          <button className="btn btn-primary btn-compact" onClick={onSave}>
            <Icon name="check" size={15} /> Save preferences
          </button>
        </div>
      </section>

      <div className="settings-two-col">
        <section className="panel settings-panel" id="account">
          <div className="panel-heading">
            <div>
              <h2>Your Account</h2>
              <p>Account currently signed in to this workspace.</p>
            </div>
            <span className="status-pill status-confirmed">
              <span /> Signed in
            </span>
          </div>
          <div className="account-compact-list">
            <div>
              <span>Name</span>
              <strong>{accountName}</strong>
            </div>
            <div>
              <span>Workspace</span>
              <strong>BriefFlow Workspace</strong>
            </div>
            <div>
              <span>Email</span>
              <strong>{accountEmail}</strong>
            </div>
          </div>
        </section>

        <section className="panel settings-panel" id="appearance">
          <div className="panel-heading">
            <div>
              <h2>Appearance</h2>
              <p>Choose your preferred theme for BriefFlow.</p>
            </div>
          </div>
          <div className="appearance-toggle-row">
            <div className="appearance-mode-info">
              <span className="appearance-mode-icon">
                <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={17} />
              </span>
              <div>
                <strong>{theme === 'dark' ? 'Dark mode' : 'Light mode'}</strong>
                <small>Switch between Light and Dark workspace theme</small>
              </div>
            </div>
            <div className="theme-switch-wrap">
              <span className="theme-switch-label">{theme === 'dark' ? 'DARK' : 'LIGHT'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                className={`theme-switch ${theme === 'dark' ? 'is-dark' : ''}`}
                onClick={() => onSelectTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                <span className="theme-switch-thumb" />
              </button>
            </div>
          </div>
        </section>
      </div>

      <section className="panel settings-panel settings-prefs-panel" id="preferences">
        <div className="panel-heading">
          <div>
            <h2>Preferences</h2>
            <p>Manage your workspace preferences.</p>
          </div>
        </div>
        <div className="preferences-actions">
          <button type="button" className="btn btn-danger-outline btn-compact" onClick={onClearWorkspace}>
            <Icon name="trash" size={15} /> Clear Workspace
          </button>
        </div>
      </section>
    </div>
  )
}

function EmptyState({ title, body, action, onAction }: { title: string; body: string; action: string; onAction: () => void }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name="spark" size={22} />
      </span>
      <h2>{title}</h2>
      <p>{body}</p>
      <button className="btn btn-primary" onClick={onAction}>
        {action} <Icon name="arrow" size={16} />
      </button>
    </div>
  )
}

export default App
