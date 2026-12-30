export type BriefLifecycleStage = 'Draft' | 'Analyzed' | 'Reviewed' | 'Approved' | 'Project Created'

export type Brief = {
  id: string
  backendId?: string
  backendStatus?: 'draft' | 'approved' | 'converted'
  isBackendSynced?: boolean
  clientId?: string
  notes?: string
  title: string
  clientName?: string
  category: string
  deadline: string
  original: string
  confirmed: string[]
  unclear: string[]
  missing: string[]
  deliverables: string[]
  questions: string[]
  canonicalBrief?: import('../services/briefService').CanonicalBrief | null
  status: 'Draft' | 'Confirmed'
  lifecycle?: BriefLifecycleStage
  projectId?: string
  createdAt: string
}

export type TaskStatus = 'To Do' | 'In Progress' | 'Completed' | 'Overdue'
export type TaskPriority = 'High' | 'Medium' | 'Low'

export type Task = {
  id: string
  projectId?: string
  isBackendSynced?: boolean
  title: string
  status: TaskStatus
  priority?: TaskPriority
  deadline?: string
  assignee?: string
  sourceDeliverable?: string
}

export type InvoiceStatus = 'Draft' | 'Sent' | 'Paid' | 'Overdue'

export type Invoice = {
  id?: string
  number?: string
  name: string
  amount: number
  status: InvoiceStatus | string
  due: string
}

export type ProjectStatus = 'On Track' | 'At Risk' | 'Completed' | 'On Hold'

export type TimeEntry = {
  id: string
  taskTitle: string
  durationSeconds: number
  dateLabel: string
}

export type ActivityKind = 'approved' | 'project' | 'task' | 'time' | 'clarification' | 'invoice' | 'brief'

export type ActivityItem = {
  id: string
  kind: ActivityKind
  title: string
  detail: string
  timeLabel: string
}

export type Project = {
  id: string
  clientId?: string
  isBackendSynced?: boolean
  backendStatus?: 'ACTIVE' | 'COMPLETED' | 'ON_HOLD'
  name: string
  description: string
  deadline: string
  client: string
  email: string
  status?: ProjectStatus
  budgetTotal?: number
  budgetSpent?: number
  briefId?: string
  tasks: Task[]
  files: string[]
  invoices: Invoice[]
  seconds: number
  sessionSeconds?: number
  activeTaskId?: string
  timerStartedAt?: string
  timeEntries?: TimeEntry[]
}

export type Store = {
  briefs: Brief[]
  projects: Project[]
  activities?: ActivityItem[]
}

export const DEMO_ACCOUNT = {
  name: 'Demo Creator',
  workspace: 'Demo Workspace',
  email: 'demo@example.com',
  initials: 'DC',
} as const

export const EXAMPLE_REQUEST =
  'We need a full website redesign for Demo Client by Jan 15. It should include a modern homepage, interactive product catalog, services overview, and a contact inquiry form. Customers should easily browse products on mobile and desktop.'

export const STORAGE_KEY = 'briefflow-demo-v2'
export const PREFS_KEY = 'briefflow-demo-preferences-v2'
export const THEME_KEY = 'briefflow-theme'

