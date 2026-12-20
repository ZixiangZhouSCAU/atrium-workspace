import KnowledgeImport from './KnowledgeImportPanel'
import { Action, FieldInput } from '../design-system/actions'
import { Button, Spinner } from '@heroui/react'
import { ArrowUpRight, BookOpen, FolderKanban, Network, NotebookPen, Search, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { useI18n } from '../i18n'
import Modal from './Modal'

type RecordNode = { id: string; name: string; refId?: number; meta?: string }
type Graph = { nodes: RecordNode[]; links: {source: string; target: string}[] }

export default function KnowledgeHub({ close }: { close: () => void }) {
  const { t } = useI18n()
  const [graph, setGraph] = useState<Graph>()
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState('')
  const [limit, setLimit] = useState(30)
  function reload() {
    setFailed(false)
    api<Graph>('knowledge-graph').then(setGraph).catch(() => setFailed(true))
  }
  useEffect(reload, [])
  const { nodes, neighbors } = useMemo(() => {
    const nodes = new Map(graph?.nodes.map(n => [n.id, n]))
    const neighbors = new Map<string, Set<string>>()
    for (const { source, target } of graph?.links || []) {
      for (const [a,b] of [[source,target],[target,source]]) {
        if (!neighbors.has(a)) neighbors.set(a, new Set())
        neighbors.get(a)!.add(b)
      }
    }
    return { nodes, neighbors }
  }, [graph])
  const count = (n: RecordNode) => neighbors.get(n.id)?.size ?? 0
  const selected = nodes.get(active)
  const records = selected
    ? Array.from(neighbors.get(active) || []).map(id => nodes.get(id)!).filter(Boolean)
    : (graph?.nodes || []).filter(n => [n.name,n.meta].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a,b) => count(b) - count(a))
  function focus(id: string) {
    setActive(id)
    setLimit(30)
  }
  function row(n: RecordNode) {
    const kind = n.id.split('-')[0]
    const page = kind === 'journal' ? 'journal' : kind === 'paper' ? 'papers' : 'projects'
    const Icon = !n.refId ? Network : page === 'journal' ? NotebookPen : page === 'papers' ? BookOpen : FolderKanban
    return <div className="hub-row" key={n.id}>
      <Action onClick={() => focus(n.id)} aria-pressed={active === n.id}>
        <Icon/><span>{n.name}<small>{[n.meta, count(n) + t(' links',' 条关联')].filter(Boolean).join(' · ')}</small></span>
      </Action>
      {n.refId && <a href={'#' + page + '/' + n.refId} onClick={close} aria-label={t('Open ','打开原文 ') + n.name}><ArrowUpRight/></a>}
    </div>
  }
  return <Modal close={close} title={t('Knowledge hub','知识中枢')}>
    <div className="hub-content">
      <KnowledgeImport refresh={reload} />
      <label className="hub-search"><Search/>
        <FieldInput type="search" autoFocus value={query} placeholder={t('Find notes, papers, projects or concepts','搜索小记、论文、项目或概念')}
          onChange={e => { setQuery(e.target.value); focus('') }} />
      </label>
      {selected && <>
        <Button size="sm" variant="ghost" onPress={() => focus('')}>{t('Back to results','返回搜索结果')}</Button>
        {row(selected)}
        <Button variant="secondary" onPress={() => {
          close()
          window.dispatchEvent(new CustomEvent('atrium:assistant', { detail: {
            prompt: t('Find connections in the selected material and cite evidence.', '分析所选材料的联系，逐条标注依据。'),
            source: selected.name
          }}))
        }}><Sparkles/>{t('Bring this title to AI','将此标题带入 AI 助手')}</Button>
      </>}
      <small aria-live="polite">{selected ? t('Related','相关记录') : t('By number of links','按关联数排序')} · {records.length}</small>
      <div className="hub-list" key={active + query}>
        {failed ? t('Unable to load records','暂时无法读取记录') : !graph ? <Spinner/> : records.length ? records.slice(0,limit).map(row) :
          t('Try another search or add [[links]] to a note.', '试试其他关键词，或在小记里用 [[标题]] 建立关联。')}
        {records.length > limit && <Button variant="ghost" onPress={() => setLimit(limit+30)}>{t('More','加载更多')}</Button>}
      </div>
    </div>
  </Modal>
}
