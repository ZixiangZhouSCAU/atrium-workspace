import { remoteFetch } from './remoteFetch.ts'
import express, { type ErrorRequestHandler } from 'express'
import cors from 'cors'
import multer from 'multer'
import { randomUUID, scryptSync, timingSafeEqual, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, extname, resolve } from 'node:path'
import { installCloud } from "./cloudAuth.ts"
import { workspace, cloudMode, data, tables, rows, save, dashboard, search, adjustAccountBalance, knowledgeGraph, resetWorkspace } from './db.ts'
import { resolvePaper } from './paperResolve.ts'
import { ai, assistantChat, testAiConnection } from './ai.ts'
import { checkReviews, configureReviews, resetReviews, reviewSettings } from './reviews.ts'

import pkg from '../package.json' with { type: 'json' }

export const app = express()
const origins = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
if (!cloudMode) app.use(
  (req, res, next) => {
    const origin = req.get('Origin')
    if ((origin && !origins.test(origin)) || !['localhost', '127.0.0.1'].includes(req.hostname)) return res.sendStatus(403)
    res.set('Cache-Control', 'no-store')
    next()
  },
  cors({ origin: origins }),
  express.json({ limit: '50mb' }),
)

if (cloudMode) installCloud(app, pkg.version)
else app.get('/api/health', (_, res) => res.json({ ok: true, version: pkg.version, mode: 'local', dataDir: resolve(data) }))
app.get('/api/dashboard', (_, res) => {
  if (cloudMode) checkReviews()
  res.json(dashboard())
})
app.get('/api/assistant/reviews', (_, res) => res.json(reviewSettings()))
app.put('/api/assistant/reviews', (req, res) => {
  res.json(configureReviews(req.body))
  checkReviews()
})
app.get('/api/search', (req, res) => res.json(search(String(req.query.q ?? ''))))
app.get('/api/knowledge-graph', (_, res) => res.json(knowledgeGraph()))
app.get('/api/assistant/sources', (req, res) => {
  const kind = String(req.query.kind)
  const table = ['journal_entries', 'projects', 'papers', 'todos'].find(name => name === kind)
  if (!table) return res.status(400).json({error: 'Invalid source'})
  const date = table === 'papers' ? 'lastReadAt' : table === 'projects' ? 'updatedAt' : 'date'
  const records = rows(table, `ORDER BY ${date} DESC, id DESC LIMIT 50`)
  res.json(records.map(r => ({
    id: r.id,
    date: String(r[date] || '').slice(0, 10),
    title: r.title || table,
    excerpt: String(table === 'journal_entries' ? r.content :
      table === 'projects' ? `${r.status} · ${r.progress}% ${r.markdown}` :
      table === 'papers' ? `p.${r.currentPage}/${r.totalPages} ${r.thesisNote || r.method || ''}` :
      `${r.completed ? '✓' : '○'} ${r.deadline || ''}`).slice(0, 800)
  })))
})
app.post('/api/papers/resolve', async (req,res)=>res.json(await resolvePaper(req.body?.input)))
app.post('/api/ai/test-connection', async (req, res) => res.json(await testAiConnection(req.body ?? {})))
app.post('/api/ai/:task', async (req, res) => res.json(await ai(req.params.task, req.body ?? {})))
app.post('/api/assistant/chat', async (req, res) => res.json(await assistantChat(req.body ?? {})))
app.post('/api/codex/chat', async (req, res) => res.json(await assistantChat(req.body ?? {})))

