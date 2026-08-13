import { AUTO_CONFIG, accessDeniedState, createAutoCollector, nextPendingIndex, parseCollectorQueue, recoverAfterReload, requestPauseState, retryFailedItems } from './lib/auto'
import { buildExport, exportFilename } from './lib/export'
import { parseGradeResponse } from './lib/parser'
import { readAutoCollector, readStorage, storeRecord, writeAutoCollector } from './lib/storage'
import type { AutoCollectorData, QueueMode } from './lib/types'

const NEXT_ALARM = 'auto-collector-next-course'
const ACTIVE_STATES = new Set(['STARTING', 'NAVIGATING', 'WAITING_PAGE', 'COLLECTING', 'COOLDOWN'])
let gradeWriteQueue: Promise<void> = Promise.resolve()
let stateQueue: Promise<void> = Promise.resolve()

function enqueueState<T>(task: () => Promise<T>): Promise<T> {
  const operation = stateQueue.then(task, task)
  stateQueue = operation.then(() => undefined, () => undefined)
  return operation
}

async function persist(state: AutoCollectorData): Promise<void> {
  state.updated_at = new Date().toISOString()
  await writeAutoCollector(state)
}

async function clearNextAlarm(): Promise<void> {
  await chrome.alarms.clear(NEXT_ALARM)
}

function workingCourse(state: AutoCollectorData) {
  return state.current_index === null ? null : state.queue[state.current_index] ?? null
}

async function downloadSanitizedExport(semester: string | null): Promise<void> {
  const storage = await readStorage()
  const payload = buildExport(storage.records)
  const encoded = encodeURIComponent(JSON.stringify(payload, null, 2))
  await chrome.downloads.download({
    url: `data:application/json;charset=utf-8,${encoded}`,
    filename: exportFilename(new Date(), semester ?? undefined),
    saveAs: false,
  })
}

async function completeQueue(state: AutoCollectorData): Promise<void> {
  await clearNextAlarm()
  state.state = 'COMPLETED'
  state.current_index = null
  state.pause_requested = false
  state.page_loaded_at = null
  state.status_message = '全部 Queue 課程已處理完成'
  await persist(state)
  if (state.auto_export) {
    try { await downloadSanitizedExport(state.semester) }
    catch {
      state.status_message = '收集完成，但自動下載失敗；請由 Popup 手動匯出'
      await persist(state)
    }
  }
}

async function scheduleNext(state: AutoCollectorData): Promise<void> {
  state.state = 'COOLDOWN'
  state.status_message = `冷卻 ${AUTO_CONFIG.navigationCooldownMs / 1_000} 秒後前往下一門課`
  await persist(state)
  await chrome.alarms.create(NEXT_ALARM, { when: Date.now() + AUTO_CONFIG.navigationCooldownMs })
}

async function navigationFailure(state: AutoCollectorData, reason: string): Promise<void> {
  const item = workingCourse(state)
  if (!item) return
  item.retry_count += 1
  item.failure_reason = reason
  item.status = 'pending'
  state.current_index = null
  state.page_loaded_at = null
  if (item.retry_count <= AUTO_CONFIG.maxCourseRetries) {
    state.status_message = `${item.course_code} 載入失敗，將重試一次`
    await scheduleNext(state)
    return
  }
  item.status = 'failed'
  item.finished_at = new Date().toISOString()
  if (state.pause_requested) {
    state.state = 'PAUSED'
    state.pause_requested = false
    state.status_message = '已在目前課程處理後暫停'
    await persist(state)
  } else if (nextPendingIndex(state) === null) {
    await completeQueue(state)
  } else {
    await scheduleNext(state)
  }
}

async function ensureWorkingTab(state: AutoCollectorData, url: string): Promise<number> {
  if (state.working_tab_id !== null) {
    try {
      await chrome.tabs.get(state.working_tab_id)
      const updated = await chrome.tabs.update(state.working_tab_id, { url, active: true })
      if (updated?.id === undefined) throw new Error('工作分頁 navigation 失敗')
      return updated.id
    } catch {
      state.working_tab_id = null
    }
  }
  const created = await chrome.tabs.create({ url, active: true })
  if (created.id === undefined) throw new Error('無法建立 myNTUST 工作分頁')
  return created.id
}

async function beginCollecting(state: AutoCollectorData, tabId: number): Promise<void> {
  const item = workingCourse(state)
  if (!item || state.state === 'COLLECTING' && state.page_loaded_at) return
  state.state = 'COLLECTING'
  state.page_loaded_at = new Date().toISOString()
  state.status_message = `等待 ${item.course_code} GPA 資料`
  await persist(state)
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'AUTO_PAGE_READY',
      courseCode: item.course_code,
      courseStartedAt: item.started_at,
    })
  } catch {
    await navigationFailure(state, 'Collector bridge 未載入')
  }
}

