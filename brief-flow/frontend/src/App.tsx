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
type Task = { id: string; title: string; status: 'To Do' | 'In Progress' | 'Completed' }
type Project = { id: string; name: string; description: string; deadline: string; client: string; email: string; tasks: Task[]; files: string[]; invoices: { name: string; amount: number; status: string; due: string }[]; seconds: number; timerStartedAt?: string }
type Store = { briefs: Brief[]; projects: Project[] }
const example = 'I need a website for my bakery by Friday. It should have a homepage, menu, contact page and online ordering. I also want customers to be able to see our products.'
const storageKey = 'briefready-demo-v1'
const emptyStore: Store = { briefs: [], projects: [] }

const iconPaths: Record<string, ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
  folder: <><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
  spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2z"/><path d="m19 14 1.1 2.9L23 18l-2.9 1.1L19 22l-1.1-2.9L15 18l2.9-1.1z"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  close: <><path d="m18 6-12 12M6 6l12 12"/></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
  chevron: <path d="m9 18 6-6-6-6"/>,
  copy: <><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
  edit: <><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z"/></>,
  trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></>,
  upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></>,
  play: <path d="m8 5 12 7-12 7z"/>,
  pause: <><path d="M8 5h3v14H8zM15 5h3v14h-3z"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.7 1.2c-.8 1.2-2.3 1.3-2.3 3M12 17h.01"/></>,
  bolt: <path d="m13 2-3 9H5l6 11 3-9h5z"/>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
  moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>,
  grip: <><circle cx="9" cy="5" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="19" r="1"/></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></>,
  eyeOff: <><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a14 14 0 0 1-3.1 3.9M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10.7 10.7 0 0 0 3-.4"/></>,
  chevronDown: <path d="m6 9 6 6 6-6"/>,
}
function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name] ?? iconPaths.file}</svg>
}
function makeAnalysis(title: string, category: string, deadline: string, original: string): Brief {
  const sentences = original.split(/(?<=[.!?])\s+/).filter(Boolean)
  const confirmed = sentences.filter((line) => /should|need|want|include|with|have|by friday|by \w+day/i.test(line))
  const pages = original.match(/\b(homepage|home page|menu|contact page|about page|portfolio|gallery|checkout|product page|blog)\b/gi) ?? []
  const vague = sentences.filter((line) => /\b(modern|nice|easy|simple|quick|soon|user-friendly|professional|intuitive)\b/i.test(line))
  const unclear = vague.length ? vague : ['The preferred visual style and reference examples have not been specified.']
  const missing = ['Is the website expected to work on mobile devices?', 'Who will provide the brand assets, copy and product photography?', 'Which payment provider should online ordering use?']
  if (!deadline && /\bfriday\b/i.test(original)) missing[0] = 'Which Friday is the intended delivery date?'
  return {
    id: crypto.randomUUID(), title: title.trim() || `${category} project`, category, deadline, original,
    confirmed: confirmed.length ? confirmed : [`Client request received: ${original}`],
    unclear, missing, deliverables: [...new Set(pages.map((page) => page[0].toUpperCase() + page.slice(1).toLowerCase()))].concat(['Responsive website design and build', 'Online ordering experience']),
    questions: ['Could you share a couple of websites whose look and feel you like?', 'Will you provide product images, descriptions and brand assets?', 'Which payment methods should customers be able to use?'],
    status: 'Draft', createdAt: new Date().toISOString(),
  }
}
function readStore(): Store {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) return { ...emptyStore, ...JSON.parse(saved) as Store }
  } catch (error) { console.error('Could not load saved BriefReady demo data.', error) }
  return emptyStore
}
function readPreferences() {
  try {
    const saved = localStorage.getItem('briefready-demo-preferences-v1')
    if (saved) return { clientName: 'Your client', clientEmail: '', ...JSON.parse(saved) as { clientName?: string; clientEmail?: string } }
  } catch (error) { console.error('Could not load saved BriefReady preferences.', error) }
  return { clientName: 'Your client', clientEmail: '' }
}
function readTheme(): 'dark' | 'light' {
  try { return localStorage.getItem('briefready-theme') === 'light' ? 'light' : 'dark' }
  catch (error) { console.error('Could not load the selected color theme.', error); return 'dark' }
}
function App() {
  return <BrowserRouter><AppRoutes /></BrowserRouter>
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
  const [draggingItem, setDraggingItem] = useState<{ field:string; index:number } | null>(null)
  const [workspaceTab, setWorkspaceTab] = useState('Overview')
  const [taskDraft, setTaskDraft] = useState('')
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
  const [now, setNow] = useState(0)
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(store)) }
    catch (error) { console.error('Could not save BriefReady demo data.', error) }
  }, [store])
  useEffect(() => {
    try { localStorage.setItem('briefready-demo-preferences-v1', JSON.stringify(preferences)) }
    catch (error) { console.error('Could not save BriefReady preferences.', error) }
  }, [preferences])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#0b0d13':'#f7f7fb')
    try { localStorage.setItem('briefready-theme', theme) }
    catch (error) { console.error('Could not save the selected color theme.', error) }
  }, [theme])
  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(''), 3000); return () => window.clearTimeout(timeout) }, [toast])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const activeBrief = store.briefs.find((brief) => brief.id === activeBriefId)
  const currentProject = store.projects.find((project) => project.id === activeProjectId) ?? store.projects[0]
  const route = location.pathname
  const pageTitle = route.startsWith('/dashboard') ? 'Dashboard' : route.startsWith('/create') ? 'Create a brief' : route.startsWith('/briefs') ? 'My briefs' : route.startsWith('/projects') ? 'Projects' : 'Settings'
  const navItems = [['Dashboard', '/dashboard', 'grid'], ['Create Brief', '/create', 'plus'], ['My Briefs', '/briefs', 'file'], ['Projects', '/projects', 'folder'], ['Settings', '/settings', 'settings']]
  const notifications = [
    ...store.briefs.slice(0, 3).map((brief) => ({ id: brief.id, title: brief.status === 'Confirmed' ? 'Brief confirmed' : 'Brief created', detail: brief.title, path: '/briefs' })),
    ...store.projects.slice(0, 2).map((project) => ({ id: project.id, title: 'Project workspace created', detail: project.name, path: '/projects' })),
  ]
  const notificationFingerprint = notifications.map((item) => item.id).join('|')
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('.reveal-on-scroll'))
    if (!('IntersectionObserver' in window)) { targets.forEach((element) => element.classList.add('is-revealed')); return }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.12 })
    targets.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [route])
  useEffect(() => {
    const dismissOverlays = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setProfileOpen(false); setNotificationsOpen(false); setLogoutDialog(false); setInvoiceOpen(false) }
    }
    document.addEventListener('keydown', dismissOverlays)
    return () => document.removeEventListener('keydown', dismissOverlays)
  }, [])
  const stats = useMemo(() => [
    { label: 'Total briefs', value: store.briefs.length, icon: 'file', color: 'lavender' },
    { label: 'Completed briefs', value: store.briefs.filter((brief) => brief.status === 'Confirmed').length, icon: 'check', color: 'green' },
    { label: 'Pending briefs', value: store.briefs.filter((brief) => brief.status === 'Draft').length, icon: 'clock', color: 'amber' },
  ], [store.briefs])
  const updateBrief = (id: string, changes: Partial<Brief>) => setStore((prev) => ({ ...prev, briefs: prev.briefs.map((brief) => brief.id === id ? { ...brief, ...changes } : brief) }))
  const updateProject = (changes: Partial<Project>) => setStore((prev) => ({ ...prev, projects: prev.projects.map((project) => project.id === currentProject?.id ? { ...project, ...changes } : project) }))
  const navigateTo = (path: string) => { setMobileOpen(false); navigate(path) }
  const analyze = (event: FormEvent) => {
    event.preventDefault()
    if (request.trim().length < 20) { setToast('Add a little more detail to the client request (at least 20 characters).'); return }
    setAnalyzing(true)
    setAnalysisProgress(4)
    const progressTimer = window.setInterval(() => setAnalysisProgress((current) => Math.min(current + 9, 94)), 220)
    window.setTimeout(() => {
      window.clearInterval(progressTimer)
      setAnalysisProgress(100)
      const brief = makeAnalysis(title, category, deadline, request.trim())
      setStore((prev) => ({ ...prev, briefs: [brief, ...prev.briefs] }))
      setActiveBriefId(brief.id)
      setEditing(false)
      setAnalyzing(false)
      setToast('Your draft brief is ready to review.')
    }, 2250)
  }
  const startNewBrief = () => { setRequest(''); setTitle(''); setDeadline(''); setActiveBriefId(''); setEditing(false); navigateTo('/create') }
  const confirmBrief = () => {
    if (!activeBrief) return
    updateBrief(activeBrief.id, { status: 'Confirmed' })
    setToast('Brief confirmed. You can now create a project.')
  }
  const regenerateBrief = () => {
    if (!activeBrief) return
    const refreshed = makeAnalysis(activeBrief.title, activeBrief.category, activeBrief.deadline, activeBrief.original)
    updateBrief(activeBrief.id, { ...refreshed, id: activeBrief.id, status: activeBrief.status, createdAt: activeBrief.createdAt })
    setToast('Analysis regenerated from your original request.')
  }
  const createProject = () => {
    if (!activeBrief) return
    const project: Project = {
      id: crypto.randomUUID(), name: activeBrief.title, description: activeBrief.original, deadline: activeBrief.deadline,
      client: clientName.trim() || 'Your client', email: clientEmail, tasks: activeBrief.deliverables.map((item) => ({ id: crypto.randomUUID(), title: item, status: 'To Do' })),
      files: [], invoices: [], seconds: 0,
    }
    setActiveProjectId(project.id)
    setWorkspaceTab('Overview')
    setStore((prev) => ({ ...prev, projects: [project, ...prev.projects] }))
    setToast('Project workspace created.')
    navigateTo('/projects/workspace')
  }
  const copyBrief = async () => {
    if (!activeBrief) return
    const text = `PROJECT BRIEF — ${activeBrief.title}\n\nConfirmed requirements\n${activeBrief.confirmed.map((item) => `• ${item}`).join('\n')}\n\nUnclear wording\n${activeBrief.unclear.map((item) => `• ${item}`).join('\n')}\n\nMissing decisions\n${activeBrief.missing.map((item) => `• ${item}`).join('\n')}\n\nDeliverables\n${activeBrief.deliverables.map((item) => `• ${item}`).join('\n')}\n\nQuestions for the client\n${activeBrief.questions.map((item) => `• ${item}`).join('\n')}\n\nOriginal request\n${activeBrief.original}`
    try { await navigator.clipboard.writeText(text); setToast('Brief copied to clipboard.') }
    catch (error) { console.error('Clipboard access failed.', error); setToast('Clipboard access is unavailable in this browser.') }
  }
  const listEditor = (label: string, values: string[], field: 'confirmed' | 'unclear' | 'missing' | 'deliverables' | 'questions') => {
    if (!activeBrief) return null
    return <div className="editable-list"><h4>{label}</h4>{values.map((value, index) => <div className={`edit-line ${draggingItem?.field===field&&draggingItem.index===index?'dragging-item':''}`} key={`${field}-${index}`} draggable onDragStart={() => setDraggingItem({field,index})} onDragOver={(event)=>event.preventDefault()} onDrop={(event)=>{event.preventDefault();if(!draggingItem||draggingItem.field!==field)return;const reordered=[...values];const [moved]=reordered.splice(draggingItem.index,1);reordered.splice(index,0,moved);updateBrief(activeBrief.id,{[field]:reordered});setDraggingItem(null)}} onDragEnd={()=>setDraggingItem(null)}><span className="drag-handle" title="Drag to reorder"><Icon name="grip" size={15}/></span><textarea aria-label={`${label} ${index + 1}`} value={value} onChange={(event) => updateBrief(activeBrief.id, { [field]: values.map((entry, i) => i === index ? event.target.value : entry) })} /><button className="icon-btn danger" title="Remove item" onClick={() => updateBrief(activeBrief.id, { [field]: values.filter((_, i) => i !== index) })}><Icon name="trash" size={16}/></button></div>)}<button className="text-button" onClick={() => updateBrief(activeBrief.id, { [field]: [...values, ''] })}><Icon name="plus" size={15}/> Add {label.toLowerCase().replace(/s$/, '')}</button></div>
  }
  const updateTask = (taskId: string, changes: Partial<Task>) => currentProject && updateProject({ tasks: currentProject.tasks.map((task) => task.id === taskId ? { ...task, ...changes } : task) })
  const addTask = (event: FormEvent) => {
    event.preventDefault()
    if (!taskDraft.trim() || !currentProject) return
    updateProject({ tasks: [{ id: crypto.randomUUID(), title: taskDraft.trim(), status: 'To Do' }, ...currentProject.tasks] })
    setTaskDraft('')
    setToast('Task added to your project.')
  }
  const addInvoice = (event: FormEvent) => {
    event.preventDefault()
    if (!invoiceName.trim() || !Number(invoiceAmount) || !currentProject) { setToast('Enter an invoice name and a valid amount.'); return }
    updateProject({ invoices: [...currentProject.invoices, { name: invoiceName.trim(), amount: Number(invoiceAmount), status: 'Pending', due: invoiceDue }] })
    setInvoiceOpen(false); setInvoiceName(''); setInvoiceAmount(''); setInvoiceDue('')
    setToast('Invoice added.')
  }
  const secondsElapsed = currentProject?.seconds ?? 0
  const timerActive = Boolean(currentProject?.timerStartedAt)
  const totalElapsed = secondsElapsed + (timerActive && currentProject && now ? Math.floor((now - Number(currentProject.timerStartedAt)) / 1000) : 0)
  const shownElapsed = `${String(Math.floor(totalElapsed / 3600)).padStart(2, '0')}:${String(Math.floor((totalElapsed % 3600) / 60)).padStart(2, '0')}:${String(totalElapsed % 60).padStart(2, '0')}`
  const visibleBriefs = store.briefs.filter((brief) => `${brief.title} ${brief.category} ${brief.status}`.toLowerCase().includes(search.toLowerCase()))
  const visibleProjects = store.projects.filter((project) => `${project.name} ${project.client}`.toLowerCase().includes(search.toLowerCase()))

  const toggleTheme = () => setTheme((current) => current === 'dark' ? 'light' : 'dark')
  if (route === '/' || route === '/about') return <Landing navigateTo={navigateTo} theme={theme} toggleTheme={toggleTheme}/>
  if (route === '/auth') return <AuthPage mode={new URLSearchParams(location.search).get('mode') === 'signup' ? 'signup' : 'login'} theme={theme} toggleTheme={toggleTheme} navigateTo={navigateTo}/>
  return (
    <div className="app-shell">
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <Link to="/dashboard" className="brand-lockup" onClick={() => setMobileOpen(false)}><span className="brand-mark"><Icon name="spark" size={21}/></span><span>brief<span className="brand-strong">ready</span><small>by FreelanceFlow</small></span></Link>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(([label, path, icon]) => <Link key={path} to={path} onClick={(event) => { setMobileOpen(false); if (label === 'Create Brief') { event.preventDefault(); startNewBrief() } }} className={`nav-link ${route === path || (label === 'Projects' && route.startsWith('/projects')) ? 'nav-active' : ''}`}><Icon name={icon}/><span>{label}</span>{label === 'My Briefs' && store.briefs.length > 0 && <span className="nav-count">{store.briefs.length}</span>}</Link>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon"><Icon name="help" size={18}/></span><strong>Need a hand?</strong><p>Make every client brief a clear path forward.</p><button className="help-link" onClick={() => setToast('Tip: start with a client request, then review and confirm the draft brief.')}>Quick tip <Icon name="arrow" size={14}/></button></div>
          <div className="profile-row"><span className="avatar">FF</span><span className="profile-info"><strong>Freelance creator</strong><small>Demo workspace</small></span><button className="icon-btn" title="Settings" onClick={() => navigateTo('/settings')}><Icon name="settings" size={17}/></button></div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-btn" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Icon name="menu"/></button>
          <div className="breadcrumb">Workspace <Icon name="chevron" size={14}/><strong>{pageTitle}</strong></div>
          <div className="topbar-right">
            <form className="topbar-search" role="search" onSubmit={(event) => { event.preventDefault(); navigateTo('/briefs') }}><Icon name="search" size={16}/><input aria-label="Search briefs" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search briefs..." /><kbd>↵</kbd></form>
            <button className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16}/></button>
            <div className="topbar-menu-wrap">
              <button className={`icon-btn notification-trigger ${notifications.length && readNotificationFingerprint !== notificationFingerprint ? 'has-notification' : ''}`} aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen((open) => !open); setProfileOpen(false) }}><Icon name="bell" size={18}/>{notifications.length > 0 && readNotificationFingerprint !== notificationFingerprint && <span className="notification-dot"/>}</button>
              {notificationsOpen && <><button className="dropdown-dismiss" aria-label="Close notifications" onClick={() => setNotificationsOpen(false)}/><section className="topbar-popover notification-popover"><div className="popover-heading"><span><strong>Recent activity</strong><small>Updates from this demo workspace</small></span><button className="text-button" onClick={() => setReadNotificationFingerprint(notificationFingerprint)}>Mark read</button></div>{notifications.length ? notifications.map((item) => <button className="notification-item" key={`${item.path}-${item.id}`} onClick={() => { setNotificationsOpen(false); navigateTo(item.path) }}><span className="notification-icon"><Icon name={item.path === '/briefs' ? 'file' : 'folder'} size={15}/></span><span><strong>{item.title}</strong><small>{item.detail}</small></span></button>) : <div className="popover-empty">New brief and project updates will appear here.</div>}</section></>}
            </div>
            <div className="topbar-menu-wrap">
              <button className="top-avatar profile-trigger" aria-label="Open profile menu" aria-expanded={profileOpen} onClick={() => { setProfileOpen((open) => !open); setNotificationsOpen(false) }}>FF<Icon name="chevronDown" size={13}/></button>
              {profileOpen && <><button className="dropdown-dismiss" aria-label="Close profile menu" onClick={() => setProfileOpen(false)}/><section className="topbar-popover profile-popover"><div className="profile-popover-head"><span className="top-avatar">FF</span><span><strong>Freelance creator</strong><small>Demo workspace</small></span></div><button className="profile-menu-item" onClick={() => { setProfileOpen(false); navigateTo('/settings#profile') }}><Icon name="user" size={16}/> My Profile</button><button className="profile-menu-item" onClick={() => { setProfileOpen(false); navigateTo('/settings#account') }}><Icon name="settings" size={16}/> Account Settings</button><button className="profile-menu-item" onClick={() => { setProfileOpen(false); navigateTo('/settings#preferences') }}><Icon name="sun" size={16}/> Preferences</button><button className="profile-menu-item" onClick={() => { setProfileOpen(false); setToast('Help: create a brief, review its questions, then confirm it to open a project workspace.') }}><Icon name="help" size={16}/> Help &amp; Support</button><div className="popover-divider"/><button className="profile-menu-item logout-menu-item" onClick={() => { setProfileOpen(false); setLogoutDialog(true) }}><Icon name="logout" size={16}/> Logout</button></section></>}
            </div>
          </div>
        </header>
        <div className="page-content page-transition">
          <Routes>
                <Route path="/dashboard" element={<DashboardPage stats={stats} briefs={store.briefs} projects={store.projects} navigateTo={(path,projectId) => { if (projectId) { setActiveProjectId(projectId); setWorkspaceTab('Overview') } navigateTo(path) }} startNewBrief={startNewBrief}/>}/>
            <Route path="/create" element={!activeBrief ? <CreatePage title={title} setTitle={setTitle} category={category} setCategory={setCategory} deadline={deadline} setDeadline={setDeadline} request={request} setRequest={setRequest} analyze={analyze} analyzing={analyzing} analysisProgress={analysisProgress} setRequestExample={() => setRequest(example)}/> : <BriefPage brief={activeBrief} editing={editing} setEditing={setEditing} updateBrief={updateBrief} listEditor={listEditor} copyBrief={copyBrief} confirmBrief={confirmBrief} regenerateBrief={regenerateBrief} createProject={createProject} clientName={clientName} setClientName={setClientName} clientEmail={clientEmail} setClientEmail={setClientEmail} toast={setToast} goToBriefs={() => navigateTo('/briefs')}/>}/>
            <Route path="/briefs" element={<BriefsPage briefs={visibleBriefs} search={search} setSearch={setSearch} openBrief={(id) => { setActiveBriefId(id); navigateTo('/create') }} startNewBrief={startNewBrief}/>}/>
            <Route path="/projects" element={<ProjectsPage projects={visibleProjects} search={search} setSearch={setSearch} navigateTo={(path,projectId) => { if (projectId) { setActiveProjectId(projectId); setWorkspaceTab('Overview') } navigateTo(path) }} startNewBrief={startNewBrief}/>}/>
            <Route path="/projects/workspace" element={currentProject ? <Workspace project={currentProject} currentDate={new Date(now)} tab={workspaceTab} setTab={setWorkspaceTab} updateProject={updateProject} addTask={addTask} taskDraft={taskDraft} setTaskDraft={setTaskDraft} editTaskId={editTaskId} setEditTaskId={setEditTaskId} editTaskTitle={editTaskTitle} setEditTaskTitle={setEditTaskTitle} updateTask={updateTask} elapsed={shownElapsed} timerActive={timerActive} setToast={setToast} openInvoice={() => setInvoiceOpen(true)} navigateTo={navigateTo}/> : <EmptyState title="No project workspace yet" body="Confirm a brief to turn it into a project workspace." action="Create a brief" onAction={startNewBrief}/>}/>
            <Route path="/settings" element={<SettingsPage saved={settingsSaved} onSave={() => { setSettingsSaved(true); setToast('Your preferences are saved in this browser.') }} onName={setClientName} name={clientName} email={clientEmail} onEmail={setClientEmail} theme={theme} toggleTheme={toggleTheme}/>}/>
            <Route path="*" element={<EmptyState title="Page not found" body="The page you’re looking for isn’t here." action="Go to dashboard" onAction={() => navigateTo('/dashboard')}/>}/>
          </Routes>
        </div>
      </main>
      {toast && <div role="status" className="toast"><span className="toast-check"><Icon name="check" size={15}/></span>{toast}<button className="toast-close" aria-label="Dismiss notification" onClick={() => setToast('')}><Icon name="close" size={15}/></button></div>}
      {invoiceOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setInvoiceOpen(false) }}><form className="modal-card" onSubmit={addInvoice}><div className="modal-head"><div><span className="eyebrow">PROJECT FINANCES</span><h2>New invoice</h2></div><button type="button" className="icon-btn" aria-label="Close dialog" onClick={() => setInvoiceOpen(false)}><Icon name="close"/></button></div><label>Invoice name<input required value={invoiceName} onChange={(event) => setInvoiceName(event.target.value)} placeholder="e.g. Initial design deposit"/></label><label>Amount (USD)<input required type="number" min="0.01" step="0.01" value={invoiceAmount} onChange={(event) => setInvoiceAmount(event.target.value)} placeholder="0.00"/></label><label>Due date<input type="date" value={invoiceDue} onChange={(event) => setInvoiceDue(event.target.value)}/></label><div className="modal-actions"><button type="button" className="btn btn-quiet" onClick={() => setInvoiceOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary">Add invoice <Icon name="arrow" size={16}/></button></div></form></div>}
      {logoutDialog && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setLogoutDialog(false) }}><section className="modal-card logout-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-title"><div className="modal-head"><div><span className="eyebrow">AUTHENTICATION</span><h2 id="logout-title">Logout unavailable</h2></div><button type="button" className="icon-btn" aria-label="Close dialog" onClick={() => setLogoutDialog(false)}><Icon name="close"/></button></div><p>This frontend has no connected authentication session or logout function. Nothing has been signed out, and your local demo data is unchanged.</p><div className="settings-note"><Icon name="help" size={16}/><span>Connect the project’s existing authentication provider to enable secure sign-out.</span></div><div className="modal-actions"><button type="button" className="btn btn-primary" onClick={() => setLogoutDialog(false)}>Got it</button></div></section></div>}
    </div>
  )
}

