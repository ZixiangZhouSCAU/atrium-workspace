import { AsyncLocalStorage } from 'node:async_hooks'
import { join } from 'node:path'
import type { Response, NextFunction } from 'express'
import {projectNodes} from '../src/utils/mindmap'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { seed, seedEmpty } from './seed.ts'

export const data = process.env.GRADOS_DATA || 'data'
export const cloudMode = process.env.ATRIUM_CLOUD_MODE === '1'
type Identity = { id: string; name: string; email: string }
type Workspace = {
  db: DatabaseSync
  dataDir: string
  uploadsDir: string
  userId?: string
  columns: Map<string, string[]>
  active: number
}
const context = new AsyncLocalStorage<Workspace>()
let defaultWorkspace: Workspace | undefined
const pool = new Map<string, Workspace>()
export function workspace() {
  const current = context.getStore() ?? defaultWorkspace
  if (!current) throw Error('Missing workspace')
  return current
}
export function userDir(id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Invalid user id')
  return join(data, 'users', id)
}
function openWorkspace(user?: Identity): Workspace {
  const dataDir = user ? userDir(user.id) : data
  const uploadsDir = join(dataDir, 'uploads')
  mkdirSync(uploadsDir, { recursive: true })
  const db = new DatabaseSync(join(dataDir, 'grados.sqlite'))
  const ws = { db, dataDir, uploadsDir, userId: user?.id, columns: new Map(), active: 0 }
  try {
    context.run(ws, initialize, user)
    return ws
  } catch (error) {
    db.close()
    throw error
  }
}
export function closeUserWorkspace(id: string) {
  const ws = pool.get(id)
  if (ws?.active) return false
  ws?.db.close()
  pool.delete(id)
  return true
}
export function userWorkspace(user: Identity) {
  let ws = pool.get(user.id)
  if (!ws) {
    if (pool.size >= 64) {
      const idle = [...pool.values()].find(entry => !entry.active)
      if (!idle) return
      closeUserWorkspace(idle.userId!)
    }
    ws = openWorkspace(user)
  }
  pool.delete(user.id)
  pool.set(user.id, ws)
  return ws
}
export function runInWorkspace(ws: Workspace, res: Response, next: NextFunction) {
  ws.active++
  res.once('close', () => { ws.active-- })
  context.run(ws, next)
}
export type Row = Record<string, any>

const friend = 'INTEGER REFERENCES friends ON DELETE SET NULL'
const title = 'TEXT NOT NULL CHECK(length(trim(title))>0)'
const date = "TEXT NOT NULL CHECK(date(date,'+0 days') IS date)"

