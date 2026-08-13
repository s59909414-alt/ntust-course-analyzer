import type {
  AutoCollectorData,
  AutoCollectorStateName,
  CollectorQueue,
  QueueMode,
  StoredRecords,
} from './types'

export const AUTO_STORAGE_KEY = 'autoCollector'
export const AUTO_CONFIG = {
  collectionIdleMs: 3_000,
  minPageSettleMs: 5_000,
  maxCourseWaitMs: 30_000,
  navigationCooldownMs: 3_000,
  maxCourseRetries: 1,
} as const

const COURSE_CODE = /^[A-Za-z0-9_-]+$/

export function parseCollectorQueue(value: unknown): CollectorQueue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Queue 必須是 JSON object')
  const payload = value as Record<string, unknown>
  if (payload.schema_version !== 1 || payload.type !== 'ntust-gpa-collector-queue') throw new Error('Queue schema 不支援')
  if (typeof payload.semester !== 'string' || !/^\d{3}[12]$/.test(payload.semester)) throw new Error('Queue semester 無效')
  if (!Array.isArray(payload.courses)) throw new Error('Queue courses 必須是 array')
  const unique = new Map<string, CollectorQueue['courses'][number]>()
  for (const raw of payload.courses) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const item = raw as Record<string, unknown>
    if (typeof item.course_code !== 'string' || !COURSE_CODE.test(item.course_code.trim())) continue
    const code = item.course_code.trim().toUpperCase()
    const instructors = Array.isArray(item.instructors)
      ? item.instructors.filter((name): name is string => typeof name === 'string').map(name => name.trim()).filter(Boolean)
      : []
    unique.set(code, {
      course_code: code,
      course_name: typeof item.course_name === 'string' ? item.course_name.trim() || null : null,
      instructors,
    })
  }
  if (!unique.size) throw new Error('Queue 沒有有效 NTUST course code')
  return {
    schema_version: 1,
    type: 'ntust-gpa-collector-queue',
    semester: payload.semester,
    generated_at: typeof payload.generated_at === 'string' ? payload.generated_at : new Date().toISOString(),
    course_count: unique.size,
    courses: [...unique.values()],
  }
}

export function createAutoCollector(
  queue: CollectorQueue,
  mode: QueueMode,
  existingRecords: StoredRecords,
  autoExport = true,
  now = new Date().toISOString(),
): AutoCollectorData {
  const known = new Set(Object.values(existingRecords).map(record => record.course_no))
  return {
    schema_version: 1,
    state: 'IDLE',
    semester: queue.semester,
    queue_mode: mode,
    auto_export: autoExport,
    queue: queue.courses.map(course => ({
      ...course,
      status: mode === 'new_courses_only' && known.has(course.course_code) ? 'skipped' : 'pending',
      record_count: 0,
      captured_semesters: [],
      started_at: null,
      finished_at: null,
      failure_reason: null,
      retry_count: 0,
    })),
    working_tab_id: null,
    current_index: null,
    pause_requested: false,
    status_message: 'Queue 已載入，等待開始',
    page_loaded_at: null,
    last_grade_response_at: null,
    updated_at: now,
  }
}

export function emptyAutoCollector(now = new Date().toISOString()): AutoCollectorData {
  return {
    schema_version: 1, state: 'IDLE', semester: null, queue_mode: 'full_history_refresh', auto_export: true,
    queue: [], working_tab_id: null, current_index: null, pause_requested: false,
    status_message: '尚未匯入 Collector Queue', page_loaded_at: null, last_grade_response_at: null, updated_at: now,
  }
}

export function nextPendingIndex(state: AutoCollectorData): number | null {
  const index = state.queue.findIndex(item => item.status === 'pending')
  return index >= 0 ? index : null
}

export function progressOf(state: AutoCollectorData) {
  const collected = state.queue.filter(item => item.status === 'collected').length
  const noData = state.queue.filter(item => item.status === 'no_data').length
  const skipped = state.queue.filter(item => item.status === 'skipped').length
  const failed = state.queue.filter(item => item.status === 'failed').length
  const finished = collected + noData + skipped + failed
  return { total: state.queue.length, collected, noData, skipped, failed, finished, remaining: state.queue.length - finished }
}

