(() => {
  'use strict'

  const ENDPOINT = /^\/api\/grades\/([A-Za-z0-9_-]+)\/(\d{4})$/
  const COLLECTION_IDLE_MS = 3_000
  const MIN_PAGE_SETTLE_MS = 5_000
  const MAX_COURSE_WAIT_MS = 30_000
  let expectedCourse = null
  let courseStartedAt = 0
  let pageReadyAt = 0
  let lastGradeResponseAt = 0
  let capturedSemesters = new Set()
  let preReadyCourse = null
  let monitorTimer = null
  let completionSent = false

  const validSemester = value => {
    const text = String(value ?? '')
    const year = Number(text.slice(0, 3))
    return /^\d{3}[12]$/.test(text) && year >= 100 && year <= 199
  }
  const optionalNumber = value => {
    if (value === null || value === undefined || value === '') return null
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
  }
  const parseGrades = value => {
    let decoded = value
    if (typeof value === 'string') {
      try { decoded = JSON.parse(value) } catch { return {} }
    }
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return {}
    const grades = {}
    for (const [key, raw] of Object.entries(decoded)) {
      const parsed = optionalNumber(raw)
      if (key.trim() && parsed !== null) grades[key.trim()] = parsed
    }
    return grades
  }
  const endpointMetadata = value => {
    try {
      const url = new URL(value)
      const match = url.origin === 'https://myntust.com' ? ENDPOINT.exec(url.pathname) : null
      if (!match || !validSemester(match[2])) return null
      return { courseNo: match[1].toUpperCase(), semester: Number(match[2]) }
    } catch { return null }
  }
  const parseMessage = message => {
    try {
      if (message.status !== 200 || typeof message.url !== 'string') return null
      const endpoint = endpointMetadata(message.url)
      const data = message.data
      if (!endpoint || !data || typeof data !== 'object' || Array.isArray(data)) return null
      if (typeof data.course_no !== 'string' || !data.course_no.trim() || !validSemester(data.semester)) return null
      const courseNo = data.course_no.trim().toUpperCase()
      const semester = Number(data.semester)
      if (courseNo !== endpoint.courseNo || semester !== endpoint.semester) return null
      return {
        course_no: courseNo,
        semester,
        course_name: typeof data.course_name === 'string' ? data.course_name.trim() || null : null,
        gpa: optionalNumber(data.GPA),
        total: optionalNumber(data.total),
        grades: parseGrades(data.grades),
        captured_at: new Date().toISOString(),
        source: 'myntust-browser',
        capture_method: 'network',
      }
    } catch { return null }
  }
  const send = message => void chrome.runtime.sendMessage(message).catch(() => undefined)

  const pageCondition = () => {
    const url = location.href
    const title = document.title || ''
    const body = document.body?.innerText?.slice(0, 5_000) || ''
    const text = `${title}\n${body}`.toLowerCase()
    if (/\/(login|signin|sign-in|auth)(?:\/|$)/i.test(location.pathname)
      || (document.querySelector('input[type="password"]') && /login|sign in|登入/.test(text))) return 'login'
    if (/cloudflare|just a moment|checking your browser|verify you are human|human verification|人機驗證|安全驗證/.test(text)) return 'challenge'
    if (/\b(404|500|502|503)\b.*(error|not found)|page not found|頁面不存在|服務暫時無法使用/.test(text)) return 'error'
    return null
  }

  const stopMonitor = () => {
    if (monitorTimer !== null) clearInterval(monitorTimer)
    monitorTimer = null
  }
  const finishCourse = status => {
    if (completionSent || !expectedCourse) return
    completionSent = true
    stopMonitor()
    send({
      type: 'AUTO_COURSE_COMPLETE',
      courseCode: expectedCourse,
      status,
      recordCount: capturedSemesters.size,
      capturedSemesters: [...capturedSemesters].sort(),
    })
  }
  const monitor = () => {
    if (!expectedCourse || completionSent) return
    const condition = pageCondition()
    if (condition) {
      completionSent = true
      stopMonitor()
      send({ type: 'AUTO_PAGE_CONDITION', condition, courseCode: expectedCourse, url: location.href })
      return
    }
    const now = Date.now()
    if (capturedSemesters.size > 0
      && now - pageReadyAt >= MIN_PAGE_SETTLE_MS
      && now - lastGradeResponseAt >= COLLECTION_IDLE_MS) {
      finishCourse('collected')
    } else if (capturedSemesters.size === 0 && now - courseStartedAt >= MAX_COURSE_WAIT_MS) {
      finishCourse('no_data')
    }
  }

  window.addEventListener('message', event => {
    try {
      const message = event.data
      if (event.source !== window || !message || message.source !== 'NTUST_GPA_COLLECTOR') return
      if (message.type === 'GRADE_ACCESS_DENIED') {
        const endpoint = endpointMetadata(message.url)
        if (endpoint && (message.status === 401 || message.status === 403)) {
          send({ type: 'AUTO_ACCESS_DENIED', courseCode: endpoint.courseNo, status: message.status })
        }
        return
      }
      if (message.type !== 'GRADE_RESPONSE') return
      const record = parseMessage(message)
      if (!record) return
      send({ type: 'STORE_GRADE', record })
      if (expectedCourse === null) preReadyCourse = record.course_no
      if (expectedCourse === null || record.course_no === expectedCourse) {
        capturedSemesters.add(record.semester)
        lastGradeResponseAt = Date.now()
        send({ type: 'AUTO_GRADE_RESPONSE', courseCode: record.course_no, semester: record.semester })
      }
    } catch {
      // Untrusted page messages are ignored.
    }
  })

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== 'AUTO_PAGE_READY' || typeof message.courseCode !== 'string') return false
    expectedCourse = message.courseCode.toUpperCase()
    courseStartedAt = Number.isFinite(Date.parse(message.courseStartedAt)) ? Date.parse(message.courseStartedAt) : Date.now()
    pageReadyAt = Date.now()
    completionSent = false
    if (preReadyCourse && preReadyCourse !== expectedCourse) {
      capturedSemesters = new Set()
      lastGradeResponseAt = 0
    }
    const condition = pageCondition()
    if (condition) {
      send({ type: 'AUTO_PAGE_CONDITION', condition, courseCode: expectedCourse, url: location.href })
    } else {
      stopMonitor()
      monitorTimer = setInterval(monitor, 500)
      monitor()
    }
    sendResponse({ ready: true })
    return false
  })
})()