const schema: Record<string, string> = {
  settings:
    "baseUrl TEXT DEFAULT 'https://api.openai.com/v1',apiKey TEXT DEFAULT '',model TEXT DEFAULT 'gpt-4o-mini',provider TEXT DEFAULT 'openai',redactSensitive INTEGER DEFAULT 1,graduationDate TEXT DEFAULT '2027-06-25',userName TEXT DEFAULT 'Atrium User',weatherCity TEXT DEFAULT 'Guangzhou',glassMode TEXT DEFAULT 'rich',accentColor TEXT DEFAULT '#2563EB',fontScale TEXT DEFAULT 'standard',clock24h INTEGER DEFAULT 1,requireSignIn INTEGER DEFAULT 0,authEmail TEXT DEFAULT 'user@atrium.local',authHash TEXT DEFAULT '',authSalt TEXT DEFAULT '',systemPrompt TEXT DEFAULT '',CHECK(id=1)",
  profile:
    'name TEXT NOT NULL,gender TEXT,ethnicity TEXT,idCard TEXT,phone TEXT,email TEXT,studentId TEXT,politicalStatus TEXT,registeredAddress TEXT,address TEXT,postalCode TEXT,university TEXT,major TEXT,graduationYear INTEGER,gpa REAL,skills TEXT,education TEXT,projects TEXT,familyContacts TEXT,bio TEXT,CHECK(id=1)',
  credential_groups:
    'name TEXT NOT NULL,parentId INTEGER REFERENCES credential_groups ON DELETE RESTRICT CHECK(parentId<>id)',
  credentials:
    "name TEXT NOT NULL,groupId INTEGER REFERENCES credential_groups ON DELETE RESTRICT,number TEXT,issuer TEXT,issueDate TEXT,expiryDate TEXT,level TEXT,type TEXT NOT NULL DEFAULT 'certificate' CHECK(type IN ('certificate','id_card')),filePath TEXT,notes TEXT,ocrText TEXT",
  friends:
    'name TEXT NOT NULL,city TEXT,province TEXT,lng REAL,lat REAL,organization TEXT,role TEXT,tags TEXT,intimacy INTEGER,birthday TEXT,lastContact TEXT,pinned INTEGER DEFAULT 0,notes TEXT',
  friend_interactions: 'friendId INTEGER NOT NULL REFERENCES friends ON DELETE CASCADE,date ' + date + ',content TEXT,kind TEXT',
  paper_collections:
    'name TEXT NOT NULL,parentId INTEGER REFERENCES paper_collections ON DELETE SET NULL,color TEXT DEFAULT \'#2563EB\'',
  papers:
    'title ' +
    title +
    ",authors TEXT,year INTEGER,venue TEXT,doi TEXT,arxiv TEXT,status TEXT DEFAULT 'reading',currentPage INTEGER DEFAULT 1 CHECK(currentPage BETWEEN 1 AND totalPages),totalPages INTEGER DEFAULT 1,pdfPath TEXT,pages TEXT,summary TEXT,method TEXT,dataset TEXT,rmse REAL,limitation TEXT,thesisNote TEXT,collectionId INTEGER REFERENCES paper_collections ON DELETE SET NULL,tags TEXT DEFAULT '[]',starred INTEGER DEFAULT 0,itemType TEXT DEFAULT 'journalArticle',lastReadAt TEXT DEFAULT CURRENT_TIMESTAMP,completedAt TEXT",
  paper_annotations:
    'paperId INTEGER NOT NULL REFERENCES papers ON DELETE CASCADE,page INTEGER CHECK(page>0),highlight TEXT,comment TEXT,createdAt TEXT DEFAULT CURRENT_TIMESTAMP',
  accounts:
    "name TEXT NOT NULL,category TEXT NOT NULL DEFAULT '资金账户' CHECK(category IN ('资金账户','投资理财','信用负债','应收借出')),balance REAL NOT NULL DEFAULT 0,note TEXT DEFAULT '',isLiability INTEGER DEFAULT 0,sortOrder INTEGER DEFAULT 0",
  account_transfers:
    'fromAccountId INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,toAccountId INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,amount REAL NOT NULL CHECK(amount>0 AND round(amount,2)=amount),date ' +
    date +
    ",notes TEXT DEFAULT ''",
  transactions:
    "type TEXT NOT NULL CHECK(type IN ('income','expense')),category TEXT NOT NULL,amount REAL NOT NULL CHECK(amount>0 AND round(amount,2)=amount),date " +
    date +
    ",account TEXT DEFAULT '微信钱包',accountId INTEGER REFERENCES accounts ON DELETE SET NULL,notes TEXT,splitType TEXT NOT NULL DEFAULT 'none' CHECK(splitType IN ('none','aa','reimburse')),settlementStatus TEXT DEFAULT 'settled' CHECK(settlementStatus IN ('pending','reviewing','to_submit','settled')),friendId " +
    friend,
  budgets: "month TEXT NOT NULL,category TEXT NOT NULL DEFAULT '总预算',amount REAL NOT NULL CHECK(amount>=0),UNIQUE(month,category)",
  job_applications:
    "company TEXT NOT NULL,position TEXT,stage TEXT NOT NULL DEFAULT 'prepare' CHECK(stage IN ('prepare','applied','interview','offer')),date TEXT,appliedAt TEXT,interviewAt TEXT,friendId " +
    friend +
    ',resumeVersion TEXT,scores TEXT,archived INTEGER DEFAULT 0,jdText TEXT DEFAULT \'\',jdUrl TEXT DEFAULT \'\',salary TEXT DEFAULT \'\'',
  offer_criteria: 'name TEXT NOT NULL UNIQUE,weight REAL NOT NULL CHECK(weight BETWEEN 0 AND 100)',
  todos:
    'title ' +
    title +
    ',deadline TEXT,startAt TEXT,endAt TEXT,category TEXT DEFAULT \'常规\',completed INTEGER DEFAULT 0,priority INTEGER DEFAULT 1,date ' +
    date,
  schedule_events: 'title ' + title + ',date ' + date + ",time TEXT NOT NULL,source TEXT DEFAULT '个人',notes TEXT",
  projects:
    'title ' +
    title +
    ",category TEXT NOT NULL DEFAULT '项目',status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','learning','paused','completed')),progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),markdown TEXT NOT NULL DEFAULT '',nodeNotes TEXT NOT NULL DEFAULT '{}',nodePositions TEXT NOT NULL DEFAULT '{}',updatedAt TEXT DEFAULT CURRENT_TIMESTAMP",
  journal_entries:
    'date ' +
    date +
    ",title TEXT NOT NULL DEFAULT '',content TEXT NOT NULL DEFAULT '',tags TEXT NOT NULL DEFAULT '[]',mood TEXT DEFAULT '沉静',updatedAt TEXT DEFAULT CURRENT_TIMESTAMP",
}