async function navigateNext(state: AutoCollectorData): Promise<void> {
  if (state.pause_requested) {
    state.state = 'PAUSED'
    state.pause_requested = false
    state.status_message = '自動收集已暫停'
    await persist(state)
    return
  }
  const index = nextPendingIndex(state)
  if (index === null) {
    await completeQueue(state)
    return
  }
  await clearNextAlarm()
  const item = state.queue[index]
  item.status = 'collecting'
  item.started_at = new Date().toISOString()
  item.finished_at = null
  item.failure_reason = null
  item.record_count = 0
  item.captured_semesters = []
  state.current_index = index
  state.state = 'NAVIGATING'
  state.page_loaded_at = null
  state.last_grade_response_at = null
  state.status_message = `正在前往 ${item.course_code}`
  await persist(state)
  try {
    const url = `https://myntust.com/courses/${encodeURIComponent(item.course_code)}`
    state.working_tab_id = await ensureWorkingTab(state, url)
    await persist(state)
    const tab = await chrome.tabs.get(state.working_tab_id)
    if (tab.status === 'complete') await beginCollecting(state, state.working_tab_id)
  } catch (error) {
    await navigationFailure(state, error instanceof Error ? error.message : 'navigation failed')
  }
}

async function startOrResume(): Promise<AutoCollectorData> {
  const state = await readAutoCollector()
  if (!state.queue.length) throw new Error('請先匯入 Collector Queue')
  if (ACTIVE_STATES.has(state.state)) return state
  if (state.state === 'COMPLETED' && nextPendingIndex(state) === null) return state
  state.state = 'STARTING'
  state.pause_requested = false
  state.status_message = '準備開始自動收集'
  await persist(state)
  await navigateNext(state)
  return state
}

async function pauseCollector(): Promise<AutoCollectorData> {
  let state = await readAutoCollector()
  if (!(state.current_index !== null && ACTIVE_STATES.has(state.state))) {
    await clearNextAlarm()
  }
  state = requestPauseState(state)
  await persist(state)
  return state
}

async function stopCollector(): Promise<AutoCollectorData> {
  const state = await readAutoCollector()
  await clearNextAlarm()
  const item = workingCourse(state)
  if (item?.status === 'collecting') item.status = 'pending'
  state.state = 'STOPPED'
  state.current_index = null
  state.pause_requested = false
  state.status_message = '自動收集已停止；已收集資料仍保留'
  await persist(state)
  return state
}

async function retryFailedAndStart(): Promise<AutoCollectorData> {
  let state = retryFailedItems(await readAutoCollector())
  await persist(state)
  if (nextPendingIndex(state) !== null) {
    state.state = 'STARTING'
    await persist(state)
    await navigateNext(state)
  }
  return state
}

async function handleCourseComplete(message: Record<string, unknown>): Promise<void> {
  const state = await readAutoCollector()
  if (!ACTIVE_STATES.has(state.state)) return
  const item = workingCourse(state)
  if (!item || item.course_code !== message.courseCode) return
  if (message.status !== 'collected' && message.status !== 'no_data') return
  item.status = message.status
  item.record_count = typeof message.recordCount === 'number' ? Math.max(0, Math.floor(message.recordCount)) : 0
  item.captured_semesters = Array.isArray(message.capturedSemesters)
    ? message.capturedSemesters.filter((value): value is number => typeof value === 'number')
    : []
  item.finished_at = new Date().toISOString()
  item.failure_reason = null
  state.current_index = null
  state.page_loaded_at = null
  state.status_message = message.status === 'collected'
    ? `${item.course_code} 已收集 ${item.record_count} 筆 GPA`
    : `${item.course_code} 無 GPA 資料`
  if (state.pause_requested) {
    state.state = 'PAUSED'
    state.pause_requested = false
    state.status_message += '；已暫停'
    await persist(state)
  } else if (nextPendingIndex(state) === null) {
    await completeQueue(state)
  } else {
    await scheduleNext(state)
  }
}

async function handlePageCondition(message: Record<string, unknown>): Promise<void> {
  const state = await readAutoCollector()
  const item = workingCourse(state)
  if (!item || item.course_code !== message.courseCode || !ACTIVE_STATES.has(state.state)) return
  if (message.condition === 'error') {
    await navigationFailure(state, 'myNTUST 顯示錯誤頁面')
    return
  }
  item.status = 'pending'
  state.current_index = null
  state.pause_requested = false
  state.state = message.condition === 'login' ? 'NEEDS_LOGIN' : 'NEEDS_VERIFICATION'
  state.status_message = message.condition === 'login'
    ? 'myNTUST 需要重新登入，完成登入後按繼續'
    : 'myNTUST 要求人工驗證，請在工作頁完成後按繼續'
  await persist(state)
}

