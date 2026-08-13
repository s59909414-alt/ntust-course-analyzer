import './collector.css'
import { progressOf } from '../lib/auto'
import { readAutoCollector, readStorage } from '../lib/storage'
import type { AutoCollectorData, CollectedGradeRecord } from '../lib/types'

const ACTIVE = new Set(['STARTING', 'NAVIGATING', 'WAITING_PAGE', 'COLLECTING', 'COOLDOWN'])
let records: CollectedGradeRecord[] = []
let autoState: AutoCollectorData | null = null

function textCell(row: HTMLTableRowElement, value: unknown, className = ''): void {
  const cell = row.insertCell()
  cell.textContent = value === null || value === undefined ? '—' : String(value)
  cell.className = className
}

function semesterLabel(value: number | string): string {
  const text = String(value)
  return `${text.slice(0, -1)}-${text.slice(-1)}`
}

async function action(action: string): Promise<void> {
  await chrome.runtime.sendMessage({ type: 'AUTO_ACTION', action })
  await loadAndRender()
}

function renderQueue(auto: AutoCollectorData): void {
  const progress = progressOf(auto)
  const current = auto.current_index === null ? null : auto.queue[auto.current_index]
  document.querySelector('#semester')!.textContent = auto.semester ? `${semesterLabel(auto.semester)} GPA Collector` : '尚未匯入 Queue'
  document.querySelector<HTMLElement>('#bar')!.style.width = `${progress.total ? Math.round(progress.finished / progress.total * 100) : 0}%`
  document.querySelector('#progress-text')!.textContent = `${progress.finished} / ${progress.total}｜Collected ${progress.collected}｜No GPA ${progress.noData}｜Skipped ${progress.skipped}｜Failed ${progress.failed}`
  document.querySelector('#state')!.textContent = `${auto.state} — ${auto.status_message}`
  document.querySelector('#current')!.textContent = current ? `目前：${current.course_code} ${current.course_name || ''}` : '目前：—'
  const queueRows = document.querySelector<HTMLTableSectionElement>('#queue-rows')!
  queueRows.replaceChildren()
  const ordered = [...auto.queue].sort((a, b) => {
    const rank = (value: string) => value === 'collecting' ? 0 : value === 'failed' ? 1 : value === 'pending' ? 2 : 3
    return rank(a.status) - rank(b.status)
  })
  for (const item of ordered) {
    const row = queueRows.insertRow()
    const symbol = { collected: '✓', no_data: '—', failed: '×', skipped: '↷', collecting: '●', pending: '○' }[item.status]
    textCell(row, `${symbol} ${item.status}`, `status ${item.status}`)
    textCell(row, item.course_code)
    textCell(row, item.course_name)
    textCell(row, item.record_count)
    textCell(row, item.failure_reason)
  }
  const main = document.querySelector<HTMLButtonElement>('#main-action')!
  main.textContent = ACTIVE.has(auto.state) ? (auto.pause_requested ? '等待暫停' : '暫停') : ['PAUSED', 'NEEDS_LOGIN', 'NEEDS_VERIFICATION', 'STOPPED', 'ERROR'].includes(auto.state) ? '繼續收集' : '開始自動收集'
  main.disabled = !auto.queue.length || auto.state === 'COMPLETED' || auto.pause_requested
  document.querySelector<HTMLButtonElement>('#stop')!.disabled = !ACTIVE.has(auto.state)
  document.querySelector<HTMLButtonElement>('#retry')!.disabled = progress.failed === 0
}

function renderRecords(query = ''): void {
  const needle = query.trim().toUpperCase()
  const visible = records.filter(item => !needle || item.course_no.includes(needle))
  const tbody = document.querySelector<HTMLTableSectionElement>('#rows')!
  tbody.replaceChildren()
  for (const item of visible) {
    const row = tbody.insertRow()
    textCell(row, item.course_no)
    textCell(row, item.course_name)
    textCell(row, semesterLabel(item.semester))
    textCell(row, item.gpa)
    textCell(row, item.total)
    textCell(row, new Date(item.captured_at).toLocaleString('zh-TW'))
  }
  document.querySelector('#count')!.textContent = `${visible.length} 筆資料`
}

async function loadAndRender(): Promise<void> {
  const [storage, auto] = await Promise.all([readStorage(), readAutoCollector()])
  records = Object.values(storage.records).sort((a, b) => a.course_no.localeCompare(b.course_no) || b.semester - a.semester)
  autoState = auto
  renderQueue(auto)
  renderRecords(document.querySelector<HTMLInputElement>('#search')!.value)
}

document.querySelector<HTMLInputElement>('#search')!.addEventListener('input', event => renderRecords((event.target as HTMLInputElement).value))
document.querySelector('#main-action')!.addEventListener('click', () => void action(autoState && ACTIVE.has(autoState.state) ? 'pause' : 'resume'))
document.querySelector('#stop')!.addEventListener('click', () => void action('stop'))
document.querySelector('#retry')!.addEventListener('click', () => void action('retry_failed'))
document.querySelector('#export')!.addEventListener('click', () => void action('export'))
chrome.storage.onChanged.addListener(changes => { if (changes.collector || changes.autoCollector) void loadAndRender() })
void loadAndRender()
