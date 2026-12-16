import { useEffect, useState, type FormEvent } from 'react'
import { api, failure, money, type Dashboard, type Data } from '../api'
import { useI18n } from '../i18n'
import Modal from '../components/Modal'
import './dashboard.css'

type Props = { data: Dashboard; refresh: () => void }
type DialogProps = { close: () => void; refresh: () => void }

const presets = [
  ['mist-peaks', 'Mist peaks', '晨雾远山'],
  ['azure-coast', 'Azure coast', '碧海晴湾'],
  ['pine-lake', 'Pine lake', '松林静湖'],
  ['sunset-clouds', 'Sunset clouds', '晚霞云海'],
]
const defaultBg = 'preset:mist-peaks'

export function landscape(value = defaultBg) {
  if (/^\/uploads\/[\w-]+\.(png|jpe?g|webp|gif)$/i.test(value)) return 'url("' + value + '")'
  const preset = presets.find(([id]) => 'preset:' + id === value) ?? presets[0]
  return 'url("/hero/' + preset[0] + '.svg")'
}

export function BackgroundPicker({ current = defaultBg, close, refresh }: DialogProps & { current?: string }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  async function save(source: string | File) {
    setBusy(true)
    try {
      let heroBg: string
      if (typeof source === 'string') heroBg = source
      else {
        const form = new FormData()
        form.append('file', source)
        const response = await fetch('/api/upload', { method: 'POST', body: form })
        const result = await response.json().catch(() => null)
        if (!response.ok || !result?.path) throw Error(result?.error || t('Upload failed', '图片上传失败'))
        heroBg = result.path
        const image = new Image()
        image.src = heroBg
        await image.decode()
      }
      await api('settings', 'PATCH', { heroBg })
      refresh()
      close()
    } catch (error) {
      failure(error)
      setBusy(false)
    }
  }
  return <Modal title={t('Change background', '更换背景')} close={close}>
    <fieldset disabled={busy} className="landscapes">
      {presets.map(([id, en, zh]) => {
        const key = 'preset:' + id
        return <button key={id} aria-pressed={current === key} onClick={() => save(key)}>
          <span style={{ backgroundImage: landscape(key) }} />{t(en, zh)}
        </button>
      })}
      <label>{t('Local image', '上传本地图片')}
        <input type="file" accept=".png,.jpg,.jpeg,.webp,.gif" onChange={e => {
          const file = e.target.files?.[0]
          if (file) void save(file)
          e.target.value = ''
        }} />
      </label>
      <button onClick={() => save(defaultBg)}>{t('Restore default', '恢复默认风景图')}</button>
    </fieldset>
  </Modal>
}

