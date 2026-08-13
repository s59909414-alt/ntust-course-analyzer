import { describe, expect, it } from 'vitest'
import { parseGradeResponse, parseGrades } from '../src/lib/parser'

const endpoint = 'https://myntust.com/api/grades/ECG003301/1142'

function response(overrides: Record<string, unknown> = {}) {
  return {
    course_no: 'ECG003301',
    semester: 1142,
    course_name: 'Test Course',
    grades: '{"A+":22,"A":60,"A-":45,"B+":27}',
    total: 186,
    GPA: 3.62,
    like_cnt: 0,
    dislike_cnt: 0,
    ...overrides,
  }
}

describe('grade response parser', () => {
  it('parses the documented mock response', () => {
    const record = parseGradeResponse(response(), endpoint, '2026-08-12T00:00:00.000Z')
    expect(record).toMatchObject({ course_no: 'ECG003301', semester: 1142, gpa: 3.62, total: 186 })
    expect(record?.grades['A+']).toBe(22)
  })

  it('supports grades objects, numeric strings, and unknown grade keys', () => {
    const record = parseGradeResponse(response({ GPA: '3.5', total: '100', grades: { X: '2', FUTURE: 4 } }), endpoint)
    expect(record?.gpa).toBe(3.5)
    expect(record?.total).toBe(100)
    expect(record?.grades).toEqual({ X: 2, FUTURE: 4 })
  })

  it('ignores malformed grade values and converts invalid GPA to null', () => {
    const record = parseGradeResponse(response({ GPA: 'invalid', grades: { A: -1, B: Infinity, C: 3 } }), endpoint)
    expect(record?.gpa).toBeNull()
    expect(record?.grades).toEqual({ C: 3 })
    expect(parseGrades('not-json')).toEqual({})
  })

  it('rejects invalid semesters, cross-origin URLs, and schema mismatches', () => {
    expect(parseGradeResponse(response({ semester: 1143 }), endpoint)).toBeNull()
    expect(parseGradeResponse(response(), 'https://evil.example/api/grades/ECG003301/1142')).toBeNull()
    expect(parseGradeResponse(response({ course_no: 'OTHER' }), endpoint)).toBeNull()
  })
})
