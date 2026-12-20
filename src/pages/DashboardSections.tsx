import { Picker } from '../design-system/fields'
import { Action, FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { useEffect, useState, type CSSProperties, type ReactNode, type FormEvent } from 'react'
import { api, assetUrl, failure, money, uploadFile, type Dashboard, type Data } from '../api'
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
  if (/^\/uploads\/[\w-]+\.(png|jpe?g|webp|gif)$/i.test(value)) return 'url("' + assetUrl(value) + '")'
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
        heroBg = await uploadFile(source)
        const image = new Image()
        image.src = assetUrl(heroBg)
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
  return (
    <Modal title={t('Change background', '更换背景')} close={close}>
      <fieldset disabled={busy} className="landscapes">
        {presets.map(([id, en, zh]) => {
          const key = 'preset:' + id
          return (
            <Action key={id} aria-pressed={current === key} onClick={() => save(key)}>
              <span style={{ backgroundImage: landscape(key) }} />
              {t(en, zh)}
            </Action>
          )
        })}
        <label>
          {t('Local image', '上传本地图片')}
          <FieldInput
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.gif"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void save(file)
              e.target.value = ''
            }}
          />
        </label>
        <Action onClick={() => save(defaultBg)}>{t('Restore default', '恢复默认风景图')}</Action>
      </fieldset>
    </Modal>
  )
}

export function QuickEntry({ close, refresh, today }: DialogProps & { today: string }) {
  const { t } = useI18n()
  const [accounts, setAccounts] = useState<Data[]>()
  const [busy, setBusy] = useState(false)
  const [type, setType] = useState('expense')
  useEffect(() => {
    api<Data[]>('accounts')
      .then((list) => setAccounts(list.filter((a) => !a.physical)))
      .catch(failure)
  }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const account = accounts?.find((a) => a.id === Number(form.get('account')))
    if (!account || busy) return
    setBusy(true)
    try {
      await api('transactions', 'POST', {
        date: today,
        type,
        amount: Number(form.get('amount')),
        category: String(form.get('category')).trim(),
        accountId: account.id,
        account: account.name,
        notes: form.get('notes'),
      })
      refresh()
      close()
    } catch (error) {
      failure(error)
      setBusy(false)
    }
  }
  return (
    <Modal title={t('New transaction', '记一笔')} close={close}>
      <form className="quick-entry" onSubmit={submit}>
        <label>
          {t('Type', '收支类型')}
          <Picker aria-label="收支类型" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="expense">{t('Expense', '支出')}</option>
            <option value="income">{t('Income', '收入')}</option>
          </Picker>
        </label>
        <label>
          {t('Amount', '金额')}
          <FieldInput name="amount" type="number" min="0.01" step="0.01" required autoFocus />
        </label>
        <label>
          {t('Category', '分类')}
          <FieldInput key={type} name="category" list="quick-categories" pattern=".*\S.*" required />
          <datalist id="quick-categories">
            {(type === 'expense'
              ? ['餐饮', '交通', '购物', '学习', '生活']
              : ['工资', '兼职', '奖学金', '生活费']
            ).map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </label>
        <label>
          {t('Account', '账户')}
          <Picker aria-label="账户" name="account" required>
            {accounts?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Picker>
        </label>
        <label>
          {t('Notes', '备注')}
          <FieldInput name="notes" />
        </label>
        {accounts?.length === 0 && (
          <a href="#finance">{t('Create a payment account →', '请先添加可支付账户 →')}</a>
        )}
        <Button variant="primary" type="submit" className="primary" isDisabled={busy || !accounts?.length}>
          {t('Save', '保存')}
        </Button>
      </form>
    </Modal>
  )
}

export function Card({
  kind,
  index,
  children,
  style,
}: {
  kind: string
  index: number
  children: ReactNode
  style?: CSSProperties
}) {
  return (
    <section
      className={'bento-card ' + kind}
      style={{ ...style, '--delay': index * 35 + 'ms' } as CSSProperties}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return
        const el = e.currentTarget,
          rect = el.getBoundingClientRect()
        el.style.setProperty('--mx', e.clientX - rect.left + 'px')
        el.style.setProperty('--my', e.clientY - rect.top + 'px')
      }}
    >
      {children}
    </section>
  )
}
function Meter({ value, color }: { value: number; color?: string }) {
  return (
    <div className="bn-meter">
      <div style={{ width: Math.min(100, Math.max(0, value)) + '%', backgroundColor: color }} />
    </div>
  )
}
export function Summary({ data, refresh }: Props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const { paper, activeProjects, assets, financeSummary: f, budget, birthday, report: r } = data
  const read = paper?.totalPages ? Math.round((100 * paper.currentPage) / paper.totalPages) : 0
  const used = budget.amount ? (100 * (f?.monthExpense ?? budget.spent)) / budget.amount : 0
  const recent = f?.recentTransactions ?? []
  return (
    <>
      <Card kind="bn-work" index={3}>
        <a href="#papers" className="bn-stack">
          <div className="bn-head">
            <span className="bn-title"> {t('Reading', '在读论文')}</span>
            <span>→</span>
          </div>
          <strong className="bn-clamp">
            {paper?.title || t('Choose a paper to read', '去论文库选择一篇论文')}
          </strong>
          {paper && (
            <>
              <div className="bn-line">
                {paper.currentPage} / {paper.totalPages}
                <b>{read}%</b>
              </div>
              <Meter value={read} />
            </>
          )}
        </a>
        <div className="bn-divider">{t('Active projects', '活跃项目')}</div>
        {activeProjects.slice(0, 3).map((p) => (
          <a className="bn-row" href={'#projects/' + p.id} key={p.id}>
            <i
              title={p.status}
              className="bn-dot"
              style={{ background: /done|complete|完成/i.test(p.status) ? '#8793a6' : '#319979' }}
            />
            <b className="truncate grow">{p.title}</b>
            <em>{p.category}</em>
          </a>
        ))}
        {!activeProjects.length && <a href="#projects">{t('Start a project →', '创建项目 →')}</a>}
      </Card>
      <Card kind="bn-wallet" index={4}>
        <div className="bn-head">
          <span className="bn-title"> {t('Net worth', '个人净资产')}</span>
          <em>
            {f?.accountCount ?? '—'} {t('accounts', '个账户')}
          </em>
        </div>
        <strong className="bn-amount">{money(assets.netWorth)}</strong>
        <div className="bn-line">
          <span>
            {t('Assets', '总资产')} {money(assets.totalAssets)}
          </span>
          <span>
            {t('Liabilities', '总负债')} {money(assets.totalLiabilities)}
          </span>
        </div>
        <div className="bn-line bn-divider">
          {t('Monthly balance', '本月结余')}
          <b>{f ? money(f.monthBalance) : '—'}</b>
        </div>
        <div className="bn-line">
          <span>
            {t('Income', '收入')} {f ? money(f.monthIncome) : '—'}
          </span>
          <span>
            {t('Spent', '支出')} {money(f?.monthExpense ?? budget.spent)}
          </span>
        </div>
        <Meter value={used} color={used > 100 ? '#EF4444' : used > 80 ? '#F59E0B' : 'var(--pine)'} />
        <div className="bn-line">
          {t('Budget', '预算')} {budget.amount ? money(budget.amount) : t('Unset', '未设置')}
          <span>{Math.round(used)}%</span>
        </div>
        <div className="bn-line mt-auto">
          <Button variant="secondary" size="sm" className="bn-action" onPress={() => setOpen(true)}>
            + {t('Add entry', '记一笔')}
          </Button>
          <a href="#finance">{t('Finance →', '财务详情 →')}</a>
        </div>
      </Card>
      <Journal data={data} refresh={refresh} />
      <Card kind="bn-recent" index={6}>
        <div className="bn-head">
          <span className="bn-title">{t('Recent activity', '最近流水与动态')}</span>
          <a href="#finance">{t('Finance →', '财务详情 →')}</a>
        </div>
        {recent.map((x) => (
          <div key={x.id} className="bn-row">
            <time>{x.date.slice(5)}</time>
            <span className="truncate grow">
              {x.category}
              {x.notes && ' · ' + x.notes}
            </span>
            <b style={{ color: x.type === 'income' ? '#15836b' : '#c46052' }}>
              {x.type === 'income' ? '+' : '−'}
              {money(x.amount)}
            </b>
          </div>
        ))}
        {!recent.length && <span>{t('No transactions yet', '暂无流水')}</span>}
        <div className="bn-stack mt-auto">
          {birthday && (
            <a className="bn-birthday truncate" href="#friends">
              {birthday.date.slice(5)} · {birthday.name} {t('birthday', '生日')}
            </a>
          )}
          <div className="bn-line">
            {t('Last month', '上月')}
            <em>
              {t('Papers', '已读')} {r.papers}
            </em>
            <em>
              {t('Applications', '投递')} {r.applications}
            </em>
            <em>
              {t('Interviews', '面试')} {r.interviews}
            </em>
          </div>
        </div>
      </Card>
      {open && <QuickEntry today={data.today} refresh={refresh} close={() => setOpen(false)} />}
    </>
  )
}
function preview(content: string) {
  return content
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 7)
    .map((line, i) => {
      const heading = /^#{1,6}/.test(line)
      const item = /^([-*+]|\d+[.)])\s+/.test(line)
      const text = line
        .replace(/^(?:#{1,6}|>+|[-*+]|\d+[.)])\s*/, '')
        .replace(/^\[[ xX]\]\s*/, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/(\*\*|__|~~|[*_~])(.+?)\1/g, '$2')
        .replace(/\x60+/g, '')
      return (
        <span key={i} className={heading ? 'note-heading' : ''}>
          {item && '•　'}
          {text}
        </span>
      )
    })
}

