import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  accessDeniedState,
  completionDecision,
  createAutoCollector,
  detectPageCondition,
  navigationFailureState,
  nextPendingIndex,
  parseCollectorQueue,
  progressOf,
  recoverAfterReload,
  requestPauseState,
  resumeState,
  retryFailedItems,
  shouldAutoExport,
} from '../src/lib/auto'
import type { AutoCollectorData, CollectorQueue, CollectedGradeRecord } from '../src/lib/types'

const queue: CollectorQueue = {
  schema_version: 1,
  type: 'ntust-gpa-collector-queue',
  semester: '1151',
  generated_at: '2026-08-12T00:00:00Z',
  course_count: 3,
  courses: [
    { course_code: 'ECG003301', course_name: 'Course 1', instructors: ['A'] },
    { course_code: 'MA1001', course_name: 'Course 2', instructors: ['B'] },
    { course_code: 'CS1001', course_name: 'Course 3', instructors: ['C'] },
  ],
}

function started(): AutoCollectorData {
  const state = createAutoCollector(queue, 'full_history_refresh', {}, true)
  state.state = 'COLLECTING'
  state.current_index = 0
  state.queue[0].status = 'collecting'
  return state
}

describe('full auto collector state machine', () => {
  it('imports a queue and starts with all courses pending in full history mode', () => {
    const parsed = parseCollectorQueue({ ...queue, courses: [...queue.courses, queue.courses[0]] })
    const state = createAutoCollector(parsed, 'full_history_refresh', {}, true)
    expect(state.queue).toHaveLength(3)
    expect(state.queue.every(item => item.status === 'pending')).toBe(true)
    expect(nextPendingIndex(state)).toBe(0)
  })

  it('keeps strict queue navigation order and one current index', () => {
    const state = createAutoCollector(queue, 'full_history_refresh', {}, true)
    expect(state.queue[nextPendingIndex(state)!].course_code).toBe('ECG003301')
    state.queue[0].status = 'collected'
    expect(state.queue[nextPendingIndex(state)!].course_code).toBe('MA1001')
    state.queue[1].status = 'no_data'
    expect(state.queue[nextPendingIndex(state)!].course_code).toBe('CS1001')
  })

  it('new courses only skips only course codes with existing records', () => {
    const existing: CollectedGradeRecord = {
      course_no: 'MA1001', semester: 1142, course_name: null, gpa: 3, total: 10, grades: {},
      captured_at: '2026-08-12T00:00:00Z', source: 'myntust-browser', capture_method: 'network',
    }
    const state = createAutoCollector(queue, 'new_courses_only', { 'MA1001::1142': existing }, true)
    expect(state.queue.map(item => item.status)).toEqual(['pending', 'skipped', 'pending'])
  })

  it('completes only after page settle and grade-response idle windows', () => {
    expect(completionDecision({ now: 7_999, courseStartedAt: 0, pageReadyAt: 1_000, lastGradeResponseAt: 5_000, recordCount: 1 })).toBeNull()
    expect(completionDecision({ now: 8_000, courseStartedAt: 0, pageReadyAt: 1_000, lastGradeResponseAt: 5_000, recordCount: 1 })).toBe('collected')
  })

  it('times out a normal page with no responses as no_data', () => {
    expect(completionDecision({ now: 29_999, courseStartedAt: 0, pageReadyAt: 1_000, lastGradeResponseAt: null, recordCount: 0 })).toBeNull()
    expect(completionDecision({ now: 30_000, courseStartedAt: 0, pageReadyAt: 1_000, lastGradeResponseAt: null, recordCount: 0 })).toBe('no_data')
  })

  it('requests pause after the current course and resumes without losing progress', () => {
    const state = started()
    state.queue[2].status = 'collected'
    const paused = requestPauseState(state)
    expect(paused.pause_requested).toBe(true)
    const resumed = resumeState({ ...paused, state: 'PAUSED', current_index: null })
    expect(resumed.state).toBe('STARTING')
    expect(resumed.queue[2].status).toBe('collected')
  })

  it('persists queue progress through a storage JSON round-trip', () => {
    const state = started()
    state.queue[0].record_count = 8
    const restored = JSON.parse(JSON.stringify(state)) as AutoCollectorData
    expect(restored.queue[0]).toMatchObject({ status: 'collecting', record_count: 8 })
  })

  it('extension reload pauses active work and returns collecting item to pending', () => {
    const recovered = recoverAfterReload(started())
    expect(recovered.state).toBe('PAUSED')
    expect(recovered.current_index).toBeNull()
    expect(recovered.queue[0].status).toBe('pending')
  })

  it('retries one navigation failure then moves the item to failed', () => {
    const first = navigationFailureState(started(), 0, 'load failed')
    expect(first.willRetry).toBe(true)
    expect(first.state.queue[0].status).toBe('pending')
    const second = navigationFailureState(first.state, 0, 'load failed')
    expect(second.willRetry).toBe(false)
    expect(second.state.queue[0].status).toBe('failed')
    const retried = retryFailedItems(second.state)
    expect(retried.queue[0].status).toBe('pending')
  })

  it('detects login and access challenges without attempting to solve them', () => {
    expect(detectPageCondition('https://myntust.com/login', 'Login', '')).toBe('login')
    expect(detectPageCondition('https://myntust.com/courses/X', 'Just a moment...', 'Checking your browser')).toBe('challenge')
  })

  it('pauses and preserves the item as pending after a 403', () => {
    const denied = accessDeniedState(started(), 0, 403)
    expect(denied.state).toBe('PAUSED')
    expect(denied.queue[0].status).toBe('pending')
    expect(denied.status_message).toContain('403')
  })

  it('enables automatic export only for a completed opted-in queue', () => {
    const state = createAutoCollector(queue, 'full_history_refresh', {}, true)
    state.state = 'COMPLETED'
    expect(shouldAutoExport(state)).toBe(true)
    state.auto_export = false
    expect(shouldAutoExport(state)).toBe(false)
    const background = readFileSync(resolve(import.meta.dirname, '../src/background.ts'), 'utf8')
    expect(background).toContain('if (state.auto_export)')
    expect(background).toContain('chrome.downloads.download')
  })

  it('reports terminal progress accurately', () => {
    const state = createAutoCollector(queue, 'full_history_refresh', {}, true)
    state.queue[0].status = 'collected'; state.queue[1].status = 'no_data'; state.queue[2].status = 'failed'
    expect(progressOf(state)).toEqual({ total: 3, collected: 1, noData: 1, skipped: 0, failed: 1, finished: 3, remaining: 0 })
  })
})

describe('auto mode safety checks', () => {
  const root = resolve(import.meta.dirname, '..')

  it('never contains a direct GPA fetch and keeps one dedicated working tab', () => {
    const source = [
      readFileSync(resolve(root, 'src/background.ts'), 'utf8'),
      readFileSync(resolve(root, 'src/bridge.js'), 'utf8'),
      readFileSync(resolve(root, 'src/main-world-interceptor.js'), 'utf8'),
    ].join('\n')
    expect(source).not.toMatch(/fetch\s*\(\s*['"]https:\/\/myntust\.com\/api\/grades/i)
    expect(source).not.toMatch(/fetch\s*\(\s*['"]\/api\/grades/i)
    expect(source).toContain('working_tab_id')
    expect(source).not.toContain('Promise.all(state.queue')
  })

  it('manifest excludes forbidden privileges', () => {
    const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'))
    const permissions = [...(manifest.permissions || []), ...(manifest.host_permissions || [])]
    expect(permissions).not.toContain('cookies')
    expect(permissions).not.toContain('debugger')
    expect(permissions).not.toContain('webRequestBlocking')
    expect(permissions).not.toContain('<all_urls>')
    expect(manifest.host_permissions).toEqual(['https://myntust.com/*'])
  })
})