export const tables = Object.keys(schema)
const json = 'skills education projects familyContacts tags pages summary scores nodeNotes nodePositions enabledModules'.split(' ')
const flags = ['completed', 'pinned', 'redactSensitive', 'archived', 'isLiability', 'starred', 'clock24h', 'requireSignIn']

function decode(row: Row) {
  for (const key of Object.keys(row)) {
    if (row[key] == null) continue
    if (json.includes(key)) {
      try {
        row[key] = JSON.parse(row[key])
      } catch {
        row[key] = ['nodeNotes', 'nodePositions', 'summary', 'scores'].includes(key) ? {} : []
      }
    }
    if (flags.includes(key)) row[key] = !!row[key]
  }
  return row
}

export function rows(t: string, where = '', ...args: (number | string)[]): Row[] {
  if (!workspace().columns.has(t)) throw Error('未知资源')
  return workspace().db.prepare('SELECT * FROM ' + t + ' ' + where).all(...args).map(decode)
}

export function save(t: string, input: Row, id?: number) {
  if (t==='transactions'||t==='account_transfers') {
    for(const key of ['accountId','fromAccountId','toAccountId']){
      if(input[key] && rows('accounts','WHERE id=?',input[key])[0]?.physical) throw Error('实体资产不能用于支付或转账')
    }
  }
  const keys = Object.keys(input).filter((k) => k !== 'id')
  if (!keys.length || keys.some((k) => !workspace().columns.get(t)?.includes(k))) throw Error('字段不正确')
  const values = keys.map((k) => {
    const v = input[k]
    if (v === null) return null
    if (json.includes(k)) return JSON.stringify(v)
    if (flags.includes(k) && [true, false, 1, 0].includes(v)) return Number(v)
    if (flags.includes(k) || !['string', 'number'].includes(typeof v)) throw Error('字段类型不正确')
    if (['deadline', 'time'].includes(k) && v && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw Error('时间格式不正确')
    return v
  })
  const sql =
    id === undefined
      ? 'INSERT INTO ' + t + ' (' + keys + ') VALUES (' + keys.map(() => '?') + ')'
      : 'UPDATE ' + t + ' SET ' + keys.map((k) => k + '=?') + ' WHERE id=?'
  const result = workspace().db.prepare(sql).run(...values, ...(id === undefined ? [] : [id]))
  const saved = rows(t, 'WHERE id=?', id ?? Number(result.lastInsertRowid))[0]
  if (t === 'profile') {
    if ('idCard' in input) workspace().db.prepare("UPDATE credentials SET number=? WHERE type='id_card' AND name='居民身份证'").run(input.idCard ?? '')
    if ('studentId' in input) workspace().db.prepare("UPDATE credentials SET number=? WHERE type='id_card' AND name='学生证'").run(input.studentId ?? '')
  } else if (t === 'credentials' && saved?.type === 'id_card' && 'number' in input) {
    if (saved.name === '居民身份证') workspace().db.prepare('UPDATE profile SET idCard=? WHERE id=1').run(saved.number ?? '')
    if (saved.name === '学生证') workspace().db.prepare('UPDATE profile SET studentId=? WHERE id=1').run(saved.number ?? '')
  }
  return saved
}

export function adjustAccountBalance(accountId: number | null | undefined, accountName: string | undefined, delta: number) {
  if (!delta) return
  let target: Row | undefined = accountId ? rows('accounts', 'WHERE id=?', accountId)[0] : undefined
  if (target?.physical) throw Error('实体资产不能用于支付')
  if (!target && accountName) {
    const all = rows('accounts').filter(a => !a.physical)
    target =
      all.find((a) => a.name === accountName) ||
      all.find((a) => a.name.includes(accountName) || accountName.includes(a.name.replace(/钱包|储蓄卡|一卡通/, '')))
  }
  if (!target) return
  const signed = target.isLiability ? -delta : delta
  const next = Math.round((Number(target.balance) + signed) * 100) / 100
  workspace().db.prepare('UPDATE accounts SET balance=? WHERE id=?').run(next, target.id)
}

export function day(offset = 0, d = new Date()) {
  const local = new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset, 12)
  return [local.getFullYear(), String(local.getMonth() + 1).padStart(2, '0'), String(local.getDate()).padStart(2, '0')].join('-')
}

