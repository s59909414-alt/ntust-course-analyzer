import { describe, expect, it } from 'vitest'
import { recordKey, summarize, upsertRecordMap } from '../src/lib/storage'
import type { CollectedGradeRecord } from '../src/lib/types'

const record: CollectedGradeRecord = {
  course_no: 'ECG003301', semester: 1142, course_name: 'Test', gpa: 3.62, total: 186,
  grades: { 'A+': 22 }, captured_at: '2026-08-12T00:00:00Z', source: 'myntust-browser', capture_method: 'network',
}

describe('collector storage', () => {
  it('deduplicates by course number and semester and updates the latest record', () => {
    const first = upsertRecordMap({}, record)
    const second = upsertRecordMap(first, { ...record, gpa: 4.0, captured_at: '2026-08-12T01:00:00Z' })
    expect(Object.keys(second)).toEqual(['ECG003301::1142'])
    expect(second[recordKey(record)].gpa).toBe(4.0)
  })

  it('does not let a DOM fallback overwrite a network record', () => {
    const stored = upsertRecordMap({ [recordKey(record)]: record }, { ...record, gpa: 1, capture_method: 'dom' })
    expect(stored[recordKey(record)].gpa).toBe(3.62)
  })

  it('calculates course and record counts', () => {
    const records = {
      [recordKey(record)]: record,
      'ECG003301::1141': { ...record, semester: 1141 },
      'MA1001::1142': { ...record, course_no: 'MA1001' },
    }
    expect(summarize(records)).toEqual({ record_count: 3, course_count: 2 })
  })
})