// Local Workspace Account & Passcode Lock API
function hashPasscode(passcode: string, salt: string) {
  return scryptSync(passcode, salt, 32).toString('hex')
}
app.get('/api/auth/status', (_, res) => {
  const cfg = rows('settings')[0] ?? {}
  res.json({
    requireSignIn: Boolean(cfg.requireSignIn),
    hasPasscode: Boolean(cfg.authHash),
    email: cfg.authEmail || 'user@atrium.local',
    userName: cfg.userName || 'Atrium User',
  })
})
app.post('/api/auth/setup', (req, res) => {
  const { email, passcode, requireSignIn } = req.body ?? {}
  const patch: Record<string, any> = {}
  if (typeof email === 'string' && email.trim()) patch.authEmail = email.trim()
  if (typeof requireSignIn === 'boolean') patch.requireSignIn = requireSignIn
  if (typeof passcode === 'string' && passcode.length >= 4) {
    const salt = randomBytes(16).toString('hex')
    patch.authSalt = salt
    patch.authHash = hashPasscode(passcode, salt)
  } else if (passcode === '') {
    patch.authSalt = ''
    patch.authHash = ''
    patch.requireSignIn = false
  }
  if (!Object.keys(patch).length) return res.status(400).json({ error: 'Provide an email, passcode (min 4 chars), or lock toggle.' })
  const saved = save('settings', patch, 1)
  res.json({ ok: true, hasPasscode: Boolean(saved.authHash), requireSignIn: Boolean(saved.requireSignIn), email: saved.authEmail })
})
app.post('/api/auth/login', (req, res) => {
  const { passcode, email } = req.body ?? {}
  const cfg = rows('settings')[0] ?? {}
  if (email && typeof email === 'string' && email.trim() && !cfg.authHash) {
    save('settings', { authEmail: email.trim() }, 1)
  }
  if (!cfg.authHash) return res.json({ ok: true, userName: cfg.userName || 'Atrium User' })
  const candidate = Buffer.from(hashPasscode(String(passcode || ''), cfg.authSalt || ''), 'hex')
  const expected = Buffer.from(cfg.authHash, 'hex')
  if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
    return res.json({ ok: true, userName: cfg.userName || 'Atrium User' })
  }
  return res.status(401).json({ ok: false, error: 'Incorrect workspace passcode.' })
})

app.get('/api/stats', (_, res) => {
  res.json({
    counts: Object.fromEntries(tables.map((t) => [t, rows(t).length])),
    dbPath: cloudMode ? undefined : resolve(data, 'grados.sqlite'),
  })
})

app.post('/api/workspace/reset', (req, res) => {
  const mode = req.body?.mode === 'empty' ? 'empty' : 'demo'
  resetWorkspace(mode)
  resetReviews()
  res.json({ ok: true, mode })
})

app.post('/api/backup/import', (req, res) => {
  const payload = req.body ?? {}
  if (!payload || typeof payload !== 'object') return res.status(400).json({ error: 'Invalid backup JSON file.' })
  const imported: Record<string, number> = {}
  const prevSettings = rows('settings')[0] ?? {}
  const replaceAll = Boolean(payload.manifest || payload.replace !== false)
  workspace().db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE')
  try {
    for (const t of tables) {
      if (!Array.isArray(payload[t])) continue
      if (replaceAll) workspace().db.exec('DELETE FROM ' + t)
      const validCols = new Set(workspace().db.prepare('PRAGMA table_info(' + t + ')').all().map((c: any) => String(c.name)))
      const jsonCols = new Set(['skills', 'education', 'projects', 'familyContacts', 'tags', 'pages', 'summary', 'scores', 'nodeNotes', 'nodePositions', 'enabledModules'])
      const flagCols = new Set(['completed', 'pinned', 'redactSensitive', 'archived', 'isLiability', 'starred', 'clock24h', 'requireSignIn'])
      let n = 0
      for (const rawItem of payload[t]) {
        if (!rawItem || typeof rawItem !== 'object') continue
        const item = { ...rawItem }
        if (t === 'settings') {
          // Never overwrite local secret credentials from backup files
          item.apiKey = prevSettings.apiKey ?? ''
          item.authHash = prevSettings.authHash ?? ''
          item.authSalt = prevSettings.authSalt ?? ''
          item.id = 1
        }
        const cols = Object.keys(item).filter((k) => validCols.has(k))
        if (!cols.length) continue
        const vals = cols.map((k) => {
          const v = item[k]
          if (v === null || v === undefined) return null
          if (jsonCols.has(k)) return typeof v === 'string' ? v : JSON.stringify(v)
          if (flagCols.has(k)) return v ? 1 : 0
          return v
        })
        const verb = replaceAll ? 'INSERT OR REPLACE INTO ' : 'INSERT INTO '
        workspace().db.prepare(verb + t + ' (' + cols.join(',') + ') VALUES (' + cols.map(() => '?').join(',') + ')').run(...vals)
        n++
      }
      imported[t] = n
    }
    const fkIssues = workspace().db.prepare('PRAGMA foreign_key_check').all()
    if (fkIssues.length) throw Error('Backup integrity check failed (foreign key mismatch).')
    resetReviews()
    workspace().db.exec('COMMIT')
    if (payload.uploads && typeof payload.uploads === 'object') {
      let filesRestored = 0
      for (const [name, b64] of Object.entries(payload.uploads as Record<string, string>)) {
        if (typeof b64 !== 'string') continue
        const safeName = basename(name)
        if (!safeFile(name)) continue
        writeFileSync(resolve(workspace().uploadsDir, safeName), Buffer.from(b64, 'base64'))
        filesRestored++
      }
      imported.uploads = filesRestored
    }
    res.json({ ok: true, imported })
  } catch (e) {
    workspace().db.exec('ROLLBACK')
    res.status(400).json({ error: e instanceof Error ? e.message : 'Backup import failed.' })
  } finally {
    workspace().db.exec('PRAGMA foreign_keys=ON')
  }
})

