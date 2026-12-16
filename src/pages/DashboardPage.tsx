import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, RefreshCw, MapPin, Droplets, Wind, Image, Sparkles, Clock, CalendarRange } from 'lucide-react'
import { api, failure, money, type Dashboard, type Data } from '../api'
import { useI18n } from '../i18n'
import { BackgroundPicker, FinanceOverview, DiaryBook, landscape } from './DashboardSections'
import Modal from '../components/Modal'

const QUOTES = [
  {
    en: 'Slow, deliberate progress compounds into unmistakable mastery.',
    zh: '行远自迩，登高自卑；每一寸克制的积累都会汇成复利。',
    authorEn: 'Field Notes',
    authorZh: '书斋札记',
  },
  {
    en: 'What is past is prologue; keep your compass steady toward the horizon.',
    zh: '凡是过往，皆为序章；稳住航向，奔赴下一程山海。',
    authorEn: 'William Shakespeare',
    authorZh: '莎士比亚',
  },
  {
    en: 'Clarity comes from action, not from endless rehearsal in thought.',
    zh: '清晰源于行动，而非无休止的空想与犹豫。',
    authorEn: 'Marie Forleo',
    authorZh: '玛丽·弗莱奥',
  },
  {
    en: 'Seek truth from facts, and build things that endure.',
    zh: '实事求是，做经得起时间检验的研究与作品。',
    authorEn: 'Studio Maxim',
    authorZh: '治学箴言',
  },
  {
    en: 'Discipline is remembering what you want most over what you want right now.',
    zh: '自律是牢记你最想要的未来，而非眼前的片刻安逸。',
    authorEn: 'Abraham Lincoln',
    authorZh: '亚伯拉罕·林肯',
  },
  {
    en: 'Small daily improvements over time lead to extraordinary results.',
    zh: '每日微小而持续的精进，终将造就非凡的结果。',
    authorEn: 'Robin Sharma',
    authorZh: '罗宾·夏玛',
  },
  {
    en: 'Stay curious, stay rigorous, and let the craft speak for itself.',
    zh: '保持好奇，保持严谨，让作品本身替你发声。',
    authorEn: 'Academic Journal',
    authorZh: '科研手记',
  },
]

function WeatherGlyph({ icon }: { icon: string }) {
  if (icon === 'sun') {
    return (
      <svg className="weather-svg" viewBox="0 0 64 64" fill="none">
        <g className="sun-rays" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line key={deg} x1="32" y1="6" x2="32" y2="12" transform={`rotate(${deg} 32 32)`} />
          ))}
        </g>
        <circle cx="32" cy="32" r="12" fill="#DBEAFE" stroke="currentColor" strokeWidth="2.3" />
      </svg>
    )
  }
  if (icon === 'rain') {
    return (
      <svg className="weather-svg" viewBox="0 0 64 64" fill="none">
        <path className="cloud-drift" d="M18 38h27a9 9 0 0 0 1-17.9A13 13 0 0 0 21 18a10 10 0 0 0-3 20Z" fill="#EFF6FF" stroke="currentColor" strokeWidth="2.2" />
        <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="23" y1="45" x2="20" y2="53" />
          <line x1="33" y1="45" x2="30" y2="55" />
          <line x1="43" y1="45" x2="40" y2="53" />
        </g>
      </svg>
    )
  }
  return (
    <svg className="weather-svg" viewBox="0 0 64 64" fill="none">
      <circle cx="42" cy="21" r="8" fill="#DBEAFE" stroke="currentColor" strokeWidth="2.2" />
      <path className="cloud-drift" d="M16 44h28a9 9 0 0 0 1-17.9A13 13 0 0 0 20 24a10 10 0 0 0-4 20Z" fill="#FFFFFF" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  )
}

function parseDateTime(str?: string, fallbackDate?: string, fallbackTime = '09:00') {
  if (str && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(str)) return new Date(str.replace(' ', 'T'))
  return new Date(`${fallbackDate || new Date().toLocaleDateString('sv-SE')}T${fallbackTime}`)
}

function fmtShortRange(startAt?: string, endAt?: string, date?: string, deadline?: string) {
  const s = startAt || `${date || ''} 09:00`
  const e = endAt || `${date || ''} ${deadline || '10:00'}`
  if (s.slice(0, 10) === e.slice(0, 10)) return `${s.slice(5, 10)} · ${s.slice(11, 16)}–${e.slice(11, 16)}`
  return `${s.slice(5, 16)} → ${e.slice(5, 16)}`
}