export function createInitialDemoStore(): Store {
  return {
    briefs: [
      {
        id: 'demo-brief-website-redesign',
        title: 'Website Redesign',
        clientName: 'Demo Client',
        category: 'Website',
        deadline: '2027-01-15',
        original:
          'We need a website redesign for Demo Client by Jan 15. It should have a clean homepage, product catalog, services overview, and contact page that works smoothly on mobile and desktop.',
        confirmed: [
          'Full responsive redesign for desktop, tablet, and mobile viewports',
          'Homepage with value proposition, product highlights, and clear CTAs',
          'Interactive product catalog and category filtering',
          'Services overview and dedicated contact inquiry page',
          'Final delivery target scheduled for Jan 15',
        ],
        unclear: [
          'Preferred visual direction and reference sites for the homepage hero',
          'Whether product catalog items require online checkout or inquiry only',
        ],
        missing: [
          'Final hosting credentials and DNS owner confirmation',
        ],
        deliverables: [
          'Information Architecture & Wireframes',
          'Design System & Typography',
          'Navigation & Responsive Header',
          'Product Catalog Grid',
          'Services Overview Page',
          'Contact & Lead Form',
          'Mobile Responsive QA',
          'SEO & Launch Checklist',
        ],
        questions: [
          'Can Demo Client share final brand photography and copy before Jan 05?',
          'Which email address should receive contact form submissions?',
          'Should phase one include CMS editing for catalog items?',
        ],
        status: 'Confirmed',
        lifecycle: 'Project Created',
        projectId: 'demo-project-website-redesign',
        createdAt: '2026-12-27T10:00:00.000Z',
      },
      {
        id: 'demo-brief-client-portal',
        title: 'Client Onboarding Portal',
        clientName: 'Demo Client',
        category: 'Development',
        deadline: '2027-01-28',
        original:
          'Looking to build a simple portal where new clients can upload brand assets, sign project scopes, and view milestone status without long email threads.',
        confirmed: [
          'Client login and onboarding checklist view',
          'File upload area for brand assets and guidelines',
          'Milestone status tracker synced with project deliverables',
        ],
        unclear: [
          'Whether clients should be able to comment directly on deliverables',
          'Preferred document signature format (checkbox sign-off vs PDF e-sign)',
          'Notification cadence for overdue client uploads',
        ],
        missing: [
          'Role permissions between primary client and secondary stakeholders',
          'Target launch budget and phase-two scope boundaries',
        ],
        deliverables: [
          'Onboarding Flow Wireframes',
          'Client Checklist Module',
          'Asset Upload Dropzone',
          'Milestone Progress View',
          'Scope Sign-off Summary',
        ],
        questions: [
          'Will each client account have multiple team members or a single point of contact?',
          'Do you require automated email reminders when assets are pending?',
          'Are there existing brand guidelines we should match for the portal UI?',
        ],
        status: 'Draft',
        lifecycle: 'Analyzed',
        createdAt: '2026-12-29T14:30:00.000Z',
      },
    ],
    projects: [
      {
        id: 'demo-project-website-redesign',
        name: 'Website Redesign',
        description:
          'Responsive website redesign for Demo Client featuring a structured homepage, product catalog, services overview, and mobile-first inquiry flow.',
        deadline: '2027-01-15',
        client: 'Demo Client',
        email: 'client@example.com',
        status: 'On Track',
        budgetTotal: 45000,
        budgetSpent: 32000,
        briefId: 'demo-brief-website-redesign',
        seconds: 18 * 3600,
        sessionSeconds: 42 * 60 + 18,
        activeTaskId: 'task-homepage-design',
        files: ['Approved-Brief-Website-Redesign.pdf', 'Homepage-Wireframes-v2.fig'],
        invoices: [
          {
            id: 'inv-001',
            number: '#INV-001',
            name: 'Website Redesign — Milestone Invoice',
            amount: 45000,
            status: 'Sent',
            due: '2027-01-18',
          },
        ],
        timeEntries: [
          { id: 'te-1', taskTitle: 'Homepage Design', durationSeconds: 9000, dateLabel: 'Today' },
          { id: 'te-2', taskTitle: 'Responsive Header & Nav', durationSeconds: 14400, dateLabel: 'Dec 29' },
          { id: 'te-3', taskTitle: 'Design System Setup', durationSeconds: 18000, dateLabel: 'Dec 28' },
        ],
        tasks: [
          {
            id: 'task-homepage-design',
            title: 'Homepage Design',
            status: 'In Progress',
            priority: 'High',
            deadline: '2027-01-05',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Homepage Wireframes',
          },
          {
            id: 'task-client-review',
            title: 'Client Review',
            status: 'To Do',
            priority: 'Medium',
            deadline: '2027-01-08',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Client Review & Handoff',
          },
          {
            id: 'task-1',
            title: 'Discovery & Brief Sign-off',
            status: 'Completed',
            priority: 'High',
            deadline: '2026-12-27',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Approved Brief',
          },
          {
            id: 'task-2',
            title: 'Information Architecture',
            status: 'Completed',
            priority: 'High',
            deadline: '2026-12-28',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Information Architecture & Wireframes',
          },
          {
            id: 'task-3',
            title: 'Design System & Typography',
            status: 'Completed',
            priority: 'Medium',
            deadline: '2026-12-28',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Design System & Typography',
          },
          {
            id: 'task-4',
            title: 'Navigation & Responsive Header',
            status: 'Completed',
            priority: 'Medium',
            deadline: '2026-12-29',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Navigation & Responsive Header',
          },
          {
            id: 'task-5',
            title: 'Product Catalog Grid',
            status: 'Completed',
            priority: 'High',
            deadline: '2026-12-29',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Product Catalog Grid',
          },
          {
            id: 'task-6',
            title: 'Services Overview Page',
            status: 'Completed',
            priority: 'Medium',
            deadline: '2026-12-29',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Services Overview Page',
          },
          {
            id: 'task-7',
            title: 'Contact & Lead Form',
            status: 'Completed',
            priority: 'Low',
            deadline: '2026-12-30',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Contact & Lead Form',
          },
          {
            id: 'task-8',
            title: 'Mobile Responsive QA',
            status: 'Completed',
            priority: 'Medium',
            deadline: '2026-12-30',
            assignee: 'Demo Creator',
            sourceDeliverable: 'Mobile Responsive QA',
          },
        ],
      },
    ],
    activities: [
      { id: 'act-1', kind: 'approved', title: 'Brief approved', detail: 'Website Redesign · Demo Client', timeLabel: 'Dec 27' },
      { id: 'act-2', kind: 'project', title: 'Project created', detail: 'Website Redesign workspace launched', timeLabel: 'Dec 27' },
      { id: 'act-3', kind: 'task', title: 'Homepage task completed', detail: 'Mobile Responsive QA & 7 deliverables done', timeLabel: 'Dec 30' },
      { id: 'act-4', kind: 'time', title: '2h 30m time tracked', detail: 'Homepage Design · Website Redesign', timeLabel: 'Today' },
      { id: 'act-5', kind: 'clarification', title: 'Client clarification requested', detail: 'Client Onboarding Portal · 3 unclear items', timeLabel: 'Dec 29' },
      { id: 'act-6', kind: 'invoice', title: 'Invoice created', detail: '#INV-001 · ₹45,000 for Demo Client', timeLabel: 'Dec 30' },
    ],
  }
}

export function formatCurrency(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`
}

export function formatCompactCurrency(amount: number): string {
  if (amount >= 1000) {
    const k = amount / 1000
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`
  }
  return formatCurrency(amount)
}

export function formatShortDate(dateString?: string): string {
  if (!dateString) return 'Flexible'
  const parsed = new Date(`${dateString}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateString
  return parsed.toLocaleDateString('en-US', { month: 'short', day: '2-digit' })
}

export function formatHms(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function formatHoursCompact(seconds: number): string {
  const totalMinutes = Math.max(0, Math.floor(seconds / 60))
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${mins}m`
}

export function getBriefLifecycle(brief: Brief, projects: Project[]): BriefLifecycleStage {
  if (brief.projectId || projects.some((p) => p.briefId === brief.id || p.name === brief.title)) {
    return 'Project Created'
  }
  if (brief.status === 'Confirmed') return 'Approved'
  if (brief.lifecycle) return brief.lifecycle
  return 'Analyzed'
}