function initialize(user?: Identity) {
  const db = workspace().db
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; BEGIN IMMEDIATE')
  for (const t of tables) db.exec('CREATE TABLE IF NOT EXISTS ' + t + ' (id INTEGER PRIMARY KEY,' + schema[t] + ') STRICT')

  const existingCols = (t: string) => db.prepare('PRAGMA table_info(' + t + ')').all().map((c: any) => String(c.name))
  const ensureCol = (t: string, col: string, def: string) => {
    if (!existingCols(t).includes(col)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${col} ${def}`)
  }

  ensureCol('settings', 'weatherCity', "TEXT DEFAULT 'Guangzhou'")
  ensureCol('accounts','physical','INTEGER DEFAULT 0')
  ensureCol('accounts','icon',"TEXT DEFAULT ''")
  ensureCol('journal_entries','folder',"TEXT DEFAULT ''")
  ensureCol('settings', 'provider', "TEXT DEFAULT 'openai'")
  ensureCol('settings', 'glassMode', "TEXT DEFAULT 'rich'")
  ensureCol('settings', 'accentColor', "TEXT DEFAULT '#2563EB'")
  ensureCol('settings', 'fontScale', "TEXT DEFAULT 'standard'")
  ensureCol('settings', 'heroBg', "TEXT DEFAULT 'preset:mist-peaks'")
  ensureCol('settings', 'clock24h', 'INTEGER DEFAULT 1')
  ensureCol('settings', 'requireSignIn', 'INTEGER DEFAULT 0')
  ensureCol('settings', 'authEmail', "TEXT DEFAULT 'user@atrium.local'")
  ensureCol('settings', 'enabledModules', "TEXT DEFAULT '[]'")
  ensureCol('settings', 'authHash', "TEXT DEFAULT ''")
  ensureCol('settings', 'authSalt', "TEXT DEFAULT ''")
  ensureCol('settings', 'systemPrompt', "TEXT DEFAULT ''")
  ensureCol('settings', 'language', "TEXT DEFAULT 'en'")
  ensureCol('transactions', 'accountId', 'INTEGER REFERENCES accounts ON DELETE SET NULL')
  ensureCol('projects', 'nodePositions', "TEXT NOT NULL DEFAULT '{}'")
  ensureCol('todos', 'startAt', 'TEXT')
  ensureCol('todos', 'endAt', 'TEXT')
  ensureCol('todos', 'category', "TEXT DEFAULT '常规'")
  ensureCol('papers', 'collectionId', 'INTEGER REFERENCES paper_collections ON DELETE SET NULL')
  ensureCol('papers', 'tags', "TEXT DEFAULT '[]'")
  ensureCol('papers', 'starred', 'INTEGER DEFAULT 0')
  ensureCol('papers', 'itemType', "TEXT DEFAULT 'journalArticle'")
  ensureCol('job_applications', 'jdText', "TEXT DEFAULT ''")
  ensureCol('job_applications', 'jdUrl', "TEXT DEFAULT ''")
  ensureCol('job_applications', 'salary', "TEXT DEFAULT ''")

  workspace().columns = new Map(tables.map((t) => [t, existingCols(t)]))
  const version = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
  if (!version) {
    if (tables.every((t) => !db.prepare('SELECT 1 FROM ' + t + ' LIMIT 1').get())) {
      if (user) {
        seedEmpty(save)
        save('settings', { userName: user.name, authEmail: user.email }, 1)
        save('profile', { name: user.name, email: user.email }, 1)
      } else if (process.env.ATRIUM_EMPTY_INIT === '1') seedEmpty(save)
      else seed(save, day)
    }
    db.exec('PRAGMA user_version=4')
  } else if (version < 4) {
    db.exec('PRAGMA user_version=4')
  }
  db.exec('COMMIT')

}

if (!cloudMode) defaultWorkspace = openWorkspace()
// Existing desktop scripts use the native handle directly.
export const db = defaultWorkspace?.db

export function resetWorkspace(mode: 'empty' | 'demo') {
  workspace().db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE')
  try {
    const prev = rows('settings')[0] ?? {}
    for (const t of tables) workspace().db.exec('DELETE FROM ' + t)
    if (mode === 'empty') seedEmpty(save)
    else seed(save, day)
    // Preserve local API key / auth credentials across workspace mode resets
    save(
      'settings',
      {
        apiKey: prev.apiKey ?? '',
        baseUrl: prev.baseUrl ?? 'https://api.openai.com/v1',
        model: prev.model ?? 'gpt-4o-mini',
        provider: prev.provider ?? 'openai',
        authHash: prev.authHash ?? '',
        authSalt: prev.authSalt ?? '',
        requireSignIn: Boolean(prev.requireSignIn),
      },
      1,
    )
    workspace().db.exec('COMMIT')
  } catch (e) {
    workspace().db.exec('ROLLBACK')
    throw e
  } finally {
    workspace().db.exec('PRAGMA foreign_keys=ON')
  }
}

export function search(q: string) {
  if (!q.trim()) return []
  return Object.entries({
    profile: 'vault',
    credentials: 'vault',
    projects: 'projects',
    journal_entries: 'journal',
    friends: 'friends',
    papers: 'papers',
    transactions: 'finance',
    accounts: 'finance',
    job_applications: 'career',
  })
    .flatMap(([t, page]) =>
      rows(t)
        .filter((r) => JSON.stringify(Object.values(r)).toLowerCase().includes(q.trim().toLowerCase()))
        .map((r) => ({
          page,
          resource: t,
          id: r.id,
          title:
            r.name ||
            r.title ||
            (t === 'journal_entries' ? `${r.date} 小记` : '') ||
            [r.company, r.position].filter(Boolean).join(' · ') ||
            [r.category, '¥' + r.amount, r.date].join(' '),
        })),
    )
    .slice(0, 40)
}

export function extractWikiLinks(text: string): string[] {
  if (!text) return []
  const hits = new Set<string>()
  for (const m of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
    const label = m[1].trim()
    if (label) hits.add(label)
  }
  return Array.from(hits)
}

export function knowledgeGraph() {
  const journals = rows('journal_entries')
  const projects = rows('projects')
  const papers = rows('papers')
  const nodesMap = new Map<string, Row>()
  const links: Array<{ source: string; target: string; kind: string }> = []
  const labelToId = new Map<string, string>()

  const addNode = (id: string, name: string, category: string, refId?: number, meta?: string) => {
    if (!nodesMap.has(id)) nodesMap.set(id, { id, name, category, refId, meta })
    labelToId.set(name.toLowerCase(), id)
  }

  for (const j of journals) {
    const label = j.title ? `${j.date} · ${j.title}` : j.date
    addNode('journal-' + j.id, label, 'Daily Note', j.id, j.date)
    labelToId.set(j.date.toLowerCase(), 'journal-' + j.id)
    if (j.title) labelToId.set(j.title.toLowerCase(), 'journal-' + j.id)
  }
  for (const p of projects) {
    addNode('project-' + p.id, p.title, 'Project', p.id, p.category)
    const notes: Record<string, string> = p.nodeNotes || {}
    for (const nodeTitle of new Set([...Object.keys(notes), ...projectNodes(p.markdown,p.title).keys()])) {
      if(nodeTitle===p.title&&!notes[nodeTitle])continue
      const nid = `pnode-${p.id}-${nodeTitle}`
      addNode(nid, nodeTitle, 'Project Node', p.id, p.title)
      labelToId.set((p.title+'#'+nodeTitle).toLowerCase(),nid)
      links.push({ source: 'project-' + p.id, target: nid, kind: 'belongs' })
    }
  }
  for (const pa of papers) {
    addNode('paper-' + pa.id, pa.title, 'Paper', pa.id, `${pa.year || ''} ${pa.venue || ''}`.trim())
  }

  const connectWikilinks = (sourceId: string, text: string) => {
    for (const targetLabel of extractWikiLinks(text)) {
      const existing = labelToId.get(targetLabel.toLowerCase())
      const targetId = existing || 'concept-' + targetLabel
      if (!existing) addNode(targetId, targetLabel, 'Concept')
      if (targetId !== sourceId) links.push({ source: sourceId, target: targetId, kind: 'wikilink' })
    }
  }

  for (const j of journals) connectWikilinks('journal-' + j.id, j.content || '')
  for (const p of projects) {
    connectWikilinks('project-' + p.id, p.markdown || '')
    for (const [nodeTitle, body] of Object.entries((p.nodeNotes || {}) as Record<string, string>)) {
      connectWikilinks(`pnode-${p.id}-${nodeTitle}`, body)
    }
  }
  for (const pa of papers) connectWikilinks('paper-' + pa.id, pa.thesisNote || '')

  // Deduplicate edges
  const seen = new Set<string>()
  const uniqueLinks = links.filter((l) => {
    const k = [l.source, l.target].sort().join('::')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })

  return { nodes: Array.from(nodesMap.values()), links: uniqueLinks }
}

export function dashboard() {
  const now = new Date(),
    today = day(),
    month = today.slice(0, 7),
    prev = day(0, new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7)
  const monday = -(now.getDay() + 6) % 7,
    week = Array.from({ length: 7 }, (_, i) => day(monday + i))
  const cfg = rows('settings')[0]
  const totals = (m: string, type: string) =>
    Number(
      workspace().db
        .prepare(
          "SELECT round(coalesce(sum(amount),0),2) n FROM transactions WHERE date LIKE ? AND type=? AND (type='expense' OR settlementStatus='settled')",
        )
        .get(m + '%', type)?.n,
    )
  const count = (t: string, k: string) => rows(t, 'WHERE ' + k + ' LIKE ?', prev + '%').length
  const income = totals(prev, 'income'),
    expense = totals(prev, 'expense')
  const birthday = rows('friends', 'WHERE birthday IS NOT NULL')
    .map((r) => {
      const md = r.birthday.slice(-5)
      return { id: r.id, name: r.name, date: now.getFullYear() + Number(md < today.slice(5)) + '-' + md }
    })
    .filter((r) => !isNaN(Date.parse(r.date)))
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  const paper = rows('papers', "WHERE status='reading' ORDER BY lastReadAt DESC,id DESC LIMIT 1")[0]
  const monthIncome = totals(month, 'income')
  const monthExpense = totals(month, 'expense')
  const accs = rows('accounts')
  const totalAssets = Math.round(accs.filter((a) => !a.isLiability).reduce((s, a) => s + Number(a.balance), 0) * 100) / 100
  const totalLiabilities = Math.round(accs.filter((a) => a.isLiability).reduce((s, a) => s + Number(a.balance), 0) * 100) / 100
  const activeProjects = rows('projects', 'ORDER BY updatedAt DESC LIMIT 8').map((p) => ({
    id: p.id,
    title: p.title,
    category: p.category,
    status: p.status,
  }))
  const allTodos = rows('todos', "ORDER BY completed ASC, coalesce(startAt, date || ' 09:00') ASC, id DESC")
  return {
    today,
    week,
    userName: cfg?.userName ?? 'Atrium User',
    weatherCity: cfg?.weatherCity ?? 'Guangzhou',
    enabledModules: Array.isArray(cfg?.enabledModules) ? cfg.enabledModules : [],

    appearance: {
      heroBg: cfg?.heroBg || 'preset:mist-peaks',
      glassMode: cfg?.glassMode ?? 'rich',
      accentColor: cfg?.accentColor ?? '#2563EB',
      fontScale: cfg?.fontScale ?? 'standard',
      clock24h: cfg?.clock24h ?? true,
      language: cfg?.language === 'zh' ? 'zh' : 'en',
    },
    aiConfig: {
      provider: cfg?.provider ?? 'openai',
      model: cfg?.model ?? 'gpt-4o-mini',
      configured: Boolean(cfg?.apiKey?.trim()),
      redactSensitive: cfg?.redactSensitive ?? true,
    },
    auth: {
      requireSignIn: Boolean(cfg?.requireSignIn),
      hasPasscode: Boolean(cfg?.authHash),
      email: cfg?.authEmail || 'user@atrium.local',
    },
    graduationDays: cfg ? Math.round((Date.parse(cfg.graduationDate) - Date.parse(today)) / 86400000) : null,
    events: rows('schedule_events', 'WHERE date BETWEEN ? AND ? ORDER BY time', week[0], week[6]),
    todos: allTodos,
    paper: paper && { id: paper.id, title: paper.title, currentPage: paper.currentPage, totalPages: paper.totalPages },
    birthday,
    activeProjects,
    assets: {
      netWorth: Math.round((totalAssets - totalLiabilities) * 100) / 100,
      totalAssets,
      totalLiabilities,
    },
    financeSummary: {
      monthIncome,
      monthExpense,
      monthBalance: Math.round((monthIncome - monthExpense) * 100) / 100,
      accountCount: accs.length,
      recentTransactions: workspace().db.prepare(
        'SELECT id,type,category,amount,date,account,notes FROM transactions ORDER BY date DESC,id DESC LIMIT 3',
      ).all().map(decode),
    },
    recentJournals: workspace().db.prepare(
      'SELECT id,date,title,content,mood,tags,folder FROM journal_entries ORDER BY date DESC,id DESC LIMIT 2',
    ).all().map(decode),
    budget: {
      month,
      spent: monthExpense,
      amount: rows('budgets', "WHERE month=? AND category='总预算'", month)[0]?.amount ?? 0,
    },
    report: {
      month: prev,
      income,
      expense,
      balance: Number((income - expense).toFixed(2)),
      papers: count('papers', 'completedAt'),
      applications: count('job_applications', 'appliedAt'),
      interviews: count('job_applications', 'interviewAt'),
    },
  }
}