function QuickEntry({ close, refresh, today }: DialogProps & { today: string }) {
  const { t } = useI18n()
  const [accounts, setAccounts] = useState<Data[]>()
  const [busy, setBusy] = useState(false)
  const [type, setType] = useState('expense')
  useEffect(() => {
    api<Data[]>('accounts').then(list => setAccounts(list.filter(a => !a.physical))).catch(failure)
  }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const account = accounts?.find(a => a.id === Number(form.get('account')))
    if (!account || busy) return
    setBusy(true)
    try {
      await api('transactions', 'POST', {
        date: today, type, amount: Number(form.get('amount')), category: String(form.get('category')).trim(),
        accountId: account.id, account: account.name, notes: form.get('notes'),
      })
      refresh()
      close()
    } catch (error) {
      failure(error)
      setBusy(false)
    }
  }
  return <Modal title={t('New transaction', '记一笔')} close={close}>
    <form className="quick-entry" onSubmit={submit}>
      <label>{t('Type', '收支类型')}
        <select value={type} onChange={e => setType(e.target.value)}>
          <option value="expense">{t('Expense', '支出')}</option>
          <option value="income">{t('Income', '收入')}</option>
        </select>
      </label>
      <label>{t('Amount', '金额')}<input name="amount" type="number" min="0.01" step="0.01" required autoFocus /></label>
      <label>{t('Category', '分类')}
        <input key={type} name="category" list="quick-categories" pattern=".*\S.*" required />
        <datalist id="quick-categories">
          {(type === 'expense' ? ['餐饮', '交通', '购物', '学习', '生活'] : ['工资', '兼职', '奖学金', '生活费']).map(x => <option key={x} value={x} />)}
        </datalist>
      </label>
      <label>{t('Account', '账户')}
        <select name="account" required>{accounts?.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      </label>
      <label>{t('Notes', '备注')}<input name="notes" /></label>
      {accounts?.length === 0 && <a href="#finance">{t('Create a payment account →', '请先添加可支付账户 →')}</a>}
      <button className="primary" disabled={busy || !accounts?.length}>{t('Save', '保存')}</button>
    </form>
  </Modal>
}

export function FinanceOverview({ data, refresh }: Props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const { assets, budget, financeSummary: summary } = data
  const spent = summary?.monthExpense ?? budget.spent
  const recent = summary?.recentTransactions ?? []
  return <section className="finance-overview">
    <div>
      <h3>{t('Net worth', '个人净资产')} <small>{summary?.accountCount ?? '—'} {t('accounts', '个账户')}</small></h3>
      <strong className="tabular-nums">{money(assets.netWorth)}</strong>
      <p>{t('Assets', '资产总额')} <b>{money(assets.totalAssets)}</b></p>
      <p>{t('Liabilities', '负债总额')} <b>{money(assets.totalLiabilities)}</b></p>
    </div>
    <div>
      <h3>{t('This month', '本月记账概览')} <small>{budget.month}</small></h3>
      <p>{t('Income', '本月收入')} <b className="income">{summary ? money(summary.monthIncome) : '—'}</b></p>
      <p>{t('Expenses', '本月支出')} <b>{money(spent)}</b></p>
      <p>{t('Balance', '本月结余')} <b>{summary ? money(summary.monthBalance) : '—'}</b></p>
      <p>{t('Budget', '总预算')} <span>{money(spent)} / {budget.amount ? money(budget.amount) : t('Unset', '未设置')}</span></p>
      <progress aria-label={t('Budget used', '预算使用进度')} max={budget.amount || 1} value={budget.amount ? spent : 0} />
    </div>
    <div>
      <h3>{t('Recent transactions', '最近流水')}</h3>
      {recent.map(tx => <p key={tx.id}>
        <time>{tx.date.slice(5)}</time>
        <span className="truncate grow">{tx.category}{tx.notes && ' · ' + tx.notes}</span>
        <b className={tx.type}>{tx.type === 'income' ? '+' : '−'}{money(tx.amount)}</b>
      </p>)}
      {!recent.length && <p>{t('No transactions yet', '暂无流水')}</p>}
      <footer><button onClick={() => setOpen(true)}>+ {t('Add entry', '记一笔')}</button>
        <a href="#finance">{t('Finance →', '财务详情 →')}</a></footer>
    </div>
    {open && <QuickEntry today={data.today} close={() => setOpen(false)} refresh={refresh} />}
  </section>
}

function preview(content: string) {
  return content.split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(0, 7).map((line, i) => {
    const heading = /^#{1,6}/.test(line)
    const item = /^([-*+]|\d+[.)])\s+/.test(line)
    const text = line.replace(/^(?:#{1,6}|>+|[-*+]|\d+[.)])\s*/, '').replace(/^\[[ xX]\]\s*/, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/(\*\*|__|~~|[*_~])(.+?)\1/g, '$2').replace(/\x60+/g, '')
    return <span key={i} className={heading ? 'note-heading' : ''}>{item && '•　'}{text}</span>
  })
}

export function DiaryBook({ data, refresh }: Props) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  async function create() {
    setBusy(true)
    try {
      const entry = await api('journal_entries', 'POST', { date: data.today, title: '', content: '', mood: 'Calm', tags: [] })
      location.hash = '#journal/' + entry.id
      refresh()
    } catch (error) {
      failure(error)
      setBusy(false)
    }
  }
  return <section className="diary">
    <header><h3>{t('Journal', '每日小记')}</h3>
      <button disabled={busy} onClick={create}>+ {t('Write a new entry', '写新日记')}</button>
      <a href="#journal">{t('All entries →', '全部小记 →')}</a>
    </header>
    <div className="diary-cover">
      {['最新 · Latest', '上一篇 · Previous'].map((label, index) => {
        const entry = data.recentJournals?.[index]
        const mark = <span className="page-mark">{label}</span>
        const number = <small>—　0{index + 1}　—</small>
        return entry ? <a className="diary-page" key={label} href={'#journal/' + entry.id}>
          {mark}
          <span><time>{entry.date}</time> {entry.mood && <em>{entry.mood}</em>}</span>
          <strong>{entry.title || t('Untitled', '无题')}</strong>
          <span className="note-preview">{preview(entry.content || '')}</span>
          <span className="note-tags">{Array.isArray(entry.tags) && entry.tags.map((tag: string, i: number) => <em key={i}>{tag}</em>)}</span>
          {number}
        </a> : <button key={label} className="diary-page" disabled={busy} onClick={create}>
          {mark}<span className="m-auto">{t('Begin a fresh page', '在这页写下今天的故事')}　＋</span>{number}
        </button>
      })}
    </div>
  </section>
}
