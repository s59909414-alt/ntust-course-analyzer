import { AUTO_STORAGE_KEY, emptyAutoCollector } from './auto'
import type { AutoCollectorData, CollectedGradeRecord, CollectorStorage, StoredRecords } from './types'

export const STORAGE_KEY = 'collector'

export function recordKey(record: Pick<CollectedGradeRecord, 'course_no' | 'semester'>): string {
  return `${record.course_no}::${record.semester}`
}

export function upsertRecordMap(records: StoredRecords, incoming: CollectedGradeRecord): StoredRecords {
  const key = recordKey(incoming)
  const existing = records[key]
  if (existing?.capture_method === 'network' && incoming.capture_method === 'dom') return { ...records }
  return { ...records, [key]: incoming }
}

export function summarize(records: StoredRecords): CollectorStorage['stats'] {
  const values = Object.values(records)
  return { record_count: values.length, course_count: new Set(values.map(item => item.course_no)).size }
}

export async function readStorage(): Promise<CollectorStorage> {
  const result = await chrome.storage.local.get(STORAGE_KEY)
  const existing = result[STORAGE_KEY] as Partial<CollectorStorage> | undefined
  const records = existing?.records && typeof existing.records === 'object' ? existing.records : {}
  return {
    records,
    stats: summarize(records),
    last_capture_at: existing?.last_capture_at ?? null,
    extension_version: chrome.runtime.getManifest().version,
  }
}

export async function storeRecord(record: CollectedGradeRecord): Promise<CollectorStorage> {
  const current = await readStorage()
  const records = upsertRecordMap(current.records, record)
  const updated: CollectorStorage = {
    records,
    stats: summarize(records),
    last_capture_at: record.captured_at,
    extension_version: chrome.runtime.getManifest().version,
  }
  await chrome.storage.local.set({ [STORAGE_KEY]: updated })
  return updated
}

export async function clearStorage(): Promise<void> {
  await chrome.storage.local.remove(STORAGE_KEY)
}

export async function readAutoCollector(): Promise<AutoCollectorData> {
  const result = await chrome.storage.local.get(AUTO_STORAGE_KEY)
  const value = result[AUTO_STORAGE_KEY]
  return value && typeof value === 'object' ? value as AutoCollectorData : emptyAutoCollector()
}

export async function writeAutoCollector(state: AutoCollectorData): Promise<void> {
  await chrome.storage.local.set({ [AUTO_STORAGE_KEY]: state })
}