// Dynamic Job JD Fetcher & Skill Match Analyzer (respects anti-bot gates, never bypasses CAPTCHAs)
app.post('/api/jobs/fetch-jd', async (req, res) => {
  const url = String(req.body?.url || '').trim()
  const rawText = String(req.body?.rawText || '').trim()
  const profile = rows('profile')[0] ?? {}
  const mySkills: string[] = Array.isArray(profile.skills) ? profile.skills : []

  let extractedText = rawText
  let pageTitle = ''
  let blockedReason = ''

  if (url && !rawText) {
    if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: '请输入以 http:// 或 https:// 开头的有效岗位链接' })
    try {
      const r = await remoteFetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        },
        signal: AbortSignal.timeout(9000),
      })
      const html = await r.text()
      if (/captcha|滑块|安全验证|verify|人机验证|请登录/i.test(html) && html.length < 25000) {
        blockedReason = '该招聘平台开启了登录墙或人机验证，按安全规范不自动绕过；请直接复制页面上的 JD 正文粘贴到下方即可秒级解析与匹配。'
      } else {
        pageTitle = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim()
        extractedText = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, '\n')
          .replace(/&nbsp;/g, ' ')
          .replace(/\n{2,}/g, '\n')
          .trim()
          .slice(0, 6000)
      }
    } catch {
      blockedReason = '网络请求超时或目标站点拒绝直连，请直接复制 JD 文本粘贴到下方完成结构化解析。'
    }
  }

  if (!extractedText) {
    return res.json({
      ok: false,
      blockedReason: blockedReason || '请输入公开岗位链接或直接粘贴 JD 文本',
    })
  }

  const knownKeywords = [
    'Python', 'C++', 'PyTorch', 'TensorFlow', 'Open3D', 'PCL', 'OpenCV', '3DGS', 'Gaussian Splatting', 'NeRF',
    'SLAM', 'LiDAR', '点云', 'ROS', 'ROS2', 'CUDA', 'Eigen', 'ArcGIS', 'QGIS', 'Cesium', 'CesiumJS',
    'WebGIS', 'PostGIS', 'Vue', 'React', 'TypeScript', 'JavaScript', 'C#', 'Java', 'Go', 'SQL', 'Docker',
    'Linux', 'Git', 'LLM', 'Agent', 'MCP', 'RAG', '多智能体', '三维重建', '具身智能', '遥感', '空间分析',
  ]
  const lower = extractedText.toLowerCase()
  const requiredSkills = knownKeywords.filter((k) => lower.includes(k.toLowerCase()))
  const myLower = mySkills.map((s) => s.toLowerCase())
  const matched = requiredSkills.filter((k) => myLower.some((m) => m.includes(k.toLowerCase()) || k.toLowerCase().includes(m)))
  const missing = requiredSkills.filter((k) => !matched.includes(k))
  const matchScore = requiredSkills.length ? Math.min(98, Math.max(35, Math.round((matched.length / requiredSkills.length) * 100))) : 72

  const salaryMatch = extractedText.match(/(\d+\s*[-~至]\s*\d+\s*[kK万千](?:·\d+薪)?|\d{3,4}\s*[-~至]\s*\d{3,4}\s*元?\/天)/)
  const firstLine = extractedText.split('\n').map((s) => s.trim()).find((s) => s.length >= 4 && s.length <= 60) || ''
  const titleGuess = pageTitle.split(/[-_|·]/)[0]?.trim() || firstLine || '解析岗位'
  const companyGuess = pageTitle.split(/[-_|·]/)[1]?.trim() || extractedText.match(/([\u4e00-\u9fa5A-Za-z0-9]{2,16}(?:科技|集团|汽车|软件|研究院|实验室|智能|地图|网络|信息))/)?.[1] || '目标公司'

  return res.json({
    ok: true,
    company: companyGuess,
    position: titleGuess,
    salary: salaryMatch?.[1] || '面议',
    matchScore,
    matchedSkills: matched,
    missingSkills: missing,
    jdText: extractedText.slice(0, 2200),
    url,
    advice: missing.length
      ? `你的核心技能已覆盖 ${matched.length}/${requiredSkills.length || 1} 项要求；建议优先在投递前针对「${missing.slice(0, 4).join('、')}」补充 1 个实战案例或八股梳理。`
      : '你的技术栈与该岗位高度吻合，可直接加入投递看板并一键生成定制版动态简历！',
  })
})