function Landing({ navigateTo, theme, toggleTheme }: { navigateTo: (path: string) => void; theme: 'dark' | 'light'; toggleTheme: () => void }) {
  return <div className="landing-page" id="top"><header className="landing-nav"><Link to="/" className="brand-lockup"><span className="brand-mark"><Icon name="spark" size={21}/></span><span>brief<span className="brand-strong">ready</span><small>by FreelanceFlow</small></span></Link><nav><a href="#top">Home</a><a href="#how-it-works">How it works</a><a href="#features">Features</a><a href="#about">About</a><a href="#contact">Contact</a></nav><div className="landing-actions"><ThemeToggle theme={theme} toggleTheme={toggleTheme}/><button className="btn btn-quiet" onClick={() => navigateTo('/auth?mode=login')}>Log in</button><button className="btn btn-dark" onClick={() => navigateTo('/auth?mode=signup')}>Get started <Icon name="arrow" size={16}/></button></div></header>
    <section className="landing-hero reveal-on-scroll"><div className="hero-copy"><span className="eyebrow"><span className="eyebrow-spark"><Icon name="spark" size={14}/></span> YOUR NEXT PROJECT STARTS HERE</span><h1>Turn Ideas Into <span>Powerful Project Briefs.</span></h1><p>Let AI transform your requirements into structured, actionable, and professional project briefs.</p><div className="hero-buttons"><button className="btn btn-primary btn-large" onClick={() => navigateTo('/auth?mode=signup')}>Create your brief <Icon name="arrow" size={17}/></button><a className="btn btn-white btn-large" href="#how-it-works"><Icon name="play" size={15}/> See how it works</a></div><div className="hero-proof"><span className="proof-avatars"><i>J</i><i>A</i><i>M</i></span><span>Built for people who make things happen.</span></div></div>
      <div className="hero-art"><div className="art-glow"/><div className="preview-window"><div className="preview-top"><span className="preview-dots"><i/><i/><i/></span><span>New project brief</span><span className="preview-live"><Icon name="spark" size={13}/> AI assisted</span></div><div className="preview-body"><div className="preview-project"><span className="preview-icon"><Icon name="folder" size={18}/></span><div><strong>Willow &amp; Crumb</strong><small>Website project · Draft brief</small></div><span className="status-pill status-draft">In review</span></div><div className="preview-divider"/><span className="preview-label">PROJECT REQUIREMENTS</span><div className="preview-requirement"><span className="mini-check"><Icon name="check" size={12}/></span> Online ordering experience</div><div className="preview-requirement"><span className="mini-check"><Icon name="check" size={12}/></span> Product showcase &amp; menu</div><div className="preview-requirement preview-question"><span className="mini-question">?</span> Confirm payment provider</div><div className="preview-footer"><span><span className="green-dot"/> Brief clarity</span><strong>Looking good <span>↗</span></strong></div><div className="preview-progress"><i/></div></div></div><div className="floating-note"><span className="float-icon"><Icon name="check" size={16}/></span><span><strong>Everything in its place</strong><small>Requirements, questions, next steps.</small></span></div><div className="floating-stamp"><Icon name="spark" size={17}/></div></div>
    </section>
    <section className="landing-trust reveal-on-scroll"><span>FROM FIRST MESSAGE TO FIRST MILESTONE</span><div><span><Icon name="spark" size={16}/> Built for independent creators</span><span><Icon name="check" size={16}/> Client-ready clarity</span><span><Icon name="bolt" size={16}/> Less time in the inbox</span></div></section>
    <section className="landing-how reveal-on-scroll" id="how-it-works"><div className="section-heading"><span className="eyebrow">A BETTER WAY TO BEGIN</span><h2>Clarity comes standard.</h2><p>Go from “I think I get it” to “we’re on the same page” in three simple steps.</p></div><div className="steps-grid">{[['01','Drop in the request','Paste your client’s notes, email or brain-dump. No formatting required.','file'],['02','Get the full picture','Review clear requirements, open questions and the decisions still to make.','spark'],['03','Start with confidence','Confirm your brief and turn the plan into a project workspace.','arrow']].map(([number,heading,body,icon],index)=><article className={`step-card reveal-on-scroll stagger-${index+1}`} key={number}><span className="step-number">{number}</span><span className="step-icon"><Icon name={icon} size={20}/></span><h3>{heading}</h3><p>{body}</p><div className="step-bottom"><span>0{number}</span><span className="step-line"/></div></article>)}</div></section>
    <section className="landing-features reveal-on-scroll" id="features"><div><span className="eyebrow">A LITTLE LESS GUESSWORK</span><h2>Good work starts with a good brief.</h2><p>Keep expectations aligned before the work begins. BriefReady helps you ask the right questions today, so you can focus on the creative work tomorrow.</p><button className="text-button feature-link" onClick={() => navigateTo('/auth?mode=signup')}>Try it with your next brief <Icon name="arrow" size={16}/></button></div><div className="feature-list">{[['spark','AI brief structuring','Turn a messy email or client chat into an organized first draft.'],['calendar','Scope & timeline clarity','Spot missing choices and align expectations before kickoff.'],['check','Client-ready sign-off','Confirm a shared brief and move into your project workspace.']].map(([icon,title,body],index)=><article className={`reveal-on-scroll stagger-${index+1}`} key={title}><span className="feature-icon"><Icon name={icon}/></span><div><h3>{title}</h3><p>{body}</p></div></article>)}</div></section>
    <section className="landing-cta reveal-on-scroll" id="about"><div className="cta-spark"><Icon name="spark" size={20}/></div><h2>Make “I understand” the start of every project.</h2><p>Start with a client request. Leave with a plan everyone can feel good about.</p><button className="btn btn-white btn-large" onClick={() => navigateTo('/auth?mode=signup')}>Create your first brief <Icon name="arrow" size={17}/></button></section>
    <footer className="landing-footer" id="contact"><Link to="/" className="brand-lockup"><span className="brand-mark"><Icon name="spark" size={19}/></span><span>brief<span className="brand-strong">ready</span><small>by FreelanceFlow</small></span></Link><span>Clear starts. Better projects.</span><nav><a href="#how-it-works">How it works</a><a href="#features">Features</a><a href="#about">About</a><a href="#contact" onClick={(event)=>{event.preventDefault();document.getElementById('contact-notice')?.scrollIntoView({block:'center'})}}>Contact</a><button onClick={() => navigateTo('/auth?mode=login')}>Open workspace <Icon name="arrow" size={14}/></button></nav><small id="contact-notice">© 2025 BriefReady · A FreelanceFlow project · Contact support is not configured in this demo.</small></footer></div>
}

