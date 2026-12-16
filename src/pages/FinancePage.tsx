import { useEffect, useState, useRef } from 'react'
import {
  Eye,
  EyeOff,
  ArrowLeftRight,
  Plus,
  SlidersHorizontal,
  Trash2,
  Wallet,
  Landmark,
  CreditCard,
  TrendingUp,
  HandCoins,
  ExternalLink,
  RefreshCw,
  Globe,
  Smartphone,
  Upload,
} from 'lucide-react'
import { api, failure, money, type Data } from '../api'
import { useI18n } from '../i18n'
import Modal from '../components/Modal'
import EChart from '../components/EChart'
import { readBills } from './bills'
import './stage4.css'
import './ledger.css'

const statuses: Record<string, string> = {
  pending: '待结清',
  to_submit: '待提交',
  reviewing: '审核中',
  settled: '已结清',
}

const icons = {
  ICBC: '工商银行',
  CCB: '建设银行',
  ABC: '农业银行',
  BOC: '中国银行',
  CMB: '招商银行',
  COMM: '交通银行',
  CITIC: '中信银行',
  SPDB: '浦发银行',
  '💳': '储蓄卡',
  '💻': '笔记本电脑',
  '📱': '手机',
  '📷': '相机',
  '🖥️': '台式电脑',
  '🚗': '汽车',
  '🏠': '房产',
  '💵': '现金',
  '📦': '其他',
}
function AssetIcon({ value }: { value: string }) {
  return /^[A-Z]+$/.test(value) && Object.hasOwn(icons, value) ? (
    <img width="22" height="22" src={'/banks/' + value + '.png'} alt={icons[value as keyof typeof icons]} />
  ) : (
    <span>{value || '💳'}</span>
  )
}
function IconPicker({ initial = '' }) {
  const [value, set] = useState(initial)
  return (
    <div className="wide flex gap-2 flex-wrap items-center">
      <input type="hidden" name="icon" value={value} />
      {Object.entries(icons).map(([id, name]) => (
        <button
          type="button"
          key={id}
          title={name}
          aria-label={name}
          aria-pressed={id === value}
          style={{
            padding: 6,
            borderRadius: 8,
            background: id === value ? 'var(--tint)' : 'transparent',
            outline: id === value ? '2px solid var(--accent)' : undefined,
          }}
          onClick={() => set(id)}
        >
          <AssetIcon value={id} />
        </button>
      ))}
    </div>
  )
}
const ACCOUNT_GROUPS = [
  { key: '实体资产', match: ['实体资产'] },
  { key: 'Cash & Bank', match: ['Cash & Bank', '资金账户'] },
  { key: 'Investments', match: ['Investments', '投资理财'] },
  { key: 'Credit & Debt', match: ['Credit & Debt', '信用负债'] },
  { key: 'Receivables', match: ['Receivables', '应收借出'] },
] as const

const EXPENSE_CATS = ['餐饮', '交通', '房租', '购物', '办公', '娱乐', '学习', '医疗', '其他']
const INCOME_CATS = ['实习', '生活费', '奖学金', '兼职', '投资收益', '其他']

const initial = (kind: string) => (kind === 'aa' ? 'pending' : kind === 'reimburse' ? 'to_submit' : 'settled')
const sum = (rows: Data[]) => rows.reduce((n, r) => n + Math.round(r.amount * 100), 0) / 100
const fmt = (n: number) => money(n).slice(1)

function group(rows: Data[]) {
  const totals = new Map<string, number>()
  for (const r of rows) totals.set(r.category, (totals.get(r.category) || 0) + Math.round(r.amount * 100))
  return Array.from(totals, ([name, cents]) => ({ name, value: cents / 100 })).sort((a, b) => b.value - a.value)
}

function accountIcon(category: string) {
  if (category === 'Investments' || category === '投资理财') return TrendingUp
  if (category === 'Credit & Debt' || category === '信用负债') return CreditCard
  if (category === 'Receivables' || category === '应收借出') return HandCoins
  return Wallet
}

function Flow({ ins, outs }: { ins: Data[]; outs: Data[] }) {
  const frame = useRef<HTMLDivElement>(null)
  const [height, resize] = useState(0)
  const income = sum(ins),
    expense = sum(outs),
    total = Math.max(income, expense)
  useEffect(() => {
    if (!frame.current) return
    let raf = 0
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.height)
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => resize((prev) => (prev === next ? prev : next)))
    })
    observer.observe(frame.current)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [!!total])
  if (!total) return <small className="m-auto">本月暂无已结清收支</small>
  const left = group(ins),
    right = group(outs)
  if (expense > income) left.push({ name: 'Deficit', value: expense - income })
  if (income > expense) right.push({ name: 'Savings', value: income - expense })
  const count = Math.max(left.length, right.length)
  const gap = Math.min(34, Math.max(18, Math.floor((height || 280) / Math.max(count * 3, 6))))
  const chartHeight = Math.max(200, (height || 280) - 36)
  const space = (count - 1) * gap
  const data: Data[] = [],
    links: Data[] = []
  const middle = 'Inflow ' + fmt(income)
  data.push({
    name: 'hub',
    localY: space / 2 / chartHeight,
    caption: middle,
    label: { position: 'left', formatter: middle },
    itemStyle: { color: '#334155' },
  })
  for (const [side, items] of [left, right].entries()) {
    let y = ((count - items.length) * gap) / 2
    items.forEach(({ name, value }, i) => {
      const id = side + '-' + i,
        save = side === 1 && i === right.length - 1 && income > expense
      const caption = name + ' ' + fmt(value)
      data.push({
        name: id,
        localY: y / chartHeight,
        caption,
        label: { position: side ? 'right' : 'left', formatter: name + '\n' + fmt(value) },
        itemStyle: { color: save ? '#2563EB' : '#94A3B8' },
      })
      y += gap + ((chartHeight - space) * value) / total
      links.push({
        source: side ? 'hub' : id,
        target: side ? id : 'hub',
        caption,
        value,
        lineStyle: { color: save ? '#DBEAFE' : side ? '#E2E8F0' : '#EDF2F7', opacity: 1 },
      })
    })
  }
  const margin = Math.max(
    85,
    ...[...left, ...right].map((x) => Math.max(x.name.length * 10, fmt(x.value).length * 9) + 18),
  )
  return (
    <div className="flow">
      <div ref={frame} style={{ width: '100%', height: '100%', minHeight: 220 }}>
        <EChart
          option={{
            animation: false,
            tooltip: {
              trigger: 'item',
              renderMode: 'richText',
              confine: true,
              shadowBlur: 0,
              formatter: (p: Data) =>
                p.data.caption +
                ' CNY · ' +
                (((p.data.name === 'hub' ? income : p.data.value) / total) * 100).toFixed(1) +
                '% of flow',
            },
            series: [
              {
                type: 'sankey',
                left: margin,
                right: margin,
                top: 22,
                bottom: 22,
                nodeWidth: 12,
                nodeGap: gap,
                draggable: false,
                layoutIterations: 0,
                label: { color: '#111827', fontSize: 13, lineHeight: 18, distance: 9 },
                emphasis: { focus: 'adjacency' },
                data,
                links,
              },
            ],
          }}
        />
      </div>
    </div>
  )
}

