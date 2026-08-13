import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowUpRight, BarChart3, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Clock3,
  Database, FileSpreadsheet, GraduationCap, Info, LockKeyhole, LogOut, RefreshCw, Search, Settings2, SlidersHorizontal, Sparkles, Upload, Users, X,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api } from './api'
import type { Analysis, Course } from './types'

const schoolClass: Record<string, string> = { NTUST: 'school ntust', NTU: 'school ntu', NTNU: 'school ntnu' }
const number = (value: number | null | undefined, digits = 1) => value == null ? '—' : value.toFixed(digits)

function App() {
  return <div className="app-shell">
    <Header />
    <main><Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/courses/:id" element={<CourseDetail />} />
      <Route path="/data" element={<DataOverview />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/admin" element={<AdminPage />} />
    </Routes></main>
    <footer>GPA 與評分僅依歷史資料統計，不代表未來成績結果或教學品質。</footer>
  </div>
}

function Header() {
  return <header className="topbar"><Link className="brand" to="/">
    <span className="brand-mark"><GraduationCap size={19} /></span>
    <span><b>NTUST</b><small>Course Analyzer</small></span>
  </Link><nav>
    <Link to="/"><BookOpen size={16} />課程</Link>
    <Link to="/data"><Database size={16} />資料概況</Link>
    <Link to="/settings"><Settings2 size={16} />系統狀態</Link>
  </nav></header>
}

function Dashboard() {
  const [url, setUrl] = useSearchParams()
  const semesters = useQuery({ queryKey: ['semesters'], queryFn: api.semesters })
  const latest = semesters.data?.[0]?.code
  const semester = url.get('semester') || latest || ''
  const [search, setSearch] = useState(url.get('search') || '')
  const [showFilters, setShowFilters] = useState(false)

  useEffect(() => {
    if (latest && !url.get('semester')) setUrl({ semester: latest }, { replace: true })
  }, [latest, setUrl, url])

  const params = useMemo(() => {
    const next = new URLSearchParams(url)
    if (semester) next.set('semester', semester)
    return next
  }, [semester, url])
  const courses = useQuery({ queryKey: ['courses', params.toString()], queryFn: () => api.courses(params), enabled: Boolean(semester) })

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(url)
    value ? next.set(key, value) : next.delete(key)
    if (key !== 'page') next.delete('page')
    setUrl(next)
  }
  const submitSearch = (event: React.FormEvent) => { event.preventDefault(); update('search', search) }

  return <div className="page dashboard-page">
    <section className="page-heading">
      <div><span className="eyebrow">選課情報儀表板</span><h1>找到更適合你的課</h1><p>用歷史 GPA、樣本數與穩定度，快速比較本學期課程。</p></div>
      <label className="semester-select"><span>目前學期</span><select value={semester} onChange={e => update('semester', e.target.value)}>
        {semesters.data?.map(item => <option key={item.code} value={item.code}>{item.display_name}</option>)}
      </select></label>
    </section>

    {!semesters.isLoading && semesters.data?.length === 0 ? <EmptyDatabase /> : <>
      <section className="control-panel">
        <form className="search-box" onSubmit={submitSearch}><Search size={19} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="搜尋課名、老師或課程代碼" />
          {search && <button type="button" className="icon-button" onClick={() => { setSearch(''); update('search', '') }}><X size={16} /></button>}
          <button className="search-button">搜尋</button></form>
        <button className={`filter-toggle ${showFilters ? 'active' : ''}`} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={17} />篩選</button>
        {showFilters && <div className="filters">
          <Filter label="開課學校" value={url.get('source_school') || ''} onChange={v => update('source_school', v)} options={[['', '全部'], ['NTUST', '台科'], ['NTU', '台大'], ['NTNU', '師大']]} />
          <Filter label="修別" value={url.get('required_elective') || ''} onChange={v => update('required_elective', v)} options={[['', '全部'], ['必', '必修'], ['選', '選修']]} />
          <Filter label="GPA 資料" value={url.get('has_gpa') || ''} onChange={v => update('has_gpa', v)} options={[['', '全部'], ['true', '有 GPA'], ['false', '尚無 GPA']]} />
          <Filter label="排序方式" value={url.get('sort') || 'recommendation_score'} onChange={v => update('sort', v)} options={[['recommendation_score', '推薦分數'], ['gpa', '平均 GPA'], ['recent_gpa', '近期 GPA'], ['confidence', '可信度'], ['students', '歷史人數'], ['course_name', '課名']]} />
        </div>}
      </section>

      <section className="results-head"><div><b>{courses.data?.total ?? 0}</b> 門課程</div><span>預設將資料較完整且 GPA 較高的課程排在前面</span></section>
      {courses.isLoading ? <CourseSkeleton /> : courses.isError ? <ErrorState message={(courses.error as Error).message} /> : courses.data?.items.length ? <>
        <div className="course-table"><div className="table-head"><span>課程</span><span>時間</span><span>歷年 GPA</span><span>推薦</span><span>可信度</span><span>歷史樣本</span></div>
          {courses.data.items.map(course => <CourseRow key={course.id} course={course} />)}
        </div>
        <Pagination page={courses.data.page} pages={courses.data.pages} onPage={p => update('page', String(p))} />
      </> : <div className="empty"><Search size={28} /><h3>沒有符合條件的課程</h3><p>試著調整搜尋字詞或篩選條件。</p></div>}
    </>}
  </div>
}

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[][] }) {
  return <label><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
}

