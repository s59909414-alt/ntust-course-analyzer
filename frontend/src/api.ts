import type { AdminSession, AdminStatus, Articles, CollectorImportReport, CollectorQueue, Comparison, Course, GradeHistory, PaginatedCourses, Semester, SyncJob } from './types'

async function get<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ detail: '讀取資料失敗' }))
    throw new Error(payload.detail ?? '讀取資料失敗')
  }
  return response.json() as Promise<T>
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, credentials: 'same-origin' })
  const payload = await response.json().catch(() => ({ detail: '操作失敗' }))
  if (!response.ok) throw new Error(payload.detail ?? '操作失敗')
  return payload as T
}

export const api = {
  semesters: () => get<Semester[]>('/api/semesters'),
  courses: (params: URLSearchParams) => get<PaginatedCourses>(`/api/courses?${params}`),
  course: (id: string) => get<Course>(`/api/courses/${id}`),
  history: (id: string) => get<GradeHistory[]>(`/api/courses/${id}/history`),
  comparison: (id: string) => get<Comparison[]>(`/api/courses/${id}/comparison`),
  articles: (id: string) => get<Articles>(`/api/courses/${id}/articles`),
  settings: () => get<Record<string, unknown>>('/api/settings/status'),
  grades: () => get<Record<string, number | string | null>>('/api/grades/status'),
  admin: {
    session: () => get<AdminSession>('/api/admin/auth/session'),
    login: (password: string) => send<AdminSession>('/api/admin/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) }),
    logout: (csrf: string) => send<{ authenticated: boolean }>('/api/admin/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': csrf } }),
    status: () => get<AdminStatus>('/api/admin/status'),
    importSemester: (form: FormData, csrf: string) => send<Record<string, unknown>>('/api/admin/semesters/import', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: form }),
    importCollector: (file: File, csrf: string) => {
      const form = new FormData(); form.append('file', file)
      return send<CollectorImportReport>('/api/admin/grades/import/myntust-browser', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: form })
    },
    collectorQueue: (semester: string) => get<CollectorQueue>(`/api/admin/grades/collector-queue?semester=${encodeURIComponent(semester)}`),
    sync: (semester: string, csrf: string) => send<SyncJob>('/api/admin/grades/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ semester }) }),
    job: (id: number) => get<SyncJob>(`/api/admin/jobs/${id}`),
  },
}