export default function FinancePage({ refresh }: { refresh: () => void }) {
  const { t } = useI18n()
  const today = new Date().toLocaleDateString('sv-SE')
  const tabs = {
    ledger: t('Bills', '账单'),
    assets: t('Assets', '资产'),
    budget: t('Budget', '预算'),
    claims: t('Claims', '报销与AA'),
    analytics: t('Analysis', '分析'),
    settings: t('Settings', '设置'),
  }
  const readHashTab = (): keyof typeof tabs => {
    const seg = location.hash.slice(1).split('/')[1] as keyof typeof tabs
    return seg && Object.hasOwn(tabs, seg) ? seg : 'ledger'
  }
  const [tab, setTabState] = useState<keyof typeof tabs>(readHashTab)
  const setTab = (next: keyof typeof tabs) => {
    setTabState(next)
    if (location.hash !== '#finance/' + next) location.hash = '#finance/' + next
  }
  useEffect(() => {
    const sync = () => setTabState(readHashTab())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const [day, pick] = useState('')
  const [query, search] = useState('')
  const [kind, choose] = useState<'expense' | 'income'>('expense')
  const [category, filter] = useState('')
  const [claimQuery, findClaim] = useState('')
  const [status, setStatus] = useState('pending')
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() =>
    JSON.parse(localStorage.getItem('ledger-display') || '{}'),
  )
  const [all, setAll] = useState<Data[]>([])
  const [accounts, setAccounts] = useState<Data[]>([])
  const [transfers, setTransfers] = useState<Data[]>([])
  const [friends, setFriends] = useState<Data[]>([])
  const [limits, setLimits] = useState<Data[]>([])
  const [loaded, setLoaded] = useState(false)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [hideAmount, setHideAmount] = useState(false)
  const [accountFilter, setAccountFilter] = useState<number | null>(null)
  useEffect(() => {
    pick('')
    search('')
    filter('')
    setAccountFilter(null)
    findClaim('')
  }, [month])
  const [modal, open] = useState('')
  const [recordMode, setRecordMode] = useState<'expense' | 'income' | 'transfer'>('expense')
  const [calibrateTarget, setCalibrateTarget] = useState<Data | null>(null)
  const [busy, lock] = useState(false)
  const [draft, edit] = useState<Data>({})
  const [text, type] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const close = () => {
    open('')
    setCalibrateTarget(null)
  }

  async function load(first = false) {
    const [a, b, c, acc, tr] = await Promise.all(
      ['transactions', 'budgets', 'friends', 'accounts', 'account_transfers'].map((k) => api<any>(k)),
    )
    setAll(a)
    setLimits(b)
    setFriends(c)
    setAccounts(acc.sort((x: Data, y: Data) => (x.sortOrder || 0) - (y.sortOrder || 0) || x.id - y.id))
    setTransfers(tr)

    setLoaded(true)
    const hit = first && a.find((r: Data) => r.id === Number(location.hash.split('/')[2]))
    if (hit) {
      setMonth(hit.date.slice(0, 7))
      open(hit.date)
    }
  }

  useEffect(() => {
    load(true).catch(failure)
  }, [])

  async function run(fn: () => Promise<void>) {
    lock(true)
    try {
      await fn()
    } catch (e) {
      failure(e)
    } finally {
      lock(false)
    }
  }

  async function sync() {
    refresh()
    await load()
  }

  const price = (n: number) =>
    '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: !prefs.plain })
  const maskAmt = (v: number) => (hideAmount ? '****' : price(v))

  const totalAssets =
    Math.round(accounts.filter((a) => !a.isLiability).reduce((s, a) => s + Number(a.balance), 0) * 100) / 100
  const totalLiabilities =
    Math.round(accounts.filter((a) => a.isLiability).reduce((s, a) => s + Number(a.balance), 0) * 100) / 100
  const netWorth = Math.round((totalAssets - totalLiabilities) * 100) / 100

  const selectedAccObj = accounts.find((a) => a.id === accountFilter)
  const rows = all.filter((r) => r.date.startsWith(month))
  const filteredRows = selectedAccObj
    ? rows.filter((r) => r.accountId === selectedAccObj.id || (!r.accountId && r.account === selectedAccObj.name))
    : rows
  const filteredTransfers = transfers.filter(
    (t) =>
      t.date.startsWith(month) &&
      (!selectedAccObj || t.fromAccountId === selectedAccObj.id || t.toAccountId === selectedAccObj.id),
  )

  const out = rows.filter((r) => r.type === 'expense')
  const ins = rows.filter((r) => r.type === 'income' && r.settlementStatus === 'settled')
  const monthExpense = sum(out)
  const monthIncome = sum(ins)
  const accName = (id?: number, fallback?: string) =>
    accounts.find((a) => a.id === id)?.name || fallback || 'Default Account'
  const matches = (r: Data, q: string) =>
    [
      r.category,
      r.notes,
      r.account,
      r.amount,
      Number(r.amount).toFixed(2),
      r.date,
      accName(r.accountId),
      accName(r.fromAccountId),
      accName(r.toAccountId),
      friends.find((f) => f.id === r.friendId)?.name,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase())
  const timelineByDate = (() => {
    const map = new Map<string, Data[]>()
    for (const r of filteredRows) {
      if (!matches(r, query) || (day && day !== r.date) || (category && (r.category !== category || r.type !== kind)))
        continue
      if (!map.has(r.date)) map.set(r.date, [])
      map.get(r.date)!.push({ ...r, _kind: 'tx' })
    }
    for (const t of filteredTransfers) {
      if (category || !matches(t, query) || (day && day !== t.date)) continue
      if (!map.has(t.date)) map.set(t.date, [])
      map.get(t.date)!.push({ ...t, _kind: 'transfer' })
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  })()

  const claims = rows.filter(
    (r) =>
      r.splitType !== 'none' &&
      matches(r, claimQuery) &&
      (status === 'all' || (status === 'done') === (r.settlementStatus === 'settled')),
  )
  const [year, m] = month.split('-').map(Number),
    days = new Date(year, m, 0).getDate()
  const daily = Array.from({ length: days }, (_, i) => {
    const date = month + '-' + String(i + 1).padStart(2, '0'),
      items = rows.filter((r) => r.date === date)
    return {
      date,
      items,
      earned: sum(items.filter((r) => r.type === 'income' && r.settlementStatus === 'settled')),
      spent: sum(items.filter((r) => r.type === 'expense')),
    }
  })
  const max = Math.max(1, ...daily.map((d) => d.spent))
  const peak = Math.max(max, ...daily.map((d) => d.earned))
  const slices = group(kind === 'expense' ? out : ins)
  const total = kind === 'expense' ? monthExpense : monthIncome
  const palette = ['#4382ed', '#3cb89a', '#ffaf53', '#9274dc', '#e56b81', '#57b4d3', '#95bf65']
  let offset = 0
  const gradient = slices
    .map((s, i) => {
      const start = offset
      offset += (100 * s.value) / (total || 1)
      return palette[i % palette.length] + ' ' + start + '% ' + offset + '%'
    })
    .join(',')
  const selectDay = (date: string) => pick(day === date ? '' : date)
  const moveMonth = (n: number) => setMonth(new Date(year, m - 1 + n, 1).toLocaleDateString('sv-SE').slice(0, 7))
  const plans = limits.filter((b) => b.month === month)
  const totalBudgetRow = plans.find((b) => b.category === 'Total Budget' || b.category === '总预算')
  const limit = (name: string) => (name === 'Total Budget' ? totalBudgetRow : plans.find((b) => b.category === name))
  const categories = Array.from(
    new Set([
      'Total Budget',
      ...plans.filter((b) => b.category !== '总预算').map((b) => b.category),
      ...EXPENSE_CATS,
      ...out.map((r) => r.category),
    ]),
  )
  const spent = monthExpense,
    cap = totalBudgetRow?.amount ?? 0
  const field = (k: string) => ({
    value: draft[k] ?? '',
    onChange: (e: { target: { value: string } }) => edit({ ...draft, [k]: e.target.value }),
  })
  const details = rows.filter((r) => r.date === modal)

  const liquid = accounts.filter((a) => !a.physical)
  function afterSave() {
    if (tab === 'ledger') {
      search('')
      filter('')
      if (day) pick(draft.date)
      const ids =
        recordMode === 'transfer' ? [Number(draft.fromAccountId), Number(draft.toAccountId)] : [Number(draft.accountId)]
      if (accountFilter && !ids.includes(accountFilter)) setAccountFilter(null)
    }
    setMonth(draft.date.slice(0, 7))
  }
  function openRecord(mode: 'expense' | 'income' | 'transfer' = 'expense') {
    const defaultAcc = liquid.find((x) => x.id === accountFilter) ?? liquid[0]
    const secondAcc = liquid.find((x) => x.id !== defaultAcc?.id)
    setRecordMode(mode)
    edit({
      type: mode === 'income' ? 'income' : 'expense',
      category: mode === 'income' ? '实习' : '餐饮',
      date: (tab === 'ledger' && day) || (today.startsWith(month) ? today : month + '-01'),
      accountId: defaultAcc?.id ?? '',
      account: defaultAcc?.name ?? 'WeChat Pay',
      fromAccountId: defaultAcc?.id ?? '',
      toAccountId: secondAcc?.id ?? '',
      splitType: 'none',
    })
    type('')
    open('record')
  }

  return (
    <>
      <div className="title stageTitle flex-wrap">
        <h1>
          {t('Ledger', '记账')} · {tabs[tab]}
        </h1>
        {tab !== 'assets' && tab !== 'settings' && (
          <div className="flex items-center gap-1">
            <button aria-label="上个月" className="outlineBtn" onClick={() => moveMonth(-1)}>
              ‹
            </button>
            <input
              aria-label={t('Select month', '选择月份')}
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
            />

            <button aria-label="下个月" className="outlineBtn" onClick={() => moveMonth(1)}>
              ›
            </button>
          </div>
        )}
        <button
          className="ml-auto outlineBtn text-sm inline-flex items-center gap-1.5"
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          <Upload className="!w-3.5 !h-3.5" /> {t('Import WeChat / Alipay', '导入账单')}
        </button>
        <input
          hidden
          ref={file}
          type="file"
          accept=".csv,.xlsx"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f)
              run(async () => {
                const { bills, duplicates, skipped } = await readBills(f, all)
                const info = `重复 ${duplicates} 笔，跳过 ${skipped} 行非收支记录`
                if (!bills.length) return alert('没有可导入的新账单。' + info)
                const dates = bills.map((r) => r.date).sort()
                if (!confirm(`${dates[0]} 至 ${dates.at(-1)}，${info}。确认导入 ${bills.length} 笔？`)) return
                await api('transactions/import', 'POST', bills)
                setMonth(dates.at(-1).slice(0, 7))
                await sync()
              })
          }}
        />
        <button className="primary inline-flex items-center gap-1.5" onClick={() => openRecord('expense')}>
          <Plus className="!w-4 !h-4" /> {t('Log Entry', '记一笔')}
        </button>
      </div>

      {tab === 'assets' && (
        <div className="asset-view">
          <section className="networth-card">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-blue-100">{t('Net Worth (CNY)', '净资产（元）')}</span>
              <button
                className="text-blue-100 hover:bg-white/15 hover:text-white p-1.5 rounded-lg"
                title={hideAmount ? t('Show balances', '显示金额') : t('Mask balances', '隐藏金额')}
                onClick={() => setHideAmount((v) => !v)}
              >
                {hideAmount ? <EyeOff className="!w-4 !h-4" /> : <Eye className="!w-4 !h-4" />}
              </button>
            </div>
            <div className="text-[36px] leading-[44px] font-bold tracking-tight tabular-nums my-2">
              {maskAmt(netWorth)}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/20 text-sm">
              <div>
                <div className="text-xs text-blue-100">{t('Total Assets', '总资产')}</div>
                <div className="font-semibold tabular-nums mt-0.5">{maskAmt(totalAssets)}</div>
              </div>
              <div>
                <div className="text-xs text-blue-100">{t('Total Liabilities', '总负债')}</div>
                <div className="font-semibold tabular-nums mt-0.5">{maskAmt(totalLiabilities)}</div>
              </div>
            </div>

            <div className="mt-3 text-sm">
              负债率　{totalAssets > 0 && !hideAmount ? ((100 * totalLiabilities) / totalAssets).toFixed(2) + '%' : '—'}
            </div>
            <div className="flex gap-2 mt-4">
              <button
                className="flex-1 py-1.5 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                onClick={() => openRecord('transfer')}
              >
                <ArrowLeftRight className="!w-3.5 !h-3.5" /> {t('Transfer', '账户转账')}
              </button>
              <button
                className="flex-1 py-1.5 px-3 rounded-lg bg-white text-[#1D4ED8] hover:bg-blue-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                onClick={() => open('addAccount')}
              >
                <Plus className="!w-3.5 !h-3.5" /> {t('Add asset', '添加资产 / 账户')}
              </button>
            </div>
          </section>

          <section className="flex-1 overflow-auto !p-5">
            <div className="flex items-center justify-between mb-3">
              <h2>{t('My Accounts', '我的财产账户')}</h2>
            </div>
            <div className="space-y-4">
              {ACCOUNT_GROUPS.map((grp) => {
                const list = accounts.filter((a) =>
                  (grp.match as readonly string[]).includes(a.physical ? '实体资产' : a.category),
                )
                if (!list.length) return null
                const Icon = accountIcon(grp.key)
                const subtotal = Math.round(list.reduce((s, a) => s + Number(a.balance), 0) * 100) / 100
                return (
                  <details open key={grp.key}>
                    <summary
                      style={{ cursor: 'pointer' }}
                      className="flex items-center justify-between text-xs text-[var(--muted)] pb-1.5 border-b border-[var(--line)]"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Icon className="!w-3.5 !h-3.5 text-[var(--accent)]" />
                        {grp.match.at(-1)} ({list.length})
                      </span>
                      <span className="tabular-nums font-medium">{maskAmt(subtotal)}</span>
                    </summary>
                    <div className="divide-y divide-[var(--line)]">
                      {list.map((acc) => {
                        const active = accountFilter === acc.id
                        return (
                          <div
                            key={acc.id}
                            className={`acc-row ${active ? 'active' : ''}`}
                            onClick={() => {
                              setAccountFilter(acc.id)
                              pick('')
                              search('')
                              filter('')
                              setTab('ledger')
                            }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <AssetIcon value={acc.icon} />
                                <span className="truncate">{acc.name}</span>
                              </div>
                              {acc.note && <small className="block truncate">{acc.note}</small>}
                            </div>
                            <div className="flex items-center gap-2 ml-auto">
                              <span
                                className={`font-semibold text-sm tabular-nums ${acc.isLiability ? 'text-[#DC2626]' : 'text-[var(--ink)]'}`}
                              >
                                {acc.isLiability ? '−' : ''}
                                {maskAmt(Number(acc.balance))}
                              </span>
                              <button
                                title="Calibrate balance"
                                className="p-1 text-[var(--muted)]"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setCalibrateTarget(acc)
                                  open('calibrate')
                                }}
                              >
                                <SlidersHorizontal className="!w-3.5 !h-3.5" />
                              </button>
                              <button
                                title="Delete account"
                                className="p-1 text-[var(--muted)]"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  if (!confirm(`删除账户「${acc.name}」？历史账单将保留。`)) return
                                  run(async () => {
                                    await api('accounts/' + acc.id, 'DELETE')
                                    if (accountFilter === acc.id) setAccountFilter(null)
                                    await sync()
                                  })
                                }}
                              >
                                <Trash2 className="!w-3.5 !h-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </details>
                )
              })}
            </div>
          </section>
        </div>
      )}
      {tab === 'ledger' && (
        <div className="book-grid">
          <div className="book-stack">
            <div className="book-stats">
              {[
                [t('Expense', '支出'), monthExpense],
                [t('Income', '收入'), monthIncome],
                [t('Balance', '结余'), monthIncome - monthExpense],
              ].map(([label, n], i) => (
                <section key={label}>
                  <span>{label}</span>
                  <strong style={{ color: ['var(--out)', 'var(--in)', 'var(--accent)'][i] }}>{price(Number(n))}</strong>
                </section>
              ))}
            </div>
            {!prefs.noChart && (
              <section>
                <h2>每日收支</h2>
                <div className="book-bars">
                  {daily.map(({ date, earned, spent }, i) => (
                    <button
                      key={date}
                      title={date + ' 支出 ' + price(spent) + ' 收入 ' + price(earned)}
                      aria-pressed={day === date}
                      onClick={() => selectDay(date)}
                    >
                      <i style={{ height: spent ? Math.max(2, (spent / peak) * 100) + '%' : 0 }} />
                      <i style={{ height: earned ? Math.max(2, (earned / peak) * 100) + '%' : 0 }} />
                      <span>{i % 2 === 0 ? i + 1 : ''}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section>
              <div className="flex items-center justify-between">
                <h2>分类</h2>
                <div className="seg-tabs">
                  {(['expense', 'income'] as const).map((k) => (
                    <button
                      key={k}
                      aria-pressed={kind === k}
                      onClick={() => {
                        choose(k)
                        filter('')
                      }}
                    >
                      {k === 'expense' ? '支出' : '收入'}
                    </button>
                  ))}
                </div>
              </div>
              {total > 0 ? (
                <div className="book-breakdown">
                  <div className="book-ring-chart">
                    <EChart
                      option={{
                        animationDuration: 680,
                        animationEasing: 'cubicOut',
                        tooltip: {
                          trigger: 'item',
                          backgroundColor: 'rgba(255,255,255,0.96)',
                          borderColor: '#E2E8F0',
                          borderWidth: 1,
                          textStyle: { color: '#0F172A', fontSize: 12 },
                          formatter: (p: Data) =>
                            `<strong>${p.name}</strong><br/>${price(Number(p.value || 0))} (${p.percent}%)`,
                        },
                        title: {
                          text: category || `${slices.length} 类`,
                          subtext: category
                            ? price(slices.find((s) => s.name === category)?.value || 0)
                            : price(total),
                          left: 'center',
                          top: '39%',
                          itemGap: 4,
                          textStyle: { fontSize: 14, fontWeight: 700, color: '#0F172A' },
                          subtextStyle: { fontSize: 11.5, color: '#64748B', fontWeight: 500 },
                        },
                        series: [
                          {
                            type: 'pie',
                            radius: ['62%', '86%'],
                            center: ['50%', '50%'],
                            padAngle: 3,
                            itemStyle: { borderRadius: 6, borderColor: '#F8FAFC', borderWidth: 2 },
                            label: { show: false },
                            emphasis: {
                              scale: true,
                              scaleSize: 7,
                              itemStyle: { shadowBlur: 14, shadowColor: 'rgba(37,99,235,0.22)' },
                            },
                            data: slices.map(({ name, value }, i) => ({
                              name,
                              value,
                              itemStyle: {
                                color: palette[i % palette.length],
                                opacity: category && category !== name ? 0.35 : 1,
                              },
                            })),
                          },
                        ],
                      }}
                      onClick={(e) => {
                        const name = String((e as Data)?.name || '')
                        if (name) filter(category === name ? '' : name)
                      }}
                    />
                  </div>
                  <div className="book-legend">
                    {slices.map(({ name, value }, i) => (
                      <button
                        key={name}
                        aria-pressed={category === name}
                        onClick={() => filter(category === name ? '' : name)}
                      >
                        <i style={{ background: palette[i % palette.length] }} />
                        <span>{name}</span>
                        <small>{((value / total) * 100).toFixed(1)}%</small>
                        <b>{price(value)}</b>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <small className="my-5">暂无记录</small>
              )}
            </section>
            {totalBudgetRow && !prefs.noBudget && (
              <button className="outlineBtn" onClick={() => setTab('budget')}>
                预算{spent > cap ? '超支' : '剩余'} {price(Math.abs(cap - spent))}　›
              </button>
            )}
          </div>
          <div className="book-stack">
            <section>
              <div className="flex items-center justify-between">
                <h2>
                  {year} 年 {m} 月
                </h2>
                <button className="text-sm text-blue-600" onClick={() => pick('')}>
                  整月
                </button>
              </div>
              <div className="book-calendar">
                {Array.from('一二三四五六日').map((x) => (
                  <span key={x}>{x}</span>
                ))}
                {daily.map(({ date, spent, earned }, i) => (
                  <button
                    key={date}
                    aria-label={date}
                    aria-pressed={day === date}
                    className={date === today ? 'today' : ''}
                    onClick={() => selectDay(date)}
                    style={{ gridColumnStart: i === 0 ? ((new Date(year, m - 1, 1).getDay() + 6) % 7) + 1 : undefined }}
                  >
                    {i + 1}
                    {spent > 0 && <small style={{ color: 'var(--out)' }}>−{spent.toFixed(2)}</small>}
                    {earned > 0 && <small style={{ color: 'var(--in)' }}>+{earned.toFixed(2)}</small>}
                  </button>
                ))}
              </div>
            </section>
            <section className="!p-0 flex flex-col overflow-hidden">
              <div className="flex flex-wrap gap-2 items-center px-4 pt-4 pb-3 border-b border-[var(--line)]">
                <h2>{day || '本月'}明细</h2>
                <input
                  type="search"
                  className="min-w-0 flex-1"
                  placeholder="搜索分类、备注、账户或金额"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {selectedAccObj && (
                  <button className="outlineBtn" onClick={() => setAccountFilter(null)}>
                    {selectedAccObj.name} ×
                  </button>
                )}
                {category && (
                  <button className="outlineBtn" onClick={() => filter('')}>
                    {category} ×
                  </button>
                )}
              </div>

              <div className="book-ledger-scroll px-5 py-4 space-y-4">
                {!loaded && <small>加载中…</small>}
                {loaded && !timelineByDate.length && (
                  <div className="py-12 text-center text-[var(--muted)] text-sm">
                    {month} · {t('No entries', '暂无记录')}
                  </div>
                )}
                {timelineByDate.map(([d, items]) => {
                  const dayOut = sum(items.filter((x) => x._kind === 'tx' && x.type === 'expense'))
                  const dayIn = sum(
                    items.filter((x) => x._kind === 'tx' && x.type === 'income' && x.settlementStatus === 'settled'),
                  )
                  const dayLabel = new Date(d + 'T12:00').toLocaleDateString(t('en-US', 'zh-CN'), {
                    month: 'short',
                    day: 'numeric',
                    weekday: 'short',
                  })
                  return (
                    <div key={d} className="day-group">
                      <div className="day-head">
                        <span className="font-semibold text-sm text-[var(--ink)]">{dayLabel}</span>
                        <small className="tabular-nums">
                          {dayOut > 0 ? `支 ${price(dayOut)}` : ''}
                          {dayOut > 0 && dayIn > 0 ? ' · ' : ''}
                          {dayIn > 0 ? `收 ${price(dayIn)}` : ''}
                        </small>
                      </div>
                      <div className="divide-y divide-[var(--line)]">
                        {items.map((item) =>
                          item._kind === 'transfer' ? (
                            <div key={'tr-' + item.id} className="bill-row">
                              <span className="bill-badge transfer">转账</span>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium">
                                  {accName(item.fromAccountId)} → {accName(item.toAccountId)}
                                </div>
                                {item.notes && <small>{item.notes}</small>}
                              </div>
                              <strong className="tabular-nums text-sm text-[var(--accent)]">
                                {price(item.amount)}
                              </strong>
                              <button
                                title="撤销转账"
                                className="p-1 text-[var(--muted)]"
                                onClick={() =>
                                  confirm('撤销转账并恢复双方余额？') &&
                                  run(async () => {
                                    await api('account_transfers/' + item.id, 'DELETE')
                                    await sync()
                                  })
                                }
                              >
                                <Trash2 className="!w-3.5 !h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div key={'tx-' + item.id} className="bill-row">
                              <span className={'bill-badge ' + item.type}>{item.category}</span>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium flex items-center gap-2 flex-wrap">
                                  {item.notes && item.notes !== item.category && <span>{item.notes}</span>}
                                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--muted)]">
                                    {accName(item.accountId, item.account)}
                                  </span>
                                  {item.splitType !== 'none' && (
                                    <span className="status">{statuses[item.settlementStatus]}</span>
                                  )}
                                </div>
                              </div>
                              <strong
                                className={`tabular-nums text-sm ${item.type === 'income' ? 'text-[var(--in)]' : 'text-[var(--out)]'}`}
                              >
                                {item.type === 'income' ? '+' : '−'}
                                {price(item.amount)}
                              </strong>
                              <button
                                title="删除账单"
                                className="p-1 text-[var(--muted)]"
                                onClick={() =>
                                  confirm('删除这笔账单并恢复余额？') &&
                                  run(async () => {
                                    await api('transactions/' + item.id, 'DELETE')
                                    await sync()
                                  })
                                }
                              >
                                <Trash2 className="!w-3.5 !h-3.5" />
                              </button>
                            </div>
                          ),
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
        </div>
      )}
      {tab === 'analytics' && (
        <div className="financeGrid !grid-rows-1 !h-[420px]">
          <section>
            <h2>{t('Sankey Cashflow · CNY', '资金流向 · 元')}</h2>
            {loaded ? <Flow ins={ins} outs={out} /> : <small className="m-auto">{t('Loading…', '加载中…')}</small>}
          </section>
          <section>
            <h2>{t('Daily Spend Heatmap', '每日消费热力图')}</h2>
            <div
              className="heat"
              style={{
                gridTemplateRows:
                  '24px repeat(' + Math.ceil((((new Date(year, m - 1, 1).getDay() + 6) % 7) + days) / 7) + ',1fr)',
              }}
            >
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <small key={d}>{d}</small>
              ))}
              {daily.map(({ date, items, spent }, i) => (
                <button
                  key={date}
                  data-tone={date > today ? 'future' : !spent ? 0 : Math.ceil(Math.sqrt(spent / max) * 4)}
                  aria-current={today === date ? 'date' : undefined}
                  style={{
                    gridColumnStart: i ? undefined : ((new Date(year, m - 1, 1).getDay() + 6) % 7) + 1,
                  }}
                  title={`${date} · Spent ${money(spent)} · ${items.length} entries`}
                  onClick={() => open(date)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <small className="heatKey">
              Less
              {[1, 2, 3, 4].map((n) => (
                <i key={n} data-tone={n} />
              ))}
              More
            </small>
          </section>
        </div>
      )}
      {tab === 'claims' && (
        <section>
          <h2 className="flex items-center justify-between flex-wrap">
            {t('Splits & Reimbursements', 'AA 与报销')}
            <div className="seg-tabs">
              {[
                ['pending', '未结清'],
                ['done', '已结清'],
                ['all', '全部'],
              ].map(([k, v]) => (
                <button key={k} aria-pressed={status === k} onClick={() => setStatus(k)}>
                  {v}
                </button>
              ))}
            </div>
          </h2>
          <div className="flex justify-between items-center my-4">
            <input
              type="search"
              placeholder="搜索报销、联系人或金额"
              value={claimQuery}
              onChange={(e) => findClaim(e.target.value)}
            />
            <b>
              {claims.length} 笔 · {price(sum(claims))}
            </b>
          </div>
          <div className="ledger">
            {!claims.length && <small>暂无记录</small>}
            {claims.map((r) => (
              <div key={r.id}>
                <button onClick={() => open(r.date)}>
                  {[friends.find((f) => f.id === r.friendId)?.name, r.notes || r.category].filter(Boolean).join(' · ')}
                </button>
                <time>{r.date.slice(5).replace('-', '.')}</time>
                <button
                  className="status"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api('transactions/' + r.id, 'PATCH', {
                        settlementStatus:
                          r.settlementStatus === 'settled'
                            ? initial(r.splitType)
                            : r.settlementStatus === 'reviewing'
                              ? 'settled'
                              : 'reviewing',
                      })
                      await sync()
                    })
                  }
                >
                  {statuses[r.settlementStatus]}
                </button>
                <b>{money(r.amount)}</b>
              </div>
            ))}
          </div>
        </section>
      )}
      {tab === 'budget' && (
        <section>
          <h2 className="flex items-center justify-between">
            {t('Monthly Budget', '月度预算')}
            <button className="outlineBtn text-sm" onClick={() => open('budget')}>
              {t('Edit Budget', '调整预算')}
            </button>
          </h2>
          <div className="budgetBars">
            <div>
              <div>
                <strong>{money(spent)}</strong>
                <span> / {money(cap)}</span>
                <small>
                  {!totalBudgetRow ? '未设置' : (spent > cap ? '超支 ' : '剩余 ') + price(Math.abs(cap - spent))}
                </small>
              </div>
              <progress max={cap || 1} value={cap ? spent : Number(!!spent)} />
            </div>
            {plans
              .filter((b) => b.category !== 'Total Budget' && b.category !== '总预算')
              .map((b) => {
                const used = sum(out.filter((r) => r.category === b.category))
                return (
                  <div key={b.id}>
                    <div>
                      {b.category} · {out.filter((x) => x.category === b.category).length} 笔
                      <b>
                        <span style={{ color: used > b.amount ? '#dc4152' : '#078560' }}>
                          {used > b.amount ? '超支' : '剩余'} {price(Math.abs(b.amount - used))}　
                        </span>
                        {fmt(used)}
                        <span> / {fmt(b.amount)}</span>
                      </b>
                    </div>
                    <progress max={b.amount || 1} value={b.amount ? used : Number(!!used)} />
                  </div>
                )
              })}
          </div>
        </section>
      )}
      {tab === 'settings' && (
        <section className="book-settings">
          <h2>账单显示</h2>
          {Object.entries({ plain: '隐藏金额千分位', noChart: '隐藏每日收支图', noBudget: '隐藏账单页预算' }).map(
            ([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="checkbox"
                  checked={!!prefs[key]}
                  onChange={(e) => {
                    const next = { ...prefs, [key]: e.target.checked }
                    setPrefs(next)
                    localStorage.setItem('ledger-display', JSON.stringify(next))
                  }}
                />
              </label>
            ),
          )}
        </section>
      )}
      {/* Modals */}
      {modal === 'addAccount' && (
        <Modal title="添加资产或负债" close={close}>
          <form
            className="stageForm"
            onSubmit={(e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              const category = String(fd.get('category'))
              run(async () => {
                await api('accounts', 'POST', {
                  name: String(fd.get('name')).trim(),
                  category: category === '实体资产' ? '投资理财' : category,
                  physical: Number(category === '实体资产'),
                  icon: fd.get('icon') || (category === '实体资产' ? '💻' : '💳'),
                  balance: Number(fd.get('balance') || 0),
                  note: String(fd.get('note') || '').trim(),
                  isLiability: category === '信用负债' ? 1 : 0,
                  sortOrder: accounts.length + 1,
                })
                close()
                await sync()
              })
            }}
          >
            <label className="wide">
              名称
              <input name="name" required autoFocus placeholder="例如 招行储蓄卡、笔记本电脑" />
            </label>
            <label>
              分类
              <select name="category" defaultValue="资金账户">
                {ACCOUNT_GROUPS.map((g) => (
                  <option key={g.key} value={g.match.at(-1)}>
                    {g.match.at(-1)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              当前估值 / 余额 / 负债（元）
              <input name="balance" type="number" step="0.01" defaultValue="0" required />
            </label>
            <IconPicker />
            <label className="wide">
              备注（选填）
              <input name="note" placeholder="例如 尾号 6812，每月 10 日还款" />
            </label>
            <button className="primary wide" disabled={busy}>
              保存
            </button>
          </form>
        </Modal>
      )}

      {modal === 'calibrate' && calibrateTarget && (
        <Modal title={`编辑估值与图标 · ${calibrateTarget.name}`} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const iconValue = new FormData(e.currentTarget).get('icon')
              const val = Number(new FormData(e.currentTarget).get('balance'))
              run(async () => {
                await api('accounts/' + calibrateTarget.id, 'PATCH', { balance: val, icon: iconValue })
                close()
                await sync()
              })
            }}
          >
            <IconPicker initial={calibrateTarget.icon} />
            <label>
              估值或余额（元）
              <input
                name="balance"
                type="number"
                step="0.01"
                autoFocus
                required
                defaultValue={calibrateTarget.balance}
              />
            </label>
            <button className="primary" disabled={busy}>
              确认保存
            </button>
          </form>
        </Modal>
      )}

      {modal === 'budget' ? (
        <Modal title="调整月度预算" close={close}>
          <form
            className="stageForm"
            onSubmit={(e) => {
              e.preventDefault()
              const values = new FormData(e.currentTarget)
              const totalValue = values.get('Total Budget')
              if (
                totalValue !== '' &&
                categories.slice(1).reduce((n, k) => n + Math.round(Number(values.get(k)) * 100), 0) >
                  Math.round(Number(totalValue) * 100)
              )
                return alert('分类预算之和不能超过总预算')
              run(async () => {
                try {
                  for (const category of categories) {
                    const v = values.get(category),
                      b = limit(category)
                    if (v === '') {
                      if (b) await api('budgets/' + b.id, 'DELETE')
                      continue
                    }
                    if (Number(v) !== b?.amount)
                      await api(b ? 'budgets/' + b.id : 'budgets', b ? 'PATCH' : 'POST', {
                        month,
                        category: b?.category || (category === 'Total Budget' ? '总预算' : category),
                        amount: Number(v),
                      })
                  }
                } finally {
                  await sync()
                }
                close()
              })
            }}
          >
            {categories.map((c) => (
              <label key={c}>
                {c === 'Total Budget' ? '总预算' : c}
                <input type="number" min="0" step=".01" name={c} defaultValue={limit(c)?.amount} placeholder="不限" />
              </label>
            ))}
            <button disabled={busy} className="primary wide">
              保存预算
            </button>
          </form>
        </Modal>
      ) : modal === 'record' ? (
        <Modal title={t('Log Entry', '记一笔')} close={close}>
          <div className="seg-tabs w-full">
            {(
              [
                ['expense', t('Expense', '支出')],
                ['income', t('Income', '收入')],
                ['transfer', t('Transfer', '转账')],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className="flex-1"
                aria-pressed={recordMode === k}
                onClick={() => {
                  setRecordMode(k)
                  if (k !== 'transfer') edit({ ...draft, type: k, category: k === 'income' ? '实习' : '餐饮' })
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          {recordMode === 'transfer' ? (
            <form
              className="stageForm"
              onSubmit={(e) => {
                e.preventDefault()
                run(async () => {
                  await api('transfers', 'POST', {
                    fromAccountId: Number(draft.fromAccountId),
                    toAccountId: Number(draft.toAccountId),
                    amount: Number(draft.amount),
                    date: draft.date,
                    notes: draft.notes || '',
                  })
                  afterSave()
                  close()
                  await sync()
                })
              }}
            >
              <label>
                转出账户
                <select {...field('fromAccountId')}>
                  {liquid.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({money(Number(a.balance))})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                转入账户
                <select {...field('toAccountId')}>
                  {liquid.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({money(Number(a.balance))})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                金额（元）
                <input required type="number" min=".01" step=".01" autoFocus {...field('amount')} />
              </label>
              <label>
                日期
                <input required type="date" {...field('date')} />
              </label>
              <label className="wide">
                备注
                <input {...field('notes')} placeholder="选填" />
              </label>
              <button className="primary wide" disabled={busy}>
                确认转账
              </button>
            </form>
          ) : (
            <>
              <div className="quick">
                <input value={text} placeholder="例如 昨晚支付宝聚餐 86 元" onChange={(e) => type(e.target.value)} />
                <button
                  disabled={busy || !text.trim()}
                  onClick={() =>
                    run(async () => {
                      const result = await api('ai/parse-expense', 'POST', { text: text.replace('昨晚', '昨天晚上') })
                      const matchedAcc = liquid.find(
                        (a) => a.name.includes(result.account) || result.account.includes(a.name.slice(0, 2)),
                      )
                      setRecordMode(result.type === 'income' ? 'income' : 'expense')
                      edit({ ...draft, ...result, accountId: matchedAcc?.id ?? draft.accountId, notes: text })
                    })
                  }
                >
                  智能识别
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(recordMode === 'income' ? INCOME_CATS : EXPENSE_CATS).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`px-2.5 py-1 text-xs rounded-lg border ${draft.category === c ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-hover)] font-semibold' : 'border-[var(--line)] bg-white text-[var(--muted)]'}`}
                    onClick={() => edit({ ...draft, category: c })}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <form
                className="stageForm"
                onSubmit={(e) => {
                  e.preventDefault()
                  run(async () => {
                    const accObj = accounts.find((a) => a.id === Number(draft.accountId))
                    await api('transactions', 'POST', {
                      category: String(draft.category || '其他').trim(),
                      date: draft.date,
                      account: accObj?.name || draft.account || 'WeChat Pay',
                      accountId: accObj?.id ?? null,
                      notes: draft.notes || '',
                      splitType: draft.splitType || 'none',
                      type: recordMode,
                      friendId: Number(draft.friendId) || null,
                      amount: Number(draft.amount),
                      settlementStatus: initial(draft.splitType || 'none'),
                    })
                    afterSave()
                    close()
                    await sync()
                  })
                }}
              >
                <label>
                  金额（元）
                  <input required type="number" min=".01" step=".01" autoFocus {...field('amount')} />
                </label>
                <label>
                  账户
                  <select {...field('accountId')}>
                    {liquid.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({money(Number(a.balance))})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  分类
                  <input required pattern=".*\S.*" {...field('category')} />
                </label>
                <label>
                  日期
                  <input required type="date" {...field('date')} />
                </label>
                <label>
                  分摊与报销
                  <select {...field('splitType')}>
                    <option value="none">无</option>
                    <option value="aa">AA 分摊</option>
                    <option value="reimburse">报销</option>
                  </select>
                </label>
                <label>
                  关联联系人
                  <select {...field('friendId')}>
                    <option value="">无</option>
                    {friends.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="wide">
                  备注
                  <input {...field('notes')} placeholder="选填" />
                </label>
                <button className="primary wide" disabled={busy}>
                  保存账单
                </button>
              </form>
            </>
          )}
        </Modal>
      ) : (
        modal &&
        !['addAccount', 'calibrate'].includes(modal) && (
          <Modal title={modal + ' · 账单'} close={close}>
            <div className="ledger">
              {!details.length && <small>当天暂无账单</small>}
              {details.map((r) => (
                <div key={r.id}>
                  <span>
                    {r.category} · {accName(r.accountId, r.account)}
                    <br />
                    <small>{r.notes}</small>
                  </span>
                  <b>
                    {r.type === 'income' ? '+' : '−'}
                    {money(r.amount)}
                  </b>
                  <button
                    disabled={busy}
                    onClick={() =>
                      confirm('确认删除这笔账单？') &&
                      run(async () => {
                        await api('transactions/' + r.id, 'DELETE')
                        await sync()
                      })
                    }
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </Modal>
        )
      )}
    </>
  )
}
