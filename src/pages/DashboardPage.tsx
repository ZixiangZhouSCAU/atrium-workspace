import { Picker } from '../design-system/fields'
import { Action, FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { useEffect, type CSSProperties, useMemo, useState } from 'react'
import { Pencil, Trash2, Check, MapPin, Droplets, Wind, Image, Sparkles, CalendarRange } from 'lucide-react'
import { api, failure, type Dashboard, type Data } from '../api'
import { useI18n } from '../i18n'
import { BackgroundPicker, Card, Summary, landscape } from './DashboardSections'
import Modal from '../components/Modal'

function Segments({ labels, index, select }: { labels: string[]; index: number; select: (i: number) => void }) {
  return (
    <div className="bn-seg" style={{ '--seg-count': labels.length, '--seg-idx': index } as CSSProperties}>
      {labels.map((label, i) => (
        <Action key={i} aria-pressed={index === i} onClick={() => select(i)}>
          {label}
        </Action>
      ))}
    </div>
  )
}
const categories: Record<string, string> = {
  Research: '科研',
  Project: '项目',
  Study: '学习',
  Internship: '实习',
  Career: '求职',
  General: '常规',
}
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
        <path
          className="cloud-drift"
          d="M18 38h27a9 9 0 0 0 1-17.9A13 13 0 0 0 21 18a10 10 0 0 0-3 20Z"
          fill="#EFF6FF"
          stroke="currentColor"
          strokeWidth="2.2"
        />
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
      <path
        className="cloud-drift"
        d="M16 44h28a9 9 0 0 0 1-17.9A13 13 0 0 0 20 24a10 10 0 0 0-4 20Z"
        fill="#FFFFFF"
        stroke="currentColor"
        strokeWidth="2.2"
      />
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
  const clock24h = data.appearance?.clock24h !== false
  const [now, tick] = useState(new Date())
  const [ganttMode, setGanttMode] = useState<'day' | 'week'>('day')
  const [todoTab, setTodoTab] = useState<'active' | 'today' | 'done'>('active')
  const [modal, open] = useState('')
  const [editingTodo, setEditingTodo] = useState<Data | null>(null)
  const [busy, wait] = useState(false)
  const [city, setCity] = useState(weatherCity === '广州' ? 'Guangzhou' : weatherCity || 'Guangzhou')
  const [weather, setWeather] = useState<Data>({
    city: 'Guangzhou',
    temp: 18,
    humidity: 60,
    wind: 10,
    label: 'Partly Cloudy',
    icon: 'cloud-sun',
  })

  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<Record<string, boolean>>({})
  function toggle(item: Data) {
    const completed = !item.completed
    setPending((p) => ({ ...p, [item.id]: completed }))
    Promise.all([
      api('todos/' + item.id, 'PATCH', { completed }),
      new Promise((resolve) => setTimeout(resolve, 350)),
    ])
      .then(refresh)
      .catch(failure)
      .finally(() =>
        setPending((p) => {
          const next = { ...p }
          delete next[item.id]
          return next
        }),
      )
  }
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
    hour < 12
      ? t('Good Morning', '早上好')
      : hour < 18
        ? t('Good Afternoon', '下午好')
        : t('Good Evening', '晚上好')

  const tasks = useMemo(
    () =>
      todos
        .map((item): Data => {
          const start = parseDateTime(item.startAt, item.date).getTime()
          const end = parseDateTime(item.endAt, item.date, item.deadline || '10:30').getTime()
          return {
            ...item,
            start,
            end: Math.max(start, end),
            range: fmtShortRange(item.startAt, item.endAt, item.date, item.deadline),
          }
        })
        .sort((a, b) => a.start - b.start),
    [todos],
  )
  const midnight = Date.parse(today + 'T00:00')
  const todayTasks = tasks.filter((x) => x.start < midnight + 86400000 && x.end >= midnight)
  const done = todayTasks.filter((x) => x.completed).length
  const active = tasks.filter((x) => !x.completed)
  const list = todoTab === 'today' ? todayTasks : todoTab === 'active' ? active : tasks.filter((x) => x.completed)
  const events = data.events.filter((x) => x.date === today)
  const ms = now.getTime()
  const eventTasks = events.map((x): Data => {
    const start = Date.parse(today + 'T' + x.time.slice(0, 5))
    return { ...x, start, end: start + 59999, event: true, range: x.time }
  })
  const candidates = [...todayTasks.filter((x) => !x.completed), ...eventTasks]
  const live = candidates.find((x) => x.start <= ms && ms <= x.end)
  const focus = live || candidates.filter((x) => x.start > ms).sort((a, b) => a.start - b.start)[0]
  const mins = focus ? Math.ceil(((live ? focus.end : focus.start) - ms) / 60000) : 0
  const day = ganttMode === 'day'
  const start = midnight + (day ? 7 * 3600000 : 0)
  const span = day ? 16 * 3600000 : 7 * 86400000
  const pct = (v: number) => (100 * (v - start)) / span
  const nowPct = pct(ms)
  const bars = tasks.filter((x) => (x.end > start || x.start === start) && x.start < start + span)
  const ticks = day
    ? ['07:00', '11:00', '15:00', '19:00', '23:00']
    : Array.from({ length: 7 }, (_, i) => new Date(start + i * 86400000).toLocaleDateString('sv-SE').slice(5))
  function edit(item: Data | null = null) {
    setEditingTodo(item)
    open('todo')
  }
  const close = () => {
    open('')
    setEditingTodo(null)
  }

  const defaultStart = `${today}T${now.toTimeString().slice(0, 5)}`
  const oneHourLater = new Date(now.getTime() + 60 * 60000)
  const defaultEnd = `${oneHourLater.toLocaleDateString('sv-SE')}T${oneHourLater.toTimeString().slice(0, 5)}`

  return (
    <div className="bn-root">
      <div className="bn-grid">
        <Card index={0} kind="bn-focus">
          <div className="bn-live">
            <div className="bn-stack grow">
              <div className="bn-head">
                <span className="bn-row bn-title">
                  {live && <i className="bn-dot bn-pulse" />}
                  {live ? t('In progress', '正在推进') : focus ? t('Up next', '即将开始') : t('Today', '今日')}
                </span>
              </div>
              <strong className="truncate">
                {focus
                  ? focus.title
                  : todayTasks.length === 0
                    ? t('Ready to plan your day', '今日暂无排期，开启专注时刻')
                    : todayTasks.length === done
                      ? t('All clear for today', '今日排期已全部达成')
                      : t('Review unfinished tasks', '还有待办可继续推进')}
              </strong>
              <div className="bn-row flex-wrap">
                {focus && (
                  <>
                    {focus.range}
                    <em>
                      {live
                        ? t(mins + ' min left', '剩余 ' + mins + ' 分钟')
                        : t('In ' + mins + ' min', mins + ' 分钟后开始')}
                    </em>
                  </>
                )}
                {focus && !focus.event && (
                  <Button variant="secondary" size="sm" className="bn-action" isDisabled={focus.id in pending} onPress={() => toggle(focus)}>
                    {t('Complete', '完成')}
                  </Button>
                )}
                {!focus &&
                  (active.length
                    ? t(`${active.length} pending tasks in queue`, `清单中还有 ${active.length} 项待办可推进`)
                    : t('Use quick-add or schedule to plan blocks', '可在待办清单中回车记事，或点击下方新增时间块'))}
              </div>
            </div>
            <div className="bn-ring">
              <svg viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="44" />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  pathLength="100"
                  strokeDasharray="100"
                  strokeDashoffset={100 - (100 * done) / (todayTasks.length || 1)}
                />
              </svg>
              <b>
                {done}/{todayTasks.length}
              </b>
              {t('Done', '今日完成')}
            </div>
          </div>
          <div className="bn-line">
            <Segments
              labels={[t('Today', '今日'), t('Next 7 days', '未来 7 天')]}
              index={day ? 0 : 1}
              select={(i) => setGanttMode(i ? 'week' : 'day')}
            />
            <Button variant="secondary" size="sm" className="bn-action" onPress={() => edit()}>
              + {t('Schedule', '新增排期')}
            </Button>
          </div>
          <div className="bn-chart">
            <div className="bn-axis">
              {ticks.map((v, i) => (
                <span
                  key={v}
                  style={{
                    left: (day ? i * 25 : ((i + 0.5) * 100) / 7) + '%',
                    translate: '-' + (day ? i * 25 : 50) + '%',
                  }}
                >
                  {v}
                </span>
              ))}
            </div>
            <div className="bn-tracks" style={{ '--step': day ? '25%' : '14.285714%' } as CSSProperties}>
              {nowPct >= 0 && nowPct <= 100 && (
                <div className="bn-scale">
                  {' '}
                  <div className="bn-now" style={{ left: nowPct + '%' }}>
                    <i className="bn-dot bn-pulse" />
                  </div>
                </div>
              )}
              {!bars.length && (
                <div className="py-10 text-center">{t('No tasks in this window', '此时段暂无排期')}</div>
              )}
              {bars.map((x) => {
                const left = Math.max(0, pct(x.start))
                const end = Math.max(x.start + 25 * 60000, x.end)
                const width = Math.max(day ? 3 : 2, Math.min(100, pct(end)) - left)

                return (
                  <Action
                    key={x.id}
                    className="bn-track"
                    data-kind={x.completed ? 'done' : x.category}
                    title={x.title + ' · ' + x.range}
                    onClick={() => edit(x)}
                  >
                    <span className="truncate">{x.title}</span>
                    <span className="bn-lane">
                      <i style={{ left: Math.min(left, 100 - width) + '%', width: width + '%' }} />
                    </span>
                  </Action>
                )
              })}
            </div>
          </div>
          {!!events.length && (
            <div className="bn-events">
              {events.map((x) => (
                <em key={x.id}>
                  {x.time} · {x.title}
                </em>
              ))}
            </div>
          )}
        </Card>
        <Card index={1} kind="bn-reminders">
          <div className="bn-head">
            <span className="bn-title">
              {t('Reminders', '待办清单')} <em>{active.length}</em>
            </span>
            <Segments
              labels={[t('Pending', '待完成'), t('Today', '今日'), t('Done', '已完成')]}
              index={['active', 'today', 'done'].indexOf(todoTab)}
              select={(i) => setTodoTab((['active', 'today', 'done'] as const)[i])}
            />
          </div>
          <form
            className="bn-add"
            onSubmit={(e) => {
              e.preventDefault()
              if (!draft.trim() || busy) return
              wait(true)
              api('todos', 'POST', {
                title: draft.trim(),
                date: today,
                deadline: defaultEnd.slice(11),
                startAt: defaultStart.replace('T', ' '),
                endAt: defaultEnd.replace('T', ' '),
                category: 'General',
              })
                .then(() => {
                  setDraft('')
                  setTodoTab('active')
                  refresh()
                })
                .catch(failure)
                .finally(() => wait(false))
            }}
          >
            <FieldInput
              disabled={busy}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('Add a task and press Enter', '添加今日待办，回车直达…')}
            />
            <Action type="button" title={t('Schedule', '新增排期')} onClick={() => edit()}>
              <CalendarRange size={17} />
            </Action>
          </form>
          <div className="bn-list">
            {list.map((x) => {
              const checked = pending[x.id] ?? !!x.completed
              return (
                <div className="bn-row bn-item" key={x.id}>
                  <Action
                    role="checkbox"
                    aria-label={x.title}
                    aria-checked={checked}
                    disabled={x.id in pending}
                    onClick={() => toggle(x)}
                  >
                    <span>
                      <Check size={13} />
                    </span>
                  </Action>
                  <div className="grow truncate">
                    <b>{x.title}</b>
                    <div>
                      {x.range} · {lang === 'zh' ? categories[x.category] || x.category : x.category}
                    </div>
                  </div>
                  <Action aria-label={t('Edit', '编辑')} onClick={() => edit(x)}>
                    <Pencil size={15} />
                  </Action>
                  <Action
                    aria-label={t('Delete', '删除') + ' ' + x.title}
                    onClick={() =>
                      api('todos/' + x.id, 'DELETE')
                        .then(refresh)
                        .catch(failure)
                    }
                  >
                    <Trash2 size={15} />
                  </Action>
                </div>
              )
            })}
            {!list.length && (
              <div className="bn-empty">
                <span className="bn-empty-icon">
                  <Check size={18} />
                </span>
                {t('No tasks here', '当前筛选下暂无待办')}
              </div>
            )}
          </div>
        </Card>
        <Card
          kind={'bn-sky ' + (hour < 12 ? 'bn-am' : hour < 18 ? 'bn-pm' : 'bn-night')}
          index={2}
          style={{
            backgroundImage: 'linear-gradient(var(--sky),#ffffffb0),' + landscape(data.appearance?.heroBg),
          }}
        >
          <div className="bn-head">
            <span className="bn-title grow truncate">
              {greeting}, {data.userName}
            </span>
            <Action title={t('Background', '更换背景')} onClick={() => open('background')}>
              <Image size={16} />
            </Action>
          </div>
          <div className="bn-line">
            <em>
              {graduationDays == null
                ? t('Set Graduation Date', '设置毕业日期')
                : graduationDays < 0
                  ? t(`Graduated ${-graduationDays}d ago`, `已毕业 ${-graduationDays} 天`)
                  : t(`${graduationDays}d to Graduation`, `距毕业 ${graduationDays} 天`)}
            </em>
            {onOpenAssistant && (
              <Button variant="secondary" size="sm" className="bn-row bn-ask" onPress={onOpenAssistant}>
                <Sparkles size={14} />
                {t('Ask AI', '问 AI')}
              </Button>
            )}
          </div>
          <div className="bn-time">
            {hhmm}
            <small>
              :{sec} {ampm}
            </small>
          </div>
          <div>
            {now.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </div>
          <div className="bn-weather">
            <div className="bn-city">
              <Picker
                aria-label={t('Select weather city', '选择城市')}

                value={city}
                onChange={(e) => {
                  const next = e.target.value
                  setCity(next)
                  api('settings', 'PATCH', { weatherCity: next }).catch(() => {})
                }}
              >
                {[
                  'Guangzhou',
                  'Chongqing',
                  'Shanghai',
                  'Beijing',
                  'Shenzhen',
                  'Hangzhou',
                  'Chengdu',
                  'Wuhan',
                  'Nanjing',
                ].map((c) => (
                  <option key={c} value={c}>
                    {lang === 'zh' ? CITY_ZH[c] || c : c}
                  </option>
                ))}
              </Picker>
              <span> {lang === 'zh' ? WEATHER_ZH[weather.label] || weather.label : weather.label}</span>
            </div>
            <div className="bn-row">
              {' '}
              <WeatherGlyph icon={weather.icon} />
              <strong>{weather.temp}°C</strong>
            </div>
            <div className="bn-metrics">
              <span className="bn-row">
                <Droplets size={14} />
                {weather.humidity}%
              </span>
              <span className="bn-row">
                <Wind size={14} />
                {weather.wind} km/h
              </span>
            </div>
          </div>
        </Card>
        <Summary data={data} refresh={refresh} />
      </div>
      {modal === 'background' && (
        <BackgroundPicker current={data.appearance?.heroBg} refresh={refresh} close={close} />
      )}

      {modal === 'todo' && (
        <Modal
          title={editingTodo ? t('Edit Scheduled Task', '编辑待办排期') : t('Schedule New Task', '新增待办排期')}
          close={close}
        >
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
              if (endAt <= startAt) return alert(t('End time must be after start time.', '结束时间须晚于开始时间'))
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
                  if (!editingTodo) setDraft('')
                  refresh()
                  close()
                })
                .catch(failure)
                .finally(() => wait(false))
            }}
          >
            <label>
              {t('Task Title', '任务名称')}
              <FieldInput
                name="title"
                autoFocus
                required
                defaultValue={editingTodo?.title ?? draft}
                placeholder={t('e.g. Run 3DGS ablation across test plots', '例如：完成 3DGS 消融实验表格核对')}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                {t('Start Time (Exact Minute)', '开始时间（精确到分钟）')}
                <FieldInput
                  type="datetime-local"
                  name="startAt"
                  required
                  defaultValue={
                    editingTodo ? toDatetimeLocal(editingTodo.startAt, editingTodo.date, '09:00') : defaultStart
                  }
                />
              </label>
              <label>
                {t('End Time (Exact Minute)', '结束时间（精确到分钟）')}
                <FieldInput
                  type="datetime-local"
                  name="endAt"
                  required
                  defaultValue={
                    editingTodo
                      ? toDatetimeLocal(editingTodo.endAt, editingTodo.date, editingTodo.deadline || '10:30')
                      : defaultEnd
                  }
                />
              </label>
            </div>
            <label>
              {t('Category', '分类')}
              <Picker aria-label="任务类别" name="category" defaultValue={editingTodo?.category || 'Research'}>
                {['Research', 'Project', 'Study', 'Internship', 'Career', 'General'].map((c) => (
                  <option key={c} value={c}>
                    {lang === 'zh' ? categories[c] : c}
                  </option>
                ))}
              </Picker>
            </label>
            <Button variant="primary" type="submit" className="primary" isDisabled={busy}>
              {editingTodo ? t('Save Changes', '保存修改') : t('Add to Tasks & Gantt', '添加排期')}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  )
}
