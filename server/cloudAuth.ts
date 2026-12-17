import express, { type Express, type RequestHandler } from 'express'
import cors from 'cors'
import { DatabaseSync } from 'node:sqlite'
import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  data,
  userDir,
  userWorkspace,
  runInWorkspace,
  closeUserWorkspace,
} from './db.ts'

type User = { id: string; email: string; name: string; createdAt: string }
type Account = User & { passwordHash: string; passwordSalt: string }
const digest = (token: string) =>
  createHash('sha256').update(token).digest('hex')
const salt = () => randomBytes(16).toString('hex')
const derive = (password: string, s: string) =>
  scryptSync(password, Buffer.from(s, 'hex'), 64)
const valid = (p: unknown): p is string =>
  typeof p === 'string' && p.length >= 6 && p.length <= 1024
function verify(account: Account | undefined, p: string) {
  if (!valid(p)) return false
  const actual = derive(p, account?.passwordSalt ?? '00'.repeat(16))
  return (
    !!account &&
    timingSafeEqual(actual, Buffer.from(account.passwordHash, 'hex'))
  )
}
const fields = 'users.id,email,name,users.createdAt'
export function installCloud(app: Express, version: string) {
  mkdirSync(data, { recursive: true })
  const db = new DatabaseSync(join(data, 'accounts.sqlite'))
  app.once('shutdown', () => db.close())
  db.exec(
    'PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;' +
      'CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT NOT NULL,passwordHash TEXT NOT NULL,passwordSalt TEXT NOT NULL,createdAt TEXT DEFAULT CURRENT_TIMESTAMP,updatedAt TEXT DEFAULT CURRENT_TIMESTAMP);' +
      "CREATE TABLE IF NOT EXISTS sessions(tokenHash TEXT PRIMARY KEY,userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,deviceName TEXT DEFAULT '',createdAt TEXT DEFAULT CURRENT_TIMESTAMP,expiresAt TEXT NOT NULL);" +
      'CREATE INDEX IF NOT EXISTS session_user ON sessions(userId); CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expiresAt)',
  )
  const origins = process.env.ATRIUM_CORS_ORIGINS?.split(',')
    .map((o) => o.trim())
    .filter(Boolean)
  if (process.env.ATRIUM_TRUST_PROXY === '1') app.set('trust proxy', 1)
  app.use(
    (req, res, next) => {
      res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
      const origin = req.get('Origin')
      const allowed = origins?.length
        ? origins.includes(origin ?? '')
        : /^(http:\/\/(localhost|127\.0\.0\.1)(:\d+)?|(https|capacitor|ionic):\/\/localhost)$/.test(
            origin ?? '',
          )
      if (
        origin &&
        origin !== req.protocol + '://' + req.get('host') &&
        !allowed
      )
        return res.sendStatus(403)
      next()
    },
    cors({ origin: true, allowedHeaders: ['Authorization', 'Content-Type'] }),
  )
  app.get('/api/health', (_, res) => res.json({ ok: true, version, mode: 'cloud' }))
  const failures = new Map<string, { until: number; count: number }>()
  setInterval(() => {
    for (const [ip, v] of failures)
      if (v.until <= Date.now()) failures.delete(ip)
  }, 60000).unref()
  const limit: RequestHandler = (req, res, next) => {
    const ip = req.ip ?? ''
    let bucket = failures.get(ip)
    if (!bucket || bucket.until <= Date.now()) {
      bucket = { until: Date.now() + 900000, count: 0 }
      failures.set(ip, bucket)
    }
    if (bucket.count >= 30) return res.status(429).json({ error: '请稍后重试' })
    bucket.count++
    res.once('finish', () => {
      if (res.statusCode < 400) bucket!.count--
    })
    next()
  }
  const small = express.json({ limit: '8kb' })
  for (const action of ['register', 'login']) {
    app.post('/api/cloud/' + action, small, limit, (req, res) => {
      const { email: raw, password, name, deviceName } = req.body ?? {}
      const email = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
      if (
        !valid(password) ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      )
        return res
          .status(400)
          .json({ error: '邮箱格式错误或密码长度不在 6 到 1024 位之间' })
      const existing = db
        .prepare('SELECT * FROM users WHERE email=?')
        .get(email) as Account | undefined
      const register = action === 'register'
      if (register && existing)
        return res.status(409).json({ error: '邮箱已注册' })
      if (!register && !verify(existing, password))
        return res.status(401).json({ error: '邮箱或密码错误' })
      const id = existing?.id ?? randomUUID()
      const token = randomBytes(32).toString('hex')
      db.exec('BEGIN IMMEDIATE')
      try {
        if (register) {
          const s = salt()
          db.prepare(
            'INSERT INTO users(id,email,name,passwordHash,passwordSalt) VALUES(?,?,?,?,?)',
          ).run(
            id,
            email,
            (typeof name === 'string' && name.trim().slice(0, 100)) ||
              email.split('@')[0],
            derive(password, s).toString('hex'),
            s,
          )
        }
        const user = db
          .prepare('SELECT ' + fields + ' FROM users WHERE id=?')
          .get(id) as User
        if (register && !userWorkspace(user)) {
          db.exec('ROLLBACK')
          return res.status(503).json({ error: '工作台繁忙' })
        }
        db.exec('DELETE FROM sessions WHERE expiresAt<=CURRENT_TIMESTAMP')
        db.prepare(
          "INSERT INTO sessions(tokenHash,userId,deviceName,expiresAt) VALUES(?,?,?,datetime('now','+30 days'))",
        ).run(
          digest(token),
          id,
          typeof deviceName === 'string' ? deviceName.slice(0, 128) : '',
        )
        db.exec('COMMIT')
        return res.status(register ? 201 : 200).json({ ok: true, token, user })
      } catch (err) {
        if (db.isTransaction) db.exec('ROLLBACK')
        if (register && closeUserWorkspace(id))
          rmSync(userDir(id), { recursive: true, force: true })
        throw err
      }
    })
  }
  const authenticate: RequestHandler = (req, res, next) => {
    const token =
      req.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1] ??
      req.query.token
    const hash = typeof token === 'string' ? digest(token) : ''
    const user = db
      .prepare(
        'SELECT ' +
          fields +
          ' FROM sessions JOIN users ON users.id=userId WHERE tokenHash=? AND expiresAt>CURRENT_TIMESTAMP',
      )
      .get(hash)
    if (!user) return res.status(401).json({ error: '请先登录账号' })
    res.locals = { user, hash }
    next()
  }
  app.use(['/api', '/uploads'], authenticate)
  app.get('/api/cloud/me', (_, res) =>
    res.json({ ok: true, user: res.locals.user }),
  )
  app.post('/api/cloud/logout', (_, res) => {
    db.prepare('DELETE FROM sessions WHERE tokenHash=?').run(res.locals.hash)
    res.json({ ok: true })
  })
  app.post(
    '/api/cloud/change-password',
    small,
    authenticate,
    limit,
    (req, res) => {
      const { currentPassword, newPassword } = req.body ?? {}
      const id = res.locals.user.id
      if (
        !valid(newPassword) ||
        !verify(
          db.prepare('SELECT * FROM users WHERE id=?').get(id) as Account,
          currentPassword,
        )
      )
        return res.status(400).json({ error: '原密码错误或新密码长度无效' })
      const s = salt()
      db.exec('BEGIN IMMEDIATE')
      try {
        db.prepare(
          'UPDATE users SET passwordSalt=?,passwordHash=?,updatedAt=CURRENT_TIMESTAMP WHERE id=?',
        ).run(s, derive(newPassword, s).toString('hex'), id)
        db.prepare('DELETE FROM sessions WHERE userId=? AND tokenHash<>?').run(
          id,
          res.locals.hash,
        )
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
      res.json({ ok: true })
    },
  )
  app.delete('/api/cloud/account', small, authenticate, limit, (req, res) => {
    const id = res.locals.user.id
    if (
      !verify(
        db.prepare('SELECT * FROM users WHERE id=?').get(id) as Account,
        req.body?.password,
      )
    )
      return res.status(403).json({ error: '密码错误' })
    if (!closeUserWorkspace(id))
      return res.status(409).json({ error: '工作台仍在使用，请稍后重试' })
    rmSync(userDir(id), { recursive: true, force: true, maxRetries: 3 })
    db.prepare('DELETE FROM users WHERE id=?').run(id)
    res.json({ ok: true })
  })
  app.use(
    ['/api', '/uploads'],
    express.json({ limit: '50mb' }),
    authenticate,
    (req, res, next) => {
      const ws = userWorkspace(res.locals.user)
      if (!ws) return res.status(503).json({ error: '工作台繁忙' })
      runInWorkspace(ws, res, next)
    },
  )
}
