export type CaptureMethod = 'network' | 'dom'

export type CollectedGradeRecord = {
  course_no: string
  semester: number
  course_name: string | null
  gpa: number | null
  total: number | null
  grades: Record<string, number>
  captured_at: string
  source: 'myntust-browser'
  capture_method: CaptureMethod
}

export type StoredRecords = Record<string, CollectedGradeRecord>

export type CollectorStorage = {
  records: StoredRecords
  stats: {
    record_count: number
    course_count: number
  }
  last_capture_at: string | null
  extension_version: string
}

export type CollectorExport = {
  schema_version: 1
  source: 'myntust-browser'
  exported_at: string
  record_count: number
  course_count: number
  records: CollectedGradeRecord[]
}

export type CollectorQueueCourse = {
  course_code: string
  course_name: string | null
  instructors: string[]
}

export type CollectorQueue = {
  schema_version: 1
  type: 'ntust-gpa-collector-queue'
  semester: string
  generated_at: string
  course_count: number
  courses: CollectorQueueCourse[]
}

export type QueueMode = 'full_history_refresh' | 'new_courses_only'
export type AutoCollectorStateName =
  | 'IDLE' | 'STARTING' | 'NAVIGATING' | 'WAITING_PAGE' | 'COLLECTING'
  | 'COOLDOWN' | 'PAUSED' | 'NEEDS_LOGIN' | 'NEEDS_VERIFICATION'
  | 'COMPLETED' | 'STOPPED' | 'ERROR'
export type QueueItemStatus = 'pending' | 'collecting' | 'collected' | 'no_data' | 'failed' | 'skipped'

export type AutoQueueItem = CollectorQueueCourse & {
  status: QueueItemStatus
  record_count: number
  captured_semesters: number[]
  started_at: string | null
  finished_at: string | null
  failure_reason: string | null
  retry_count: number
}

export type AutoCollectorData = {
  schema_version: 1
  state: AutoCollectorStateName
  semester: string | null
  queue_mode: QueueMode
  auto_export: boolean
  queue: AutoQueueItem[]
  working_tab_id: number | null
  current_index: number | null
  pause_requested: boolean
  status_message: string
  page_loaded_at: string | null
  last_grade_response_at: string | null
  updated_at: string
}
