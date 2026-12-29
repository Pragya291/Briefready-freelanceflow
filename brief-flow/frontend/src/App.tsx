import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import './App.css'

type Brief = {
  id: string
  title: string
  category: string
  deadline: string
  original: string
  confirmed: string[]
  unclear: string[]
  missing: string[]
  deliverables: string[]
  questions: string[]
  status: 'Draft' | 'Confirmed'
  createdAt: string
}
type TaskStatus = 'To Do' | 'In Progress' | 'Completed' | 'Overdue'
type TaskPriority = 'High' | 'Medium' | 'Low'
type Task = { id: string; title: string; status: TaskStatus; priority?: TaskPriority }
type Invoice = { name: string; amount: number; status: 'Paid' | 'Pending' | 'Overdue' | string; due: string }
type Project = {
  id: string
  name: string
  description: string
  deadline: string
  client: string
  email: string
  tasks: Task[]
  files: string[]
  invoices: Invoice[]
  seconds: number
  timerStartedAt?: string
}
type Store = { briefs: Brief[]; projects: Project[] }

const example =
  'I need a website for my bakery by Friday. It should have a homepage, menu, contact page and online ordering. I also want customers to be able to see our products.'
const storageKey = 'briefready-demo-v1'
const emptyStore: Store = { briefs: [], projects: [] }

const iconPaths: Record<string, ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
  folder: <><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></>,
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

function makeAnalysis(title: string, category: string, deadline: string, original: string): Brief {
  const sentences = original.split(/(?<=[.!?])\s+/).filter(Boolean)
  const confirmed = sentences.filter((line) => /should|need|want|include|with|have|by friday|by \w+day/i.test(line))
  const pages = original.match(/\b(homepage|home page|menu|contact page|about page|portfolio|gallery|checkout|product page|blog)\b/gi) ?? []
  const vague = sentences.filter((line) => /\b(modern|nice|easy|simple|quick|soon|user-friendly|professional|intuitive)\b/i.test(line))
  const unclear = vague.length ? vague : ['The preferred visual style and reference examples have not been specified.']
  const missing = [
    'Is the website expected to work on mobile devices?',
    'Who will provide the brand assets, copy and product photography?',
    'Which payment provider should online ordering use?',
  ]
  if (!deadline && /\bfriday\b/i.test(original)) missing[0] = 'Which Friday is the intended delivery date?'
  return {
    id: crypto.randomUUID(),
    title: title.trim() || `${category} project`,
    category,
    deadline,
    original,
    confirmed: confirmed.length ? confirmed : [`Client request received: ${original}`],
    unclear,
    missing,
    deliverables: [...new Set(pages.map((page) => page[0].toUpperCase() + page.slice(1).toLowerCase()))].concat([
      'Responsive website design and build',
      'Online ordering experience',
    ]),
    questions: [
      'Could you share a couple of websites whose look and feel you like?',
      'Will you provide product images, descriptions and brand assets?',
      'Which payment methods should customers be able to use?',
    ],
    status: 'Draft',
    createdAt: new Date().toISOString(),
  }
}

function computeCompleteness(brief: Brief): number {
  const positive = brief.confirmed.length + brief.deliverables.length + brief.questions.length
  const gaps = brief.unclear.length + brief.missing.length
  const raw = Math.round((positive / Math.max(1, positive + gaps)) * 100)
  return brief.status === 'Confirmed' ? Math.max(88, Math.min(98, raw + 14)) : Math.max(54, Math.min(94, raw + 10))
}

function readStore(): Store {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) return { ...emptyStore, ...(JSON.parse(saved) as Store) }
  } catch (error) {
    console.error('Could not load saved BriefReady demo data.', error)
  }
  return emptyStore
}

function readPreferences() {
  try {
    const saved = localStorage.getItem('briefready-demo-preferences-v1')
    if (saved) return { clientName: 'Your client', clientEmail: '', ...(JSON.parse(saved) as { clientName?: string; clientEmail?: string }) }
  } catch (error) {
    console.error('Could not load saved BriefReady preferences.', error)
  }
  return { clientName: 'Your client', clientEmail: '' }
}

