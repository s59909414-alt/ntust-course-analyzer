import { describe, expect, it } from 'vitest'
import { buildExport, exportFilename } from '../src/lib/export'
import { sanitizeExport } from '../src/lib/sanitizer'
import type { CollectedGradeRecord } from '../src/lib/types'

const record: CollectedGradeRecord = {
  course_no: 'ECG003301', semester: 1142, course_name: 'Test', gpa: 3.62, total: 186,
  grades: { 'A+': 22 }, captured_at: '2026-08-12T00:00:00Z', source: 'myntust-browser', capture_method: 'network',
}

describe('sanitized export', () => {
  it('removes sensitive keys recursively and case-insensitively', () => {
    const value = sanitizeExport({ safe: 1, Authorization: 'x', nested: { cookie: 'x', grade: 2, fingerprint_proof: 'x' }, rows: [{ refresh_token: 'x', ok: true }] })
    expect(value).toEqual({ safe: 1, nested: { grade: 2 }, rows: [{ ok: true }] })
  })

  it('builds schema version 1 with stable counts', () => {
    const exported = buildExport({ 'ECG003301::1142': record }, '2026-08-12T02:00:00Z')
    expect(exported).toMatchObject({ schema_version: 1, source: 'myntust-browser', record_count: 1, course_count: 1 })
    expect(exported.records[0].course_no).toBe('ECG003301')
  })

  it('uses the required filename pattern', () => {
    expect(exportFilename(new Date(2026, 7, 12, 3, 4, 5))).toBe('ntust-gpa-export-20260812-030405.json')
    expect(exportFilename(new Date(2026, 7, 12, 3, 4, 5), '1151')).toBe('ntust-gpa-export-1151-20260812-030405.json')
  })
})