function Journal({ data, refresh }: Props) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  async function create() {
    setBusy(true)
    try {
      const entry = await api('journal_entries', 'POST', {
        date: data.today,
        title: '',
        content: '',
        mood: 'Calm',
        tags: [],
      })
      location.hash = '#journal/' + entry.id
      refresh()
    } catch (error) {
      failure(error)
      setBusy(false)
    }
  }

  return (
    <Card index={5} kind="bn-journal">
      <div className="bn-head">
        <span className="bn-title grow">{t('Journal', '每日小记')}</span>
        <Button variant="secondary" size="sm" className="bn-action" isDisabled={busy} onPress={create}>
          + {t('New entry', '写新日记')}
        </Button>
        <a href="#journal">{t('All entries →', '全部小记 →')}</a>
      </div>
      <div className="bn-pages">
        {[0, 1].map((i) => {
          const x = data.recentJournals?.[i]
          return x ? (
            <a className="bn-stack" key={i} href={'#journal/' + x.id}>
              <div className="bn-line">
                {x.date}
                {x.mood && <em>{x.mood}</em>}
              </div>
              <strong className="truncate">{x.title || t('Untitled', '无题')}</strong>
              <div className="bn-clamp">{preview(x.content || '')}</div>
              <div className="truncate mt-auto">
                {Array.isArray(x.tags) && x.tags.map((tag: string) => '#' + tag).join('  ')}
              </div>
            </a>
          ) : (
            <Action key={i} disabled={busy} onClick={create}>
              + {t('Begin a fresh page', '记录今天的故事')}
            </Action>
          )
        })}
      </div>
    </Card>
  )
}