function CourseRow({ course }: { course: Course }) {
  const a = course.analysis
  return <Link className="course-row" to={`/courses/${course.id}`}>
    <span className="course-main"><span className={schoolClass[course.source_school] || 'school'}>{course.source_school_label}</span><span><b>{course.course_name}</b><small>{course.teacher_string || '教師未定'} · {course.course_code} · {number(course.credits, 0)} 學分</small></span></span>
    <span className="schedule"><Clock3 size={14} />{course.schedule || '時間未定'}</span>
    <Metric value={number(a.weighted_avg_gpa, 2)} hint={a.percentile ? `前 ${Math.max(1, Math.round(100 - a.percentile))}%` : '尚無資料'} />
    <Score score={a.recommendation_score} />
    <Confidence analysis={a} />
    <span className="sample"><b>{a.total_students || '—'}</b><small>{a.semester_count ? `${a.semester_count} 學期` : '資料不足'}</small></span>
    <ArrowUpRight className="row-arrow" size={17} />
  </Link>
}

function Metric({ value, hint }: { value: string; hint: string }) { return <span className="metric"><b>{value}</b><small>{hint}</small></span> }
function Score({ score }: { score: number | null }) { return <span className={`score ${score == null ? 'muted' : score >= 85 ? 'high' : score >= 70 ? 'mid' : ''}`}>{score == null ? '—' : Math.round(score)}</span> }
function Confidence({ analysis }: { analysis: Analysis }) { return <span className="confidence"><i className={analysis.confidence_label === '高' ? 'good' : analysis.confidence_label === '中' ? 'medium' : ''}></i><span>{analysis.confidence_label}<small>{analysis.confidence_score ? `${Math.round(analysis.confidence_score)} / 100` : '資料不足'}</small></span></span> }

function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (n: number) => void }) {
  if (pages <= 1) return null
  return <div className="pagination"><button disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={16} />上一頁</button><span>{page} / {pages}</span><button disabled={page >= pages} onClick={() => onPage(page + 1)}>下一頁<ChevronRight size={16} /></button></div>
}

function CourseDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const course = useQuery({ queryKey: ['course', id], queryFn: () => api.course(id) })
  const history = useQuery({ queryKey: ['history', id], queryFn: () => api.history(id) })
  const comparison = useQuery({ queryKey: ['comparison', id], queryFn: () => api.comparison(id) })
  const articles = useQuery({ queryKey: ['articles', id], queryFn: () => api.articles(id) })
  if (course.isLoading) return <div className="page"><CourseSkeleton /></div>
  if (!course.data || course.isError) return <div className="page"><ErrorState message={(course.error as Error)?.message || '找不到課程'} /></div>
  const c = course.data, a = c.analysis
  const distribution = Object.entries(c.grade_distribution || {}).map(([grade, count]) => ({ grade, count })).filter(item => item.count > 0)
  return <div className="page detail-page">
    <button className="back" onClick={() => navigate(-1)}><ArrowLeft size={16} />回到課程列表</button>
    <section className="detail-hero"><div className="detail-title"><div><span className={schoolClass[c.source_school] || 'school'}>{c.source_school_label}</span>{c.is_emi && <span className="tag">EMI</span>}</div><h1>{c.course_name}</h1><p>{c.teacher_string || '教師未定'}</p></div>
      <div className="course-meta"><span><small>課程代碼</small>{c.course_code}</span><span><small>學分／修別</small>{number(c.credits, 0)} 學分 · {c.required_elective || '—'}</span><span><small>時間／教室</small>{c.schedule || '—'} · {c.classroom || '教室未定'}</span><span><small>開課學校</small>{c.source_school_name}</span></div>
    </section>
    <section className="kpis"><Kpi label="歷年平均 GPA" value={number(a.weighted_avg_gpa, 2)} hint={a.recent_gpa ? `近期 ${number(a.recent_gpa, 2)}` : '尚無歷史資料'} icon={<BarChart3 />} />
      <Kpi label="推薦分數" value={a.recommendation_score == null ? '—' : `${Math.round(a.recommendation_score)}`} hint="滿分 100" icon={<Sparkles />} />
      <Kpi label="可信度" value={a.confidence_label} hint={`${Math.round(a.confidence_score)} / 100`} icon={<Info />} />
      <Kpi label="歷史樣本" value={a.total_students ? a.total_students.toLocaleString() : '—'} hint={`${a.semester_count} 個學期`} icon={<Users />} /></section>

    <section className="chart-grid"><article className="panel"><PanelTitle title="GPA 趨勢" subtitle="各學期平均 GPA 與修課人數" />
      {history.data?.length ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={[...history.data].reverse()} margin={{ top: 10, right: 15, left: -12, bottom: 0 }}><CartesianGrid stroke="#e8e8e3" vertical={false} /><XAxis dataKey="semester" tickLine={false} axisLine={false} /><YAxis domain={[0, 4.3]} tickLine={false} axisLine={false} /><Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e1e1da' }} formatter={(value) => [number(Number(value), 2), 'GPA']} /><Line type="monotone" dataKey="gpa" stroke="#27665a" strokeWidth={2.5} dot={{ r: 4, fill: '#f7f7f4', strokeWidth: 2 }} /></LineChart></ResponsiveContainer></div> : <ChartEmpty />}</article>
      <article className="panel"><PanelTitle title="成績分布" subtitle="歷史級距合計" />{distribution.length ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={distribution} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#e8e8e3" vertical={false} /><XAxis dataKey="grade" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} /><Tooltip /><Bar dataKey="count" fill="#d09b51" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty text="目前沒有成績級距資料" />}</article></section>

    <section className="lower-grid"><article className="panel"><PanelTitle title="歷年資料" subtitle="由新到舊" /><div className="history-table"><div><b>學期</b><b>GPA</b><b>人數</b><b>來源</b></div>{history.data?.map(row => <div key={row.semester}><span>{row.semester}</span><strong>{number(row.gpa, 2)}</strong><span>{row.student_count ?? '—'}</span><span>{row.source}</span></div>)}</div></article>
      <article className="panel"><PanelTitle title="同課程其他教師" subtitle="同校、同課名的歷史比較" />{comparison.data?.length ? <div className="compare-list">{comparison.data.map(row => <div key={row.teacher_key}><span><b>{row.teachers || '教師未記錄'}</b><small>{row.analysis.total_students} 人 · {row.analysis.confidence_label}可信度</small></span><strong>{number(row.analysis.weighted_avg_gpa, 2)}</strong></div>)}</div> : <ChartEmpty text="目前沒有其他教師資料" />}</article></section>

    <article className="panel dcard-panel"><div className="dcard-search-copy"><PanelTitle title="Dcard 相關討論" subtitle="直接使用課程名稱搜尋 Dcard 官方搜尋頁" /><dl><div><dt>搜尋關鍵字</dt><dd>{c.course_name}</dd></div><div><dt>搜尋範圍</dt><dd>{c.dcard_forum_name}</dd></div></dl>{articles.isError && <p>自動文章結果目前無法載入，仍可直接前往 Dcard 搜尋。</p>}</div><a className="primary-link" href={c.dcard_search_url} target="_blank" rel="noopener noreferrer">在 Dcard 搜尋這門課<ArrowUpRight size={16} /></a></article>
    {articles.data?.items.length ? <article className="panel dcard-results"><PanelTitle title="相關文章" subtitle="依課程名稱相關程度排序；教師姓名僅作額外加分" /><div>{articles.data.items.map(item => <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer"><span><b>{item.title}</b>{item.snippet && <small>{item.snippet}</small>}</span><ArrowUpRight size={15} /></a>)}</div></article> : null}
    {c.notes && <article className="notes"><b>課程備註</b><p>{c.notes}</p></article>}
  </div>
}

function Kpi({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: React.ReactNode }) { return <article className="kpi"><span className="kpi-icon">{icon}</span><small>{label}</small><b>{value}</b><p>{hint}</p></article> }
function PanelTitle({ title, subtitle }: { title: string; subtitle: string }) { return <div className="panel-title"><h2>{title}</h2><span>{subtitle}</span></div> }
function ChartEmpty({ text = '尚無足夠的歷史 GPA 資料' }: { text?: string }) { return <div className="chart-empty"><BarChart3 size={25} /><span>{text}</span></div> }

function DataOverview() {
  const semesters = useQuery({ queryKey: ['semesters'], queryFn: api.semesters })
  const grades = useQuery({ queryKey: ['grade-status'], queryFn: api.grades })
  return <div className="page info-page"><span className="eyebrow">唯讀資料概況</span><h1>資料涵蓋範圍</h1><p className="lead">課程由管理者每學期透過 CLI 建置，一般使用者不需上傳或維護 Excel。</p>
    <section className="kpis"><Kpi label="已匯入學期" value={String(semesters.data?.length ?? 0)} hint="可於首頁切換" icon={<Database />} /><Kpi label="GPA 紀錄" value={String(grades.data?.total_records ?? 0)} hint="正式資料庫不含假資料" icon={<BarChart3 />} /><Kpi label="歷史課程" value={String(grades.data?.course_count ?? 0)} hint="具 GPA 記錄的課名" icon={<BookOpen />} /><Kpi label="教師組合" value={String(grades.data?.teacher_count ?? 0)} hint="正規化後統計" icon={<Users />} /></section>
    <article className="panel semester-list"><PanelTitle title="學期資料" subtitle="最新學期優先" />{semesters.data?.map(item => <div key={item.code}><span><b>{item.display_name}</b><small>{new Date(item.imported_at).toLocaleString('zh-TW')}</small></span><strong>{item.course_count} 門課</strong></div>)}</article>
  </div>
}

function Settings() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings })
  const data = settings.data as {
    database?: string
    myntust_provider?: string
    article_provider?: string
    ranking_weights?: Record<string, number>
    local_collector_inbox?: { enabled: boolean; path: string; pending: number; processed: number; failed: number }
  } | undefined
  const inbox = data?.local_collector_inbox
  return <div className="page info-page"><span className="eyebrow">系統狀態</span><h1>資料來源與評分設定</h1><p className="lead">這裡只顯示狀態；資料更新由管理者工具執行。</p>
    <div className="status-grid"><Status name="SQLite Database" value={data?.database || '檢查中'} /><Status name="myNTUST Provider" value={data?.myntust_provider || '檢查中'} /><Status name="Article Provider" value={data?.article_provider || '檢查中'} />{inbox && <Status name="Local Collector Inbox" value={`${inbox.enabled ? '啟用' : '停用'} · ${inbox.path} · 待處理 ${inbox.pending} / 已完成 ${inbox.processed} / 失敗 ${inbox.failed}`} />}</div>
    <article className="panel weights"><PanelTitle title="推薦分數權重" subtitle="衡量歷史成績友善程度，不代表教學品質" />{Object.entries(data?.ranking_weights || {}).map(([key, value]) => <div key={key}><span>{({ gpa: '歷年 GPA', recent: '近期 GPA', stability: '穩定度', confidence: '可信度' } as Record<string, string>)[key] || key}</span><i><em style={{ width: `${value * 100}%` }} /></i><b>{Math.round(value * 100)}%</b></div>)}</article>
  </div>
}

function AdminPage() {
  const queryClient = useQueryClient()
  const session = useQuery({ queryKey: ['admin-session'], queryFn: api.admin.session, retry: false })
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [busy, setBusy] = useState(false)
  const login = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setAuthError('')
    try { const result = await api.admin.login(password); queryClient.setQueryData(['admin-session'], result); setPassword('') }
    catch (error) { setAuthError((error as Error).message) } finally { setBusy(false) }
  }
  if (session.isLoading) return <div className="page"><CourseSkeleton /></div>
  if (!session.data?.authenticated) return <div className="admin-login-page"><form className="admin-login" onSubmit={login}>
    <span className="admin-lock"><LockKeyhole size={21} /></span><span className="eyebrow">Restricted access</span><h1>管理者登入</h1><p>僅供課程資料維護與 GPA 同步使用。</p>
    <label><span>管理者密碼</span><input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
    {authError && <div className="form-error">{authError}</div>}<button className="admin-primary" disabled={busy}>{busy ? '驗證中…' : '登入管理後台'}</button>
    <Link to="/">返回公開網站</Link>
  </form></div>
  return <AdminDashboard csrf={session.data.csrf_token} onLogout={async () => { await api.admin.logout(session.data!.csrf_token); queryClient.removeQueries({ queryKey: ['admin-session'] }) }} />
}