function toDatetimeLocal(str?: string, fallbackDate?: string, fallbackTime = '09:00') {
  if (str && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(str)) return str.replace(' ', 'T').slice(0, 16)
  return `${fallbackDate || new Date().toLocaleDateString('sv-SE')}T${fallbackTime}`
}

const CITY_ZH: Record<string, string> = {
  Guangzhou: '广州',
  Chongqing: '重庆',
  Shanghai: '上海',
  Beijing: '北京',
  Shenzhen: '深圳',
  Hangzhou: '杭州',
  Chengdu: '成都',
  Wuhan: '武汉',
  Nanjing: '南京',
}
const WEATHER_ZH: Record<string, string> = {
  'Clear Sky': '晴朗',
  'Partly Cloudy': '多云',
  Overcast: '阴天',
  'Light Rain': '小雨',
  Rain: '降雨',
  Showers: '阵雨',
  Thunderstorm: '雷阵雨',
  Foggy: '有雾',
}

export default function DashboardPage({
  data,
  refresh,
  onOpenAssistant,
}: {
  data: Dashboard
  refresh: () => void
  onOpenAssistant?: () => void
}) {
  const { lang, t } = useI18n()
  const { today, graduationDays, todos, weatherCity } = data
  const clock24h = (data as any).appearance?.clock24h !== false
  const [now, tick] = useState(new Date())
  const [ganttMode, setGanttMode] = useState<'day' | 'week'>('week')
  const [todoTab, setTodoTab] = useState<'active' | 'today' | 'done'>('active')
  const [modal, open] = useState('')
  const [editingTodo, setEditingTodo] = useState<Data | null>(null)
  const [busy, wait] = useState(false)
  const [city, setCity] = useState(weatherCity === '广州' ? 'Guangzhou' : weatherCity || 'Guangzhou')
  const [weather, setWeather] = useState<Data>({ city: 'Guangzhou', temp: 18, humidity: 60, wind: 10, label: 'Partly Cloudy', icon: 'cloud-sun' })

  const dayOfYear = Math.floor((Date.parse(today) - Date.parse(today.slice(0, 4) + '-01-01')) / 86400000)
  const [quoteIdx, setQuoteIdx] = useState(Math.abs(dayOfYear) % QUOTES.length)

  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    api<Data>('weather?city=' + encodeURIComponent(city))
      .then(setWeather)
      .catch(() => {})
  }, [city])

  const hhmm = clock24h
    ? now.toTimeString().slice(0, 5)
    : now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).replace(/\s?[AP]M/, '')
  const ampm = clock24h ? '' : now.getHours() >= 12 ? 'PM' : 'AM'
  const sec = now.toTimeString().slice(6, 8)
  const hour = now.getHours()
  const greeting =
    hour < 12 ? t('Good Morning', '早上好') : hour < 18 ? t('Good Afternoon', '下午好') : t('Good Evening', '晚上好')
  const quote = QUOTES[quoteIdx]

  const filteredTodos = useMemo(() => {
    if (todoTab === 'done') return todos.filter((t) => t.completed)
    if (todoTab === 'today') return todos.filter((t) => (t.startAt || t.date).slice(0, 10) === today || (t.endAt || t.date).slice(0, 10) === today)
    return todos.filter((t) => !t.completed)
  }, [todos, todoTab, today])

  const ganttWindow = useMemo(() => {
    if (ganttMode === 'day') {
      const start = new Date(`${today}T07:00:00`).getTime()
      const end = new Date(`${today}T23:00:00`).getTime()
      const ticks = ['07:00', '11:00', '15:00', '19:00', '23:00']
      return { start, end, ticks }
    }
    const start = new Date(`${today}T00:00:00`).getTime()
    const end = start + 7 * 86400000
    const ticks = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start + i * 86400000)
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    })
    return { start, end, ticks }
  }, [ganttMode, today])

  const ganttTasks = useMemo(() => {
    const span = ganttWindow.end - ganttWindow.start
    return todos
      .map((t) => {
        const s = parseDateTime(t.startAt, t.date, '09:00').getTime()
        const eRaw = parseDateTime(t.endAt, t.date, t.deadline || '10:30').getTime()
        const e = Math.max(eRaw, s + 20 * 60000)
        if (e < ganttWindow.start || s > ganttWindow.end) return null
        const leftPct = Math.max(0, ((s - ganttWindow.start) / span) * 100)
        const rightPct = Math.min(100, ((e - ganttWindow.start) / span) * 100)
        const widthPct = Math.max(4, rightPct - leftPct)
        const mins = Math.round((e - s) / 60000)
        const durLabel = mins >= 60 ? `${(mins / 60).toFixed(mins % 60 === 0 ? 0 : 1)}h` : `${mins}m`
        return { ...t, leftPct, widthPct, durLabel, startMs: s, endMs: e }
      })
      .filter(Boolean)
      .sort((a: any, b: any) => Number(Boolean(a.completed)) - Number(Boolean(b.completed)) || a.startMs - b.startMs || a.endMs - b.endMs) as Array<Data & { leftPct: number; widthPct: number; durLabel: string }>
  }, [todos, ganttWindow])

  const nowPct = useMemo(() => {
    const t = now.getTime()
    if (t < ganttWindow.start || t > ganttWindow.end) return null
    return ((t - ganttWindow.start) / (ganttWindow.end - ganttWindow.start)) * 100
  }, [now, ganttWindow])

  const close = () => {
    open('')
    setEditingTodo(null)
  }

  const defaultStart = `${today}T${now.toTimeString().slice(0, 5)}`
  const oneHourLater = new Date(now.getTime() + 60 * 60000)
  const defaultEnd = `${oneHourLater.toLocaleDateString('sv-SE')}T${oneHourLater.toTimeString().slice(0, 5)}`

  return (
    <div className="dash-editorial">
      {/* Editorial Decorative Masthead Band */}
      <div className="masthead-band" style={{ backgroundImage: landscape(data.appearance?.heroBg) }}>
        <div className="masthead-col">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-serif-formal text-[17px] font-semibold text-[var(--ink)]">
              {greeting}, {data.userName}
            </span>
            <span className="graduation-info">
              {graduationDays == null
                ? t('Set Graduation Date', '设置毕业日期')
                : graduationDays < 0
                  ? t(`Graduated ${-graduationDays}d ago`, `已毕业 ${-graduationDays} 天`)
                  : t(`${graduationDays}d to Graduation`, `距毕业 ${graduationDays} 天`)}
            </span>
          </div>
          <div className="clock-time tabular-nums">
            <span>{hhmm}</span>
            <span className="clock-sec">:{sec}</span>
            {ampm && <span className="text-sm font-sans font-semibold text-[var(--muted)] ml-1">{ampm}</span>}
          </div>
          <div className="text-xs text-[var(--muted)] flex items-center gap-3 flex-wrap">
            <span>
              {new Date(today + 'T12:00').toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
            <button className="change-landscape" onClick={() => open('background')}>
              <Image size={14} /> {t('Background', '更换背景')}
            </button>
            {onOpenAssistant && (
              <button
                className="inline-flex items-center gap-1 text-[#2563EB] font-semibold px-2.5 py-0.5 rounded-md bg-white/80 backdrop-blur border border-[#BFDBFE]"
                onClick={onOpenAssistant}
              >
                <Sparkles className="!w-3.5 !h-3.5" /> {t('Ask AI', '问 AI')}
              </button>
            )}
          </div>
        </div>

        <div className="masthead-col">
          <div className="flex items-center gap-1.5 flex-wrap">
            <MapPin className="!w-4 !h-4 text-[#2563EB] flex-none" />
            <select
              aria-label="Select weather city"
              className="text-sm font-serif-formal font-semibold border border-[var(--line)] rounded-lg px-2 py-0.5 bg-white/80 text-[var(--ink)] max-w-full"
              value={city}
              onChange={(e) => {
                const next = e.target.value
                setCity(next)
                api('settings', 'PATCH', { weatherCity: next }).catch(() => {})
              }}
            >
              {['Guangzhou', 'Chongqing', 'Shanghai', 'Beijing', 'Shenzhen', 'Hangzhou', 'Chengdu', 'Wuhan', 'Nanjing'].map((c) => (
                <option key={c} value={c}>
                  {lang === 'zh' ? CITY_ZH[c] || c : c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3">
            <WeatherGlyph icon={weather.icon} />
            <div>
              <div className="font-serif-formal text-[34px] leading-none font-bold tabular-nums">{weather.temp}°C</div>
              <div className="text-xs text-[var(--muted)] mt-1">{lang === 'zh' ? WEATHER_ZH[weather.label] || weather.label : weather.label}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-[var(--muted)] tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Droplets className="!w-3.5 !h-3.5" /> {weather.humidity}%
            </span>
            <span className="inline-flex items-center gap-1">
              <Wind className="!w-3.5 !h-3.5" /> {weather.wind} km/h
            </span>
          </div>
        </div>

        <div className="masthead-col">
          <blockquote className="quote-editorial">“{lang === 'zh' ? quote.zh : quote.en}”</blockquote>
          <div className="flex items-center justify-between text-xs text-[var(--muted)] mt-1">
            <span className="font-serif-formal">— {lang === 'zh' ? quote.authorZh : quote.authorEn}</span>
            <button
              className="p-1.5 rounded-lg bg-white/75 backdrop-blur border border-[var(--line)] text-[var(--muted)]"
              title={t('Next quote', '换一句')}
              onClick={() => setQuoteIdx((i) => (i + 1) % QUOTES.length)}
            >
              <RefreshCw className="!w-3.5 !h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <FinanceOverview data={data} refresh={refresh} />

      {/* Main Split: Minute-Accurate Gantt Chart + Multi-Day Tasks */}
      <div className="editorial-split">
        <div className="editorial-panel">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="inline-flex items-center !justify-start gap-2">
                <CalendarRange className="!w-4.5 !h-4.5 text-[#2563EB]" />
                <span>{t('Task Gantt Timeline', '任务甘特时间轴')}</span>
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <div className="seg-tabs">
                <button aria-pressed={ganttMode === 'day'} onClick={() => setGanttMode('day')}>
                  {t('Today', '今日')}
                </button>
                <button aria-pressed={ganttMode === 'week'} onClick={() => setGanttMode('week')}>
                  {t('Next 7 Days', '未来 7 天')}
                </button>
              </div>
              <button
                className="primary inline-flex items-center gap-1 text-xs !py-1.5 !px-3"
                onClick={() => {
                  setEditingTodo(null)
                  open('todo')
                }}
              >
                <Plus className="!w-3.5 !h-3.5" /> {t('Schedule', '新增排期')}
              </button>
            </div>
          </div>

          <div className="gantt-wrap">
            <div className="gantt-axis tabular-nums" style={{ gridTemplateColumns: `repeat(${ganttWindow.ticks.length - 1}, 1fr)` }}>
              {ganttWindow.ticks.slice(0, -1).map((tickLbl) => (
                <span key={tickLbl}>{tickLbl}</span>
              ))}
            </div>

            <div className="gantt-rows">
              {!ganttTasks.length && (
                <div className="py-10 text-center text-sm text-[var(--muted)]">
                  {t('No scheduled tasks', '暂无排期')}
                </div>
              )}
              {ganttTasks.map((t) => (
                <div className="gantt-row" key={t.id}>
                  <button
                    className={`gantt-label text-left ${t.completed ? 'done' : ''}`}
                    title={`${t.title} (${fmtShortRange(t.startAt, t.endAt, t.date, t.deadline)})`}
                    onClick={() => {
                      setEditingTodo(t)
                      open('todo')
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] flex-none" />
                    <span className="truncate">{t.title}</span>
                  </button>
                  <div className="gantt-track">
                    {ganttWindow.ticks.slice(1, -1).map((_, idx) => (
                      <span
                        key={idx}
                        className="gantt-gridline"
                        style={{ left: `${((idx + 1) / (ganttWindow.ticks.length - 1)) * 100}%` }}
                      />
                    ))}
                    {nowPct !== null && <span className="gantt-now" style={{ left: `${nowPct}%` }} title={`Current time ${hhmm}`} />}
                    <div
                      className={`gantt-bar ${t.completed ? 'done' : ''}`}
                      style={{ left: `${t.leftPct}%`, width: `${t.widthPct}%` }}
                      title={`${t.title}\n${fmtShortRange(t.startAt, t.endAt, t.date, t.deadline)} (${t.durLabel})`}
                      onClick={() => {
                        setEditingTodo(t)
                        open('todo')
                      }}
                    >
                      {t.durLabel}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="editorial-panel">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <h2 className="inline-flex items-center !justify-start gap-2 whitespace-nowrap">
              <Clock className="!w-4.5 !h-4.5 text-[#2563EB]" />
              <span>{t('All Tasks', '全部待办')}</span>
            </h2>
            <div className="seg-tabs">
              <button className="!px-2.5 text-xs" aria-pressed={todoTab === 'active'} onClick={() => setTodoTab('active')}>
                {t(`Active (${todos.filter((x) => !x.completed).length})`, `待完成 (${todos.filter((x) => !x.completed).length})`)}
              </button>
              <button className="!px-2.5 text-xs" aria-pressed={todoTab === 'today'} onClick={() => setTodoTab('today')}>
                {t('Today', '今日')}
              </button>
              <button className="!px-2.5 text-xs" aria-pressed={todoTab === 'done'} onClick={() => setTodoTab('done')}>
                {t('Done', '已完成')}
              </button>
            </div>
          </div>

          <div className="tasks">
            {filteredTodos.map((item) => (
              <div className="task" key={item.id}>
                <label className={item.completed ? 'done' : ''}>
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={(e) => api('todos/' + item.id, 'PATCH', { completed: e.target.checked }).then(refresh).catch(failure)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium leading-snug">{item.title}</div>
                    <small className="tabular-nums text-[12px]">
                      {fmtShortRange(item.startAt, item.endAt, item.date, item.deadline)} · {item.category || t('General', '常规')}
                    </small>
                  </div>
                </label>
                <button
                  aria-label={t('Edit schedule', '编辑排期')}
                  className="text-xs px-1.5 py-0.5 text-[#2563EB]"
                  onClick={() => {
                    setEditingTodo(item)
                    open('todo')
                  }}
                >
                  {t('Edit', '编辑')}
                </button>
                <button aria-label={'Delete ' + item.title} onClick={() => api('todos/' + item.id, 'DELETE').then(refresh).catch(failure)}>
                  <Trash2 />
                </button>
              </div>
            ))}
            {!filteredTodos.length && <small className="block py-6 text-center">{t('No tasks in this view', '当前筛选下暂无待办')}</small>}
          </div>
        </div>
      </div>

      <DiaryBook data={data} refresh={refresh} />
      {modal === 'background' && <BackgroundPicker current={data.appearance?.heroBg} refresh={refresh} close={close} />}

      {modal === 'todo' && (
        <Modal title={editingTodo ? t('Edit Scheduled Task', '编辑待办排期') : t('Schedule New Task', '新增待办排期')} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              const title = String(fd.get('title') || '').trim()
              const startLocal = String(fd.get('startAt') || defaultStart)
              const endLocal = String(fd.get('endAt') || defaultEnd)
              const category = String(fd.get('category') || 'General')
              const startAt = startLocal.replace('T', ' ')
              const endAt = endLocal.replace('T', ' ')
              if (endAt < startAt) return alert('End time must be after start time.')
              wait(true)
              api(editingTodo ? 'todos/' + editingTodo.id : 'todos', editingTodo ? 'PATCH' : 'POST', {
                title,
                date: startAt.slice(0, 10),
                deadline: endAt.slice(11, 16),
                startAt,
                endAt,
                category,
              })
                .then(() => {
                  refresh()
                  close()
                })
                .catch(failure)
                .finally(() => wait(false))
            }}
          >
            <label>
              {t('Task Title', '任务名称')}
              <input
                name="title"
                autoFocus
                required
                defaultValue={editingTodo?.title || ''}
                placeholder={t('e.g. Run 3DGS ablation across test plots', '例如：完成 3DGS 消融实验表格核对')}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                {t('Start Time (Exact Minute)', '开始时间（精确到分钟）')}
                <input
                  type="datetime-local"
                  name="startAt"
                  required
                  defaultValue={editingTodo ? toDatetimeLocal(editingTodo.startAt, editingTodo.date, '09:00') : defaultStart}
                />
              </label>
              <label>
                {t('End Time (Exact Minute)', '结束时间（精确到分钟）')}
                <input
                  type="datetime-local"
                  name="endAt"
                  required
                  defaultValue={editingTodo ? toDatetimeLocal(editingTodo.endAt, editingTodo.date, editingTodo.deadline || '10:30') : defaultEnd}
                />
              </label>
            </div>
            <label>
              Category
              <select name="category" defaultValue={editingTodo?.category || 'Research'}>
                {['Research', 'Project', 'Study', 'Internship', 'Career', 'General'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" disabled={busy}>
              {editingTodo ? 'Save Changes' : 'Add to Tasks & Gantt'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