function ThemeToggle({theme,toggleTheme}:{theme:'dark'|'light';toggleTheme:()=>void}) {
  return <button className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme==='dark'?'light':'dark'} mode`} title={`Switch to ${theme==='dark'?'light':'dark'} mode`}><Icon name={theme==='dark'?'sun':'moon'} size={16}/></button>
}

function Waveform() {
  return <svg className="analysis-waveform" viewBox="0 0 120 30" aria-hidden="true"><path d="M1 17c10 0 10-10 20-10s10 17 20 17 10-21 20-21 10 18 20 18 10-12 20-12 10 7 19 7"/><circle className="wave-particle" cx="60" cy="3" r="2"/><circle className="wave-particle particle-delay" cx="101" cy="9" r="1.5"/></svg>
}

function AuthPage({mode,theme,toggleTheme,navigateTo}:{mode:'login'|'signup';theme:'dark'|'light';toggleTheme:()=>void;navigateTo:(path:string)=>void}) {
  const [name,setName] = useState('')
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [message,setMessage] = useState('')
  const [showPassword,setShowPassword] = useState(false)
  const [rememberMe,setRememberMe] = useState(false)
  const signup=mode==='signup'
  const authUnavailable='Authentication is not connected. Your credentials were not sent or stored. Connect the existing auth provider to enable this action.'
  const submit=(event:FormEvent)=>{
    event.preventDefault()
    setMessage(authUnavailable)
  }
  return <main className="auth-page">
    <header className="auth-nav"><Link to="/" className="brand-lockup"><span className="brand-mark"><Icon name="spark" size={20}/></span><span>brief<span className="brand-strong">ready</span><small>by FreelanceFlow</small></span></Link><ThemeToggle theme={theme} toggleTheme={toggleTheme}/></header>
    <div className="auth-layout">
      <section className="auth-card">
        <div className="auth-card-top"><div className="auth-heading"><span className="eyebrow">{signup?'YOUR NEXT PROJECT STARTS HERE':'WELCOME BACK'}</span><h1>{signup?'Create your account':'Sign in to BriefReady'}</h1><p>{signup?'A little more clarity. A lot more confidence.':'Pick up where your next great project begins.'}</p></div><button className="auth-mode-link" onClick={()=>navigateTo(signup?'/auth?mode=login':'/auth?mode=signup')}>{signup?'Sign in':'Create account'} <Icon name="arrow" size={14}/></button></div>
        <div className="auth-provider-note" role="status"><Icon name="help" size={16}/><span>Authentication provider is not configured. Sign-in, account creation and Google OAuth are unavailable.</span></div>
        <button className="google-button" onClick={()=>setMessage('Google OAuth is not configured. No sign-in attempt was made.')}><span className="google-g">G</span> Continue with Google</button>
        <div className="auth-divider"><span/>or continue with email<span/></div>
        <form className="auth-form" onSubmit={submit}>
          {signup&&<label className="field-label">Your name<input autoComplete="name" value={name} onChange={(event)=>setName(event.target.value)} placeholder="Your name" required/></label>}
          <label className="field-label">Email address<input type="email" autoComplete="email" value={email} onChange={(event)=>setEmail(event.target.value)} placeholder="you@example.com" required/></label>
          <label className="field-label"><span className="password-label">Password{!signup&&<button type="button" onClick={()=>setMessage('Password recovery is unavailable until an authentication provider is connected.')}>Forgot password?</button>}</span><span className="password-input-wrap"><input aria-label="Password" type={showPassword?'text':'password'} autoComplete={signup?'new-password':'current-password'} value={password} onChange={(event)=>setPassword(event.target.value)} placeholder="At least 8 characters" minLength={8} required/><button className="password-visibility" type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword((visible)=>!visible)}><Icon name={showPassword?'eyeOff':'eye'} size={17}/></button></span></label>
          {!signup&&<label className="remember-me"><input type="checkbox" checked={rememberMe} onChange={(event)=>setRememberMe(event.target.checked)}/> Remember me</label>}
          {message&&<p role="alert" className="auth-message"><Icon name="help" size={15}/>{message}</p>}
          <button type="submit" className="btn btn-primary auth-submit">{signup?'Create account':'Sign in'} <Icon name="arrow" size={16}/></button>
        </form>
        <div className="auth-demo-preview"><span>Want to explore the interface?</span><button className="text-button" onClick={()=>navigateTo('/dashboard')}>Open the demo workspace <Icon name="arrow" size={14}/></button><small>Preview only — no account or session is created.</small></div>
      </section>
      <aside className="auth-visual"><span className="auth-orbit auth-orbit-one"/><span className="auth-orbit auth-orbit-two"/><div className="auth-visual-mark"><Icon name="spark" size={25}/></div><span className="eyebrow">GOOD WORK STARTS WITH CLARITY</span><h2>From “what did they mean?” to <span>we’ve got a plan.</span></h2><p>Capture the request. Find what’s missing. Get your next project moving.</p><div className="auth-preview"><span className="auth-preview-check"><Icon name="check" size={14}/></span><span><strong>Brief clarity</strong><small>Requirements, questions, next steps.</small></span><span className="auth-preview-value">82%</span></div><div className="auth-preview-line"><i/></div></aside>
    </div>
    <footer className="auth-footer"><span>© 2025 BriefReady · A FreelanceFlow project</span><button onClick={()=>navigateTo('/')}>Back to home <Icon name="arrow" size={13}/></button></footer>
  </main>
}

function DashboardPage({ stats, briefs, projects, navigateTo, startNewBrief }: { stats: { label:string;value:number;icon:string;color:string }[]; briefs:Brief[]; projects:Project[]; navigateTo:(path:string,projectId?:string)=>void; startNewBrief:()=>void }) {
  const taskStats = [
    { label: 'To do', value: projects.reduce((total, project) => total + project.tasks.filter((task) => task.status === 'To Do').length, 0), color: 'chart-purple' },
    { label: 'In progress', value: projects.reduce((total, project) => total + project.tasks.filter((task) => task.status === 'In Progress').length, 0), color: 'chart-cyan' },
    { label: 'Completed', value: projects.reduce((total, project) => total + project.tasks.filter((task) => task.status === 'Completed').length, 0), color: 'chart-green' },
  ]
  const taskMax = Math.max(1, ...taskStats.map((item) => item.value))
  const briefStats = [
    { label: 'Draft', value: briefs.filter((brief) => brief.status === 'Draft').length, color: 'chart-purple' },
    { label: 'Confirmed', value: briefs.filter((brief) => brief.status === 'Confirmed').length, color: 'chart-green' },
  ]
  const briefMax = Math.max(1, ...briefStats.map((item) => item.value))
  return <>
    <div className="page-heading heading-row"><div><span className="eyebrow">YOUR CREATIVE WORKSPACE</span><h1>Good morning, creator <span className="wave">✦</span></h1><p>Your next great project starts with a little clarity.</p></div><button className="btn btn-primary" onClick={startNewBrief}><Icon name="plus" size={17}/> Create new brief</button></div>
    <div className="stat-grid">{stats.map((stat,index) => <article className={`stat-card reveal-on-scroll stagger-${index+1}`} key={stat.label}><span className={`stat-icon ${stat.color}`}><Icon name={stat.icon}/></span><div><span>{stat.label}</span><strong><AnimatedNumber value={stat.value}/></strong></div><span className="stat-foot">In your workspace</span></article>)}</div>
    <div className="dashboard-grid"><section className="panel recent-panel reveal-on-scroll"><div className="panel-heading"><div><h2>Recent projects</h2><p>Your work, right where you left it.</p></div><button className="text-button" onClick={() => navigateTo('/projects')}>All projects <Icon name="arrow" size={15}/></button></div>{projects.length ? projects.slice(0,4).map((project) => <button className="project-row" key={project.id} onClick={() => navigateTo('/projects/workspace',project.id)}><span className="project-monogram">{project.name.slice(0,1).toUpperCase()}</span><span className="project-row-copy"><strong>{project.name}</strong><small>{project.client} · {project.tasks.filter((task)=>task.status==='Completed').length} of {project.tasks.length} tasks done</small></span><span className="status-pill status-draft">In progress</span><Icon name="chevron" size={17}/></button>) : <div className="empty-inline"><span className="empty-icon"><Icon name="folder" size={21}/></span><strong>Your next project goes here</strong><p>Turn a confirmed brief into a workspace.</p><button className="text-button" onClick={startNewBrief}>Create your first brief <Icon name="arrow" size={15}/></button></div>}</section>
      <section className="panel activity-panel reveal-on-scroll"><div className="panel-heading"><div><h2>Recent activity</h2><p>A little progress goes a long way.</p></div></div>{briefs.length || projects.length ? <div className="activity-list">{briefs.slice(0,3).map((brief) => <div className="activity-item" key={brief.id}><span className="activity-dot activity-lavender"><Icon name={brief.status==='Confirmed'?'check':'file'} size={14}/></span><div><strong>{brief.status==='Confirmed'?'Brief confirmed':'Brief created'}</strong><p>{brief.title}</p><small>{new Date(brief.createdAt).toLocaleDateString()}</small></div></div>)}{projects.slice(0,2).map((project)=> <div className="activity-item" key={project.id}><span className="activity-dot activity-green"><Icon name="folder" size={14}/></span><div><strong>Project workspace created</strong><p>{project.name}</p><small>Ready to get started</small></div></div>)}</div> : <div className="activity-empty"><span className="empty-icon"><Icon name="clock" size={20}/></span><strong>Your story starts here</strong><p>Create a brief to see your recent activity.</p></div>}</section></div>
    <section className="dashboard-insights">
      <article className="panel insight-panel reveal-on-scroll"><div className="panel-heading"><div><h2>Brief status</h2><p>Live totals from your saved briefs.</p></div><span className="insight-icon"><Icon name="file" size={17}/></span></div>{briefStats.map((item)=> <div className="chart-row" key={item.label}><span>{item.label}</span><div className="chart-track"><i className={item.color} style={{width:`${item.value/briefMax*100}%`}}/></div><strong>{item.value}</strong></div>)}</article>
      <article className="panel insight-panel reveal-on-scroll"><div className="panel-heading"><div><h2>Project tasks</h2><p>Progress across your workspaces.</p></div><span className="insight-icon"><Icon name="check" size={17}/></span></div>{taskStats.map((item)=> <div className="chart-row" key={item.label}><span>{item.label}</span><div className="chart-track"><i className={item.color} style={{width:`${item.value/taskMax*100}%`}}/></div><strong>{item.value}</strong></div>)}</article>
    </section>
    <section className="quick-actions reveal-on-scroll"><div><span className="quick-spark"><Icon name="spark" size={17}/></span><div><strong>A clearer brief, a smoother project.</strong><p>Take the guesswork out of your next client conversation.</p></div></div><button className="btn btn-white" onClick={startNewBrief}>Start with a client request <Icon name="arrow" size={15}/></button></section>
  </>
}

function AnimatedNumber({value}:{value:number}) {
  const [displayValue,setDisplayValue]=useState(0)
  useEffect(()=>{
    let frame=0
    const started=performance.now()
    const animate=(now:number)=>{
      const progress=Math.min(1,(now-started)/600)
      setDisplayValue(Math.round(value*(1-Math.pow(1-progress,3))))
      if(progress<1) frame=requestAnimationFrame(animate)
    }
    frame=requestAnimationFrame(animate)
    return ()=>cancelAnimationFrame(frame)
  },[value])
  return <>{displayValue.toLocaleString()}</>
}
function CreatePage(props: {title:string;setTitle:(value:string)=>void;category:string;setCategory:(value:string)=>void;deadline:string;setDeadline:(value:string)=>void;request:string;setRequest:(value:string)=>void;analyze:(event:FormEvent)=>void;analyzing:boolean;analysisProgress:number;setRequestExample:()=>void}) {
  const stages=['Parsing natural language','Extracting requirements','Structuring deliverables']
  const activeStage=Math.min(2,Math.floor(props.analysisProgress/34))
  return <><div className="page-heading"><span className="eyebrow">A CLEARER START TO EVERY PROJECT</span><h1>Let’s get the details down.</h1><p>Paste what your client sent. We’ll help you turn the fuzzy bits into a plan.</p></div><div className="create-layout"><form className="panel request-panel" onSubmit={props.analyze}><div className="form-section-head"><span className="form-step">01</span><div><h2>Start with the request</h2><p>No need to tidy it up first. Paste it just as you received it.</p></div></div><label className="field-label">Project title <span>OPTIONAL</span><input value={props.title} onChange={(event)=>props.setTitle(event.target.value)} placeholder="e.g. Willow & Crumb website"/></label><div className="form-fields"><label className="field-label">Category<select value={props.category} onChange={(event)=>props.setCategory(event.target.value)}>{['Website','Branding','Design','Development','Marketing','Writing','Other'].map((item)=><option key={item}>{item}</option>)}</select></label><label className="field-label">Target deadline <span>OPTIONAL</span><input type="date" value={props.deadline} onChange={(event)=>props.setDeadline(event.target.value)}/></label></div><label className="field-label request-label">Client’s original request <span className="required-label">REQUIRED</span></label><div className="request-box"><textarea value={props.request} onChange={(event)=>props.setRequest(event.target.value)} placeholder="Paste an email, message or those quick notes you took after a call..." aria-label="Client's original request" required minLength={20}/><div className="request-bottom"><span>{props.request.length} characters <span>·</span> Keep the client’s original wording</span><button type="button" className="text-button" onClick={props.setRequestExample}><Icon name="spark" size={15}/> Try a sample request</button></div></div><div className="privacy-note"><span><Icon name="help" size={16}/></span><p><strong>A quick note</strong> This frontend demo organizes your request in your browser. It doesn’t send client details to an AI service.</p></div><button type="submit" disabled={props.analyzing} className="btn btn-primary analyze-button">{props.analyzing?<><span className="spinner"/>Analyzing client request…</>:<><Icon name="spark" size={17}/> Analyze brief <Icon name="arrow" size={16}/></>}</button>{props.analyzing&&<div className="analysis-progress-card" role="status"><div className="analysis-progress-title"><strong>Analyzing client request...</strong><Waveform/><span>{props.analysisProgress}%</span></div><div className="analysis-progress-track"><i style={{width:`${props.analysisProgress}%`}}/></div><div className="analysis-stages">{stages.map((stage,index)=><div className={`analysis-stage ${index<activeStage?'stage-done':index===activeStage?'stage-current':''}`} key={stage}><span>{index<activeStage?<Icon name="check" size={12}/>:index+1}</span>{stage}</div>)}</div></div>}</form>
    <aside className="create-aside"><div className="aside-tip"><span className="aside-tip-icon"><Icon name="spark" size={19}/></span><span className="eyebrow">A GOOD PLACE TO START</span><h3>A little context goes a long way.</h3><p>Include what you know, even if it feels unfinished. Deadlines, ideas, features and “I’m not sure yet” all help.</p><div className="aside-example"><span className="example-quote">“</span><span>Everything your client said — even the parts you’re still figuring out.</span></div></div><div className="aside-step"><span className="aside-step-icon"><Icon name="check" size={17}/></span><span><strong>Keep what matters</strong><small>Your client’s original words stay attached to the brief.</small></span></div><div className="aside-step"><span className="aside-step-icon amber"><Icon name="help" size={17}/></span><span><strong>Spot what’s missing</strong><small>Find the unanswered questions before kickoff.</small></span></div></aside></div></>
}

function BriefPage(props: {brief:Brief;editing:boolean;setEditing:(value:boolean)=>void;updateBrief:(id:string,changes:Partial<Brief>)=>void;listEditor:(label:string,values:string[],field:'confirmed'|'unclear'|'missing'|'deliverables'|'questions')=>ReactNode;copyBrief:()=>void;confirmBrief:()=>void;regenerateBrief:()=>void;createProject:()=>void;clientName:string;setClientName:(value:string)=>void;clientEmail:string;setClientEmail:(value:string)=>void;toast:(message:string)=>void;goToBriefs:()=>void}) {
  const {brief}=props
  return <><div className="page-heading heading-row brief-heading"><div><button className="back-link" onClick={props.goToBriefs}>MY BRIEFS <Icon name="chevron" size={12}/> DRAFT PREVIEW</button><h1>{brief.title}</h1><p>{brief.category} brief <span>·</span> Created {new Date(brief.createdAt).toLocaleDateString()} {brief.deadline&&<><span>·</span> Due {new Date(`${brief.deadline}T00:00:00`).toLocaleDateString()}</>}</p></div><span className={`status-pill ${brief.status==='Confirmed'?'status-confirmed':'status-draft'}`}><span/>{brief.status}</span></div>
    {brief.status==='Confirmed'&&<div className="success-banner"><span><Icon name="check" size={17}/></span><div><strong>Your brief is confirmed.</strong><p>Everything looks good. Create a project workspace when you’re ready.</p></div><button className="btn btn-primary" onClick={props.createProject}><Icon name="plus" size={16}/> Create project</button></div>}
    <div className="brief-summary panel"><span className="brief-summary-icon"><Icon name="spark" size={20}/></span><div><span className="eyebrow">YOUR PROJECT, AT A GLANCE</span><h2>{brief.title}</h2><p>{brief.original.length>170?`${brief.original.slice(0,170)}…`:brief.original}</p></div><div className="summary-meter"><strong>{Math.max(28,Math.round((brief.confirmed.length/(brief.confirmed.length+brief.missing.length))*100))}%</strong><span>clarity</span><div><i style={{width:`${Math.max(28,Math.round((brief.confirmed.length/(brief.confirmed.length+brief.missing.length))*100))}%`}}/></div></div></div>
    {props.editing?<div className="panel editor-panel"><div className="panel-heading"><div><h2>Make it yours</h2><p>Edit, add or remove anything before sharing this brief.</p></div><span className="edit-badge"><Icon name="edit" size={14}/> EDITING</span></div><label className="field-label">Project title<input value={brief.title} onChange={(event)=>props.updateBrief(brief.id,{title:event.target.value})}/></label>{props.listEditor('Confirmed requirements',brief.confirmed,'confirmed')}{props.listEditor('Unclear wording',brief.unclear,'unclear')}{props.listEditor('Missing decisions',brief.missing,'missing')}{props.listEditor('Deliverables',brief.deliverables,'deliverables')}{props.listEditor('Client questions',brief.questions,'questions')}<label className="field-label">Original client request<textarea className="original-edit" value={brief.original} onChange={(event)=>props.updateBrief(brief.id,{original:event.target.value})}/></label><button className="btn btn-primary" onClick={()=>{props.setEditing(false);props.toast('Your brief changes have been saved.')}}><Icon name="check" size={16}/> Save changes</button></div>
      : <><div className="brief-cards"><BriefCard icon="check" title="Confirmed requirements" caption={`${brief.confirmed.length} things the client has asked for`} tone="green">{brief.confirmed.length?<ul className="brief-list">{brief.confirmed.map((item,index)=><li key={index}><span className="list-check"><Icon name="check" size={12}/></span>{item}</li>)}</ul>:<p className="muted-copy">Nothing here yet — edit your brief to add requirements.</p>}</BriefCard>
        <BriefCard icon="help" title="Unclear wording" caption={`${brief.unclear.length} things worth clarifying`} tone="amber">{brief.unclear.length?<ul className="brief-list">{brief.unclear.map((item,index)=><li key={index}><span className="list-question">?</span>{item}</li>)}</ul>:<p className="muted-copy">No unclear wording flagged.</p>}</BriefCard>
        <BriefCard icon="bolt" title="Missing decisions" caption={`${brief.missing.length} details to decide together`} tone="rose">{brief.missing.length?<ul className="brief-list">{brief.missing.map((item,index)=><li key={index}><span className="list-missing">!</span>{item}</li>)}</ul>:<p className="muted-copy">No missing decisions flagged.</p>}</BriefCard>
        <BriefCard icon="file" title="Deliverables" caption="What the project is expected to include" tone="blue">{brief.deliverables.length?<ul className="brief-list">{brief.deliverables.map((item,index)=><li key={index}><span className="deliverable-dot"/>{item}</li>)}</ul>:<p className="muted-copy">Add deliverables with Edit brief.</p>}</BriefCard>
        <BriefCard icon="users" title="Questions for your client" caption="Start the next conversation on the right foot" tone="lavender">{brief.questions.length?<ul className="brief-list question-list">{brief.questions.map((item,index)=><li key={index}><span className="question-number">{String(index+1).padStart(2,'0')}</span>{item}</li>)}</ul>:<p className="muted-copy">Add client questions with Edit brief.</p>}</BriefCard>
        <BriefCard icon="file" title="Original request" caption="The client’s own words, kept in context" tone="slate"><blockquote className="original-quote">{brief.original}</blockquote></BriefCard></div>
        <div className="brief-toolbar"><div><span className="toolbar-ai"><Icon name="spark" size={14}/></span><span><strong>A thoughtful first draft.</strong> Give it a quick read before you share it.</span></div><div className="toolbar-actions"><button className="btn btn-white" onClick={()=>props.setEditing(true)}><Icon name="edit" size={16}/> Edit brief</button><button className="btn btn-white" onClick={props.regenerateBrief}><Icon name="spark" size={16}/> Regenerate</button><button className="btn btn-white" onClick={props.copyBrief}><Icon name="copy" size={16}/> Copy</button>{brief.status!=='Confirmed'&&<button className="btn btn-primary" onClick={props.confirmBrief}><Icon name="check" size={16}/> Confirm brief</button>}</div></div>
        {brief.status==='Draft'&&<details className="client-details"><summary>Set client details for the project workspace <Icon name="chevron" size={15}/></summary><div className="client-fields"><label className="field-label">Client name<input value={props.clientName} onChange={(event)=>props.setClientName(event.target.value)} placeholder="Your client"/></label><label className="field-label">Client email <span>OPTIONAL</span><input type="email" value={props.clientEmail} onChange={(event)=>props.setClientEmail(event.target.value)} placeholder="client@example.com"/></label></div></details>}</>}
  </>
}
function BriefCard({icon,title,caption,tone,children}:{icon:string;title:string;caption:string;tone:string;children:ReactNode}){return <article className="brief-card"><div className="brief-card-head"><span className={`brief-card-icon ${tone}`}><Icon name={icon} size={17}/></span><div><h3>{title}</h3><p>{caption}</p></div></div><div className="brief-card-content">{children}</div></article>}

function BriefsPage({briefs,search,setSearch,openBrief,startNewBrief}:{briefs:Brief[];search:string;setSearch:(value:string)=>void;openBrief:(id:string)=>void;startNewBrief:()=>void}) {
  return <><div className="page-heading heading-row"><div><span className="eyebrow">EVERY GOOD PROJECT STARTS SOMEWHERE</span><h1>My briefs</h1><p>Your client requests, turned into a clearer next step.</p></div><button className="btn btn-primary" onClick={startNewBrief}><Icon name="plus" size={17}/> New brief</button></div><div className="list-toolbar panel"><label className="search-field"><Icon name="search" size={17}/><input aria-label="Search briefs" value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Find a brief..."/></label><span>{briefs.length} {briefs.length===1?'brief':'briefs'}</span></div>{briefs.length?<div className="brief-list-grid">{briefs.map((brief)=><button className="brief-list-card" key={brief.id} onClick={()=>openBrief(brief.id)}><div className="brief-list-card-head"><span className="list-card-icon"><Icon name="file" size={18}/></span><span className={`status-pill ${brief.status==='Confirmed'?'status-confirmed':'status-draft'}`}>{brief.status}</span></div><h3>{brief.title}</h3><p>{brief.original.slice(0,130)}{brief.original.length>130?'…':''}</p><div className="brief-list-card-foot"><span>{brief.category} <span>·</span> {new Date(brief.createdAt).toLocaleDateString()}</span><Icon name="arrow" size={16}/></div></button>)}</div>:<EmptyState title={search?'No matching briefs':'Your first brief is just around the corner'} body={search?'Try a different search, or clear the search box.':'Bring a client request and we’ll help turn it into a clear, shareable plan.'} action={search?'Clear search':'Create a brief'} onAction={search?()=>setSearch(''):startNewBrief}/>}</>
}
function ProjectsPage({projects,search,setSearch,navigateTo,startNewBrief}:{projects:Project[];search:string;setSearch:(value:string)=>void;navigateTo:(path:string,projectId?:string)=>void;startNewBrief:()=>void}) {
  return <><div className="page-heading heading-row"><div><span className="eyebrow">FROM PLAN TO PROGRESS</span><h1>Your projects</h1><p>Confirmed briefs, ready to become real work.</p></div><button className="btn btn-primary" onClick={startNewBrief}><Icon name="plus" size={17}/> New brief</button></div><div className="list-toolbar panel"><label className="search-field"><Icon name="search" size={17}/><input aria-label="Search projects" value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Find a project or client..."/></label><span>{projects.length} {projects.length===1?'project':'projects'}</span></div>{projects.length?<div className="project-cards">{projects.map((project)=>{const done=project.tasks.filter((task)=>task.status==='Completed').length;const percent=project.tasks.length?Math.round(done/project.tasks.length*100):0;return <button className="project-card panel" key={project.id} onClick={()=>navigateTo('/projects/workspace',project.id)}><div className="project-card-top"><span className="project-monogram">{project.name.slice(0,1).toUpperCase()}</span><span className="status-pill status-confirmed">Active</span></div><h3>{project.name}</h3><p>{project.description.slice(0,100)}{project.description.length>100?'…':''}</p><div className="project-meta"><span><Icon name="users" size={14}/>{project.client}</span>{project.deadline&&<span><Icon name="calendar" size={14}/>{new Date(`${project.deadline}T00:00:00`).toLocaleDateString()}</span>}</div><div className="project-progress-copy"><span>Project progress</span><strong>{percent}%</strong></div><div className="progress-track"><i style={{width:`${percent}%`}}/></div><div className="project-card-bottom">{done} of {project.tasks.length} tasks complete <Icon name="arrow" size={16}/></div></button>})}</div>:<EmptyState title={search?'No matching projects':'Your next project is one brief away'} body={search?'Try another search.':'Create a brief, confirm the plan, and create your first project workspace.'} action={search?'Clear search':'Create a brief'} onAction={search?()=>setSearch(''):startNewBrief}/>}</>
}
function Workspace({project,currentDate,tab,setTab,updateProject,addTask,taskDraft,setTaskDraft,editTaskId,setEditTaskId,editTaskTitle,setEditTaskTitle,updateTask,elapsed,timerActive,setToast,openInvoice,navigateTo}:{project:Project;currentDate:Date;tab:string;setTab:(value:string)=>void;updateProject:(changes:Partial<Project>)=>void;addTask:(event:FormEvent)=>void;taskDraft:string;setTaskDraft:(value:string)=>void;editTaskId:string;setEditTaskId:(value:string)=>void;editTaskTitle:string;setEditTaskTitle:(value:string)=>void;updateTask:(id:string,changes:Partial<Task>)=>void;elapsed:string;timerActive:boolean;setToast:(value:string)=>void;openInvoice:()=>void;navigateTo:(path:string)=>void}) {
  const tabs=['Overview','Tasks','Timeline','Client','Files','Time tracking','Invoices']
  const completed=project.tasks.filter((task)=>task.status==='Completed').length
  const progress=project.tasks.length?Math.round(completed/project.tasks.length*100):0
  const selectFiles=(event:ChangeEvent<HTMLInputElement>)=>{const files=Array.from(event.target.files??[]);if(files.length){updateProject({files:[...project.files,...files.map((file)=>file.name)]});setToast(`${files.length} file${files.length===1?'':'s'} added to the workspace.`)}event.target.value=''}
  const timerAction=()=>{if(timerActive){const extra=Math.floor((Date.now()-Number(project.timerStartedAt))/1000);updateProject({seconds:project.seconds+extra,timerStartedAt:undefined});setToast('Time saved to this project.')}else{updateProject({timerStartedAt:String(Date.now())});setToast('Timer started. Keep creating.')}}
  return <><div className="page-heading workspace-heading"><button className="back-link" onClick={()=>navigateTo('/projects')}>PROJECTS <Icon name="chevron" size={12}/> WORKSPACE</button><div className="heading-row"><div><h1>{project.name}</h1><p>{project.client} <span>·</span> Project workspace</p></div><span className="status-pill status-confirmed"><span/> Active project</span></div></div><div className="workspace-tabs" role="tablist">{tabs.map((item)=> <button key={item} role="tab" aria-selected={tab===item} className={tab===item?'workspace-tab active':'workspace-tab'} onClick={()=>setTab(item)}>{item}</button>)}</div>
    {tab==='Overview'&&<><div className="workspace-overview-grid"><section className="panel overview-main"><span className="eyebrow">PROJECT OVERVIEW</span><h2>A good plan, ready to go.</h2><p>{project.description}</p><div className="overview-meta"><span><Icon name="calendar" size={16}/><span><small>DEADLINE</small><strong>{project.deadline?new Date(`${project.deadline}T00:00:00`).toLocaleDateString():'Not set'}</strong></span></span><span><Icon name="users" size={16}/><span><small>CLIENT</small><strong>{project.client}</strong></span></span><span><Icon name="bolt" size={16}/><span><small>PROJECT STATUS</small><strong>In progress</strong></span></span></div></section><section className="panel progress-card"><div className="panel-heading"><div><h3>Project progress</h3><p>A little bit at a time.</p></div><span className="progress-number">{progress}%</span></div><div className="large-progress"><i style={{width:`${progress}%`}}/></div><p>{completed} of {project.tasks.length} tasks complete</p><button className="text-button" onClick={()=>setTab('Tasks')}>See your tasks <Icon name="arrow" size={15}/></button></section></div>
      <div className="workspace-overview-grid lower-overview"><section className="panel"><div className="panel-heading"><div><h3>Next up</h3><p>Your upcoming project tasks.</p></div><button className="text-button" onClick={()=>setTab('Tasks')}>All tasks <Icon name="arrow" size={15}/></button></div>{project.tasks.filter((task)=>task.status!=='Completed').slice(0,3).map((task)=> <div className="next-task" key={task.id}><span className="task-unchecked"/><span>{task.title}</span><span className="status-pill status-task">{task.status}</span></div>)}{project.tasks.every((task)=>task.status==='Completed')&&<p className="muted-copy">All tasks complete. Nice work!</p>}</section><section className="panel"><div className="panel-heading"><div><h3>Quick actions</h3><p>Keep the momentum going.</p></div></div><div className="quick-action-list"><button onClick={()=>setTab('Tasks')}><span className="quick-action-icon"><Icon name="check" size={16}/></span>Add or update tasks<Icon name="chevron" size={15}/></button><button onClick={()=>setTab('Time tracking')}><span className="quick-action-icon"><Icon name="clock" size={16}/></span>Track your time<Icon name="chevron" size={15}/></button><button onClick={()=>setTab('Files')}><span className="quick-action-icon"><Icon name="upload" size={16}/></span>Manage project files<Icon name="chevron" size={15}/></button></div></section></div></>}
    {tab==='Tasks'&&<section className="panel workspace-panel"><div className="panel-heading"><div><h2>Project tasks</h2><p>{completed} of {project.tasks.length} done. You’re making progress.</p></div><span className="status-pill status-confirmed">{progress}% complete</span></div><form className="add-task-form" onSubmit={addTask}><input aria-label="New task" placeholder="Add a task to this project..." value={taskDraft} onChange={(event)=>setTaskDraft(event.target.value)}/><button type="submit" className="btn btn-primary" disabled={!taskDraft.trim()}><Icon name="plus" size={16}/> Add task</button></form>{project.tasks.length?<div className="task-table">{project.tasks.map((task)=> <div className={`task-row ${task.status==='Completed'?'task-done':''}`} key={task.id}>{editTaskId===task.id?<input aria-label="Edit task title" autoFocus value={editTaskTitle} onChange={(event)=>setEditTaskTitle(event.target.value)} onKeyDown={(event)=>{if(event.key==='Enter'){updateTask(task.id,{title:editTaskTitle.trim()||task.title});setEditTaskId('')}}}/>:<><button className={`task-check ${task.status==='Completed'?'task-checked':''}`} aria-label={task.status==='Completed'?'Mark task incomplete':'Mark task complete'} onClick={()=>updateTask(task.id,{status:task.status==='Completed'?'To Do':'Completed'})}>{task.status==='Completed'&&<Icon name="check" size={13}/>}</button><span className="task-title">{task.title}</span></>}<select aria-label={`Status for ${task.title}`} value={task.status} onChange={(event)=>updateTask(task.id,{status:event.target.value as Task['status']})}><option>To Do</option><option>In Progress</option><option>Completed</option></select><button className="icon-btn" title="Edit task" onClick={()=>{if(editTaskId===task.id){updateTask(task.id,{title:editTaskTitle.trim()||task.title});setEditTaskId('')}else{setEditTaskId(task.id);setEditTaskTitle(task.title)}}}><Icon name={editTaskId===task.id?'check':'edit'} size={16}/></button><button className="icon-btn danger" title="Delete task" onClick={()=>updateProject({tasks:project.tasks.filter((item)=>item.id!==task.id)})}><Icon name="trash" size={16}/></button></div>)}</div>:<div className="empty-inline"><span className="empty-icon"><Icon name="check" size={20}/></span><strong>No tasks yet</strong><p>Add a task to get this project moving.</p></div>}</section>}
    {tab==='Timeline'&&<section className="panel workspace-panel"><div className="panel-heading"><div><h2>Project timeline</h2><p>A simple view of your milestones and progress.</p></div></div><div className="timeline"><div className="timeline-item"><span className="timeline-mark done"><Icon name="check" size={14}/></span><div><span className="timeline-date">{currentDate.toLocaleDateString()}</span><h3>Project kicked off</h3><p>Your brief was confirmed and the workspace is ready.</p></div></div>{project.tasks.map((task)=> <div className="timeline-item" key={task.id}><span className={`timeline-mark ${task.status==='Completed'?'done':''}`}>{task.status==='Completed'&&<Icon name="check" size={14}/>}</span><div><span className="timeline-date">{project.deadline?`Target · ${new Date(`${project.deadline}T00:00:00`).toLocaleDateString()}`:'Upcoming milestone'}</span><h3>{task.title}</h3><p>{task.status}</p></div></div>)}{project.deadline&&<div className="timeline-item"><span className="timeline-mark deadline-mark"><Icon name="calendar" size={14}/></span><div><span className="timeline-date">PROJECT DEADLINE</span><h3>Project delivery</h3><p>{new Date(`${project.deadline}T00:00:00`).toLocaleDateString()}</p></div></div>}</div></section>}
    {tab==='Client'&&<section className="panel workspace-panel"><div className="panel-heading"><div><h2>Client details</h2><p>Keep important project contacts close at hand.</p></div></div><div className="client-profile"><span className="client-avatar">{project.client.slice(0,1).toUpperCase()}</span><div><h3>{project.client}</h3><p>{project.email||'No email address added yet'}</p></div><button className="btn btn-white" onClick={()=>{const name=window.prompt('Client name',project.client);if(name?.trim()){updateProject({client:name.trim()});setToast('Client name updated.')}}}><Icon name="edit" size={15}/> Edit details</button></div><div className="client-project-info"><span className="eyebrow">PROJECT INFORMATION</span><p>{project.description}</p><span className="project-info-meta"><Icon name="folder" size={14}/>{project.name}</span></div></section>}
    {tab==='Files'&&<section className="panel workspace-panel"><div className="panel-heading"><div><h2>Project files</h2><p>Keep project assets together in one place.</p></div><label className="btn btn-white file-picker"><Icon name="upload" size={15}/> Upload files<input type="file" multiple onChange={selectFiles}/></label></div><label className="upload-drop"><input type="file" multiple onChange={selectFiles}/><span className="upload-icon"><Icon name="upload" size={21}/></span><strong>Drop in a file, or browse to upload</strong><small>Files are listed for this browser demo; they are not uploaded to a server.</small></label>{project.files.length?<div className="file-list">{project.files.map((file,index)=><div className="file-item" key={`${file}-${index}`}><span className="file-type"><Icon name="file" size={17}/></span><span><strong>{file}</strong><small>Added to this demo workspace</small></span><button className="icon-btn danger" title={`Remove ${file}`} onClick={()=>updateProject({files:project.files.filter((_,i)=>i!==index)})}><Icon name="trash" size={16}/></button></div>)}</div>:<div className="file-empty"><Icon name="folder" size={19}/><span>No files added yet.</span></div>}</section>}
    {tab==='Time tracking'&&<section className="panel timer-panel"><span className="timer-icon"><Icon name="clock" size={23}/></span><span className="eyebrow">TIME TRACKING</span><h2>Make time for the work.</h2><p>Keep a simple record of the hours you put into this project.</p><div className="timer-display" aria-live="polite">{elapsed}</div><span className={`timer-status ${timerActive?'timer-running':''}`}><i/>{timerActive?'Timer is running':'Ready when you are'}</span><button className={`btn ${timerActive?'btn-stop':'btn-primary'} timer-toggle`} onClick={timerAction}><Icon name={timerActive?'pause':'play'} size={16}/>{timerActive?'Stop and save':'Start timer'}</button><div className="timer-total"><span>Total tracked</span><strong>{elapsed}</strong></div></section>}
    {tab==='Invoices'&&<section className="panel workspace-panel"><div className="panel-heading"><div><h2>Invoices</h2><p>A simple overview of project billing.</p></div><button className="btn btn-primary" onClick={openInvoice}><Icon name="plus" size={16}/> Add invoice</button></div>{project.invoices.length?<div className="invoice-table"><div className="invoice-table-head"><span>INVOICE</span><span>AMOUNT</span><span>DUE DATE</span><span>STATUS</span><span/></div>{project.invoices.map((invoice,index)=><div className="invoice-row" key={`${invoice.name}-${index}`}><span><span className="file-type"><Icon name="file" size={16}/></span><strong>{invoice.name}</strong></span><strong>${invoice.amount.toLocaleString('en-US',{minimumFractionDigits:2})}</strong><span>{invoice.due?new Date(`${invoice.due}T00:00:00`).toLocaleDateString():'Not set'}</span><span className="status-pill status-draft">{invoice.status}</span><button className="icon-btn danger" title="Delete invoice" onClick={()=>updateProject({invoices:project.invoices.filter((_,i)=>i!==index)})}><Icon name="trash" size={16}/></button></div>)}</div>:<EmptyState title="No invoices yet" body="Add an invoice to keep a simple record of what’s due." action="Add your first invoice" onAction={openInvoice}/>}</section>}
  </>
}

function SettingsPage({saved,onSave,onName,name,email,onEmail,theme,toggleTheme}:{saved:boolean;onSave:()=>void;onName:(value:string)=>void;name:string;email:string;onEmail:(value:string)=>void;theme:'dark'|'light';toggleTheme:()=>void}) {
  const {hash}=useLocation()
  useEffect(()=>{
    if(!hash) return
    const frame=requestAnimationFrame(()=>document.getElementById(hash.slice(1))?.scrollIntoView({block:'start'}))
    return ()=>cancelAnimationFrame(frame)
  },[hash])
  return <>
    <div className="page-heading"><span className="eyebrow">MAKE THIS SPACE YOURS</span><h1>Settings</h1><p>Manage your local workspace details, account status and preferences.</p></div>
    <section className="panel settings-panel" id="profile"><div className="panel-heading"><div><h2>Workspace profile</h2><p>Client defaults used when creating a project in this browser demo.</p></div><span className="settings-badge"><Icon name="settings" size={15}/> PROFILE</span></div><div className="settings-profile"><span className="settings-avatar">FF</span><span><strong>FreelanceFlow workspace</strong><small>Local demo profile</small></span></div><label className="field-label">Client name<input value={name} onChange={(event)=>onName(event.target.value)} placeholder="Your client"/></label><label className="field-label">Client email<input type="email" value={email} onChange={(event)=>onEmail(event.target.value)} placeholder="client@example.com"/></label><div className="settings-note"><Icon name="help" size={16}/><span>Briefs and project details are saved locally in this browser. No backend connection is configured.</span></div><div className="settings-save"><span>{saved?'Your preferences are saved locally.':'Changes save in this browser.'}</span><button className="btn btn-primary" onClick={onSave}><Icon name="check" size={15}/> Save preferences</button></div></section>
    <section className="panel settings-panel settings-extra-panel" id="account"><div className="panel-heading"><div><h2>Account access</h2><p>Authentication status for this frontend.</p></div><span className="status-pill status-draft"><span/> Not connected</span></div><div className="settings-note"><Icon name="help" size={16}/><span>Sign-in, Google OAuth and secure logout require the project’s authentication provider. This demo does not create or end account sessions.</span></div></section>
    <section className="panel settings-panel settings-extra-panel" id="preferences"><div className="panel-heading"><div><h2>Appearance</h2><p>Your theme preference is saved in this browser.</p></div><ThemeToggle theme={theme} toggleTheme={toggleTheme}/></div><div className="settings-note"><Icon name={theme==='dark'?'moon':'sun'} size={16}/><span>Currently using {theme} mode. Switch any time from the top bar or here.</span></div></section>
  </>
}
function EmptyState({title,body,action,onAction}:{title:string;body:string;action:string;onAction:()=>void}){return <div className="empty-state"><span className="empty-icon"><Icon name="spark" size={22}/></span><h2>{title}</h2><p>{body}</p><button className="btn btn-primary" onClick={onAction}>{action} <Icon name="arrow" size={16}/></button></div>}
export default App
