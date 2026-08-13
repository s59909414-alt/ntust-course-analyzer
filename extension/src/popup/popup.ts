import './popup.css'
import { progressOf } from '../lib/auto'
import { buildExport, exportFilename } from '../lib/export'
import { clearStorage, readAutoCollector, readStorage } from '../lib/storage'
import type { AutoCollectorData, QueueMode } from '../lib/types'

const ACTIVE = new Set(['STARTING', 'NAVIGATING', 'WAITING_PAGE', 'COLLECTING', 'COOLDOWN'])

function semesterLabel(value: number | string): string {
  const text = String(value)
  return `${text.slice(0, -1)}-${text.slice(-1)}`
}

function relativeTime(value: string | null): string {
  if (!value) return '尚未收集'
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 60) return '剛剛'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分鐘前`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小時前`
  return new Date(value).toLocaleString('zh-TW')
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>'"]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  })[character]!)
}

async function currentCourseCode(): Promise<string | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url) return null
  try {
    const url = new URL(tab.url)
    const match = url.origin === 'https://myntust.com' ? /^\/courses\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname) : null
    return match ? match[1].toUpperCase() : null
  } catch { return null }
}

async function autoAction(action: string): Promise<void> {
  const response = await chrome.runtime.sendMessage({ type: 'AUTO_ACTION', action })
  if (!response?.ok) throw new Error(response?.error || 'Auto Collector 操作失敗')
}

async function importQueue(file: File, mode: QueueMode, autoExport: boolean): Promise<void> {
  let queue: unknown
  try { queue = JSON.parse(await file.text()) }
  catch { throw new Error('Queue JSON 格式無效') }
  const response = await chrome.runtime.sendMessage({ type: 'IMPORT_QUEUE', queue, mode, autoExport })
  if (!response?.ok) throw new Error(response?.error || 'Queue 匯入失敗')
}

function actionLabel(auto: AutoCollectorData): string {
  if (ACTIVE.has(auto.state)) return auto.pause_requested ? '等待目前課程後暫停' : '暫停'
  if (['PAUSED', 'NEEDS_LOGIN', 'NEEDS_VERIFICATION', 'STOPPED', 'ERROR'].includes(auto.state)) return '繼續收集'
  if (auto.state === 'COMPLETED') return '已完成'
  return '開始自動收集'
}