function AdminDashboard({ csrf, onLogout }: { csrf: string; onLogout: () => Promise<void> }) {
  const queryClient = useQueryClient()
  const status = useQuery({ queryKey: ['admin-status'], queryFn: api.admin.status })
  const [semester, setSemester] = useState('')
  const [replace, setReplace] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [collectorFile, setCollectorFile] = useState<File | null>(null)
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [jobId, setJobId] = useState<number | null>(status.data?.latest_job?.id ?? null)
  const job = useQuery({ queryKey: ['admin-job', jobId], queryFn: () => api.admin.job(jobId!), enabled: jobId != null, refetchInterval: query => ['pending', 'running'].includes(query.state.data?.status || '') ? 1200 : false })
  const collectorQueue = useQuery({ queryKey: ['collector-queue', semester], queryFn: () => api.admin.collectorQueue(semester), enabled: Boolean(semester) })
  useEffect(() => { if (!semester && status.data?.semesters[0]) setSemester(status.data.semesters[0].code) }, [semester, status.data])
  useEffect(() => { if (jobId == null && status.data?.latest_job?.id) setJobId(status.data.latest_job.id) }, [jobId, status.data])
  const doImport = async (event: React.FormEvent) => {
    event.preventDefault(); if (!file || !semester) return
    setNotice(null); const form = new FormData(); form.append('file', file); form.append('semester', semester); form.append('replace', String(replace))
    try { const result = await api.admin.importSemester(form, csrf); setNotice({ type: 'ok', text: `已完成 ${String(result.semester || semester)}：${String(result.valid_offerings ?? 0)} 門有效課程` }); await queryClient.invalidateQueries({ queryKey: ['admin-status'] }); await queryClient.invalidateQueries({ queryKey: ['semesters'] }) }
    catch (error) { setNotice({ type: 'error', text: (error as Error).message }) }
  }
  const startSync = async () => {
    setNotice(null)
    try { const created = await api.admin.sync(semester, csrf); setJobId(created.id); setNotice({ type: 'ok', text: 'GPA 同步工作已建立' }) }
    catch (error) { setNotice({ type: 'error', text: (error as Error).message }) }
  }
  const importCollector = async (event: React.FormEvent) => {
    event.preventDefault(); if (!collectorFile) return
    setNotice(null)
    try {
      const result = await api.admin.importCollector(collectorFile, csrf)
      setNotice({ type: 'ok', text: `Collector 匯入完成：新增 ${result.inserted}、更新 ${result.updated}、跳過 ${result.skipped}、無效 ${result.invalid}；課號匹配 ${result.courses_matched}、未匹配 ${result.courses_unmatched}` })
      setCollectorFile(null)
      await queryClient.invalidateQueries({ queryKey: ['admin-status'] })
      await queryClient.invalidateQueries({ queryKey: ['courses'] })
    } catch (error) { setNotice({ type: 'error', text: (error as Error).message }) }
  }
  const downloadCollectorQueue = () => {
    if (!collectorQueue.data) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(collectorQueue.data, null, 2)], { type: 'application/json' }))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `ntust-gpa-queue-${collectorQueue.data.semester}.json`; anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
  const progress = job.data?.total ? Math.round(job.data.processed / job.data.total * 100) : 0
  return <div className="page admin-page"><section className="admin-header"><div><span className="eyebrow">Administration</span><h1>資料管理中心</h1><p>更新學期課程與監看 GPA 同步；本頁不會出現在公開導覽。</p></div><button className="logout" onClick={onLogout}><LogOut size={16} />登出</button></section>
    <section className="kpis"><Kpi label="目前學期" value={status.data?.current_semester || '—'} hint={`${status.data?.semesters.length ?? 0} 個學期`} icon={<GraduationCap />} /><Kpi label="課程總數" value={String(status.data?.course_count ?? '—')} hint="所有已匯入學期" icon={<BookOpen />} /><Kpi label="GPA Records" value={String(status.data?.grade_records ?? '—')} hint="正式歷史資料" icon={<BarChart3 />} /><Kpi label="myNTUST" value={status.data?.myntust_configured ? '已設定' : '未設定'} hint="Backend-only provider" icon={<RefreshCw />} /></section>
    {notice && <div className={`admin-notice ${notice.type}`} >{notice.type === 'ok' ? <CheckCircle2 size={17} /> : <Info size={17} />}{notice.text}</div>}
    <section className="admin-grid"><article className="panel admin-action collector-import"><div className="action-icon amber"><Upload /></div><PanelTitle title="GPA 資料匯入" subtitle="匯入 NTUST GPA Collector 在正常瀏覽課程後產生的 sanitized JSON" /><form onSubmit={importCollector}>
      <label className="file-drop"><Upload size={19} /><span>{collectorFile?.name || '選擇 Collector .json 檔案'}</span><input key={collectorFile?.name || 'empty'} type="file" accept=".json,application/json" onChange={e => setCollectorFile(e.target.files?.[0] || null)} required /></label>
      <p className="admin-hint">只允許 Extension 匯出的 JSON；不要上傳 HAR、Network export、Copy as cURL 或任何登入資訊。</p>
      <button className="admin-primary" disabled={!collectorFile}>匯入 myNTUST Collector JSON</button>
    </form><div className="queue-generator"><PanelTitle title="GPA Collector Queue" subtitle="只包含選定學期、課號有效且 source_school = NTUST 的 unique course codes" />
      <label><span>Queue Semester</span><select value={semester} onChange={e => setSemester(e.target.value)}>{status.data?.semesters.map(item => <option key={item.code} value={item.code}>{item.display_name}</option>)}</select></label>
      {collectorQueue.data && <div className="queue-stats"><span>Course Offerings<b>{collectorQueue.data.course_offerings}</b></span><span>NTUST Offerings<b>{collectorQueue.data.ntust_offerings}</b></span><span>Unique NTUST Codes<b>{collectorQueue.data.unique_ntust_course_codes}</b></span></div>}
      <button className="admin-primary" disabled={!collectorQueue.data?.course_count} onClick={downloadCollectorQueue}>下載 Collector Queue</button>
    </div></article>
    <article className="panel admin-action"><div className="action-icon"><FileSpreadsheet /></div><PanelTitle title="匯入新學期 Excel" subtitle="檔案只在解析期間暫存，完成後立即移除" /><form onSubmit={doImport}>
      <label><span>學期</span><input value={semester} onChange={e => setSemester(e.target.value)} placeholder="例如 115-1" required /></label>
      <label className="file-drop"><Upload size={19} /><span>{file?.name || '選擇 .xlsx 檔案'}</span><input type="file" accept=".xlsx,.xlsm" onChange={e => setFile(e.target.files?.[0] || null)} required /></label>
      <label className="check"><input type="checkbox" checked={replace} onChange={e => setReplace(e.target.checked)} /><span>取代已存在的同學期 Course Offering</span></label>
      <button className="admin-primary" disabled={!file}>執行 Semester Import</button>
    </form></article>
    <article className="panel admin-action"><div className="action-icon amber"><RefreshCw /></div><PanelTitle title="同步 myNTUST GPA" subtitle="僅同步指定學期的台科課程，工作在 Backend 執行" />
      <label><span>同步學期</span><select value={semester} onChange={e => setSemester(e.target.value)}>{status.data?.semesters.map(item => <option key={item.code} value={item.code}>{item.display_name}</option>)}</select></label>
      <button className="admin-primary direct-sync-button" disabled={!status.data?.myntust_configured || !semester} onClick={startSync}>{status.data?.myntust_configured ? '開始直接 API 同步' : '直接 API 同步（未設定）'}</button>
      {!status.data?.myntust_configured && <p className="admin-hint">Server-side provider 目前需要官方支援的 credentials；主要 GPA 更新方式為 Collector JSON 匯入。</p>}
      {job.data && <div className="job"><div><b>同步工作 #{job.data.id}</b><span className={`job-status ${job.data.status}`}>{job.data.status}</span></div><div className="progress"><i style={{ width: `${progress}%` }} /></div><p>{job.data.processed} / {job.data.total} · 請求 {job.data.requests} · 新增 {job.data.inserted} · 更新 {job.data.updated} · 跳過 {job.data.skipped} · 無內容 {job.data.no_content} · 失敗 {job.data.failed}</p>{job.data.current_course && <small>目前：{job.data.current_course}</small>}{job.data.errors.length > 0 && <details><summary>查看錯誤</summary>{job.data.errors.map((error, i) => <div key={i}>{error}</div>)}</details>}</div>}
    </article></section>
    <article className="panel semester-list"><PanelTitle title="已匯入 Semester" subtitle="最新學期優先" />{status.data?.semesters.map(item => <div key={item.code}><span><b>{item.display_name}</b><small>{new Date(item.imported_at).toLocaleString('zh-TW')}</small></span><strong>{item.course_count} 門課</strong></div>)}</article>
  </div>
}

function Status({ name, value }: { name: string; value: string }) { const ok = value === '正常' || value === '已設定' || value === 'Fallback' || value === 'API' || value.startsWith('啟用'); return <article className="status-card"><i className={ok ? 'ok' : ''} /><span><small>{name}</small><b>{value}</b></span></article> }
function EmptyDatabase() { return <div className="empty database-empty"><Database size={32} /><h3>目前尚無課程資料</h3><p>請由管理者執行 <code>python scripts/import_semester.py</code> 建置學期資料。</p></div> }
function CourseSkeleton() { return <div className="skeleton-list">{[1,2,3,4,5].map(i => <div key={i}><i /><span /><b /></div>)}</div> }
function ErrorState({ message }: { message: string }) { return <div className="empty"><Info size={28} /><h3>無法讀取資料</h3><p>{message}</p></div> }

export default App
