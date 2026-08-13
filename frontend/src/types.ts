export type Analysis = {
  weighted_avg_gpa: number | null
  recent_gpa: number | null
  std_dev: number | null
  total_students: number
  semester_count: number
  gpa_score: number | null
  confidence_score: number
  confidence_label: string
  stability_score: number | null
  recommendation_score: number | null
  percentile?: number | null
}

export type Course = {
  id: number
  semester: string
  course_code: string
  course_name: string
  teachers: string[]
  teacher_string: string | null
  source_school: string
  source_school_label: string
  source_school_name?: string
  credits: number | null
  required_elective: string | null
  dimension: string | null
  classroom: string | null
  schedule: string | null
  notes: string | null
  student_count: number | null
  capacity: number | null
  is_emi: boolean
  dcard_search_url: string
  dcard_forum_name: string
  analysis: Analysis
  grade_distribution?: Record<string, number>
}

export type PaginatedCourses = { items: Course[]; total: number; page: number; page_size: number; pages: number }
export type Semester = { code: string; display_name: string; course_count: number; imported_at: string }
export type GradeHistory = { semester: string; gpa: number; student_count: number | null; source: string; distribution: Record<string, number> }
export type Comparison = { teacher_key: string; teachers: string; analysis: Analysis }
export type ArticleItem = { title: string; url: string; snippet: string | null; published_at: string | null; source: string; relevance_score: number }
export type Articles = { provider: string; forum_name: string; forum_slug: string | null; queries: string[]; search_urls: string[]; items: ArticleItem[] }
export type AdminSession = { authenticated: boolean; csrf_token: string; expires_at: number }
export type SyncJob = { id: number; status: string; total: number; processed: number; requests: number; inserted: number; updated: number; skipped: number; no_content: number; failed: number; current_course: string | null; errors: string[]; last_error: string | null }
export type AdminStatus = { current_semester: string | null; semesters: Semester[]; course_count: number; grade_records: number; last_sync_at: string | null; latest_job: SyncJob | null; myntust_configured: boolean }
export type CollectorImportReport = { records_received: number; records_valid: number; inserted: number; updated: number; skipped: number; invalid: number; courses_matched: number; courses_unmatched: number; errors: string[] }
export type CollectorQueue = { schema_version: 1; type: 'ntust-gpa-collector-queue'; semester: string; generated_at: string; course_count: number; course_offerings: number; ntust_offerings: number; unique_ntust_course_codes: number; courses: { course_code: string; course_name: string; instructors: string[]; semester: string }[] }
