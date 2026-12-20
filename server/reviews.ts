import { randomUUID } from 'node:crypto'
import { assistantChat } from './ai.ts'
import { day, rows, save, workspace } from './db.ts'

const cadences = ['daily', 'weekly', 'monthly'] as const
type Cadence = typeof cadences[number]
type Schedule = Record<Cadence, boolean> & {
  time: string; model: boolean; target: string; lang: 'zh' | 'en'
}
type Stored = Schedule & { starts: Record<Cadence, string>; revision: string }

// Private to each user's SQLite database. Backup imports cannot grant consent.
function storage() {
  const {db} = workspace()
  db.exec(`CREATE TABLE IF NOT EXISTS review_schedule (id INTEGER PRIMARY KEY, config TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS review_history (period TEXT PRIMARY KEY, journal INTEGER NOT NULL)`)
  return db
}
function current(): Stored | undefined {
  const config = storage().prepare('SELECT config FROM review_schedule WHERE id=1').get()?.config
  return config ? JSON.parse(String(config)) : undefined
}
function modelTarget() {
  const cfg = rows('settings')[0] || {}
  try {
    const url = new URL(cfg.baseUrl)
    if (!cfg.apiKey && !['localhost','127.0.0.1'].includes(url.hostname)) return ''
    return cfg.model + ' · ' + url.origin
  } catch { return '' }
}
export function reviewSettings() {
  const config = current()
  const target = modelTarget()
  return {
    daily: !!config?.daily, weekly: !!config?.weekly, monthly: !!config?.monthly,
    time: config?.time || '21:00', lang: config?.lang || 'zh',
    model: !!config?.model && !!target && target === config.target, target,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}
export function resetReviews() {
  storage().exec('DELETE FROM review_schedule; DELETE FROM review_history')
}
export function configureReviews(input: Schedule, now = new Date()) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time) ||
      [...cadences, 'model' as const].some(k => typeof input[k] !== 'boolean') ||
      (input.model && (!input.target || input.target !== modelTarget()))) throw Error('Invalid review settings')
  const prev = current()
  const starts = Object.fromEntries(cadences.map(k => [k, prev?.[k] ? prev.starts[k] : day(0,now)]))
  const {daily, weekly, monthly, time, model} = input
  const config = {daily, weekly, monthly, time, model, target: modelTarget(), lang: input.lang === 'en' ? 'en' : 'zh', starts, revision: randomUUID()}
  storage().prepare('INSERT OR REPLACE INTO review_schedule VALUES (1, ?)').run(JSON.stringify(config))
  return reviewSettings()
}

// Catch up only the latest due period for each cadence.
export function periodAt(kind: Cadence, time: string, now: Date) {
  const end = new Date(now)
  if (now.toTimeString().slice(0,5) < time) end.setDate(end.getDate()-1)
  if (kind === 'weekly') end.setDate(end.getDate() - end.getDay())
  if (kind === 'monthly' && day(1,end).slice(-2) !== '01') end.setDate(0)
  return {end: day(0,end), start: day(kind === 'weekly' ? -6 : kind === 'monthly' ? 1-end.getDate() : 0,end)}
}

const running = new WeakSet<object>()
export async function runReviews(now = new Date()) {
  const ws = workspace()
  if (running.has(ws)) return
  const config = current()
  if (!config) return
  running.add(ws)
  ws.active++ // Keep the authenticated cloud workspace alive across model awaits.
  try {
    const en = config.lang === 'en'
    const names = en ? ['Daily review','Weekly review','Monthly goals'] : ['每日整理','每周复盘','月度目标检查']
    for (const [i,kind] of cadences.entries()) {
      if (!config[kind]) continue
      const {start,end} = periodAt(kind, config.time, now)
      const period = kind + '/' + end
      if (end < config.starts[kind] || ws.db.prepare('SELECT 1 FROM review_history WHERE period=?').get(period)) continue
      // Only aggregate counts leave this function. No record contents, names or IDs.
      const counts = ws.db.prepare(`SELECT
        (SELECT COUNT(*) FROM todos WHERE date BETWEEN ?1 AND ?2) AS tasks,
        (SELECT COUNT(*) FROM todos WHERE date BETWEEN ?1 AND ?2 AND completed=1) AS done,
        (SELECT COUNT(*) FROM papers WHERE substr(lastReadAt,1,10) BETWEEN ?1 AND ?2) AS papers,
        (SELECT COUNT(*) FROM projects WHERE substr(updatedAt,1,10) BETWEEN ?1 AND ?2) AS projects`).get({'?1': start, '?2': end})!
      const summary = en
        ? `Tasks completed: ${counts.done}/${counts.tasks} · Papers last read: ${counts.papers} · Projects updated: ${counts.projects}`
        : `任务完成 ${counts.done}/${counts.tasks} · 最近阅读论文 ${counts.papers} 篇 · 更新项目 ${counts.projects} 个`
      const title = names[i] + ' · ' + end
      let body = en ? 'Which result can you verify? What needs follow-up?' : '哪些成果可以核实？下一步要补充哪些证据？'
      let engine = en ? 'Workspace' : '工作台统计'
      if (config.model && config.target && config.target === modelTarget()) {
        const result = await assistantChat({
          scoped:true, scheduled:true, mode:'api', lang:config.lang, sources:[summary],
          message: title + (en ? '. Suggest one concrete next action using only these counts. No invented results.' : '。只根据这些统计给出一个可执行的下一步建议，不推断未提供的成果或目标。')
        })
        if (result.engine !== 'Workspace') {
          body = result.answer
          engine = result.engine
        }
      }
      if (current()?.revision !== config.revision) return
      ws.db.exec('BEGIN IMMEDIATE')
      try {
        if (ws.db.prepare('INSERT OR IGNORE INTO review_history VALUES (?,0)').run(period).changes) {
          const entry = save('journal_entries', {date:end, folder:en ? 'Review drafts' : '复盘草稿', title,
            content: [start+' — '+end, summary, body, engine].join('\n\n'), tags:['Review',kind]})
          ws.db.prepare('UPDATE review_history SET journal=? WHERE period=?').run(entry.id,period)
        }
        ws.db.exec('COMMIT')
      } catch (error) {
        ws.db.exec('ROLLBACK')
        throw error
      }
    }
  } finally {
    ws.active--
    running.delete(ws)
  }
}
export function checkReviews() {
  void runReviews().catch(() => console.error('Scheduled review failed, retrying on next check.'))
}