function readTheme(): 'dark' | 'light' {
  try {
    return localStorage.getItem('briefready-theme') === 'light' ? 'light' : 'dark'
  } catch (error) {
    console.error('Could not load the selected color theme.', error)
    return 'dark'
  }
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
  const [store, setStore] = useState<Store>(readStore)
  const [theme, setTheme] = useState<'dark' | 'light'>(readTheme)
  const [activeProjectId, setActiveProjectId] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [readNotificationFingerprint, setReadNotificationFingerprint] = useState('')
  const [logoutDialog, setLogoutDialog] = useState(false)
  const [scopeModalOpen, setScopeModalOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [search, setSearch] = useState('')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Website')
  const [deadline, setDeadline] = useState('')
  const [request, setRequest] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisProgress, setAnalysisProgress] = useState(0)
  const [activeBriefId, setActiveBriefId] = useState('')
  const [editing, setEditing] = useState(false)
  const [approvalStage, setApprovalStage] = useState<number | null>(null)
  const [draggingItem, setDraggingItem] = useState<{ field: string; index: number } | null>(null)
  const [workspaceTab, setWorkspaceTab] = useState('Overview')
  const [taskDraft, setTaskDraft] = useState('')
  const [taskPriorityDraft, setTaskPriorityDraft] = useState<TaskPriority>('Medium')
  const [editTaskId, setEditTaskId] = useState('')
  const [editTaskTitle, setEditTaskTitle] = useState('')
  const [invoiceOpen, setInvoiceOpen] = useState(false)
  const [invoiceName, setInvoiceName] = useState('')
  const [invoiceAmount, setInvoiceAmount] = useState('')
  const [invoiceDue, setInvoiceDue] = useState('')
  const [preferences, setPreferences] = useState(readPreferences)
  const { clientName, clientEmail } = preferences
  const setClientName = (value: string) => setPreferences((current) => ({ ...current, clientName: value }))
  const setClientEmail = (value: string) => setPreferences((current) => ({ ...current, clientEmail: value }))
  const [settingsSaved, setSettingsSaved] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(store))
    } catch (error) {
      console.error('Could not save BriefReady demo data.', error)
    }
  }, [store])

  useEffect(() => {
    try {
      localStorage.setItem('briefready-demo-preferences-v1', JSON.stringify(preferences))
    } catch (error) {
      console.error('Could not save BriefReady preferences.', error)
    }
  }, [preferences])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#11111F' : '#FAFAFD')
    try {
      localStorage.setItem('briefready-theme', theme)
    } catch (error) {
      console.error('Could not save the selected color theme.', error)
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
        ? 'Brief review'
        : 'Create a brief'
      : route.startsWith('/briefs')
        ? 'My briefs'
        : route.startsWith('/projects/workspace')
          ? currentProject?.name || 'Workspace'
          : route.startsWith('/projects')
            ? 'Projects'
            : 'Settings'

  const navItems = [
    ['Dashboard', '/dashboard', 'grid'],
    ['Create Brief', '/create', 'plus'],
    ['My Briefs', '/briefs', 'file'],
    ['Projects', '/projects', 'folder'],
    ['Settings', '/settings', 'settings'],
  ]

  const notifications = [
    ...store.briefs.slice(0, 3).map((brief) => ({
      id: brief.id,
      title: brief.status === 'Confirmed' ? 'Brief confirmed' : 'Brief created',
      detail: brief.title,
      path: '/briefs',
    })),
    ...store.projects.slice(0, 2).map((project) => ({
      id: project.id,
      title: 'Project workspace created',
      detail: project.name,
      path: '/projects',
    })),
  ]
  const notificationFingerprint = notifications.map((item) => item.id).join('|')

  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('.reveal-on-scroll'))
    if (!('IntersectionObserver' in window)) {
      targets.forEach((element) => element.classList.add('is-revealed'))
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.1 },
    )
    targets.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [route])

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
      { label: 'Pending Briefs', value: `${pendingBriefs}`, icon: 'clock', tone: 'amber', foot: 'Awaiting review or approval' },
      { label: 'Tasks Due', value: `${tasksDue}`, icon: 'bolt', tone: 'lavender', foot: 'Across active projects' },
      { label: 'Completion Rate', value: `${completionRate}%`, icon: 'check', tone: 'green', foot: allTasks.length ? `${completedTasks} of ${allTasks.length} tasks done` : 'Overall milestone progress' },
    ]
  }, [store.briefs, store.projects])

  const updateBrief = (id: string, changes: Partial<Brief>) =>
    setStore((prev) => ({
      ...prev,
      briefs: prev.briefs.map((brief) => (brief.id === id ? { ...brief, ...changes } : brief)),
    }))

  const updateProject = (changes: Partial<Project>) =>
    setStore((prev) => ({
      ...prev,
      projects: prev.projects.map((project) => (project.id === currentProject?.id ? { ...project, ...changes } : project)),
    }))

  const navigateTo = (path: string) => {
    setMobileOpen(false)
    navigate(path)
  }

  const analyze = (event: FormEvent) => {
    event.preventDefault()
    if (request.trim().length < 20) {
      setToast('Add a little more detail to the client request (at least 20 characters).')
      return
    }
    setAnalyzing(true)
    setAnalysisProgress(8)
    const progressTimer = window.setInterval(() => setAnalysisProgress((current) => Math.min(current + 11, 95)), 210)
    window.setTimeout(() => {
      window.clearInterval(progressTimer)
      setAnalysisProgress(100)
      const brief = makeAnalysis(title, category, deadline, request.trim())
      setStore((prev) => ({ ...prev, briefs: [brief, ...prev.briefs] }))
      setActiveBriefId(brief.id)
      setEditing(false)
      setApprovalStage(null)
      setAnalyzing(false)
      setToast('Your draft brief is ready to review.')
    }, 2100)
  }

  const startNewBrief = () => {
    setRequest('')
    setTitle('')
    setDeadline('')
    setActiveBriefId('')
    setEditing(false)
    setApprovalStage(null)
    navigateTo('/create')
  }

  const confirmBrief = () => {
    if (!activeBrief) return
    updateBrief(activeBrief.id, { status: 'Confirmed' })
    setToast('Brief approved. Ready to create your FreelanceFlow project.')
  }

  const regenerateBrief = () => {
    if (!activeBrief) return
    const refreshed = makeAnalysis(activeBrief.title, activeBrief.category, activeBrief.deadline, activeBrief.original)
    updateBrief(activeBrief.id, { ...refreshed, id: activeBrief.id, status: activeBrief.status, createdAt: activeBrief.createdAt })
    setToast('Analysis regenerated from your original request.')
  }

  const createProject = (showTransition = true) => {
    if (!activeBrief) return
    if (activeBrief.status !== 'Confirmed') {
      updateBrief(activeBrief.id, { status: 'Confirmed' })
    }
    const priorities: TaskPriority[] = ['High', 'Medium', 'Low']
    const project: Project = {
      id: crypto.randomUUID(),
      name: activeBrief.title,
      description: activeBrief.original,
      deadline: activeBrief.deadline,
      client: clientName.trim() || 'Your client',
      email: clientEmail,
      tasks: activeBrief.deliverables.map((item, idx) => ({
        id: crypto.randomUUID(),
        title: item,
        status: 'To Do',
        priority: priorities[idx % priorities.length],
      })),
      files: [],
      invoices: [],
      seconds: 0,
    }
    setActiveProjectId(project.id)
    setWorkspaceTab('Overview')
    setStore((prev) => ({ ...prev, projects: [project, ...prev.projects] }))
    if (showTransition) {
      setApprovalStage(1)
      window.setTimeout(() => setApprovalStage(2), 380)
      window.setTimeout(() => setApprovalStage(3), 760)
      window.setTimeout(() => setApprovalStage(4), 1140)
      setToast('Brief approved and FreelanceFlow workspace prepared.')
    } else {
      setToast('Project workspace created.')
      navigateTo('/projects/workspace')
    }
  }

  const copyBrief = async () => {
    if (!activeBrief) return
    const text = `PROJECT BRIEF — ${activeBrief.title}\n\nConfirmed requirements\n${activeBrief.confirmed.map((item) => `• ${item}`).join('\n')}\n\nUnclear wording\n${activeBrief.unclear.map((item) => `• ${item}`).join('\n')}\n\nMissing decisions\n${activeBrief.missing.map((item) => `• ${item}`).join('\n')}\n\nDeliverables\n${activeBrief.deliverables.map((item) => `• ${item}`).join('\n')}\n\nQuestions for the client\n${activeBrief.questions.map((item) => `• ${item}`).join('\n')}\n\nOriginal request\n${activeBrief.original}`
    try {
      await navigator.clipboard.writeText(text)
      setToast('Brief copied to clipboard.')
    } catch (error) {
      console.error('Clipboard access failed.', error)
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
              updateBrief(activeBrief.id, { [field]: reordered })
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
                updateBrief(activeBrief.id, { [field]: values.map((entry, i) => (i === index ? event.target.value : entry)) })
              }
            />
            <button
              className="icon-btn danger"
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

  const updateTask = (taskId: string, changes: Partial<Task>) =>
    currentProject && updateProject({ tasks: currentProject.tasks.map((task) => (task.id === taskId ? { ...task, ...changes } : task)) })

  const addTask = (event: FormEvent) => {
    event.preventDefault()
    if (!taskDraft.trim() || !currentProject) return
    updateProject({
      tasks: [{ id: crypto.randomUUID(), title: taskDraft.trim(), status: 'To Do', priority: taskPriorityDraft }, ...currentProject.tasks],
    })
    setTaskDraft('')
    setToast('Task added to your project.')
  }

  const addInvoice = (event: FormEvent) => {
    event.preventDefault()
    if (!invoiceName.trim() || !Number(invoiceAmount) || !currentProject) {
      setToast('Enter an invoice name and a valid amount.')
      return
    }
    updateProject({
      invoices: [...currentProject.invoices, { name: invoiceName.trim(), amount: Number(invoiceAmount), status: 'Pending', due: invoiceDue }],
    })
    setInvoiceOpen(false)
    setInvoiceName('')
    setInvoiceAmount('')
    setInvoiceDue('')
    setToast('Invoice added.')
  }

  const secondsElapsed = currentProject?.seconds ?? 0
  const timerActive = Boolean(currentProject?.timerStartedAt)
  const totalElapsed = secondsElapsed + (timerActive && currentProject && now ? Math.max(0, Math.floor((now - Number(currentProject.timerStartedAt)) / 1000)) : 0)
  const shownElapsed = `${String(Math.floor(totalElapsed / 3600)).padStart(2, '0')}:${String(Math.floor((totalElapsed % 3600) / 60)).padStart(2, '0')}:${String(totalElapsed % 60).padStart(2, '0')}`
  const visibleBriefs = store.briefs.filter((brief) => `${brief.title} ${brief.category} ${brief.status}`.toLowerCase().includes(search.toLowerCase()))
  const visibleProjects = store.projects.filter((project) => `${project.name} ${project.client}`.toLowerCase().includes(search.toLowerCase()))

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
  if (route === '/' || route === '/about') return <Landing navigateTo={navigateTo} theme={theme} toggleTheme={toggleTheme} />
  if (route === '/auth')
    return (
      <AuthPage
        mode={new URLSearchParams(location.search).get('mode') === 'signup' ? 'signup' : 'login'}
        theme={theme}
        toggleTheme={toggleTheme}
        navigateTo={navigateTo}
      />
    )

  return (
    <div className="app-shell">
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <Link to="/dashboard" className="brand-lockup" onClick={() => setMobileOpen(false)}>
          <span className="brand-mark">
            <Icon name="spark" size={20} />
          </span>
          <span>
            brief<span className="brand-strong">ready</span>
            <small>by FreelanceFlow</small>
          </span>
        </Link>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(([label, path, icon]) => (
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
              className={`nav-link ${route === path || (label === 'Projects' && route.startsWith('/projects')) ? 'nav-active' : ''}`}
            >
              <Icon name={icon} />
              <span>{label}</span>
              {label === 'My Briefs' && store.briefs.length > 0 && <span className="nav-count">{store.briefs.length}</span>}
              {label === 'Projects' && store.projects.length > 0 && <span className="nav-count">{store.projects.length}</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-icon">
              <Icon name="help" size={17} />
            </span>
            <strong>Need a hand?</strong>
            <p>Make every client brief a clear path forward.</p>
            <button
              className="help-link"
              onClick={() => setToast('Tip: start with a client request, review AI findings, then approve to launch FreelanceFlow.')}
            >
              Quick tip <Icon name="arrow" size={14} />
            </button>
          </div>
          <div className="profile-row">
            <span className="avatar">FF</span>
            <span className="profile-info">
              <strong>Freelance creator</strong>
              <small>Demo workspace</small>
            </span>
            <button className="icon-btn" title="Settings" onClick={() => navigateTo('/settings')}>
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
            Workspace <Icon name="chevron" size={14} />
            <strong>{pageTitle}</strong>
          </div>
          <div className="topbar-right">
            <form
              className="topbar-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault()
                navigateTo('/briefs')
              }}
            >
              <Icon name="search" size={16} />
              <input aria-label="Search briefs" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search briefs & projects..." />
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
                        <strong>Recent activity</strong>
                        <small>Updates from this demo workspace</small>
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
                      <div className="popover-empty">New brief and project updates will appear here.</div>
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
                FF
                <Icon name="chevronDown" size={13} />
              </button>
              {profileOpen && (
                <>
                  <button className="dropdown-dismiss" aria-label="Close profile menu" onClick={() => setProfileOpen(false)} />
                  <section className="topbar-popover profile-popover">
                    <div className="profile-popover-head">
                      <span className="top-avatar">FF</span>
                      <span>
                        <strong>Freelance creator</strong>
                        <small>Demo workspace</small>
                      </span>
                    </div>
                    <button
                      className="profile-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        navigateTo('/settings#profile')
                      }}
                    >
                      <Icon name="user" size={16} /> My Profile
                    </button>
                    <button
                      className="profile-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        navigateTo('/settings#account')
                      }}
                    >
                      <Icon name="settings" size={16} /> Account Settings
                    </button>
                    <button
                      className="profile-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        navigateTo('/settings#preferences')
                      }}
                    >
                      <Icon name="sun" size={16} /> Preferences
                    </button>
                    <button
                      className="profile-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        setToast('Help: create a brief, review AI findings, then approve it to open a FreelanceFlow workspace.')
                      }}
                    >
                      <Icon name="help" size={16} /> Help &amp; Support
                    </button>
                    <div className="popover-divider" />
                    <button
                      className="profile-menu-item logout-menu-item"
                      onClick={() => {
                        setProfileOpen(false)
                        setLogoutDialog(true)
                      }}
                    >
                      <Icon name="logout" size={16} /> Logout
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
                  kpis={kpis}
                  briefs={store.briefs}
                  projects={store.projects}
                  navigateTo={(path, projectId) => {
                    if (projectId) {
                      setActiveProjectId(projectId)
                      setWorkspaceTab('Overview')
                    }
                    navigateTo(path)
                  }}
                  openBrief={(id) => {
                    setActiveBriefId(id)
                    setApprovalStage(null)
                    navigateTo('/create')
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
                    setRequestExample={() => setRequest(example)}
                  />
                ) : (
                  <BriefPage
                    brief={activeBrief}
                    editing={editing}
                    setEditing={setEditing}
                    updateBrief={updateBrief}
                    listEditor={listEditor}
                    copyBrief={copyBrief}
                    confirmBrief={confirmBrief}
                    regenerateBrief={regenerateBrief}
                    createProject={() => createProject(true)}
                    approvalStage={approvalStage}
                    openWorkspace={() => {
                      setApprovalStage(null)
                      navigateTo('/projects/workspace')
                    }}
                    clientName={clientName}
                    setClientName={setClientName}
                    clientEmail={clientEmail}
                    setClientEmail={setClientEmail}
                    toast={setToast}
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
                  search={search}
                  setSearch={setSearch}
                  openBrief={(id) => {
                    setActiveBriefId(id)
                    setApprovalStage(null)
                    navigateTo('/create')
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
                    addTask={addTask}
                    taskDraft={taskDraft}
                    setTaskDraft={setTaskDraft}
                    taskPriorityDraft={taskPriorityDraft}
                    setTaskPriorityDraft={setTaskPriorityDraft}
                    editTaskId={editTaskId}
                    setEditTaskId={setEditTaskId}
                    editTaskTitle={editTaskTitle}
                    setEditTaskTitle={setEditTaskTitle}
                    updateTask={updateTask}
                    elapsed={shownElapsed}
                    totalSeconds={totalElapsed}
                    timerActive={timerActive}
                    setToast={setToast}
                    openInvoice={() => setInvoiceOpen(true)}
                    openScopeModal={() => setScopeModalOpen(true)}
                    navigateTo={navigateTo}
                  />
                ) : (
                  <EmptyState
                    title="No project workspace yet"
                    body="Approve a brief to turn it into a FreelanceFlow project workspace."
                    action="Create a brief"
                    onAction={startNewBrief}
                  />
                )
              }
            />
            <Route
              path="/settings"
              element={
                <SettingsPage
                  saved={settingsSaved}
                  onSave={() => {
                    setSettingsSaved(true)
                    setToast('Your preferences are saved in this browser.')
                  }}
                  onName={setClientName}
                  name={clientName}
                  email={clientEmail}
                  onEmail={setClientEmail}
                  theme={theme}
                  toggleTheme={toggleTheme}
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
                <span className="eyebrow">PROJECT FINANCES</span>
                <h2>New invoice</h2>
              </div>
              <button type="button" className="icon-btn" aria-label="Close dialog" onClick={() => setInvoiceOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <label className="field-label">
              Invoice name
              <input required value={invoiceName} onChange={(event) => setInvoiceName(event.target.value)} placeholder="e.g. Initial design deposit" />
            </label>
            <label className="field-label">
              Amount (USD)
              <input required type="number" min="0.01" step="0.01" value={invoiceAmount} onChange={(event) => setInvoiceAmount(event.target.value)} placeholder="0.00" />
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
                Add invoice <Icon name="arrow" size={16} />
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
                <span className="eyebrow">SCOPE CHANGE PREVIEW</span>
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
                <p>This requirement was not included in the approved brief. In full scope-tracking mode, you can quote a change order or decline out-of-scope requests.</p>
              </div>
            </div>
            <div className="settings-note">
              <Icon name="help" size={16} />
              <span>UI preview only — no backend scope-change workflow is triggered here.</span>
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
                  setToast('Scope change flagged for client follow-up (UI preview).')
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
                <span className="eyebrow">AUTHENTICATION</span>
                <h2 id="logout-title">Logout unavailable</h2>
              </div>
              <button type="button" className="icon-btn" aria-label="Close dialog" onClick={() => setLogoutDialog(false)}>
                <Icon name="close" />
              </button>
            </div>
            <p>
              This frontend has no connected authentication session or logout function. Nothing has been signed out, and your local demo data is unchanged.
            </p>
            <div className="settings-note">
              <Icon name="help" size={16} />
              <span>Connect the project’s existing authentication provider to enable secure sign-out.</span>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-primary" onClick={() => setLogoutDialog(false)}>
                Got it
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function CircularScore({ score, size = 76, stroke = 6, label = '/ 100' }: { score: number; size?: number; stroke?: number; label?: string }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, score))
  const offset = circumference - (clamped / 100) * circumference
  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`Completeness score ${clamped} out of 100`}>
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
        <strong>{clamped}</strong>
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
              brief<span className="brand-strong">ready</span>
              <small>by FreelanceFlow</small>
            </span>
          </Link>
          <nav aria-label="Landing navigation">
            <a href="#top" className={activeNav === 'home' ? 'is-active' : ''} onClick={() => setActiveNav('home')}>
              Home
            </a>
            <a href="#how-it-works" className={activeNav === 'how' ? 'is-active' : ''} onClick={() => setActiveNav('how')}>
              How it works
            </a>
            <a href="#features" className={activeNav === 'features' ? 'is-active' : ''} onClick={() => setActiveNav('features')}>
              Features
            </a>
            <a href="#about" className={activeNav === 'about' ? 'is-active' : ''} onClick={() => setActiveNav('about')}>
              About
            </a>
            <a href="#contact" className={activeNav === 'contact' ? 'is-active' : ''} onClick={() => setActiveNav('contact')}>
              Contact
            </a>
          </nav>
          <div className="landing-actions">
            <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
            <button className="btn btn-quiet landing-login" onClick={() => navigateTo('/auth?mode=login')}>
              Log in
            </button>
            <button className="btn btn-primary" onClick={() => navigateTo('/auth?mode=signup')}>
              Get started <Icon name="arrow" size={15} />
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
            AI REQUIREMENT INTELLIGENCE
          </span>
          <h1>
            Turn Ideas Into <span>Powerful Project Briefs.</span>
          </h1>
          <p>
            BriefReady turns messy client messages into structured, actionable project briefs — then launches directly into FreelanceFlow with tasks, timeline, and billing ready.
          </p>
          <div className="hero-buttons">
            <button className="btn btn-primary btn-large" onClick={() => navigateTo('/auth?mode=signup')}>
              Create your brief <Icon name="arrow" size={17} />
            </button>
            <a className="btn btn-white btn-large" href="#how-it-works">
              <Icon name="play" size={14} /> See how it works
            </a>
          </div>
          <div className="hero-proof">
            <span className="proof-avatars">
              <i>J</i>
              <i>A</i>
              <i>M</i>
            </span>
            <span>Built for freelancers, studios, and product builders.</span>
          </div>
        </div>

        <div className="hero-art">
          <div className="art-glow" aria-hidden="true" />
          <div className="preview-window">
            <div className="preview-top">
              <span className="preview-title">
                <span className="preview-ai-badge">
                  <Icon name="spark" size={13} />
                </span>
                AI Brief Analysis
              </span>
              <span className="preview-live">Ready for review</span>
            </div>
            <div className="preview-body">
              <div className="preview-project">
                <span className="preview-icon">
                  <Icon name="folder" size={18} />
                </span>
                <div>
                  <small className="preview-kicker">PROJECT</small>
                  <strong>Willow &amp; Crumb</strong>
                </div>
                <span className="status-pill status-confirmed">92% Complete</span>
              </div>
              <div className="preview-divider" />
              <span className="preview-label">REQUIREMENTS</span>
              <div className="preview-requirement">
                <span className="mini-check">
                  <Icon name="check" size={12} />
                </span>
                <span>Online ordering experience</span>
              </div>
              <div className="preview-requirement">
                <span className="mini-check">
                  <Icon name="check" size={12} />
                </span>
                <span>Product showcase &amp; menu</span>
              </div>
              <div className="preview-requirement preview-question">
                <span className="mini-warning">
                  <Icon name="alert" size={12} />
                </span>
                <span>Payment provider unclear</span>
              </div>
              <div className="preview-completeness">
                <div className="preview-footer">
                  <span>Completeness</span>
                  <strong>92%</strong>
                </div>
                <div className="preview-progress">
                  <i style={{ width: '92%' }} />
                </div>
              </div>
              <div className="preview-questions-pill">
                <Icon name="message" size={13} />
                <span>AI Questions:</span>
                <strong>2 questions remaining</strong>
              </div>
            </div>
          </div>
          <div className="floating-note">
            <span className="float-icon">
              <Icon name="check" size={16} />
            </span>
            <span>
              <strong>FreelanceFlow ready</strong>
              <small>Brief → Tasks, Timeline &amp; Invoices</small>
            </span>
          </div>
        </div>
      </section>

      <section className="landing-trust reveal-on-scroll">
        <span>FROM FIRST MESSAGE TO FINAL INVOICE</span>
        <div>
          <span>
            <Icon name="spark" size={16} /> Structured AI briefs
          </span>
          <span>
            <Icon name="alert" size={16} /> Spots unclear &amp; missing scope
          </span>
          <span>
            <Icon name="bolt" size={16} /> One-click FreelanceFlow handoff
          </span>
        </div>
      </section>

      <section className="landing-how reveal-on-scroll" id="how-it-works">
        <div className="section-heading">
          <span className="eyebrow">HOW IT WORKS</span>
          <h2>Clarity comes standard.</h2>
          <p>Go from a vague client message to a structured FreelanceFlow workspace in three connected steps.</p>
          <div className="workflow-chain" aria-label="BriefReady to FreelanceFlow workflow">
            <span className="workflow-chip">Request</span>
            <Icon name="arrow" size={14} />
            <span className="workflow-chip workflow-chip-ai">AI Analysis</span>
            <Icon name="arrow" size={14} />
            <span className="workflow-chip">Project</span>
          </div>
        </div>
        <div className="steps-grid">
          <div className="steps-connector" aria-hidden="true" />
          {[
            ['01', 'Drop in the request', 'Paste your client’s notes, email or voice transcript. No formatting required.', 'file'],
            ['02', 'Let AI do the work', 'BriefReady extracts confirmed specs, flags unclear wording, and surfaces missing decisions.', 'spark'],
            ['03', 'Start with confidence', 'Approve the brief and automatically generate your project, tasks, and timeline.', 'check'],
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

      <section className="landing-ai-showcase reveal-on-scroll" id="features">
        <div className="section-heading">
          <span className="eyebrow">BRIEFREADY AI INTELLIGENCE</span>
          <h2>
            Smarter Briefs. <span>Greater Clarity.</span>
          </h2>
          <p>Every vague request is broken down into clear requirements, risks, deliverables, and smart client questions.</p>
        </div>

        <div className="ai-showcase-card">
          <div className="ai-showcase-header">
            <div className="ai-showcase-title">
              <span className="ai-showcase-badge">
                <Icon name="spark" size={18} />
              </span>
              <div>
                <h3>AI Brief Analysis</h3>
                <p>Coffee Shop Website · Willow &amp; Crumb</p>
              </div>
            </div>
            <div className="ai-showcase-score-box">
              <CircularScore score={82} size={68} stroke={6} />
              <div>
                <strong>82% Complete</strong>
                <small>Completeness Score</small>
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
                <li>Homepage &amp; brand introduction</li>
                <li>Interactive product &amp; menu showcase</li>
                <li>Online ordering &amp; contact page</li>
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
                <li>Exact delivery vs. pickup workflow</li>
                <li>Preferred visual style &amp; tone</li>
              </ul>
            </div>

            <div className="ai-mini-card tone-red">
              <div className="ai-mini-head">
                <span className="ai-mini-icon">
                  <Icon name="close" size={15} />
                </span>
                <strong>Missing Decisions</strong>
                <span className="ai-count-pill">✕ 2 items</span>
              </div>
              <ul>
                <li>Payment gateway &amp; tax rules</li>
                <li>Owner of product photography</li>
              </ul>
            </div>

            <div className="ai-mini-card tone-neutral">
              <div className="ai-mini-head">
                <span className="ai-mini-icon">
                  <Icon name="box" size={15} />
                </span>
                <strong>Deliverables</strong>
                <span className="ai-count-pill">5 deliverables</span>
              </div>
              <div className="deliverable-chips">
                <span>• Homepage</span>
                <span>• Menu</span>
                <span>• Contact</span>
                <span>• About</span>
                <span>• Ordering</span>
              </div>
            </div>
          </div>

          <div className="ai-question-banner">
            <span className="ai-q-icon">
              <Icon name="message" size={16} />
            </span>
            <div>
              <small>AI QUESTIONS</small>
              <strong>“Which payment provider should be used?”</strong>
            </div>
            <button className="btn btn-primary" onClick={() => navigateTo('/create')}>
              Try it yourself <Icon name="arrow" size={15} />
            </button>
          </div>
        </div>
      </section>

      <section className="landing-cta reveal-on-scroll" id="about">
        <div className="cta-shape cta-shape-1" aria-hidden="true" />
        <div className="cta-shape cta-shape-2" aria-hidden="true" />
        <div className="cta-spark">
          <Icon name="spark" size={20} />
        </div>
        <h2>Ready to transform your workflow?</h2>
        <p>Start with a client request. Leave with an approved brief and a live FreelanceFlow project.</p>
        <button className="btn btn-white btn-large" onClick={() => navigateTo('/auth?mode=signup')}>
          Create your first brief <Icon name="arrow" size={17} />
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
                brief<span className="brand-strong">ready</span>
                <small>by FreelanceFlow</small>
              </span>
            </Link>
            <p>Clear starts. Better projects.</p>
          </div>
          <nav aria-label="Footer navigation">
            <a href="#top">Home</a>
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <a href="#about">About</a>
            <a
              href="#contact"
              onClick={(event) => {
                event.preventDefault()
                document.getElementById('contact-notice')?.scrollIntoView({ block: 'center' })
              }}
            >
              Contact
            </a>
          </nav>
          <div className="footer-socials" aria-label="Social links">
            <a href="#contact" aria-label="X / Twitter" onClick={(e) => e.preventDefault()}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 4l11.7 16h4.3L8.3 4H4z" />
                <path d="M4 20l6.8-6.8M20 4l-6.8 6.8" />
              </svg>
            </a>
            <a href="#contact" aria-label="GitHub" onClick={(e) => e.preventDefault()}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4" />
                <path d="M9 18c-4.51 2-5-2-7-2" />
              </svg>
            </a>
            <a href="#contact" aria-label="LinkedIn" onClick={(e) => e.preventDefault()}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect width="4" height="12" x="2" y="9" />
                <circle cx="4" cy="4" r="2" />
                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
              </svg>
            </a>
          </div>
        </div>
        <div className="footer-bottom">
          <small id="contact-notice">© 2025 BriefReady · A FreelanceFlow project · Contact support is not configured in this demo.</small>
          <button className="text-button" onClick={() => navigateTo('/dashboard')}>
            Open workspace <Icon name="arrow" size={14} />
          </button>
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
    <nav className="brief-stepper" aria-label="Brief creation progress">
      {steps.map((item, idx) => {
        const index = idx + 1
        const state = index < step ? 'step-done' : index === step ? 'step-active' : 'step-upcoming'
        return (
          <div className="stepper-unit" key={item.num}>
            <div className={`stepper-pill ${state}`}>
              <span className="stepper-num">{index < step ? <Icon name="check" size={12} /> : item.num}</span>
              <span>{item.label}</span>
            </div>
            {idx < steps.length - 1 && <span className={`stepper-connector ${index < step ? 'connector-done' : ''}`} aria-hidden="true" />}
          </div>
        )
      })}
    </nav>
  )
}

function AuthPage({
  mode,
  theme,
  toggleTheme,
  navigateTo,
}: {
  mode: 'login' | 'signup'
  theme: 'dark' | 'light'
  toggleTheme: () => void
  navigateTo: (path: string) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const signup = mode === 'signup'
  const authUnavailable =
    'Authentication is not connected. Your credentials were not sent or stored. Connect the existing auth provider to enable this action.'
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setMessage(authUnavailable)
  }
  return (
    <main className="auth-page">
      <header className="auth-nav">
        <Link to="/" className="brand-lockup">
          <span className="brand-mark">
            <Icon name="spark" size={20} />
          </span>
          <span>
            brief<span className="brand-strong">ready</span>
            <small>by FreelanceFlow</small>
          </span>
        </Link>
        <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
      </header>
      <div className="auth-layout">
        <section className="auth-card">
          <div className="auth-card-top">
            <div className="auth-heading">
              <span className="eyebrow">{signup ? 'YOUR NEXT PROJECT STARTS HERE' : 'WELCOME BACK'}</span>
              <h1>{signup ? 'Create your account' : 'Sign in to BriefReady'}</h1>
              <p>{signup ? 'A little more clarity. A lot more confidence.' : 'Pick up where your next great project begins.'}</p>
            </div>
            <button className="auth-mode-link" onClick={() => navigateTo(signup ? '/auth?mode=login' : '/auth?mode=signup')}>
              {signup ? 'Sign in' : 'Create account'} <Icon name="arrow" size={14} />
            </button>
          </div>
          <div className="auth-provider-note" role="status">
            <Icon name="help" size={16} />
            <span>Authentication provider is not configured. Sign-in, account creation and Google OAuth are unavailable.</span>
          </div>
          <button className="google-button" onClick={() => setMessage('Google OAuth is not configured. No sign-in attempt was made.')}>
            <span className="google-g">G</span> Continue with Google
          </button>
          <div className="auth-divider">
            <span />
            or continue with email
            <span />
          </div>
          <form className="auth-form" onSubmit={submit}>
            {signup && (
              <label className="field-label">
                Your name
                <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" required />
              </label>
            )}
            <label className="field-label">
              Email address
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />
            </label>
            <label className="field-label">
              <span className="password-label">
                Password
                {!signup && (
                  <button
                    type="button"
                    onClick={() => setMessage('Password recovery is unavailable until an authentication provider is connected.')}
                  >
                    Forgot password?
                  </button>
                )}
              </span>
              <span className="password-input-wrap">
                <input
                  aria-label="Password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  minLength={8}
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
            {!signup && (
              <label className="remember-me">
                <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /> Remember me
              </label>
            )}
            {message && (
              <p role="alert" className="auth-message">
                <Icon name="help" size={15} />
                {message}
              </p>
            )}
            <button type="submit" className="btn btn-primary auth-submit">
              {signup ? 'Create account' : 'Sign in'} <Icon name="arrow" size={16} />
            </button>
          </form>
          <div className="auth-demo-preview">
            <span>Want to explore the interface?</span>
            <button className="text-button" onClick={() => navigateTo('/dashboard')}>
              Open the demo workspace <Icon name="arrow" size={14} />
            </button>
            <small>Preview only — no account or session is created.</small>
          </div>
        </section>
        <aside className="auth-visual">
          <span className="auth-orbit auth-orbit-one" />
          <span className="auth-orbit auth-orbit-two" />
          <div className="auth-visual-mark">
            <Icon name="spark" size={25} />
          </div>
          <span className="eyebrow">GOOD WORK STARTS WITH CLARITY</span>
          <h2>
            From “what did they mean?” to <span>we’ve got a plan.</span>
          </h2>
          <p>Capture the request. Find what’s missing. Launch your FreelanceFlow project with confidence.</p>
          <div className="auth-preview">
            <span className="auth-preview-check">
              <Icon name="check" size={14} />
            </span>
            <span>
              <strong>Brief clarity</strong>
              <small>Requirements, questions, next steps.</small>
            </span>
            <span className="auth-preview-value">92%</span>
          </div>
          <div className="auth-preview-line">
            <i />
          </div>
        </aside>
      </div>
      <footer className="auth-footer">
        <span>© 2025 BriefReady · A FreelanceFlow project</span>
        <button onClick={() => navigateTo('/')}>
          Back to home <Icon name="arrow" size={13} />
        </button>
      </footer>
    </main>
  )
}

function DashboardPage({
  kpis,
  briefs,
  projects,
  navigateTo,
  openBrief,
  startNewBrief,
}: {
  kpis: { label: string; value: string; icon: string; tone: string; foot: string }[]
  briefs: Brief[]
  projects: Project[]
  navigateTo: (path: string, projectId?: string) => void
  openBrief: (id: string) => void
  startNewBrief: () => void
}) {
  const pendingBrief = briefs.find((b) => b.status === 'Draft')
  const unclearCount = pendingBrief ? pendingBrief.unclear.length + pendingBrief.missing.length : 0

  const upcomingDeadlines = [
    ...projects
      .filter((p) => p.deadline)
      .map((p) => ({ id: p.id, title: p.name, sub: p.client, deadline: p.deadline, kind: 'Project' as const })),
    ...briefs
      .filter((b) => b.deadline)
      .map((b) => ({ id: b.id, title: b.title, sub: b.category, deadline: b.deadline, kind: 'Brief' as const })),
  ].sort((a, b) => a.deadline.localeCompare(b.deadline))

  return (
    <>
      <div className="page-heading heading-row">
        <div>
          <span className="eyebrow">WELCOME BACK</span>
          <h1>
            Good morning, creator <span className="wave">✦</span>
          </h1>
          <p>Turn client requests into approved briefs and track every FreelanceFlow project in one place.</p>
        </div>
        <button className="btn btn-primary btn-large" onClick={startNewBrief}>
          Create New Brief <Icon name="arrow" size={16} />
        </button>
      </div>

      <div className="kpi-grid">
        {kpis.map((kpi, index) => (
          <article className={`kpi-card reveal-on-scroll stagger-${(index % 3) + 1}`} key={kpi.label}>
            <div className="kpi-top">
              <span className="kpi-label">{kpi.label}</span>
              <span className={`stat-icon ${kpi.tone}`}>
                <Icon name={kpi.icon} size={17} />
              </span>
            </div>
            <strong className={`kpi-value kpi-${kpi.tone}`}>{kpi.value}</strong>
            <span className="kpi-foot">{kpi.foot}</span>
          </article>
        ))}
      </div>

      <section className="ai-insight-banner reveal-on-scroll">
        <div className="ai-insight-left">
          <span className="ai-insight-icon">
            <Icon name="spark" size={19} />
          </span>
          <div>
            <span className="ai-insight-tag">✨ AI Insight</span>
            <strong>
              {pendingBrief
                ? `${unclearCount || 3} requirements are still unclear before "${pendingBrief.title}" can be approved.`
                : 'Ready to analyze your next client request and flag unclear scope before kickoff.'}
            </strong>
          </div>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => (pendingBrief ? openBrief(pendingBrief.id) : startNewBrief())}
        >
          {pendingBrief ? 'Review brief' : 'Analyze request'} <Icon name="arrow" size={15} />
        </button>
      </section>

      <div className="dashboard-grid">
        <section className="panel recent-panel reveal-on-scroll">
          <div className="panel-heading">
            <div>
              <h2>Recent Projects</h2>
              <p>Active FreelanceFlow workspaces.</p>
            </div>
            <button className="text-button" onClick={() => navigateTo('/projects')}>
              All projects <Icon name="arrow" size={15} />
            </button>
          </div>
          {projects.length ? (
            projects.slice(0, 4).map((project) => {
              const done = project.tasks.filter((t) => t.status === 'Completed').length
              const pct = project.tasks.length ? Math.round((done / project.tasks.length) * 100) : 0
              return (
                <button className="project-row" key={project.id} onClick={() => navigateTo('/projects/workspace', project.id)}>
                  <span className="project-monogram">{project.name.slice(0, 1).toUpperCase()}</span>
                  <span className="project-row-copy">
                    <strong>{project.name}</strong>
                    <small>
                      {project.client} · {done}/{project.tasks.length} tasks ({pct}%)
                    </small>
                  </span>
                  <span className="status-pill status-confirmed">Active</span>
                  <Icon name="chevron" size={17} />
                </button>
              )
            })
          ) : (
            <div className="empty-inline">
              <span className="empty-icon">
                <Icon name="folder" size={21} />
              </span>
              <strong>No active projects yet</strong>
              <p>Approve a brief to generate your first FreelanceFlow workspace.</p>
              <button className="text-button" onClick={startNewBrief}>
                Create your first brief <Icon name="arrow" size={15} />
              </button>
            </div>
          )}
        </section>

        <section className="panel recent-panel reveal-on-scroll">
          <div className="panel-heading">
            <div>
              <h2>Upcoming Deadlines</h2>
              <p>Target dates across briefs and projects.</p>
            </div>
            <span className="insight-icon">
              <Icon name="calendar" size={17} />
            </span>
          </div>
          {upcomingDeadlines.length ? (
            <div className="deadline-list">
              {upcomingDeadlines.slice(0, 4).map((item) => (
                <button
                  className="project-row"
                  key={`${item.kind}-${item.id}`}
                  onClick={() => (item.kind === 'Project' ? navigateTo('/projects/workspace', item.id) : openBrief(item.id))}
                >
                  <span className="deadline-date-badge">
                    {new Date(`${item.deadline}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                  <span className="project-row-copy">
                    <strong>{item.title}</strong>
                    <small>
                      {item.kind} · {item.sub}
                    </small>
                  </span>
                  <Icon name="chevron" size={16} />
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-inline">
              <span className="empty-icon">
                <Icon name="calendar" size={20} />
              </span>
              <strong>No deadlines scheduled</strong>
              <p>Add a target deadline when creating a brief to track milestones here.</p>
            </div>
          )}
        </section>
      </div>

      <div className="dashboard-grid dashboard-lower-grid">
        <section className="panel recent-panel reveal-on-scroll">
          <div className="panel-heading">
            <div>
              <h2>Recent Briefs</h2>
              <p>Structured client requests ready for review.</p>
            </div>
            <button className="text-button" onClick={() => navigateTo('/briefs')}>
              All briefs <Icon name="arrow" size={15} />
            </button>
          </div>
          {briefs.length ? (
            briefs.slice(0, 4).map((brief) => (
              <button className="project-row" key={brief.id} onClick={() => openBrief(brief.id)}>
                <span className="project-monogram">{brief.title.slice(0, 1).toUpperCase()}</span>
                <span className="project-row-copy">
                  <strong>{brief.title}</strong>
                  <small>
                    {brief.category} · {computeCompleteness(brief)}% complete
                  </small>
                </span>
                <span className={`status-pill ${brief.status === 'Confirmed' ? 'status-confirmed' : 'status-draft'}`}>
                  <span />
                  {brief.status}
                </span>
                <Icon name="chevron" size={16} />
              </button>
            ))
          ) : (
            <div className="empty-inline">
              <span className="empty-icon">
                <Icon name="file" size={20} />
              </span>
              <strong>No briefs created yet</strong>
              <p>Paste a client request to generate your first AI brief.</p>
            </div>
          )}
        </section>

        <section className="panel activity-panel reveal-on-scroll">
          <div className="panel-heading">
            <div>
              <h2>Recent Activity</h2>
              <p>Latest updates in your workspace.</p>
            </div>
          </div>
          {briefs.length || projects.length ? (
            <div className="activity-list">
              {briefs.slice(0, 3).map((brief) => (
                <div className="activity-item" key={brief.id}>
                  <span className="activity-dot activity-lavender">
                    <Icon name={brief.status === 'Confirmed' ? 'check' : 'file'} size={14} />
                  </span>
                  <div>
                    <strong>{brief.status === 'Confirmed' ? 'Brief approved' : 'Brief drafted'}</strong>
                    <p>{brief.title}</p>
                    <small>{new Date(brief.createdAt).toLocaleDateString()}</small>
                  </div>
                </div>
              ))}
              {projects.slice(0, 2).map((project) => (
                <div className="activity-item" key={project.id}>
                  <span className="activity-dot activity-green">
                    <Icon name="folder" size={14} />
                  </span>
                  <div>
                    <strong>FreelanceFlow project created</strong>
                    <p>{project.name}</p>
                    <small>{project.tasks.length} tasks generated</small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="activity-empty">
              <span className="empty-icon">
                <Icon name="clock" size={20} />
              </span>
              <strong>Your story starts here</strong>
              <p>Create a brief to see your recent activity.</p>
            </div>
          )}
        </section>
      </div>
    </>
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
  setRequestExample: () => void
}) {
  const stages = [
    'Extracting requirements',
    'Checking ambiguities',
    'Finding missing information',
    'Preparing client questions',
  ]
  const activeStage = Math.min(stages.length - 1, Math.floor(props.analysisProgress / 25))
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">BRIEFREADY GUIDED WORKFLOW</span>
        <h1>Let’s get the details down.</h1>
        <p>Paste what your client sent. BriefReady AI structures the fuzzy bits into an actionable plan.</p>
      </div>

      <BriefStepper step={props.analyzing ? 2 : 1} />

      <div className="create-layout">
        <form className="panel request-panel" onSubmit={props.analyze}>
          <div className="form-section-head">
            <span className="form-step">01</span>
            <div>
              <h2>Start with the client request</h2>
              <p>No need to tidy it up first. Paste an email, chat message, or call notes.</p>
            </div>
          </div>
          <label className="field-label">
            Project title <span>OPTIONAL</span>
            <input value={props.title} onChange={(event) => props.setTitle(event.target.value)} placeholder="e.g. Willow & Crumb website" />
          </label>
          <div className="form-fields">
            <label className="field-label">
              Category
              <select value={props.category} onChange={(event) => props.setCategory(event.target.value)}>
                {['Website', 'Branding', 'Design', 'Development', 'Marketing', 'Writing', 'Other'].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="field-label">
              Target deadline <span>OPTIONAL</span>
              <input type="date" value={props.deadline} onChange={(event) => props.setDeadline(event.target.value)} />
            </label>
          </div>
          <label className="field-label request-label">
            Client’s original request <span className="required-label">REQUIRED</span>
          </label>
          <div className="request-box">
            <textarea
              value={props.request}
              onChange={(event) => props.setRequest(event.target.value)}
              placeholder="Paste an email, message or those quick notes you took after a call..."
              aria-label="Client's original request"
              required
              minLength={20}
            />
            <div className="request-bottom">
              <span>
                {props.request.length} characters <span>·</span> Keep the client’s original wording
              </span>
              <button type="button" className="text-button" onClick={props.setRequestExample}>
                <Icon name="spark" size={15} /> Try a sample request
              </button>
            </div>
          </div>
          <div className="privacy-note">
            <span>
              <Icon name="help" size={16} />
            </span>
            <p>
              <strong>Local demo mode</strong> This frontend organizes your request in your browser without modifying backend services.
            </p>
          </div>
          <button type="submit" disabled={props.analyzing} className="btn btn-primary btn-large analyze-button">
            {props.analyzing ? (
              <>
                <span className="spinner" />
                AI is analyzing your request…
              </>
            ) : (
              <>
                <Icon name="spark" size={17} /> Analyze brief <Icon name="arrow" size={16} />
              </>
            )}
          </button>

          {props.analyzing && (
            <div className="analysis-progress-card" role="status" aria-live="polite">
              <div className="analysis-progress-title">
                <span className="analysis-spark-pulse">
                  <Icon name="spark" size={18} />
                </span>
                <div>
                  <strong>AI is analyzing your request...</strong>
                  <small>Structuring scope, risks, and client follow-up questions</small>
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

        <aside className="create-aside">
          <div className="aside-tip">
            <span className="aside-tip-icon">
              <Icon name="spark" size={19} />
            </span>
            <span className="eyebrow">A GOOD PLACE TO START</span>
            <h3>A little context goes a long way.</h3>
            <p>Include what you know, even if it feels unfinished. Deadlines, ideas, features and “I’m not sure yet” all help.</p>
            <div className="aside-example">
              <span className="example-quote">“</span>
              <span>Everything your client said — even the parts you’re still figuring out.</span>
            </div>
          </div>
          <div className="aside-step">
            <span className="aside-step-icon">
              <Icon name="check" size={17} />
            </span>
            <span>
              <strong>Keep what matters</strong>
              <small>Your client’s original words stay attached to the brief.</small>
            </span>
          </div>
          <div className="aside-step">
            <span className="aside-step-icon amber">
              <Icon name="alert" size={17} />
            </span>
            <span>
              <strong>Spot what’s missing</strong>
              <small>Find unanswered scope questions before kickoff.</small>
            </span>
          </div>
        </aside>
      </div>
    </>
  )
}

function BriefPage(props: {
  brief: Brief
  editing: boolean
  setEditing: (value: boolean) => void
  updateBrief: (id: string, changes: Partial<Brief>) => void
  listEditor: (label: string, values: string[], field: 'confirmed' | 'unclear' | 'missing' | 'deliverables' | 'questions') => ReactNode
  copyBrief: () => void
  confirmBrief: () => void
  regenerateBrief: () => void
  createProject: () => void
  approvalStage: number | null
  openWorkspace: () => void
  clientName: string
  setClientName: (value: string) => void
  clientEmail: string
  setClientEmail: (value: string) => void
  toast: (message: string) => void
  goToBriefs: () => void
}) {
  const { brief, approvalStage } = props
  const completeness = computeCompleteness(brief)

  const transitionSteps = [
    { label: 'Brief Approved', icon: 'check' },
    { label: 'Preparing Project', icon: 'spark' },
    { label: 'Project Created', icon: 'check' },
    { label: 'Tasks Generated', icon: 'check' },
  ]

  return (
    <>
      <div className="page-heading heading-row brief-heading">
        <div>
          <button className="back-link" onClick={props.goToBriefs}>
            MY BRIEFS <Icon name="chevron" size={12} /> {brief.status === 'Confirmed' ? 'BRIEF READY' : 'BRIEF REVIEW'}
          </button>
          <h1>{brief.title}</h1>
          <p>
            {brief.category} brief <span>·</span> Created {new Date(brief.createdAt).toLocaleDateString()}{' '}
            {brief.deadline && (
              <>
                <span>·</span> Due {new Date(`${brief.deadline}T00:00:00`).toLocaleDateString()}
              </>
            )}
          </p>
        </div>
        <span className={`status-pill ${brief.status === 'Confirmed' ? 'status-confirmed' : 'status-draft'}`}>
          <span />
          {brief.status === 'Confirmed' ? 'Approved' : 'In Review'}
        </span>
      </div>

      <BriefStepper step={brief.status === 'Confirmed' || approvalStage !== null ? 4 : 3} />

      {approvalStage !== null && (
        <section className="panel approval-transition-card" role="status" aria-live="polite">
          <div className="approval-transition-head">
            <span className="eyebrow">MILESTONE UNLOCKED</span>
            <h2>Launching FreelanceFlow Workspace</h2>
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
                Open FreelanceFlow <Icon name="arrow" size={16} />
              </button>
            </div>
          )}
        </section>
      )}

      <section className="panel brief-milestone-card">
        <div className="brief-milestone-left">
          <CircularScore score={completeness} size={78} stroke={7} />
          <div>
            <span className="eyebrow">{brief.status === 'Confirmed' ? 'BRIEF READY · APPROVED' : 'BRIEF READY'}</span>
            <h2>Completeness: {completeness}%</h2>
            <div className="milestone-counts">
              <span className="count-pill tone-green">✓ {brief.confirmed.length} Confirmed</span>
              <span className="count-pill tone-yellow">⚠ {brief.unclear.length} Unclear</span>
              <span className="count-pill tone-red">✕ {brief.missing.length} Missing</span>
            </div>
          </div>
        </div>
        <div className="brief-milestone-actions">
          <button className="btn btn-white" onClick={() => props.setEditing(!props.editing)}>
            <Icon name="edit" size={15} /> {props.editing ? 'Preview Brief' : 'Edit Brief'}
          </button>
          {brief.status !== 'Confirmed' && (
            <button className="btn btn-white" onClick={props.confirmBrief}>
              <Icon name="check" size={15} /> Confirm Brief
            </button>
          )}
          <button className="btn btn-primary" onClick={props.createProject}>
            Approve &amp; Create Project <Icon name="arrow" size={16} />
          </button>
        </div>
      </section>

      {props.editing ? (
        <div className="panel editor-panel">
          <div className="panel-heading">
            <div>
              <h2>Edit Project Brief</h2>
              <p>Reorder items by dragging, refine requirements, or add new questions before approving.</p>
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
            {props.listEditor('Client Questions', brief.questions, 'questions')}
            {props.listEditor('Deliverables', brief.deliverables, 'deliverables')}
          </div>
          <label className="field-label">
            Original client request
            <textarea
              className="original-edit"
              value={brief.original}
              onChange={(event) => props.updateBrief(brief.id, { original: event.target.value })}
            />
          </label>
          <div className="editor-footer">
            <button
              className="btn btn-primary"
              onClick={() => {
                props.setEditing(false)
                props.toast('Your brief changes have been saved.')
              }}
            >
              <Icon name="check" size={16} /> Save changes
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="brief-cards">
            <BriefCard
              icon="check"
              title="Confirmed Requirements"
              badge={`${brief.confirmed.length} confirmed`}
              caption="Clear scope items captured from the request"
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
                <p className="muted-copy">Nothing here yet — edit your brief to add requirements.</p>
              )}
            </BriefCard>

            <BriefCard
              icon="alert"
              title="Unclear Requirements"
              badge={`${brief.unclear.length} unclear`}
              caption="Ambiguous wording worth clarifying with the client"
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
              badge={`${brief.missing.length} missing`}
              caption="Essential choices still needed before work begins"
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
              icon="message"
              title="Client Questions"
              badge={`${brief.questions.length} questions`}
              caption="Ready-to-send questions to close every gap"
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

            <BriefCard
              icon="box"
              title="Deliverables"
              badge={`${brief.deliverables.length} deliverables`}
              caption="Converted into FreelanceFlow tasks upon approval"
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

            <BriefCard icon="file" title="Original Request" badge="Source" caption="The client’s own words, kept in context" tone="slate">
              <blockquote className="original-quote">{brief.original}</blockquote>
            </BriefCard>
          </div>

          <div className="brief-toolbar">
            <div>
              <span className="toolbar-ai">
                <Icon name="spark" size={14} />
              </span>
              <span>
                <strong>AI Brief Ready.</strong> Review sections, regenerate if needed, or copy for your client.
              </span>
            </div>
            <div className="toolbar-actions">
              <button className="btn btn-white" onClick={() => props.setEditing(true)}>
                <Icon name="edit" size={15} /> Edit
              </button>
              <button className="btn btn-white" onClick={props.regenerateBrief}>
                <Icon name="refresh" size={15} /> Regenerate
              </button>
              <button className="btn btn-white" onClick={props.copyBrief}>
                <Icon name="copy" size={15} /> Copy
              </button>
            </div>
          </div>

          <details className="client-details">
            <summary>
              Set client details for the FreelanceFlow workspace <Icon name="chevron" size={15} />
            </summary>
            <div className="client-fields">
              <label className="field-label">
                Client name
                <input value={props.clientName} onChange={(event) => props.setClientName(event.target.value)} placeholder="Your client" />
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
  search,
  setSearch,
  openBrief,
  startNewBrief,
}: {
  briefs: Brief[]
  search: string
  setSearch: (value: string) => void
  openBrief: (id: string) => void
  startNewBrief: () => void
}) {
  return (
    <>
      <div className="page-heading heading-row">
        <div>
          <span className="eyebrow">EVERY GOOD PROJECT STARTS SOMEWHERE</span>
          <h1>My briefs</h1>
          <p>Your client requests, turned into structured, client-ready plans.</p>
        </div>
        <button className="btn btn-primary" onClick={startNewBrief}>
          <Icon name="plus" size={17} /> New brief
        </button>
      </div>
      <div className="list-toolbar panel">
        <label className="search-field">
          <Icon name="search" size={17} />
          <input aria-label="Search briefs" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a brief..." />
        </label>
        <span>
          {briefs.length} {briefs.length === 1 ? 'brief' : 'briefs'}
        </span>
      </div>
      {briefs.length ? (
        <div className="brief-list-grid">
          {briefs.map((brief) => (
            <button className="brief-list-card" key={brief.id} onClick={() => openBrief(brief.id)}>
              <div className="brief-list-card-head">
                <span className="list-card-icon">
                  <Icon name="file" size={18} />
                </span>
                <span className={`status-pill ${brief.status === 'Confirmed' ? 'status-confirmed' : 'status-draft'}`}>
                  <span />
                  {brief.status}
                </span>
              </div>
              <h3>{brief.title}</h3>
              <p>
                {brief.original.slice(0, 130)}
                {brief.original.length > 130 ? '…' : ''}
              </p>
              <div className="brief-list-card-foot">
                <span>
                  {brief.category} · {computeCompleteness(brief)}% complete · {new Date(brief.createdAt).toLocaleDateString()}
                </span>
                <Icon name="arrow" size={16} />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          title={search ? 'No matching briefs' : 'Your first brief is just around the corner'}
          body={search ? 'Try a different search, or clear the search box.' : 'Bring a client request and BriefReady will turn it into a clear, shareable plan.'}
          action={search ? 'Clear search' : 'Create a brief'}
          onAction={search ? () => setSearch('') : startNewBrief}
        />
      )}
    </>
  )
}

function ProjectsPage({
  projects,
  search,
  setSearch,
  navigateTo,
  startNewBrief,
}: {
  projects: Project[]
  search: string
  setSearch: (value: string) => void
  navigateTo: (path: string, projectId?: string) => void
  startNewBrief: () => void
}) {
  return (
    <>
      <div className="page-heading heading-row">
        <div>
          <span className="eyebrow">FREELANCEFLOW WORKSPACES</span>
          <h1>Your projects</h1>
          <p>Approved briefs, ready to manage with tasks, timelines, time tracking, and invoices.</p>
        </div>
        <button className="btn btn-primary" onClick={startNewBrief}>
          <Icon name="plus" size={17} /> New brief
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
            return (
              <button className="project-card panel" key={project.id} onClick={() => navigateTo('/projects/workspace', project.id)}>
                <div className="project-card-top">
                  <span className="project-monogram">{project.name.slice(0, 1).toUpperCase()}</span>
                  <span className="status-pill status-confirmed">
                    <span />
                    ACTIVE
                  </span>
                </div>
                <h3>{project.name}</h3>
                <p>
                  {project.description.slice(0, 100)}
                  {project.description.length > 100 ? '…' : ''}
                </p>
                <div className="project-meta">
                  <span>
                    <Icon name="users" size={14} />
                    {project.client}
                  </span>
                  {project.deadline && (
                    <span>
                      <Icon name="calendar" size={14} />
                      {new Date(`${project.deadline}T00:00:00`).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <div className="project-progress-copy">
                  <span>Project progress</span>
                  <strong>{percent}%</strong>
                </div>
                <div className="progress-track">
                  <i style={{ width: `${percent}%` }} />
                </div>
                <div className="project-card-bottom">
                  {done} of {project.tasks.length} tasks complete <Icon name="arrow" size={16} />
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title={search ? 'No matching projects' : 'Your next project is one brief away'}
          body={search ? 'Try another search.' : 'Create a brief, approve the plan, and launch your first FreelanceFlow workspace.'}
          action={search ? 'Clear search' : 'Create a brief'}
          onAction={search ? () => setSearch('') : startNewBrief}
        />
      )}
    </>
  )
}

function formatHms(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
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
  elapsed,
  totalSeconds,
  timerActive,
  setToast,
  openInvoice,
  openScopeModal,
  navigateTo,
}: {
  project: Project
  currentDate: Date
  tab: string
  setTab: (value: string) => void
  updateProject: (changes: Partial<Project>) => void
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
  elapsed: string
  totalSeconds: number
  timerActive: boolean
  setToast: (value: string) => void
  openInvoice: () => void
  openScopeModal: () => void
  navigateTo: (path: string) => void
}) {
  const tabs = ['Overview', 'Tasks', 'Timeline', 'Client', 'Files', 'Time', 'Invoices']
  const [editingClient, setEditingClient] = useState(false)
  const [clientDraftName, setClientDraftName] = useState(project.client)
  const [clientDraftEmail, setClientDraftEmail] = useState(project.email)

  const completed = project.tasks.filter((task) => task.status === 'Completed').length
  const overdueCount = project.tasks.filter((task) => task.status === 'Overdue').length
  const progress = project.tasks.length ? Math.round((completed / project.tasks.length) * 100) : 0

  const pastDeadline = project.deadline ? new Date(`${project.deadline}T23:59:59`) < currentDate && progress < 100 : false
  const healthTone = overdueCount > 0 || pastDeadline ? 'red' : progress < 25 && project.tasks.length > 0 ? 'amber' : 'green'
  const healthLabel = healthTone === 'red' ? 'At Risk' : healthTone === 'amber' ? 'Watch' : 'Healthy'
  const deadlineStatus = pastDeadline ? 'Past due' : project.deadline ? 'On track' : 'Flexible'

  const selectFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (files.length) {
      updateProject({ files: [...project.files, ...files.map((file) => file.name)] })
      setToast(`${files.length} file${files.length === 1 ? '' : 's'} added to the workspace.`)
    }
    event.target.value = ''
  }

  const timerAction = () => {
    if (timerActive) {
      const extra = Math.max(0, Math.floor((Date.now() - Number(project.timerStartedAt)) / 1000))
      updateProject({ seconds: project.seconds + extra, timerStartedAt: undefined })
      setToast('Time saved to this project.')
    } else {
      updateProject({ timerStartedAt: String(Date.now()) })
      setToast('Timer started. Keep creating.')
    }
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
                <span className="status-pill status-confirmed">
                  <span />
                  ACTIVE
                </span>
                <span className="workspace-pct-badge">{progress}% Complete</span>
                {project.deadline && (
                  <span className="workspace-deadline-badge">
                    <Icon name="calendar" size={13} /> Deadline:{' '}
                    {new Date(`${project.deadline}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                )}
              </div>
              <h1>{project.name}</h1>
              <p>
                {project.client} <span>·</span> {completed} of {project.tasks.length} tasks completed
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
              <h2>A good plan, ready to deliver.</h2>
              <p>{project.description}</p>
              <div className="overview-meta">
                <span>
                  <Icon name="calendar" size={16} />
                  <span>
                    <small>DEADLINE</small>
                    <strong>{project.deadline ? new Date(`${project.deadline}T00:00:00`).toLocaleDateString() : 'Not set'}</strong>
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
                    <small>TIME TRACKED</small>
                    <strong>{elapsed}</strong>
                  </span>
                </span>
              </div>
            </section>

            <section className="panel health-card">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">PROJECT HEALTH</span>
                  <h3 className={`health-status health-${healthTone}`}>
                    <span className="health-dot" />
                    {healthLabel}
                  </h3>
                </div>
                <span className={`health-shield tone-${healthTone}`}>
                  <Icon name="shield" size={18} />
                </span>
              </div>
              <div className="health-metrics">
                <div>
                  <span>Progress</span>
                  <strong>{progress}%</strong>
                </div>
                <div>
                  <span>Deadline</span>
                  <strong>{deadlineStatus}</strong>
                </div>
                <div>
                  <span>Tasks</span>
                  <strong>
                    {completed} / {project.tasks.length} completed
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
                <span className="scope-alert-kicker">⚠ Potential Scope Change</span>
                <strong>“Add mobile application”</strong>
                <p>This requirement was not included in the approved brief.</p>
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
                  <h3>Next up</h3>
                  <p>Upcoming deliverables and tasks.</p>
                </div>
                <button className="text-button" onClick={() => setTab('Tasks')}>
                  All tasks <Icon name="arrow" size={15} />
                </button>
              </div>
              {project.tasks
                .filter((task) => task.status !== 'Completed')
                .slice(0, 3)
                .map((task) => (
                  <div className="next-task" key={task.id}>
                    <span className="task-unchecked" />
                    <span>{task.title}</span>
                    <span className={`status-pill ${statusClass(task.status)}`}>{task.status.toUpperCase()}</span>
                  </div>
                ))}
              {project.tasks.every((task) => task.status === 'Completed') && <p className="muted-copy">All tasks complete. Nice work!</p>}
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Quick actions</h3>
                  <p>Keep the momentum going.</p>
                </div>
              </div>
              <div className="quick-action-list">
                <button onClick={() => setTab('Tasks')}>
                  <span className="quick-action-icon">
                    <Icon name="check" size={16} />
                  </span>
                  Add or update tasks
                  <Icon name="chevron" size={15} />
                </button>
                <button onClick={() => setTab('Time')}>
                  <span className="quick-action-icon">
                    <Icon name="clock" size={16} />
                  </span>
                  Track your time
                  <Icon name="chevron" size={15} />
                </button>
                <button onClick={() => setTab('Invoices')}>
                  <span className="quick-action-icon">
                    <Icon name="file" size={16} />
                  </span>
                  Manage invoices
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
              <h2>Project tasks</h2>
              <p>
                {completed} of {project.tasks.length} completed. Organize priorities and status below.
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
                          aria-label={task.status === 'Completed' ? 'Mark task incomplete' : 'Mark task complete'}
                          onClick={() => updateTask(task.id, { status: task.status === 'Completed' ? 'To Do' : 'Completed' })}
                        >
                          {task.status === 'Completed' && <Icon name="check" size={13} />}
                        </button>
                        <span className="task-title">{task.title}</span>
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
                      <option value="To Do">TO DO</option>
                      <option value="In Progress">IN PROGRESS</option>
                      <option value="Completed">COMPLETED</option>
                      <option value="Overdue">OVERDUE</option>
                    </select>
                    <button
                      className="icon-btn"
                      title="Edit task"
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
                      onClick={() => updateProject({ tasks: project.tasks.filter((item) => item.id !== task.id) })}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="empty-inline">
              <span className="empty-icon">
                <Icon name="check" size={20} />
              </span>
              <strong>No tasks yet</strong>
              <p>Add a task to get this project moving.</p>
            </div>
          )}
        </section>
      )}

      {tab === 'Timeline' && (
        <section className="panel workspace-panel">
          <div className="panel-heading">
            <div>
              <h2>Project timeline</h2>
              <p>Milestones, active tasks, and your delivery target.</p>
            </div>
            {project.deadline && (
              <span className="workspace-deadline-badge">
                <Icon name="calendar" size={13} /> Target:{' '}
                {new Date(`${project.deadline}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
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
                  <span className="timeline-date">{currentDate.toLocaleDateString()}</span>
                  <span className="status-pill status-confirmed">Completed</span>
                </div>
                <h3>Brief approved &amp; project kicked off</h3>
                <p>Structured brief approved and FreelanceFlow workspace initialized.</p>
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
                        {project.deadline ? `Target · ${new Date(`${project.deadline}T00:00:00`).toLocaleDateString()}` : 'Milestone'}
                      </span>
                      <span className={`status-pill ${statusClass(task.status)}`}>{task.status.toUpperCase()}</span>
                    </div>
                    <h3>{task.title}</h3>
                    <p>Priority: {task.priority ?? 'Medium'}</p>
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
                    <span className="timeline-date">PROJECT DEADLINE</span>
                    <span className="workspace-deadline-badge">{new Date(`${project.deadline}T00:00:00`).toLocaleDateString()}</span>
                  </div>
                  <h3>Final project delivery</h3>
                  <p>Review all deliverables and finalize client sign-off.</p>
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
              <h2>Client details</h2>
              <p>Keep important project contacts and status close at hand.</p>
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
                {project.email ? (
                  <a className="btn btn-primary" href={`mailto:${project.email}`}>
                    <Icon name="mail" size={15} /> Contact Client
                  </a>
                ) : (
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      setClientDraftName(project.client)
                      setClientDraftEmail(project.email)
                      setEditingClient(true)
                    }}
                  >
                    <Icon name="mail" size={15} /> Add Contact Email
                  </button>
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
              <span className="eyebrow">PROJECT SCOPE SUMMARY</span>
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
              <h2>Project files</h2>
              <p>Keep project assets together in one place.</p>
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
            <strong>Drop in a file, or browse to upload</strong>
            <small>Files are listed for this browser demo; they are not uploaded to a server.</small>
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
                    <small>Added to this demo workspace</small>
                  </span>
                  <button
                    className="icon-btn danger"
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
              <span>No files added yet.</span>
            </div>
          )}
        </section>
      )}

      {tab === 'Time' && (
        <section className="panel timer-panel">
          <span className="timer-icon">
            <Icon name="clock" size={23} />
          </span>
          <span className="eyebrow">TIME TRACKING</span>
          <h2>{project.name}</h2>
          <p>Keep an accurate record of hours spent delivering this project.</p>
          <div className={`timer-display ${timerActive ? 'timer-display-active' : ''}`} aria-live="polite">
            {elapsed}
          </div>
          <span className={`timer-status ${timerActive ? 'timer-running' : ''}`}>
            <i />
            {timerActive ? 'Timer is actively recording' : 'Ready to track time'}
          </span>
          <button className={`btn btn-large ${timerActive ? 'btn-stop' : 'btn-primary'} timer-toggle`} onClick={timerAction}>
            <Icon name={timerActive ? 'pause' : 'play'} size={16} />
            {timerActive ? 'Stop Timer' : 'Start Timer'}
          </button>
          <div className="timer-metrics-grid">
            <div className="timer-metric-box">
              <small>TODAY’S TIME</small>
              <strong>{formatHms(totalSeconds)}</strong>
            </div>
            <div className="timer-metric-box">
              <small>THIS WEEK’S TIME</small>
              <strong>{formatHms(totalSeconds)}</strong>
            </div>
            <div className="timer-metric-box">
              <small>TOTAL PROJECT TIME</small>
              <strong>{elapsed}</strong>
            </div>
          </div>
        </section>
      )}

      {tab === 'Invoices' && (
        <section className="panel workspace-panel">
          <div className="panel-heading">
            <div>
              <h2>Invoices</h2>
              <p>Track project billing and payment status for {project.client}.</p>
            </div>
            <button className="btn btn-primary" onClick={openInvoice}>
              <Icon name="plus" size={16} /> Add invoice
            </button>
          </div>
          {project.invoices.length ? (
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
                      <Icon name="file" size={15} />
                    </span>
                    <strong>{invoice.name}</strong>
                  </span>
                  <span className="invoice-client-cell">{project.client}</span>
                  <strong>${invoice.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
                  <span>{invoice.due ? new Date(`${invoice.due}T00:00:00`).toLocaleDateString() : 'Not set'}</span>
                  <button
                    type="button"
                    className={`status-pill invoice-status-btn ${invoiceStatusClass(invoice.status)}`}
                    title="Click to cycle invoice status"
                    onClick={() => {
                      const nextStatus = invoice.status === 'Pending' ? 'Paid' : invoice.status === 'Paid' ? 'Overdue' : 'Pending'
                      updateProject({
                        invoices: project.invoices.map((entry, i) => (i === index ? { ...entry, status: nextStatus } : entry)),
                      })
                    }}
                  >
                    <span />
                    {invoice.status}
                  </button>
                  <button
                    className="icon-btn danger"
                    title="Delete invoice"
                    onClick={() => updateProject({ invoices: project.invoices.filter((_, i) => i !== index) })}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No invoices yet"
              body="Add an invoice to keep a clean record of project deposits and milestones."
              action="Add your first invoice"
              onAction={openInvoice}
            />
          )}
        </section>
      )}
    </>
  )
}

function SettingsPage({
  saved,
  onSave,
  onName,
  name,
  email,
  onEmail,
  theme,
  toggleTheme,
}: {
  saved: boolean
  onSave: () => void
  onName: (value: string) => void
  name: string
  email: string
  onEmail: (value: string) => void
  theme: 'dark' | 'light'
  toggleTheme: () => void
}) {
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [hash])
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">MAKE THIS SPACE YOURS</span>
        <h1>Settings</h1>
        <p>Manage your local workspace details, account status and preferences.</p>
      </div>
      <section className="panel settings-panel" id="profile">
        <div className="panel-heading">
          <div>
            <h2>Workspace profile</h2>
            <p>Client defaults used when creating a project in this browser demo.</p>
          </div>
          <span className="settings-badge">
            <Icon name="settings" size={15} /> PROFILE
          </span>
        </div>
        <div className="settings-profile">
          <span className="settings-avatar">FF</span>
          <span>
            <strong>FreelanceFlow workspace</strong>
            <small>Local demo profile</small>
          </span>
        </div>
        <label className="field-label">
          Client name
          <input value={name} onChange={(event) => onName(event.target.value)} placeholder="Your client" />
        </label>
        <label className="field-label">
          Client email
          <input type="email" value={email} onChange={(event) => onEmail(event.target.value)} placeholder="client@example.com" />
        </label>
        <div className="settings-note">
          <Icon name="help" size={16} />
          <span>Briefs and project details are saved locally in this browser. No backend connection is configured.</span>
        </div>
        <div className="settings-save">
          <span>{saved ? 'Your preferences are saved locally.' : 'Changes save in this browser.'}</span>
          <button className="btn btn-primary" onClick={onSave}>
            <Icon name="check" size={15} /> Save preferences
          </button>
        </div>
      </section>
      <section className="panel settings-panel settings-extra-panel" id="account">
        <div className="panel-heading">
          <div>
            <h2>Account access</h2>
            <p>Authentication status for this frontend.</p>
          </div>
          <span className="status-pill status-draft">
            <span /> Not connected
          </span>
        </div>
        <div className="settings-note">
          <Icon name="help" size={16} />
          <span>
            Sign-in, Google OAuth and secure logout require the project’s authentication provider. This demo does not create or end account sessions.
          </span>
        </div>
      </section>
      <section className="panel settings-panel settings-extra-panel" id="preferences">
        <div className="panel-heading">
          <div>
            <h2>Appearance</h2>
            <p>Your theme preference is saved in this browser.</p>
          </div>
          <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
        </div>
        <div className="settings-note">
          <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={16} />
          <span>Currently using {theme} mode. Switch any time from the top bar or here.</span>
        </div>
      </section>
    </>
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
