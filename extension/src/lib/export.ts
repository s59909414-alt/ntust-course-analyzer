import { sanitizeExport } from './sanitizer'
import type { CollectorExport, StoredRecords } from './types'

export function buildExport(records: StoredRecords, exportedAt = new Date().toISOString()): CollectorExport {
  const values = Object.values(records).sort((a, b) =>
    a.course_no.localeCompare(b.course_no) || a.semester - b.semester
  )
  return sanitizeExport({
    schema_version: 1,
    source: 'myntust-browser',
    exported_at: exportedAt,
    record_count: values.length,
    course_count: new Set(values.map(record => record.course_no)).size,
    records: values,
  })
}

export function exportFilename(now = new Date(), semester?: string): string {
  const digits = (value: number) => String(value).padStart(2, '0')
  const semesterPart = semester ? `${semester}-` : ''
  return `ntust-gpa-export-${semesterPart}${now.getFullYear()}${digits(now.getMonth() + 1)}${digits(now.getDate())}-${digits(now.getHours())}${digits(now.getMinutes())}${digits(now.getSeconds())}.json`
}