// Live weather endpoint with 15-min cache and graceful offline fallback
const cityCoords: Record<string, [number, number]> = {
  Guangzhou: [23.13, 113.26],
  Chongqing: [29.56, 106.55],
  Shanghai: [31.23, 121.47],
  Beijing: [39.9, 116.41],
  Hangzhou: [30.27, 120.15],
  Shenzhen: [22.54, 114.06],
  Chengdu: [30.57, 104.07],
  Wuhan: [30.59, 114.31],
  Nanjing: [32.06, 118.8],
  Xian: [34.34, 108.94],
  广州: [23.13, 113.26],
  重庆: [29.56, 106.55],
  上海: [31.23, 121.47],
  北京: [39.9, 116.41],
  杭州: [30.27, 120.15],
  深圳: [22.54, 114.06],
  成都: [30.57, 104.07],
  武汉: [30.59, 114.31],
  南京: [32.06, 118.8],
  西安: [34.34, 108.94],
}
const weatherCache = new Map<string, { at: number; data: Record<string, any> }>()
function codeToWeather(code: number) {
  if (code === 0) return { label: 'Clear Sky', icon: 'sun' }
  if (code <= 3) return { label: 'Partly Cloudy', icon: 'cloud-sun' }
  if (code <= 48) return { label: 'Misty', icon: 'cloud' }
  if (code <= 67 || (code >= 80 && code <= 82)) return { label: 'Light Rain', icon: 'rain' }
  if (code <= 77) return { label: 'Snow', icon: 'snow' }
  return { label: 'Showers', icon: 'rain' }
}
app.get('/api/weather', async (req, res) => {
  const cfg = rows('settings')[0]
  const city = String(req.query.city || cfg?.weatherCity || '广州').trim()
  const hit = weatherCache.get(city)
  if (hit && Date.now() - hit.at < 15 * 60 * 1000) return res.json(hit.data)
  try {
    let coords = cityCoords[city]
    if (!coords) {
      const geo = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh`,
        { signal: AbortSignal.timeout(4500) },
      )
      if (geo.ok) {
        const g = await geo.json()
        if (g.results?.[0]) coords = [g.results[0].latitude, g.results[0].longitude]
      }
    }
    const [lat, lon] = coords ?? cityCoords['广州']
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`,
      { signal: AbortSignal.timeout(4500) },
    )
    if (!r.ok) throw Error('weather fetch failed')
    const json = await r.json()
    const cur = json.current
    const info = codeToWeather(Number(cur.weather_code ?? 1))
    const payload = {
      city,
      temp: Math.round(Number(cur.temperature_2m ?? 18)),
      humidity: Math.round(Number(cur.relative_humidity_2m ?? 56)),
      wind: Math.round(Number(cur.wind_speed_10m ?? 10)),
      label: info.label,
      icon: info.icon,
      live: true,
    }
    weatherCache.set(city, { at: Date.now(), data: payload })
    return res.json(payload)
  } catch {
    return res.json({ city, temp: 18, humidity: 60, wind: 10, label: '多云转晴', icon: 'cloud-sun', live: false })
  }
})