async function handleAccessDenied(message: Record<string, unknown>): Promise<void> {
  const state = await readAutoCollector()
  const item = workingCourse(state)
  if (!item || item.course_code !== message.courseCode || !ACTIVE_STATES.has(state.state)) return
  const status = message.status === 401 ? 401 : 403
  await persist(accessDeniedState(state, state.current_index!, status))
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false
  const data = message as Record<string, unknown>
  if (data.type === 'STORE_GRADE') {
    const candidate = data.record
    if (!candidate || typeof candidate !== 'object') return false
    const record = candidate as Record<string, unknown>
    const endpoint = `https://myntust.com/api/grades/${String(record.course_no ?? '')}/${String(record.semester ?? '')}`
    const validated = parseGradeResponse({
      course_no: record.course_no, semester: record.semester, course_name: record.course_name,
      GPA: record.gpa, total: record.total, grades: record.grades,
    }, endpoint, typeof record.captured_at === 'string' ? record.captured_at : new Date().toISOString())
    if (!validated) return false
    const operation = gradeWriteQueue.then(() => storeRecord(validated))
    gradeWriteQueue = operation.then(() => undefined, () => undefined)
    void operation.then(storage => sendResponse({ ok: true, record_count: storage.stats.record_count })).catch(() => sendResponse({ ok: false }))
    return true
  }

  const operation = enqueueState(async () => {
    if (data.type === 'IMPORT_QUEUE') {
      const queue = parseCollectorQueue(data.queue)
      const mode: QueueMode = data.mode === 'new_courses_only' ? 'new_courses_only' : 'full_history_refresh'
      const state = createAutoCollector(queue, mode, (await readStorage()).records, data.autoExport !== false)
      await clearNextAlarm()
      await persist(state)
      return state
    }
    if (data.type === 'AUTO_ACTION') {
      if (data.action === 'start' || data.action === 'resume') return startOrResume()
      if (data.action === 'pause') return pauseCollector()
      if (data.action === 'stop') return stopCollector()
      if (data.action === 'retry_failed') return retryFailedAndStart()
      if (data.action === 'export') {
        const state = await readAutoCollector()
        await downloadSanitizedExport(state.semester)
        return state
      }
    }
    if (data.type === 'AUTO_COURSE_COMPLETE') await handleCourseComplete(data)
    else if (data.type === 'AUTO_PAGE_CONDITION') await handlePageCondition(data)
    else if (data.type === 'AUTO_ACCESS_DENIED') await handleAccessDenied(data)
    else if (data.type === 'AUTO_GRADE_RESPONSE') {
      const state = await readAutoCollector()
      const item = workingCourse(state)
      if (item && item.course_code === data.courseCode && ACTIVE_STATES.has(state.state)) {
        state.last_grade_response_at = new Date().toISOString()
        await persist(state)
      }
    }
    return readAutoCollector()
  })
  void operation.then(state => sendResponse({ ok: true, state })).catch(error => sendResponse({ ok: false, error: error instanceof Error ? error.message : '操作失敗' }))
  return true
})

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  void enqueueState(async () => {
    const state = await readAutoCollector()
    if (state.working_tab_id !== tabId || state.current_index === null || !ACTIVE_STATES.has(state.state)) return
    const item = workingCourse(state)
    if (!item) return
    const url = changeInfo.url || tab.url || ''
    if (/\/(login|signin|sign-in|auth)(?:\/|$)/i.test(url)) {
      await handlePageCondition({ condition: 'login', courseCode: item.course_code })
      return
    }
    if (changeInfo.status === 'loading') {
      state.state = 'WAITING_PAGE'
      state.status_message = `${item.course_code} 頁面載入中`
      await persist(state)
    } else if (changeInfo.status === 'complete') {
      await beginCollecting(state, tabId)
    }
  })
})

chrome.tabs.onRemoved.addListener(tabId => {
  void enqueueState(async () => {
    const state = await readAutoCollector()
    if (state.working_tab_id !== tabId) return
    state.working_tab_id = null
    if (state.current_index !== null && ACTIVE_STATES.has(state.state)) await navigationFailure(state, '工作分頁已關閉')
    else await persist(state)
  })
})

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name !== NEXT_ALARM) return
  void enqueueState(async () => {
    const state = await readAutoCollector()
    if (state.state === 'COOLDOWN') await navigateNext(state)
  })
})

async function pauseAfterLifecycleEvent(): Promise<void> {
  const state = recoverAfterReload(await readAutoCollector())
  await clearNextAlarm()
  await persist(state)
}

chrome.runtime.onInstalled.addListener(() => { void enqueueState(pauseAfterLifecycleEvent) })
chrome.runtime.onStartup.addListener(() => { void enqueueState(pauseAfterLifecycleEvent) })