export function recoverAfterReload(state: AutoCollectorData, now = new Date().toISOString()): AutoCollectorData {
  const active: AutoCollectorStateName[] = ['STARTING', 'NAVIGATING', 'WAITING_PAGE', 'COLLECTING', 'COOLDOWN']
  const queue = state.queue.map(item => item.status === 'collecting' ? { ...item, status: 'pending' as const } : item)
  return active.includes(state.state)
    ? { ...state, state: 'PAUSED', queue, current_index: null, working_tab_id: null, pause_requested: false, status_message: 'Extension 已重新載入，請手動繼續', updated_at: now }
    : { ...state, queue, updated_at: now }
}

export function retryFailedItems(state: AutoCollectorData, now = new Date().toISOString()): AutoCollectorData {
  return {
    ...state,
    state: 'PAUSED',
    queue: state.queue.map(item => item.status === 'failed' ? { ...item, status: 'pending', failure_reason: null, retry_count: 0 } : item),
    current_index: null,
    pause_requested: false,
    status_message: '失敗項目已排入重試',
    updated_at: now,
  }
}

export function requestPauseState(state: AutoCollectorData, now = new Date().toISOString()): AutoCollectorData {
  const hasCurrent = state.current_index !== null && ['NAVIGATING', 'WAITING_PAGE', 'COLLECTING'].includes(state.state)
  return hasCurrent
    ? { ...state, pause_requested: true, status_message: '將在目前課程完成後暫停', updated_at: now }
    : { ...state, state: 'PAUSED', pause_requested: false, status_message: '自動收集已暫停', updated_at: now }
}

export function resumeState(state: AutoCollectorData, now = new Date().toISOString()): AutoCollectorData {
  return { ...state, state: 'STARTING', pause_requested: false, status_message: '準備繼續自動收集', updated_at: now }
}

export function navigationFailureState(
  state: AutoCollectorData,
  index: number,
  reason: string,
  maxRetries = AUTO_CONFIG.maxCourseRetries,
  now = new Date().toISOString(),
): { state: AutoCollectorData; willRetry: boolean } {
  const queue = state.queue.map(item => ({ ...item, captured_semesters: [...item.captured_semesters], instructors: [...item.instructors] }))
  const item = queue[index]
  if (!item) return { state, willRetry: false }
  item.retry_count += 1
  item.failure_reason = reason
  item.status = item.retry_count <= maxRetries ? 'pending' : 'failed'
  if (item.status === 'failed') item.finished_at = now
  return {
    state: { ...state, queue, current_index: null, state: item.status === 'pending' ? 'COOLDOWN' : 'PAUSED', updated_at: now },
    willRetry: item.status === 'pending',
  }
}

export function accessDeniedState(state: AutoCollectorData, index: number, status: 401 | 403, now = new Date().toISOString()): AutoCollectorData {
  const queue = state.queue.map(item => ({ ...item, captured_semesters: [...item.captured_semesters], instructors: [...item.instructors] }))
  if (queue[index]) queue[index].status = 'pending'
  return {
    ...state,
    queue,
    state: 'PAUSED',
    current_index: null,
    pause_requested: false,
    status_message: `myNTUST GPA request 回傳 ${status}；請確認登入狀態或稍後再試`,
    updated_at: now,
  }
}

export function shouldAutoExport(state: AutoCollectorData): boolean {
  return state.state === 'COMPLETED' && state.auto_export
}

export function completionDecision(input: {
  now: number
  courseStartedAt: number
  pageReadyAt: number
  lastGradeResponseAt: number | null
  recordCount: number
}): 'collected' | 'no_data' | null {
  if (input.recordCount > 0 && input.lastGradeResponseAt !== null
    && input.now - input.pageReadyAt >= AUTO_CONFIG.minPageSettleMs
    && input.now - input.lastGradeResponseAt >= AUTO_CONFIG.collectionIdleMs) return 'collected'
  if (input.recordCount === 0 && input.now - input.courseStartedAt >= AUTO_CONFIG.maxCourseWaitMs) return 'no_data'
  return null
}

export function detectPageCondition(urlValue: string, title: string, bodyText: string): 'login' | 'challenge' | 'error' | null {
  const haystack = `${title}\n${bodyText.slice(0, 5_000)}`.toLowerCase()
  try {
    const url = new URL(urlValue)
    if (/\/(login|signin|sign-in|auth)(?:\/|$)/i.test(url.pathname)) return 'login'
  } catch {}
  if (/cloudflare|just a moment|checking your browser|verify you are human|human verification|人機驗證|安全驗證/.test(haystack)) return 'challenge'
  if (/\b(404|500|502|503)\b.*(error|not found)|page not found|頁面不存在|服務暫時無法使用/.test(haystack)) return 'error'
  return null
}
