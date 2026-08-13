import type { CollectedGradeRecord } from './types'

const ENDPOINT = /^\/api\/grades\/([A-Za-z0-9_-]+)\/(\d{4})$/

export function parseGradeEndpoint(value: unknown): { courseNo: string; semester: number } | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value, 'https://myntust.com')
    if (url.origin !== 'https://myntust.com') return null
    const match = ENDPOINT.exec(url.pathname)
    if (!match || !isValidSemester(match[2])) return null
    return { courseNo: match[1].toUpperCase(), semester: Number(match[2]) }
  } catch {
    return null
  }
}

export function isValidSemester(value: unknown): boolean {
  const text = String(value ?? '')
  if (!/^\d{3}[12]$/.test(text)) return false
  const year = Number(text.slice(0, 3))
  return year >= 100 && year <= 199
}

function optionalNumber(value: unknown, min = 0): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) && parsed >= min ? parsed : null
}

export function parseGrades(value: unknown): Record<string, number> {
  let decoded: unknown = value
  if (typeof value === 'string') {
    try { decoded = JSON.parse(value) } catch { return {} }
  }
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return {}
  const result: Record<string, number> = {}
  for (const [key, raw] of Object.entries(decoded)) {
    const grade = optionalNumber(raw)
    if (key.trim() && grade !== null) result[key.trim()] = grade
  }
  return result
}

export function parseGradeResponse(
  payload: unknown,
  endpointUrl: unknown,
  capturedAt = new Date().toISOString(),
): CollectedGradeRecord | null {
  const endpoint = parseGradeEndpoint(endpointUrl)
  if (!endpoint || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  const data = payload as Record<string, unknown>
  if (typeof data.course_no !== 'string' || !data.course_no.trim()) return null
  const courseNo = data.course_no.trim().toUpperCase()
  if (courseNo !== endpoint.courseNo || !isValidSemester(data.semester)) return null
  const semester = Number(data.semester)
  if (semester !== endpoint.semester) return null
  const courseName = data.course_name === null || data.course_name === undefined
    ? null
    : typeof data.course_name === 'string' ? data.course_name.trim() || null : null
  return {
    course_no: courseNo,
    semester,
    course_name: courseName,
    gpa: optionalNumber(data.GPA),
    total: optionalNumber(data.total),
    grades: parseGrades(data.grades),
    captured_at: capturedAt,
    source: 'myntust-browser',
    capture_method: 'network',
  }
}