app.post('/api/transfers', (req, res) => {
  const { fromAccountId, toAccountId, amount, date, notes } = req.body ?? {}
  const from = Number(fromAccountId),
    to = Number(toAccountId),
    amt = Math.round(Number(amount) * 100) / 100
  if (!from || !to || from === to || !(amt > 0)) return res.status(400).json({ error: '请选择不同的转出与转入账户并填写正数金额' })
  workspace().db.exec('BEGIN IMMEDIATE')
  try {
    const rec = save('account_transfers', {
      fromAccountId: from,
      toAccountId: to,
      amount: amt,
      date: date || new Date().toLocaleDateString('sv-SE'),
      notes: notes || '',
    })
    adjustAccountBalance(from, undefined, -amt)
    adjustAccountBalance(to, undefined, amt)
    workspace().db.exec('COMMIT')
    return res.status(201).json(rec)
  } catch (e) {
    workspace().db.exec('ROLLBACK')
    throw e
  }
})

app.post('/api/accounts/:id/calibrate', (req, res) => {
  const id = Number(req.params.id)
  const target = Number(req.body?.balance)
  if (!Number.isFinite(target)) return res.status(400).json({ error: '请输入有效余额数字' })
  if (!rows('accounts', 'WHERE id=?', id).length) return res.sendStatus(404)
  return res.json(save('accounts', { balance: Math.round(target * 100) / 100 }, id))
})

app.post('/api/transactions/import', (req, res) => {
  if (!Array.isArray(req.body) || !req.body.length) return res.status(400).json({ error: '没有可导入的账单' })
  workspace().db.exec('BEGIN IMMEDIATE')
  try {
    const saved = req.body.map((item) => {
      const row = save('transactions', item)
      adjustAccountBalance(row.accountId, row.account, row.type === 'income' ? row.amount : -row.amount)
      return row
    })
    workspace().db.exec('COMMIT')
    res.status(201).json({ count: saved.length })
  } catch (e) {
    workspace().db.exec('ROLLBACK')
    throw e
  }
})

