import { Action, FieldInput } from '../design-system/actions'
import { useEffect, useId, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Award,
  BookOpen,
  BriefcaseBusiness,
  CornerDownLeft,
  FileText,
  FolderKanban,
  LayoutDashboard,
  MapPin,
  NotebookPen,
  Search,
  SearchX,
  Sparkles,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import { api, failure, labels, pages, type Data, type Page } from '../api'
import { EmptyState } from '../design-system'
import { useI18n } from '../i18n'
import Modal from './Modal'
import './command-palette.css'

const shortcuts = {
  home: [LayoutDashboard, '总览 首页 仪表盘'],
  projects: [FolderKanban, '项目管理'],
  journal: [NotebookPen, '每日小记 日记 笔记 notes'],
  vault: [UserRound, '个人档案 资料库 证书'],
  friends: [MapPin, '人脉地图 好友 contacts'],
  papers: [BookOpen, '论文研读 文献'],
  finance: [Wallet, '财务账本 记账 收支'],
  career: [BriefcaseBusiness, '求职规划 工作'],
} as const

function resultHref({ page, resource, id }: Data) {
  switch (resource) {
    case 'projects':
    case 'papers':
    case 'journal_entries':
      return '#' + page + '/' + id
    case 'profile':
      return '#vault/profile'
    case 'accounts':
      return '#finance/assets/' + id
    case 'transactions':
      return '#finance/ledger/' + id
    default:
      return '#' + page + '/' + resource + '/' + id
  }
}

export default function CommandPalette({ close, refresh }: { close: () => void; refresh: () => void }) {
  const { t, pageLabel } = useI18n()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Data[]>([])
  const [status, setStatus] = useState<'ready' | 'loading' | 'error'>('ready')
  const [selected, select] = useState(0)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState<'ai' | 'expense' | null>(null)
  const [logged, setLogged] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()
  const term = query.trim().toLowerCase()
  const links = pages.map((page) => ({
    title: pageLabel(page),
    href: '#' + page,
    icon: shortcuts[page][0],
    keywords: [page, labels[page], shortcuts[page][1]].join(' '),
  }))
  links.push({
    title: t('Growth', '成长档案'),
    href: '#vault/growth',
    icon: Award,
    keywords: '成长档案 成长成就 成就树 成长轨迹 Growth Achievements Milestones',
  })
  const options = [
    ...links
      .filter((link) => link.keywords.toLowerCase().includes(term))
      .map((link) => ({
        ...link,
        source: t('Page', '页面'),
      })),
    ...results.map((r) => ({
      title: String(r.title || pageLabel(r.page as Page)),
      href: resultHref(r),
      source: pageLabel(r.page as Page),
      icon: FileText,
    })),
  ]

  useEffect(() => {
    input.current?.focus()
  }, [])
  useEffect(() => {
    if (!query.trim()) return
    let active = true
    const id = setTimeout(async () => {
      try {
        const data = await api<Data[]>('search?q=' + encodeURIComponent(query.trim()))
        if (active) {
          setResults(data)
          setStatus('ready')
        }
      } catch {
        if (active) setStatus('error')
      }
    }, 150)
    return () => {
      active = false
      clearTimeout(id)
    }
  }, [query])

  useEffect(() => {
    document.getElementById(listId + '-' + selected)?.scrollIntoView({ block: 'nearest' })
  }, [selected, listId, query, results])

  function edit(value: string) {
    setQuery(value)
    select(0)
    setResults([])
    setStatus(value.trim() ? 'loading' : 'ready')
    setReply('')
    setLogged(false)
  }

  async function run(action: 'ai' | 'expense') {
    if (!term || busy || (action === 'expense' && logged)) return
    setBusy(action)
    setReply('')
    try {
      if (action === 'ai') {
        close()
        window.dispatchEvent(new CustomEvent('atrium:assistant', { detail: { prompt: query } }))
      } else {
        const parsed = await api('ai/parse-expense', 'POST', { text: query })
        if (!(parsed.amount > 0))
          return setReply(
            t('No valid amount detected. Try “Dinner 85 RMB”.', '未识别到有效金额，请尝试输入“晚餐 85 元”。'),
          )
        const { mode: _m, ...entry } = parsed
        await api('transactions', 'POST', entry)
        setLogged(true)
        refresh()
        setReply(
          t(
            `Logged ${entry.type === 'income' ? 'income' : 'expense'}: ${entry.category} ¥${entry.amount}`,
            `已记入${entry.type === 'income' ? '收入' : '支出'}：${entry.category} ¥${entry.amount}`,
          ),
        )
      }
    } catch (e) {
      failure(e)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal title={t('Search & shortcuts', '搜索与快捷操作')} close={close}>
      <div className="command-palette">
        <div className="cp-field">
          <Search />
          <FieldInput
            ref={input}
            role="combobox"
            aria-label={t('Search workspace', '搜索工作台')}
            aria-autocomplete="list"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={options[selected] ? listId + '-' + selected : undefined}
            autoComplete="off"
            placeholder={t('Find pages, notes, papers…', '查找页面、项目、小记、论文…')}
            value={query}
            readOnly={!!busy}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || !options.length) return
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                select((i) => (i + (e.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length)
              } else if (e.key === 'Enter' && options[selected]) {
                e.preventDefault()
                window.location.hash = options[selected].href
                close()
              }
            }}
          />
          {query && (
            <Action
              disabled={!!busy}
              aria-label={t('Clear', '清空')}
              onClick={() => {
                edit('')
                input.current?.focus()
              }}
            >
              <X />
            </Action>
          )}
        </div>
        <div className="cp-actions">
          <Action disabled={!!busy || !term} onClick={() => run('ai')}>
            <Sparkles />
            {busy === 'ai' ? t('Thinking…', '思考中…') : t('Ask AI', '询问 AI')}
          </Action>
          <Action disabled={!!busy || logged || !/\d/.test(query)} onClick={() => run('expense')}>
            <Wallet />
            {busy === 'expense' ? t('Saving…', '记账中…') : t('Log expense', '快速记一笔')}
          </Action>
        </div>
        {reply && (
          <p role="status" className="cp-reply">
            {reply}
          </p>
        )}
        <div className="cp-caption">
          <span role="status">
            {status === 'loading'
              ? t('Searching records…', '正在搜索记录…')
              : status === 'error'
                ? t('Records unavailable. Check connection.', '无法搜索记录，请检查连接')
                : term
                  ? t(`${options.length} results`, `${options.length} 个结果`)
                  : t('Quick links', '快速前往')}
          </span>
          <small>{t('↑ ↓ Select   Enter Open   Esc Close', '↑ ↓ 选择　回车打开　Esc 关闭')}</small>
        </div>
        <div id={listId} role="listbox" aria-label={t('Results', '搜索结果')} className="cp-list">
          {options.map(({ title, icon: Icon, source, href }, i) => (
            <a
              key={href + '-' + i}
              href={href}
              role="option"
              aria-selected={selected === i}
              id={listId + '-' + i}
              tabIndex={-1}
              onClick={close}
            >
              <Icon />
              <span>{title}</span>
              <small>{source}</small>
              {selected === i ? <CornerDownLeft /> : <ArrowUpRight />}
            </a>
          ))}
        </div>
        {!options.length && status === 'ready' && (
          <EmptyState
            icon={SearchX}
            title={t('No matches', '没有匹配的页面或记录')}
            description={t('Try a shorter keyword or ask AI.', '试试更短的关键词，或点击“询问 AI”。')}
          />
        )}
      </div>
    </Modal>
  )
}
