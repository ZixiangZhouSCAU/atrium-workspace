import { Picker } from '../design-system/fields'
import { Action, FieldInput } from '../design-system/actions'
import { Button, Chip } from '@heroui/react'
import type { LinkCommand, LinkTarget } from '../components/WikiInput'
import { projectNodes } from '../utils/mindmap'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2, Network, Feather, Calendar, Sparkles, Bold, Italic, List, ListOrdered, ListTodo, Quote, CodeXml, Link2 } from 'lucide-react'
import { api, failure, type Data } from '../api'
import { useI18n } from '../i18n'
import EChart from '../components/EChart'
import LiveOutlineEditor from '../components/LiveOutlineEditor'
import './projects.css'
import { askFromRecord } from './knowledgeActions'

const CAT_COLORS: Record<string, string> = {
  'Daily Note': '#2563EB',
  Project: '#1E3A8A',
  'Project Node': '#0EA5E9',
  Paper: '#4F46E5',
  Concept: '#64748B',
}

const MOODS = ['Focused', 'Steady', 'Calm', 'Inspired', 'Reflective', 'Tired']

export default function JournalPage({ refresh }: { refresh?: () => void }) {
  const { t } = useI18n()
  const today = new Date().toLocaleDateString('sv-SE')
  const [folder, setFolder] = useState('*')
  const [folderName, setFolderName] = useState('')
  const [entries, setEntries] = useState<Data[]>([])
  const [projects, setProjects] = useState<Data[]>([])
  const [papers, setPapers] = useState<Data[]>([])
  const [graphData, setGraphData] = useState<{ nodes: Data[]; links: Data[] }>({ nodes: [], links: [] })
  const [view, setView] = useState<'write' | 'graph'>('write')
  const [activeId, setActiveId] = useState<number>(0)
  const [query, setQuery] = useState('')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [mood, setMood] = useState('Focused')
  const [tagsText, setTagsText] = useState('')
  const [saveTip, setSaveTip] = useState('Synced')
  const linkCommand = useRef<LinkCommand>(null)
  const pending = useRef(new Map<number, { timer: number; data: Data; save: () => void }>())

  async function load(selectId?: number) {
    const [js, ps, pas, kg] = await Promise.all([
      api<Data[]>('journal_entries'),
      api<Data[]>('projects'),
      api<Data[]>('papers'),
      api<{ nodes: Data[]; links: Data[] }>('knowledge-graph'),
    ])
    const sorted = js.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    setEntries(sorted)
    setProjects(ps)
    setPapers(pas)
    setGraphData(kg)
    const hashId = Number(location.hash.split('/')[1])
    const hit = sorted.find((x) => x.id === (selectId || hashId || activeId)) || sorted[0]
    if (hit) pickEntry(hit)
  }

  function pickEntry(j: Data) {
    setFolderName('')
    setActiveId(j.id)
    const draft = pending.current.get(j.id)?.data
    const tags = draft?.tags ?? j.tags
    const selectedMood = draft?.mood ?? j.mood
    setTitle(draft?.title ?? j.title ?? '')
    setContent(draft?.content ?? j.content ?? '')
    setMood(MOODS.includes(selectedMood) ? selectedMood : 'Focused')
    setTagsText(Array.isArray(tags) ? tags.join(', ') : '')
    setSaveTip(draft ? 'Saving…' : 'Synced')
  }

  useEffect(() => {
    load().catch(failure)
    return () => {
      for (const job of pending.current.values()) {
        clearTimeout(job.timer)
        job.save()
      }
    }
  }, [])

  const current = entries.find((e) => e.id === activeId)

  function scheduleSave(next: { title?: string; content?: string; mood?: string; tags?: string[] }) {
    if (!activeId) return
    setSaveTip('Saving…')
    const old = pending.current.get(activeId)
    if (old) clearTimeout(old.timer)
    const data = { ...old?.data, ...next }
    const save = async () => {
      pending.current.delete(activeId)
      try {
        const updated = await api<Data>('journal_entries/' + activeId, 'PATCH', data)
        setEntries((prev) => prev.map((x) => (x.id === activeId ? updated : x)))
        const kg = await api<{ nodes: Data[]; links: Data[] }>('knowledge-graph')
        setGraphData(kg)
        setSaveTip('Auto-saved')
        refresh?.()
      } catch (e) {
        setSaveTip('Save failed')
        failure(e)
      }
    }
    pending.current.set(activeId, { save, data, timer: window.setTimeout(save, 350) })
  }

  async function createTodayOrNew() {
    const existingToday = entries.find((e) => e.date === today)
    const created = await api<Data>('journal_entries', 'POST', {
      folder: folder === '*' ? '' : folder,
      date: today,
      title: existingToday ? t('Field Notes Addendum', '补充小记') : t('Daily Reflection', '每日复盘'),
      content: t(`# ${today} Notes\n- Core progress and reflections\n- Linked projects: `, `# ${today} 小记\n- 今日进展与思考\n- 关联项目 `),
      tags: ['Reflection'],
      mood: 'Calm',
    })
    await load(created.id)
    setView('write')
  }

  const linkTargets = useMemo(() => {
    const list: LinkTarget[] = []
    for (const p of projects) list.push({ label: p.title, kind: t('Project', '项目'), href: '#projects/' + p.id })
    for (const j of entries)
      if (j.id !== activeId)
        list.push({ label: j.date, kind: t('Journal', '小记'), context: j.title, href: '#journal/' + j.id })
    for (const p of projects) {
      for (const [label, id] of projectNodes(p.markdown, p.title)) {
        if (label !== p.title)
          list.push({ label, kind: t('Node', '节点'), context: p.title, href: '#projects/' + p.id + '/' + id })
      }
    }
    for (const pa of papers) list.push({ label: pa.title, kind: t('Paper', '论文'), href: '#papers/' + pa.id })
    const counts = new Map<string, number>()
    for (const item of list) {
      const key = item.label.toLowerCase()
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    for (const item of list) {
      if (item.href.startsWith('#projects/') && item.href.split('/').length === 3) {
        item.qualified = item.context + '#' + item.label
        if (counts.get(item.label.toLowerCase())! > 1) item.insert = item.qualified
      }
    }
    const recent = entries.flatMap((j) =>
      Array.from(String(j.content || '').matchAll(/\[\[([^\]]+)\]\]/g), (m) => m[1]),
    )
    const order = new Map(Array.from(new Set(recent), (name, i) => [name, i]))
    return list.sort(
      (a, b) => (order.get(a.insert || a.label) ?? Infinity) - (order.get(b.insert || b.label) ?? Infinity),
    )
  }, [projects, papers, entries, activeId, t])

  const outgoing = useMemo(() => {
    const hits: string[] = []
    for (const m of content.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const k = m[1].trim()
      if (k && !hits.includes(k)) hits.push(k)
    }
    return hits
  }, [content])

  const backlinks = useMemo(() => {
    if (!current) return []
    const keys = [current.date, current.title].filter(Boolean) as string[]
    const list: Array<{ source: string; excerpt: string; href: string; kind: string }> = []
    for (const p of projects) {
      for (const [nodeName, body] of Object.entries((p.nodeNotes || {}) as Record<string, string>)) {
        if (keys.some((k) => body.includes(`[[${k}]]`))) {
          list.push({
            source: `${p.title} / ${nodeName}`,
            excerpt: body,
            href: '#projects/' + p.id,
            kind: 'Project Node',
          })
        }
      }
    }
    for (const pa of papers) {
      if (keys.some((k) => (pa.thesisNote || '').includes(`[[${k}]]`))) {
        list.push({ source: pa.title, excerpt: pa.thesisNote, href: '#papers/' + pa.id, kind: 'Paper Note' })
      }
    }
    for (const j of entries) {
      if (j.id !== current.id && keys.some((k) => (j.content || '').includes(`[[${k}]]`))) {
        list.push({
          source: `${j.date} · ${j.title || 'Daily Note'}`,
          excerpt: j.content,
          href: '#journal/' + j.id,
          kind: 'Daily Note',
        })
      }
    }
    return list
  }, [current, projects, papers, entries])

  useEffect(() => {
    function followLink() {
      const id = Number(location.hash.match(/^#journal\/(\d+)/)?.[1])
      const note = entries.find((item) => item.id === id)
      if (note) {
        pickEntry(note)
        setView('write')
      }
    }
    window.addEventListener('hashchange', followLink)
    return () => window.removeEventListener('hashchange', followLink)
  }, [entries])

  const related = useMemo(() => {
    const labels = new Set(tagsText.split(/[、,，\s]+/).map(tag => tag.trim().toLowerCase()).filter(tag => tag && tag !== 'reflection'))
    if (!labels.size) return []
    return [
      ...entries.filter(item => item.id !== activeId).map(item => ({ item, href: '#journal/' + item.id })),
      ...papers.map(item => ({ item, href: '#papers/' + item.id })),
    ].map(({item, href}) => ({
      href,
      name: item.title || item.date,
      shared: Array.isArray(item.tags) ? item.tags.filter((tag: string) => labels.has(String(tag).toLowerCase())) : [],
    })).filter(item => item.shared.length)
       .sort((a, b) => b.shared.length - a.shared.length)
       .slice(0, 3)
  }, [activeId, entries, papers, tagsText])

  const folders = Array.from(new Set<string>(entries.map((e) => e.folder).filter(Boolean)))
  const inFolder = (name: string) => entries.filter((e) => name === '*' || (e.folder || '') === name)
  const filteredEntries = inFolder(folder).filter((e) =>
    [e.date, e.title, e.content, ...(e.tags || [])].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )

  const graphOption = useMemo(() => {
    const categories = Object.keys(CAT_COLORS).map((name) => ({ name, itemStyle: { color: CAT_COLORS[name] } }))
    const degree = new Map<string, number>()
    for (const l of graphData.links) {
      degree.set(l.source, (degree.get(l.source) || 0) + 1)
      degree.set(l.target, (degree.get(l.target) || 0) + 1)
    }
    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(255,255,255,0.96)',
        borderColor: '#E2E8F0',
        borderWidth: 1,
        textStyle: { color: '#0F172A', fontSize: 13 },
        formatter: (p: Data) => {
          if (p.dataType !== 'node') return ''
          return `<strong>${p.data.name}</strong><br/><span style="color:#64748B">${p.data.category}${p.data.meta ? ' · ' + p.data.meta : ''}</span>`
        },
      },
      series: [
        {
          type: 'graph',
          layout: 'force',
          roam: true,
          draggable: true,
          categories,
          force: { repulsion: 260, edgeLength: [55, 130], gravity: 0.14 },
          label: {
            show: true,
            position: 'bottom',
            fontSize: 12,
            color: '#334155',
            distance: 6,
            formatter: (p: Data) => (p.name.length > 18 ? p.name.slice(0, 18) + '…' : p.name),
          },
          lineStyle: { color: '#94A3B8', width: 1.2, opacity: 0.65, curveness: 0.12 },
          emphasis: {
            focus: 'adjacency',
            lineStyle: { color: '#2563EB', width: 2.2, opacity: 1 },
          },
          data: graphData.nodes.map((n) => {
            const deg = degree.get(n.id) || 1
            return {
              ...n,
              symbolSize: Math.min(26, 9 + deg * 2.8),
              itemStyle: {
                color: CAT_COLORS[n.category] || '#2563EB',
                borderColor: '#FFFFFF',
                borderWidth: 1.5,
                shadowBlur: 8,
                shadowColor: 'rgba(37,99,235,0.22)',
              },
            }
          }),
          links: graphData.links,
        },
      ],
    }
  }, [graphData])

  function visitRecord(href: string) {
    if (href !== location.hash) {
      location.hash = href
      return
    }
    const note = entries.find(item => '#journal/' + item.id === href)
    if (note) pickEntry(note)
  }

  function jumpWiki(label: string) {
    const hit =
      linkTargets.find((x) => x.qualified === label) ||
      linkTargets.find((x) => x.label.toLowerCase() === label.toLowerCase())
    if (hit) visitRecord(hit.href)
  }

  return (
    <div className="journal-page flex flex-col gap-4 h-full">
      <div className="title !mb-0 flex-wrap">
        <h1 className="inline-flex items-center gap-2">
          <Feather className="!w-6 !h-6 text-[var(--accent)]" />
          {t('Daily Journal', '每日小记')}
        </h1>
        <div className="seg-tabs">
          <Action aria-pressed={view === 'write'} onClick={() => setView('write')}>
            {t('Notes & Backlinks', '小记与双链')}
          </Action>
          <Action aria-pressed={view === 'graph'} onClick={() => setView('graph')}>
            <Network className="!w-3.5 !h-3.5 inline mr-1" />
            {t(`Knowledge Graph (${graphData.nodes.length})`, `知识图谱 (${graphData.nodes.length})`)}
          </Action>
        </div>
        <Chip className="ml-auto" size="sm" variant="soft">{t(saveTip, ({ 'Synced': '已同步', 'Saving…': '保存中…', 'Auto-saved': '已自动保存', 'Save failed': '保存失败' } as Record<string, string>)[saveTip])}</Chip>
        {current && view === 'write' && (
          <Button size="sm" variant="secondary" isDisabled={!content.trim()} onPress={() => askFromRecord(
            t('Summarize this entry. Separate facts, questions and next steps.', '整理这篇小记，区分事实、疑问和下一步。涉及实验时分列观察和推测。'),
            [current.date, title, content].join('\n'),
          )}>
            <Sparkles size={15} /> {t('Review entry', 'AI 复盘本篇')}
          </Button>
        )}
        <Button size="sm" className="knowledge-primary" onPress={createTodayOrNew}>
          <Plus className="!w-4 !h-4" /> {t('New Entry', '新建小记')}
        </Button>
      </div>

      {view === 'graph' ? (
        <section className="flex-1 min-h-[560px] relative !p-0 overflow-hidden bg-[var(--paper)]">
          <div className="px-5 py-3 border-b border-[var(--line)] bg-[var(--paper)] backdrop-blur flex items-center justify-between flex-wrap gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              {Object.entries(CAT_COLORS).map(([k, color]) => (
                <span key={k} className="inline-flex items-center gap-1.5 text-[var(--muted)] font-medium">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />
                  {k}
                </span>
              ))}
            </div>
          </div>
          <div className="flex-1 h-[calc(100dvh-230px)] min-h-[480px]">
            <EChart
              option={graphOption}
              onClick={(e) => {
                const n = e.data as Data
                if (!n?.id) return
                if (n.id.startsWith('journal-') && n.refId) {
                  const hit = entries.find((x) => x.id === n.refId)
                  if (hit) {
                    pickEntry(hit)
                    setView('write')
                  }
                } else if ((n.id.startsWith('project-') || n.id.startsWith('pnode-')) && n.refId) {
                  location.hash = '#projects/' + n.refId
                } else if (n.id.startsWith('paper-')) {
                  location.hash = n.refId ? '#papers/' + n.refId : '#papers'
                }
              }}
            />
          </div>
        </section>
      ) : (
        <div className="journal-layout grid grid-cols-[248px_minmax(0,1.55fr)_300px] gap-4 min-h-[560px] h-[calc(100dvh-188px)]">
          {/* Left Timeline List */}
          <section className="!p-0 overflow-hidden flex flex-col">
            <div className="p-3 border-b border-[var(--line)]">
              <Picker
                aria-label="小记文件夹"
                className="w-full mb-2"
                value={folder}
                onChange={(e) => {
                  const name = e.target.value
                  setFolder(name)
                  const first = inFolder(name)[0]
                  if (first) pickEntry(first)
                  else setActiveId(0)
                }}
              >
                {['*', '', ...folders].map((f) => (
                  <option key={f} value={f}>
                    {f === '*' ? '全部小记' : f || '未分类'} · {inFolder(f).length}
                  </option>
                ))}
              </Picker>
              <FieldInput
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Search date, title, or tag…', '检索日期、标题或标签…')}
                className="w-full px-3 py-1.5 text-sm border border-[var(--line)] rounded-lg bg-[var(--canvas)] focus:bg-[var(--paper)] focus:border-[var(--accent)] outline-none"
              />
            </div>
            <div className="flex-1 overflow-auto p-2 space-y-1">
              {filteredEntries.map((j) => (
                <Action
                  key={j.id}
                  onClick={() => pickEntry(j)}
                  className={`w-full text-left p-2.5 rounded-xl border transition-all ${j.id === activeId ? 'bg-[var(--accent-soft)] border-[var(--atrium-accent-border)]' : 'border-transparent hover:bg-[var(--surface)]'}`}
                >
                  <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="!w-3 h-3 text-[var(--accent)]" />
                      {j.date}
                    </span>
                    <span>{j.mood}</span>
                  </div>
                  <div className="font-serif-formal font-semibold text-sm text-[var(--ink)] truncate mt-0.5">
                    {j.title || 'Untitled Note'}
                  </div>
                  <small className="line-clamp-1">{j.content?.replace(/[#*\-[\]]/g, '')}</small>
                </Action>
              ))}
            </div>
          </section>

          {/* Center Live-Rendered SiYuan Journal Canvas */}
          <section className="!p-0 overflow-hidden flex flex-col">
            {current ? (
              <>
                <div className="px-6 py-4 border-b border-[var(--line)] bg-[var(--paper)] flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <FieldInput
                      value={title}
                      placeholder={t('Entry title…', '输入今日小记标题…')}
                      className="flex-1 font-serif-formal text-xl font-bold bg-transparent outline-none text-[var(--ink)]"
                      onChange={(e) => {
                        setTitle(e.target.value)
                        scheduleSave({ title: e.target.value })
                      }}
                    />
                    <Picker aria-label="心情"
                      value={mood}
                      className="text-xs border border-[var(--line)] rounded-lg px-2 py-1 bg-[var(--paper)] text-[var(--muted)]"
                      onChange={(e) => {
                        setMood(e.target.value)
                        scheduleSave({ mood: e.target.value })
                      }}
                    >
                      {MOODS.map((m) => (
                        <option key={m} value={m}>
                          {t(m, ['专注', '平稳', '平静', '有灵感', '沉思', '疲惫'][MOODS.indexOf(m)])}
                        </option>
                      ))}
                    </Picker>
                    {entries.length > 1 && (
                      <Action
                        title={t('Delete entry', '删除小记')}
                        className="p-1.5 text-[var(--muted)]"
                        onClick={async () => {
                          if (!confirm(t('Delete this journal entry?', '确定删除这篇小记？'))) return
                          await api('journal_entries/' + current.id, 'DELETE')
                          await load()
                        }}
                      >
                        <Trash2 className="!w-4 !h-4" />
                      </Action>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                    <FieldInput
                      list="note-folders"
                      className="w-28"
                      value={folderName}
                      placeholder={current.folder || '新建文件夹'}
                      onChange={(e) => setFolderName(e.target.value)}
                    />
                    <datalist id="note-folders">
                      {folders.map((f) => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                    <Action
                      type="button"
                      onClick={async () => {
                        const name = folderName.trim()
                        if (name === '*') return
                        try {
                          await api('journal_entries/' + current.id, 'PATCH', { folder: name })
                          setEntries((prev) => prev.map((e) => (e.id === current.id ? { ...e, folder: name } : e)))
                          setFolder(name)
                          setFolderName('')
                        } catch (err) {
                          failure(err)
                        }
                      }}
                    >
                      {folderName.trim() ? '移入' : '移至未分类'}
                    </Action>
                    <span className="tabular-nums">{current.date}</span>
                    <span>·</span>
                    <FieldInput
                      value={tagsText}
                      placeholder={t(
                        'Tags (comma-separated, e.g. Research, Review, Life)',
                        '标签（逗号分隔，如：科研复盘、生活）',
                      )}
                      className="flex-1 bg-transparent outline-none text-xs"
                      onChange={(e) => {
                        setTagsText(e.target.value)
                        scheduleSave({ tags: e.target.value.split(/[、,，\s]+/).filter(Boolean) })
                      }}
                    />
                  </div>
                </div>
                <LiveOutlineEditor
                  key={activeId}
                  journal
                  toolbar={(format, source, toggle) => (
                    <div className="journal-tools" role="group" aria-label={t('Formatting', '文本格式')}
                      onMouseDown={(e) => e.preventDefault()}>
                      {([
                        ['# ', t('Heading 1', '一级标题'), 'H1'],
                        ['## ', t('Heading 2', '二级标题'), 'H2'],
                        ['### ', t('Heading 3', '三级标题'), 'H3'],
                        ['**', t('Bold', '粗体'), <Bold />],
                        ['*', t('Italic', '斜体'), <Italic />],
                        ['- ', t('Bullet list', '无序列表'), <List />],
                        ['1. ', t('Ordered list', '有序列表'), <ListOrdered />],
                        ['- [ ] ', t('Task list', '待办清单'), <ListTodo />],
                        ['> ', t('Quote', '引用'), <Quote />],
                        ['```', t('Code block', '代码块'), <CodeXml />],
                        ['[[', t('Wiki link', '双链'), <Link2 />],
                      ] as const).map(([token, title, icon]) => (
                        <Action key={token} type="button" title={title} aria-label={title}
                          onClick={() => token === '[[' ? linkCommand.current?.open() : format(token)}>
                          {icon}
                        </Action>
                      ))}
                      <Action type="button" onClick={toggle}>
                        {source ? t('Live preview', '即时渲染') : t('Markdown source', 'Markdown 源码')}
                      </Action>
                    </div>
                  )}
                  targets={linkTargets}
                  linkCommand={linkCommand}
                  markdown={content}
                  onChange={(next) => {
                    setContent(next)
                    scheduleSave({ content: next })
                  }}
                  onWikiClick={jumpWiki}
                />
              </>
            ) : (
              <div className="p-8 text-center text-sm text-[var(--muted)]">{t('No entries yet', '暂无小记')}</div>
            )}
          </section>

          {/* Right Bidirectional Backlinks Inspector */}
          <section className="!p-0 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-[var(--line)] font-serif-formal font-bold text-[15px] flex items-center gap-1.5">
              <Sparkles className="!w-4 !h-4 text-[var(--accent)]" />
              {t('Backlink Network', '双向链接网络')}
            </div>
            <div className="flex-1 overflow-auto p-4 space-y-5">
              {related.length > 0 && (
                <div className="knowledge-related">
                  <small>{t('Related by tag', '相同标签的记录')}</small>
                  {related.map(({href, name, shared}) => (
                    <a key={href} href={href} onClick={() => { if (href === location.hash) visitRecord(href) }}>
                      <span className="line-clamp-2">{name}</span>
                      <small>{shared.map((tag: string) => '#' + tag).join('  ')}</small>
                    </a>
                  ))}
                </div>
              )}
              <div>
                <small className="font-semibold text-[var(--accent-hover)] block mb-2">
                  {t(`Backlinks · Mentioned By (${backlinks.length})`, `反向链接 · 谁提到了这篇 (${backlinks.length})`)}
                </small>
                {!backlinks.length && (
                  <small>
                    {t(
                      `Write [[${current?.date}]] inside any project node note or paper note to link back here automatically.`,
                      `在项目节点笔记或论文笔记中写 [[${current?.date}]] 即可自动建立反向链接。`,
                    )}
                  </small>
                )}
                <div className="space-y-2">
                  {backlinks.map((b, i) => (
                    <a
                      key={i}
                      href={b.href}
                      onClick={() => { if (b.href === location.hash) visitRecord(b.href) }}
                      className="block p-2.5 rounded-xl border border-[var(--line)] hover:border-[#93C5FD] bg-[var(--paper)]"
                    >
                      <div className="text-xs text-[var(--accent)] font-medium">{b.kind}</div>
                      <div className="text-sm font-semibold text-[var(--ink)]">{b.source}</div>
                      <small className="line-clamp-2">{b.excerpt}</small>
                    </a>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--line)]">
                <small className="font-semibold text-[var(--ink)] block mb-2">
                  {t(`Outgoing Links (${outgoing.length})`, `出链 · 本篇提及 (${outgoing.length})`)}
                </small>
                {!outgoing.length && (
                  <small>
                    {t(
                      'Use [[Project Name]] or [[Node Name]] to weave your knowledge graph.',
                      '使用 [[项目名]] 或 [[节点名]] 建立知识关联。',
                    )}
                  </small>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {outgoing.map((lbl) => (
                    <Action key={lbl} className="wiki-pill" onClick={() => jumpWiki(lbl)}>
                      {lbl.replace(/^["“”]+|["“”]+$/g, '')}
                    </Action>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
