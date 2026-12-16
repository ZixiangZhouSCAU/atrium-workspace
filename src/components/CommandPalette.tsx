import { useEffect, useState } from 'react'
import { api, failure, pages, type Data, type Page } from '../api'
import { useI18n } from '../i18n'
import Modal from './Modal'

export default function CommandPalette({ close, refresh }: { close: () => void; refresh: () => void }) {
  const { t, pageLabel } = useI18n()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Data[]>([])
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const id = setTimeout(() => {
      if (!query.trim()) setResults([])
      else api<Data[]>('search?q=' + encodeURIComponent(query)).then(setResults).catch(failure)
    }, 150)
    return () => clearTimeout(id)
  }, [query])

  async function ask() {
    if (!query.trim()) return
    setBusy(true)
    try {
      const r = await api('assistant/chat', 'POST', { message: query })
      setReply(`${r.engine}\n${r.answer}`)
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  async function quickExpense() {
    setBusy(true)
    try {
      const parsed = await api('ai/parse-expense', 'POST', { text: query })
      if (!(parsed.amount > 0))
        return setReply(t('No valid amount detected. Try e.g. "Dinner with friends 85 RMB".', '未识别到有效金额，请尝试输入如“和朋友聚餐 85 元”。'))
      const { mode: _m, ...entry } = parsed
      await api('transactions', 'POST', entry)
      refresh()
      setReply(
        t(
          `Logged ${entry.type === 'income' ? 'income' : 'expense'}: ${entry.category} ¥${entry.amount}`,
          `已记入${entry.type === 'income' ? '收入' : '支出'}：${entry.category} ¥${entry.amount}`,
        ),
      )
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t('Search & Quick Commands', '全局搜索与快捷指令')} close={close}>
      <input
        autoFocus
        placeholder={t('Search projects, notes, papers, contacts, or type a command…', '搜索项目、小记、论文、好友，或直接输入指令…')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setReply('')
        }}
        onKeyDown={(e) => e.key === 'Enter' && void ask()}
      />
      <footer>
        <button disabled={busy || !query.trim()} onClick={ask}>
          {t('Ask AI Assistant', '询问 AI 助手')}
        </button>
        <button disabled={busy || !/\d/.test(query)} onClick={quickExpense}>
          {t('Quick Log Expense', '快速记一笔')}
        </button>
      </footer>
      {reply && <p className="text-sm">{reply}</p>}
      <div className="results">
        {results.map((r) => (
          <a key={r.resource + r.id} href={`#${r.page}/${r.resource}/${r.id}`} onClick={close}>
            <span>{r.title}</span>
            <small>{pageLabel(r.page as Page)}</small>
          </a>
        ))}
        {!query.trim() &&
          pages.map((p) => (
            <a key={p} href={'#' + p} onClick={close}>
              <span>{t(`Go to ${pageLabel(p)}`, `前往 ${pageLabel(p)}`)}</span>
              <small>{p}</small>
            </a>
          ))}
      </div>
    </Modal>
  )
}