async function render(notice = ''): Promise<void> {
  const [storage, auto, code] = await Promise.all([readStorage(), readAutoCollector(), currentCourseCode()])
  const records = Object.values(storage.records)
  const terms = code ? records.filter(item => item.course_no === code).sort((a, b) => b.semester - a.semester) : []
  const semesters = records.map(item => item.semester).sort((a, b) => a - b)
  const progress = progressOf(auto)
  const current = auto.current_index === null ? null : auto.queue[auto.current_index]
  const percent = progress.total ? Math.round(progress.finished / progress.total * 100) : 0
  const app = document.querySelector<HTMLElement>('#app')!
  app.innerHTML = `
    <h1>NTUST GPA Collector</h1>
    <p class="muted">只保存 myNTUST 頁面本身已成功取得的 GPA response。</p>
    <section class="card auto-card">
      <div class="auto-title"><strong>${auto.semester ? `${semesterLabel(auto.semester)} GPA Collector` : 'Full Auto Collect'}</strong><span>${escapeHtml(auto.state)}</span></div>
      <div class="progress"><i style="width:${percent}%"></i></div>
      <div class="auto-stats"><span>總課程 <b>${progress.total}</b></span><span>完成 <b>${progress.collected + progress.noData}</b></span><span>略過 <b>${progress.skipped}</b></span><span>失敗 <b>${progress.failed}</b></span><span>剩餘 <b>${progress.remaining}</b></span></div>
      <p class="auto-current">目前：<b>${escapeHtml(current?.course_code || '—')}</b><br>${escapeHtml(current?.course_name || '')}</p>
      <p class="auto-message">${escapeHtml(auto.status_message)}</p>
      <div class="auto-actions"><button id="auto-main" class="primary" ${!auto.queue.length || auto.state === 'COMPLETED' || auto.pause_requested ? 'disabled' : ''}>${actionLabel(auto)}</button><button id="auto-stop" class="danger" ${!ACTIVE.has(auto.state) ? 'disabled' : ''}>停止</button><button id="retry" class="secondary" ${progress.failed ? '' : 'disabled'}>重試失敗項目</button></div>
    </section>
    <section class="card queue-import"><strong>匯入 Collector Queue</strong><input id="queue-file" type="file" accept=".json,application/json"><label>模式<select id="queue-mode"><option value="full_history_refresh">Full History Refresh</option><option value="new_courses_only">New Courses Only</option></select></label><label class="check"><input id="auto-export" type="checkbox" checked>完成後自動下載 JSON</label><p id="queue-notice">${escapeHtml(notice)}</p></section>
    <section class="card"><div>目前頁面</div><div class="current">${code ? `目前課號：${code}` : '不是 myNTUST 課程頁'}</div>
      ${code ? `<div>這堂已收集：${terms.length} 個學期</div><div class="terms">${terms.slice(0, 8).map(item => `${semesterLabel(item.semester)} ✓`).join('<br>') || '尚無資料'}</div>` : ''}
    </section>
    <section class="card stats"><div><small>已收集課程</small><strong>${storage.stats.course_count}</strong></div><div><small>GPA Records</small><strong>${storage.stats.record_count}</strong></div><div><small>最早 Semester</small><strong>${semesters.length ? semesterLabel(semesters[0]) : '—'}</strong></div><div><small>最新 Semester</small><strong>${semesters.length ? semesterLabel(semesters.at(-1)!) : '—'}</strong></div></section>
    <p id="notice">最近收集：${relativeTime(storage.last_capture_at)}</p>
    <div class="actions"><button id="export" class="primary" ${records.length ? '' : 'disabled'}>匯出 JSON</button><button id="view" class="secondary">查看資料與完整進度</button><button id="clear" class="danger" ${records.length ? '' : 'disabled'}>清除全部 GPA 資料</button></div>`

  document.querySelector('#auto-main')?.addEventListener('click', async () => {
    try { await autoAction(ACTIVE.has(auto.state) ? 'pause' : 'resume'); await render() }
    catch (error) { await render((error as Error).message) }
  })
  document.querySelector('#auto-stop')?.addEventListener('click', async () => { await autoAction('stop'); await render() })
  document.querySelector('#retry')?.addEventListener('click', async () => { await autoAction('retry_failed'); await render() })
  document.querySelector<HTMLInputElement>('#queue-file')?.addEventListener('change', async event => {
    const file = (event.target as HTMLInputElement).files?.[0]
    if (!file) return
    const mode = (document.querySelector<HTMLSelectElement>('#queue-mode')?.value || 'full_history_refresh') as QueueMode
    const autoExport = document.querySelector<HTMLInputElement>('#auto-export')?.checked !== false
    try { await importQueue(file, mode, autoExport); await render('Queue 匯入成功，請按開始自動收集') }
    catch (error) { await render((error as Error).message) }
  })
  document.querySelector('#export')?.addEventListener('click', async () => {
    const payload = buildExport((await readStorage()).records)
    const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
    try { await chrome.downloads.download({ url: blobUrl, filename: exportFilename(new Date(), auto.semester ?? undefined), saveAs: true }) }
    finally { setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000) }
  })
  document.querySelector('#view')?.addEventListener('click', () => void chrome.tabs.create({ url: chrome.runtime.getURL('src/collector/collector.html') }))
  document.querySelector('#clear')?.addEventListener('click', async () => {
    if (!confirm('確定清除全部 GPA Collector 資料？Queue 與進度不會刪除。')) return
    await clearStorage()
    await render()
  })
}

chrome.storage.onChanged.addListener(changes => {
  if (changes.collector || changes.autoCollector) void render()
})
void render()
