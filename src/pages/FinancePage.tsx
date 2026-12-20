import { Picker } from '../design-system/fields'
import { Action, FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { lazy, Suspense, useEffect, useState, useRef } from 'react'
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
  CalendarDays,
} from 'lucide-react'
import { api, failure, money, type Data } from '../api'
import { useI18n } from '../i18n'
import Modal from '../components/Modal'
import EChart from '../components/EChart'
import QianjiRecordSheet from '../components/QianjiRecordSheet'
import { getCategoryMeta } from '../components/qianjiCategories'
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
      <FieldInput type="hidden" name="icon" value={value} />
      {Object.entries(icons).map(([id, name]) => (
        <Action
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
        </Action>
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

const SparkAreaChart = lazy(() => import('../components/tremor/SparkAreaChart'))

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
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income' | 'transfer'>('all')
  const [showCalendar, setShowCalendar] = useState(() => (typeof window !== 'undefined' ? window.innerWidth > 900 : true))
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
  const [editingTx, setEditingTx] = useState<Data | null>(null)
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
    const hit = first && tab === 'ledger' && a.find((r: Data) => r.id === Number(location.hash.split('/')[2]))
    if (hit) {
      setMonth(hit.date.slice(0, 7))
      open(hit.date)
    }
  }

  useEffect(() => {
    load(true).catch(failure)
  }, [])

  const linkedAccount = Number(location.hash.match(/^#finance\/assets\/(\d+)$/)?.[1])
  useEffect(() => {
    if (loaded && linkedAccount) document.getElementById('account-' + linkedAccount)?.scrollIntoView({ block: 'center' })
  }, [loaded, linkedAccount])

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
    if (typeFilter !== 'transfer') {
      for (const r of filteredRows) {
        if (typeFilter !== 'all' && r.type !== typeFilter) continue
        if (!matches(r, query) || (day && day !== r.date) || (category && (r.category !== category || r.type !== kind)))
          continue
        if (!map.has(r.date)) map.set(r.date, [])
        map.get(r.date)!.push({ ...r, _kind: 'tx' })
      }
    }
    if (typeFilter === 'all' || typeFilter === 'transfer') {
      for (const t of filteredTransfers) {
        if (category || !matches(t, query) || (day && day !== t.date)) continue
        if (!map.has(t.date)) map.set(t.date, [])
        map.get(t.date)!.push({ ...t, _kind: 'transfer' })
      }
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
  const plotted = daily.filter(({ date }) => date <= today)
  const hasTrend = plotted.length > 1 && plotted.some((d) => d.spent || d.earned)
  const trend = (label: string, values: number[]) =>
    !prefs.noChart && !hideAmount && hasTrend ? (
      <Suspense fallback={<div className="qj-spark" />}>
        <SparkAreaChart label={label} data={values} />
      </Suspense>
    ) : null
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
  function openRecord(mode: 'expense' | 'income' | 'transfer' = 'expense', txToEdit?: Data) {
    const defaultAcc = liquid.find((x) => x.id === accountFilter) ?? liquid[0]
    const secondAcc = liquid.find((x) => x.id !== defaultAcc?.id)
    setEditingTx(txToEdit ?? null)
    setRecordMode(txToEdit ? (txToEdit.type === 'income' ? 'income' : 'expense') : mode)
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
      <div className="qj-subnav-bar">
        <div className="qj-subnav-tabs" role="tablist" aria-label="记账功能导航">
          {(
            [
              ['ledger', '明细'],
              ['analytics', '统计'],
              ['assets', '资产'],
              ['budget', '预算'],
              ['claims', '报销'],
              ['settings', '设置'],
            ] as const
          ).map(([k, label]) => (
            <Action
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={tab === k ? 'active' : ''}
              onClick={() => setTab(k)}
            >
              {label}
            </Action>
          ))}
        </div>

        <div className="qj-subnav-actions">
          {tab !== 'ledger' && tab !== 'assets' && tab !== 'settings' && (
            <div className="qj-inline-month">
              <Action type="button" aria-label="上个月" onClick={() => moveMonth(-1)}>
                ‹
              </Action>
              <span>
                {year}年{String(m).padStart(2, '0')}月
              </span>
              <Action type="button" aria-label="下个月" onClick={() => moveMonth(1)}>
                ›
              </Action>
            </div>
          )}
          <Button variant="outline" size="sm"
            type="button"
            className="qj-subtle-btn"
            isDisabled={busy}
            aria-label="导入微信 CSV / 支付宝 XLSX 账单"
            onPress={() => file.current?.click()}
          >
            <Upload className="!w-3.5 !h-3.5" /> <span>导入账单</span>
          </Button>
          <FieldInput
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
        </div>
      </div>

      {tab === 'assets' && (
        <div className="asset-view">
          <section className="networth-card">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-blue-100">{t('Net Worth (CNY)', '净资产（元）')}</span>
              <Action
                className="text-blue-100 hover:bg-white/15 hover:text-white p-1.5 rounded-lg"
                title={hideAmount ? t('Show balances', '显示金额') : t('Mask balances', '隐藏金额')}
                onClick={() => setHideAmount((v) => !v)}
              >
                {hideAmount ? <EyeOff className="!w-4 !h-4" /> : <Eye className="!w-4 !h-4" />}
              </Action>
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
              <Action
                className="flex-1 py-1.5 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                onClick={() => openRecord('transfer')}
              >
                <ArrowLeftRight className="!w-3.5 !h-3.5" /> {t('Transfer', '账户转账')}
              </Action>
              <Button variant="primary"
                className="flex-1 py-1.5 px-3 rounded-lg bg-white text-[#1D4ED8] hover:bg-blue-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                onPress={() => open('addAccount')}
              >
                <Plus className="!w-3.5 !h-3.5" /> {t('Add asset', '添加资产 / 账户')}
              </Button>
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
                            id={'account-' + acc.id}
                            style={acc.id === linkedAccount ? { background: 'var(--atrium-accent-soft)', boxShadow: 'inset 3px 0 var(--atrium-accent)' } : undefined}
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
                              <Action
                                title="Calibrate balance"
                                className="p-1 text-[var(--muted)]"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setCalibrateTarget(acc)
                                  open('calibrate')
                                }}
                              >
                                <SlidersHorizontal className="!w-3.5 !h-3.5" />
                              </Action>
                              <Action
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
                              </Action>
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
        <div className="space-y-4">
          <section className={`qj-hero-card ${prefs.heroBlur ? 'is-blurred' : ''}`}>
            <div className="qj-hero-bg" aria-hidden="true" />
            <div className="qj-hero-scrim" aria-hidden="true" />
            <div className="qj-hero-content">
              <div className="qj-hero-top">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" isIconOnly size="sm" type="button" className="qj-month-btn" aria-label="上个月" onPress={() => moveMonth(-1)}>
                    ‹
                  </Button>
                  <span className="qj-month-title">
                    {year} 年 {String(m).padStart(2, '0')} 月
                  </span>
                  <Button variant="ghost" isIconOnly size="sm" type="button" className="qj-month-btn" aria-label="下个月" onPress={() => moveMonth(1)}>
                    ›
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <Action
                    type="button"
                    className={`qj-hero-ghost ${prefs.heroBlur ? 'active' : ''}`}
                    title="切换背景毛玻璃模糊效果"
                    onClick={() => {
                      const next = { ...prefs, heroBlur: !prefs.heroBlur }
                      setPrefs(next)
                      localStorage.setItem('ledger-display', JSON.stringify(next))
                    }}
                  >
                    <SlidersHorizontal className="!w-3.5 !h-3.5" />
                    <span>{prefs.heroBlur ? '毛玻璃' : '清晰'}</span>
                  </Action>
                  <Action type="button" className="qj-hero-ghost" onClick={() => openRecord('transfer')}>
                    <ArrowLeftRight className="!w-3.5 !h-3.5" /> 转账
                  </Action>
                  <Action
                    type="button"
                    className="qj-hero-ghost"
                    title={hideAmount ? '显示金额' : '隐藏金额'}
                    onClick={() => setHideAmount((v) => !v)}
                  >
                    {hideAmount ? <EyeOff className="!w-4 !h-4" /> : <Eye className="!w-4 !h-4" />}
                  </Action>
                </div>
              </div>
              <div className="qj-hero-metrics">
                <div>
                  <small>本月支出</small>
                  <strong className="tabular-nums">{maskAmt(monthExpense)}</strong>
                  {trend('每日支出', plotted.map((d) => d.spent))}
                </div>
                <div>
                  <small>本月收入</small>
                  <strong className="tabular-nums">{maskAmt(monthIncome)}</strong>
                  {trend('每日收入', plotted.map((d) => d.earned))}
                </div>
                <div>
                  <small>本月结余</small>
                  <strong className="tabular-nums">{maskAmt(monthIncome - monthExpense)}</strong>
                  {trend('每日净收支', plotted.map((d) => d.earned - d.spent))}
                </div>
              </div>
              {totalBudgetRow && !prefs.noBudget && (
                <Action type="button" className="qj-budget-strip" onClick={() => setTab('budget')}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span>
                      月预算 {maskAmt(cap)} · {spent > cap ? `已超支 ${maskAmt(spent - cap)}` : `剩余 ${maskAmt(cap - spent)}`}
                    </span>
                    <span className="tabular-nums opacity-90">
                      {cap > 0 ? Math.min(100, Math.round((spent / cap) * 100)) : 0}% ›
                    </span>
                  </div>
                  <div className="qj-budget-track">
                    <div
                      className={`qj-budget-fill ${spent > cap ? 'over' : ''}`}
                      style={{ width: `${cap > 0 ? Math.min(100, (spent / cap) * 100) : 0}%` }}
                    />
                  </div>
                </Action>
              )}
            </div>
          </section>

          <div className="book-grid">
          <div className="book-stack">
            {!prefs.noChart && (
              <section>
                <h2>每日收支</h2>
                <div className="book-bars">
                  {daily.map(({ date, earned, spent }, i) => (
                    <Action
                      key={date}
                      title={date + ' 支出 ' + price(spent) + ' 收入 ' + price(earned)}
                      aria-pressed={day === date}
                      onClick={() => selectDay(date)}
                    >
                      <i style={{ height: spent ? Math.max(2, (spent / peak) * 100) + '%' : 0 }} />
                      <i style={{ height: earned ? Math.max(2, (earned / peak) * 100) + '%' : 0 }} />
                      <span>{i % 2 === 0 ? i + 1 : ''}</span>
                    </Action>
                  ))}
                </div>
              </section>
            )}
            <section>
              <div className="flex items-center justify-between">
                <h2>分类</h2>
                <div className="seg-tabs">
                  {(['expense', 'income'] as const).map((k) => (
                    <Action
                      key={k}
                      aria-pressed={kind === k}
                      onClick={() => {
                        choose(k)
                        filter('')
                      }}
                    >
                      {k === 'expense' ? '支出' : '收入'}
                    </Action>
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
                      <Action
                        key={name}
                        aria-pressed={category === name}
                        onClick={() => filter(category === name ? '' : name)}
                      >
                        <i style={{ background: palette[i % palette.length] }} />
                        <span>{name}</span>
                        <small>{((value / total) * 100).toFixed(1)}%</small>
                        <b>{price(value)}</b>
                      </Action>
                    ))}
                  </div>
                </div>
              ) : (
                <small className="my-5">暂无记录</small>
              )}
            </section>
            {totalBudgetRow && !prefs.noBudget && (
              <Button variant="outline" className="outlineBtn" onPress={() => setTab('budget')}>
                预算{spent > cap ? '超支' : '剩余'} {price(Math.abs(cap - spent))}　›
              </Button>
            )}
          </div>
          <div className="book-stack">
            {showCalendar && (
              <section>
                <div className="flex items-center justify-between">
                  <h2>
                    {year} 年 {m} 月日历
                  </h2>
                  <div className="flex items-center gap-3">
                    {day && (
                      <Action type="button" className="text-xs text-[#2563EB]" onClick={() => pick('')}>
                        查看整月
                      </Action>
                    )}
                    <Action type="button" className="text-xs text-[var(--muted)]" onClick={() => setShowCalendar(false)}>
                      收起
                    </Action>
                  </div>
                </div>
                <div className="book-calendar">
                  {Array.from('一二三四五六日').map((x) => (
                    <span key={x}>{x}</span>
                  ))}
                  {daily.map(({ date, spent, earned }, i) => (
                    <Action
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
                    </Action>
                  ))}
                </div>
              </section>
            )}
            <section className="!p-0 flex flex-col overflow-hidden">
              <div className="qj-ledger-toolbar">
                <div className="qj-filter-pills">
                  {(
                    [
                      ['all', '全部'],
                      ['expense', '支出'],
                      ['income', '收入'],
                      ['transfer', '转账'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <Action
                      key={k}
                      type="button"
                      className={typeFilter === k ? 'active' : ''}
                      onClick={() => setTypeFilter(k)}
                    >
                      {lbl}
                    </Action>
                  ))}
                </div>
                <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                  <FieldInput
                    type="search"
                    className="qj-search-input"
                    placeholder="搜索分类、备注、账户或金额"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <Action
                    type="button"
                    className={`qj-subtle-btn ${showCalendar ? 'active' : ''}`}
                    title="显示/隐藏日历"
                    onClick={() => setShowCalendar((v) => !v)}
                  >
                    <CalendarDays className="!w-3.5 !h-3.5" />
                    <span>日历</span>
                  </Action>
                </div>
                {(selectedAccObj || category || day) && (
                  <div className="flex items-center gap-1.5 flex-wrap w-full">
                    {day && (
                      <Action type="button" className="qj-active-tag" onClick={() => pick('')}>
                        {day} ×
                      </Action>
                    )}
                    {selectedAccObj && (
                      <Action type="button" className="qj-active-tag" onClick={() => setAccountFilter(null)}>
                        {selectedAccObj.name} ×
                      </Action>
                    )}
                    {category && (
                      <Action type="button" className="qj-active-tag" onClick={() => filter('')}>
                        {category} ×
                      </Action>
                    )}
                  </div>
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
                        {items.map((item) => {
                          const meta = getCategoryMeta(
                            item._kind === 'transfer' ? '转账' : item.category,
                            item._kind === 'transfer' ? 'transfer' : item.type,
                          )
                          const CatIcon = meta.icon
                          return item._kind === 'transfer' ? (
                            <div key={'tr-' + item.id} className="bill-row qj-bill-row">
                              <span className="qj-row-icon" style={{ background: meta.bg, color: meta.color }}>
                                <CatIcon className="!w-4 !h-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold text-[var(--ink)]">
                                  {accName(item.fromAccountId)} → {accName(item.toAccountId)}
                                </div>
                                {item.notes && <small className="block truncate">{item.notes}</small>}
                              </div>
                              <strong className="tabular-nums text-sm text-[var(--accent)]">
                                {price(item.amount)}
                              </strong>
                              <Action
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
                              </Action>
                            </div>
                          ) : (
                            <div
                              key={'tx-' + item.id}
                              className="bill-row qj-bill-row cursor-pointer"
                              onClick={() => openRecord(item.type === 'income' ? 'income' : 'expense', item)}
                            >
                              <span className="qj-row-icon" style={{ background: meta.bg, color: meta.color }}>
                                <CatIcon className="!w-4 !h-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold text-[var(--ink)] flex items-center gap-1.5 flex-wrap">
                                  <span>{item.category}</span>
                                  {item.notes && item.notes !== item.category && (
                                    <span className="text-xs font-normal text-[var(--muted)] truncate max-w-[200px]">
                                      · {item.notes}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--muted)]">
                                    {accName(item.accountId, item.account)}
                                  </span>
                                  {item.splitType !== 'none' && (
                                    <span className="status">{statuses[item.settlementStatus]}</span>
                                  )}
                                </div>
                              </div>
                              <strong
                                className={`tabular-nums text-sm font-bold ${item.type === 'income' ? 'text-[var(--in)]' : 'text-[var(--out)]'}`}
                              >
                                {item.type === 'income' ? '+' : '−'}
                                {price(item.amount)}
                              </strong>
                              <Action
                                title="删除账单"
                                className="p-1 text-[var(--muted)]"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  confirm('删除这笔账单并恢复余额？') &&
                                    run(async () => {
                                      await api('transactions/' + item.id, 'DELETE')
                                      await sync()
                                    })
                                }}
                              >
                                <Trash2 className="!w-3.5 !h-3.5" />
                              </Action>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
          </div>
        </div>
      )}
      {tab === 'analytics' && (
        <div className="space-y-4">
          <section className="qj-rank-card">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2>{kind === 'expense' ? '支出分类排行' : '收入分类排行'}</h2>
              <div className="qj-filter-pills">
                {(['expense', 'income'] as const).map((k) => (
                  <Action
                    key={k}
                    type="button"
                    className={kind === k ? 'active' : ''}
                    onClick={() => {
                      choose(k)
                      filter('')
                    }}
                  >
                    {k === 'expense' ? '支出' : '收入'}
                  </Action>
                ))}
              </div>
            </div>
            {slices.length > 0 ? (
              <div className="qj-rank-list">
                {slices.map(({ name, value }) => {
                  const meta = getCategoryMeta(name, kind)
                  const Icon = meta.icon
                  const pct = total > 0 ? (value / total) * 100 : 0
                  const count = (kind === 'expense' ? out : ins).filter((r) => r.category === name).length
                  return (
                    <Action
                      key={name}
                      type="button"
                      className="qj-rank-row"
                      onClick={() => {
                        filter(name)
                        setTypeFilter(kind)
                        setTab('ledger')
                      }}
                    >
                      <span className="qj-row-icon" style={{ background: meta.bg, color: meta.color }}>
                        <Icon className="!w-4 !h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="font-semibold text-[var(--ink)]">
                            {name}
                            <small className="ml-1.5 text-xs font-normal text-[var(--muted)]">
                              {pct.toFixed(1)}% · {count}笔
                            </small>
                          </span>
                          <strong className="tabular-nums text-sm text-[var(--ink)]">{price(value)}</strong>
                        </div>
                        <div className="qj-rank-track">
                          <div
                            className="qj-rank-fill"
                            style={{ width: `${Math.max(2, pct)}%`, background: meta.color }}
                          />
                        </div>
                      </div>
                    </Action>
                  )
                })}
              </div>
            ) : (
              <small className="block py-6 text-center text-[var(--muted)]">本月暂无{kind === 'expense' ? '支出' : '收入'}记录</small>
            )}
          </section>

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
              {['一', '二', '三', '四', '五', '六', '日'].map((d) => (
                <small key={d}>{d}</small>
              ))}
              {daily.map(({ date, items, spent }, i) => (
                <Action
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
                </Action>
              ))}
            </div>
            <small className="heatKey">
              少
              {[1, 2, 3, 4].map((n) => (
                <i key={n} data-tone={n} />
              ))}
              多
            </small>
          </section>
          </div>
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
                <Action key={k} aria-pressed={status === k} onClick={() => setStatus(k)}>
                  {v}
                </Action>
              ))}
            </div>
          </h2>
          <div className="flex justify-between items-center my-4">
            <FieldInput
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
                <Action onClick={() => open(r.date)}>
                  {[friends.find((f) => f.id === r.friendId)?.name, r.notes || r.category].filter(Boolean).join(' · ')}
                </Action>
                <time>{r.date.slice(5).replace('-', '.')}</time>
                <Action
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
                </Action>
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
            <Button variant="outline" className="outlineBtn text-sm" onPress={() => open('budget')}>
              {t('Edit Budget', '调整预算')}
            </Button>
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
          {Object.entries({
            heroBlur: '账单顶部森林背景开启毛玻璃模糊',
            plain: '隐藏金额千分位',
            noChart: '隐藏每日收支图',
            noBudget: '隐藏账单页预算',
          }).map(
            ([key, label]) => (
              <label key={key}>
                {label}
                <FieldInput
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
              <FieldInput name="name" required autoFocus placeholder="例如 招行储蓄卡、笔记本电脑" />
            </label>
            <label>
              分类
              <Picker aria-label="资产分类" name="category" defaultValue="资金账户">
                {ACCOUNT_GROUPS.map((g) => (
                  <option key={g.key} value={g.match.at(-1)}>
                    {g.match.at(-1)}
                  </option>
                ))}
              </Picker>
            </label>
            <label>
              当前估值 / 余额 / 负债（元）
              <FieldInput name="balance" type="number" step="0.01" defaultValue="0" required />
            </label>
            <IconPicker />
            <label className="wide">
              备注（选填）
              <FieldInput name="note" placeholder="例如 尾号 6812，每月 10 日还款" />
            </label>
            <Button variant="primary" type="submit" className="primary wide" isDisabled={busy}>
              保存
            </Button>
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
              <FieldInput
                name="balance"
                type="number"
                step="0.01"
                autoFocus
                required
                defaultValue={calibrateTarget.balance}
              />
            </label>
            <Button variant="primary" type="submit" className="primary" isDisabled={busy}>
              确认保存
            </Button>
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
                <FieldInput type="number" min="0" step=".01" name={c} defaultValue={limit(c)?.amount} placeholder="不限" />
              </label>
            ))}
            <Button variant="primary" type="submit" isDisabled={busy} className="primary wide">
              保存预算
            </Button>
          </form>
        </Modal>
      ) : modal === 'record' ? (
        <QianjiRecordSheet
          initialMode={recordMode}
          initialDraft={draft}
          editingTx={editingTx}
          accounts={accounts}
          friends={friends}
          onClose={() => {
            setEditingTx(null)
            close()
          }}
          onSaved={async () => {
            afterSave()
            await sync()
          }}
        />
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
                  <Action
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
                  </Action>
                </div>
              ))}
            </div>
          </Modal>
        )
      )}
      <Button variant="primary"
        type="button"
        className="qj-fab"
        aria-label="记一笔"
        onPress={() => openRecord('expense')}
      >
        <Plus className="!w-5 !h-5" />
        <span>记一笔</span>
      </Button>
    </>
  )
}