const safeFile = (name: string) => /^[^./\\:\x00-\x1f][^/\\:\x00-\x1f]*$/.test(name) && basename(name) === name
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, _, done) => done(null, req.res!.locals.uploadsDir),
    filename: (_, file, done) => done(null, randomUUID() + extname(file.originalname).toLowerCase()),
  }),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (_, file, done) => done(null, /^\.(png|jpe?g|webp|gif|pdf|docx?|xlsx?|pptx?|txt|csv)$/i.test(extname(file.originalname))),
})
// Multipart stream events can run outside the request's async context.
app.post('/api/upload', (_, res, next) => {
  res.locals.uploadsDir = workspace().uploadsDir
  next()
}, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '请选择图片、PDF 或办公文档' })
  res.status(201).json({ path: '/uploads/' + req.file.filename })
})
app.get('/uploads/:filename', (req, res) => {
  if (!safeFile(req.params.filename)) return res.sendStatus(404)
  res.set('X-Content-Type-Options', 'nosniff')
  if (cloudMode) res.set('Content-Security-Policy', "sandbox; default-src 'none'")
  res.sendFile(req.params.filename, {root: resolve(workspace().uploadsDir), cacheControl:false})
})
app.use('/uploads', (_, res) => res.sendStatus(404))
app.get(['/api/backup', '/api/backup/export'], (_, res) => {
  const uploads = workspace().uploadsDir
  const exported = Object.fromEntries(
    tables.map((t) => {
      const list = rows(t)
      if (t !== 'settings') return [t, list]
      return [
        t,
        list.map(({ apiKey: _k, authHash: _h, authSalt: _s, ...safe }) => safe),
      ]
    }),
  )
  res.attachment('atrium-backup.json').json({
    manifest: {
      app: 'Atrium',
      version: '0.4.0',
      exportedAt: new Date().toISOString(),
      tables: Object.fromEntries(tables.map((t) => [t, exported[t].length])),
    },
    ...exported,
    uploads: Object.fromEntries(
      readdirSync(uploads, { withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => [f.name, readFileSync(uploads + '/' + f.name, 'base64')]),
    ),
  })
})

for (const t of tables) {
  const paths = [...new Set([t, t.replaceAll('_', '-')])].map((n) => '/api/' + n)
  const single = ['settings', 'profile'].includes(t)
  const item = paths.map((p) => p + '/:id')
  const targets = single ? [...paths, ...item] : item
  app.get(paths, (_, res) => res.json(single ? (rows(t)[0] ?? null) : rows(t)))
  app.get(item, (req, res) => {
    const row = rows(t, 'WHERE id=?', Number(req.params.id))[0]
    if (!row) return res.sendStatus(404)
    res.json(row)
  })
  app.post(paths, (req, res) => {
    const created = save(t, req.body)
    if (t === 'transactions') {
      adjustAccountBalance(created.accountId, created.account, created.type === 'income' ? created.amount : -created.amount)
    }
    res.status(201).json(created)
  })
  const update: express.RequestHandler = (req, res) => {
    const id = Number(req.params.id ?? 1)
    if (!rows(t, 'WHERE id=?', id).length) return res.sendStatus(404)
    const input = { ...req.body }
    if (t === 'papers' && input.currentPage != null) input.lastReadAt = new Date().toISOString()
    if (t === 'projects' || t === 'journal_entries') input.updatedAt = new Date().toISOString()
    res.json(save(t, input, id))
  }
  app.put(targets, update)
  app.patch(targets, update)
  app.delete(targets, (req, res) => {
    const id = Number(req.params.id ?? 1)
    const before = rows(t, 'WHERE id=?', id)[0]
    if (!before) return res.sendStatus(404)
    const changes = workspace().db.prepare('DELETE FROM ' + t + ' WHERE id=?').run(id).changes
    if (changes && t === 'transactions') {
      adjustAccountBalance(before.accountId, before.account, before.type === 'income' ? -before.amount : before.amount)
    } else if (changes && t === 'account_transfers') {
      adjustAccountBalance(before.fromAccountId, undefined, before.amount)
      adjustAccountBalance(before.toAccountId, undefined, -before.amount)
    }
    return res.sendStatus(changes ? 204 : 404)
  })
}

app.use('/api', (_, res) => res.status(404).json({ error: '接口不存在' }))
const distDir = resolve(process.env.ATRIUM_DIST_DIR || 'dist')
if (existsSync(resolve(distDir, 'index.html'))) {
  app.use(express.static(distDir))
  app.get('/{*path}', (_, res) => res.sendFile(resolve(distDir, 'index.html')))
}
const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  res
    .status(err.status === 404 ? 404 : 400)
    .json({ error: err instanceof multer.MulterError ? '文件大小或字段错误' : '数据不符合要求，请检查字段、格式及关联记录' })
}
app.use(errors)
const port = Number(process.env.PORT || 3001)
if (process.env.NODE_ENV !== 'test') {
  const host = cloudMode ? process.env.HOST || '0.0.0.0' : '127.0.0.1'
  const server = app.listen(port, host)
  server.once('listening', () => {
    if (!cloudMode) {
      checkReviews()
      setInterval(checkReviews, 60_000).unref()
    }
    const address = server.address()
    if (!address || typeof address === 'string') return
    console.log('Atrium http://' + host + ':' + address.port)
    if (process.env.ATRIUM_DESKTOP === '1') process.send?.({ port: address.port })
  })
  if (process.env.ATRIUM_DESKTOP === '1' && process.send) {
    process.once('disconnect', () => process.exit(0))
    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code !== 'EADDRINUSE' && err.code !== 'EACCES') throw err
      server.listen(0, '127.0.0.1')
    })
  }
}
