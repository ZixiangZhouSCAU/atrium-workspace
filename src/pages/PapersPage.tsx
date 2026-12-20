import { Picker } from '../design-system/fields'
import { Action, FieldInput, FieldArea } from '../design-system/actions'
import { Button, Chip } from '@heroui/react'
import { ScanText, Plus, LayoutList, Table2, Sparkles } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'
import { Star, Library, FileText } from 'lucide-react'
import { api, failure, uploadFile, type Data } from '../api'
import Modal from '../components/Modal'
import LiveOutlineEditor from '../components/LiveOutlineEditor'
import type { LinkTarget } from '../components/WikiInput'
import PaperReader from './PaperReader'
import PdfCover from './PdfCover'
import { extractPdfMetadata } from '../utils/pdfExtract'
import './workbench.css'
import './knowledge.css'
function cite(p: Data, style: 'gbt' | 'ieee' | 'apa' | 'bibtex') {
  const a = p.authors || 'Unknown Author',
    y = p.year || '',
    v = p.venue || 'Academic Journal'
  if (style === 'gbt') return `${a}. ${p.title}[J]. ${v}, ${y}.${p.doi ? ' DOI:' + p.doi : ''}`
  if (style === 'ieee') return `${a}, "${p.title}," ${v}, ${y}.`
  if (style === 'apa') return `${a} (${y}). ${p.title}. ${v}.`
  const key = (a.split(/[,，\s]/)[0] || 'ref').replace(/\W/g, '') + y
  return `@article{${key},\n  author={${a}},\n  title={${p.title}},\n  journal={${v}},\n  year={${y}}${p.doi ? `,\n  doi={${p.doi}}` : ''}\n}`
}

const stages: Record<string, string> = { pending: '待初筛', reading: '精读中', completed: '已沉淀' }
const fields = [
  ['triage', '30 秒速览', 'Core Innovation', '核心创新', 'Motivation', '问题与动机'],
  ['method', '方法与公式拆解', 'Method', 'Methodology', '技术路线'],
  ['experiments', '实验与消融', 'Metrics', 'Experiments & Metrics', '实验与指标'],
  ['reproduction', '复现评估'],
  ['innovation', '局限与创新切入点', 'Limitation', 'Limitations', '局限'],
  ['thesisLink', '项目关联', 'Thesis Link', 'Thesis Relevance', '毕设关联'],
]
function summary(p: Data, n: number) {
  return (
    fields[n].map((k) => p.summary?.[k]).find(Boolean) ||
    [
      p.pages?.[0]?.slice(0, 150),
      p.method,
      [p.dataset, p.rmse != null ? 'RMSE ' + p.rmse : ''].join(' ').trim(),
      '',
      p.limitation,
      '',
    ][n] ||
    '待拆解'
  )
}
const route = () => Number(location.hash.match(/^#papers\/(\d+)/)?.[1] || 0)
async function upload(file: File) {
  if (!/\.pdf$/i.test(file.name)) throw Error('请选择 PDF 文件')
  const { abstract, ...meta } = await extractPdfMetadata(file)
  return { ...meta, pdfPath: await uploadFile(file) }
}
export default function PapersPage({ refresh }: { refresh?: () => void }) {
  const [papers, setPapers] = useState<Data[]>([]),
    [groups, setGroups] = useState<Data[]>([]),
    [id, setId] = useState(route)
  const [scope, filter] = useState('all'),
    [search, query] = useState(''),
    [matrix, toggle] = useState(false)
  const [ids, choose] = useState<number[]>([]),
    [insight, show] = useState(''),
    [modal, open] = useState('')
  const [busy, wait] = useState(''),
    [drag, hover] = useState(false),
    [added, success] = useState<Data>()
  const [input, type] = useState('')
  const queue = useRef(Promise.resolve())
  const p = papers.find((x) => x.id === id)
  useEffect(() => {
    api<Data[]>('papers').then(setPapers).catch(failure)
    api<Data[]>('paper_collections').then(setGroups).catch(failure)
    function change() {
      setId(route())
      open('')
      hover(false)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  function patch(data: Data) {
    const next = queue.current.then(async () => {
      const updated = await api('papers/' + id, 'PATCH', data)
      setPapers((list) => list.map((x) => (x.id === id ? updated : x)))
      refresh?.()
    })
    queue.current = next.catch(() => {})
    return next
  }
  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return
    wait(label)
    try {
      await fn()
    } catch (e) {
      failure(e)
    } finally {
      wait('')
    }
  }
  async function create(data: Data) {
    const item = await api('papers', 'POST', { status: 'pending', ...data })
    setPapers((list) => [item, ...list])
    success(item)
    filter('all')
    query('')
    type('')
    open('')
    refresh?.()
  }
  function importPdf(file: File) {
    return run('正在提取 PDF…', async () => create(await upload(file)))
  }
  const tags = Array.from(new Set<string>(papers.flatMap((x) => x.tags || [])))
  const match = (x: Data, key: string) =>
    key === 'all' ||
    (key === 'star'
      ? !!x.starred
      : key.startsWith('g:')
        ? x.collectionId === Number(key.slice(2))
        : key.startsWith('t:')
          ? x.tags?.includes(key.slice(2))
          : x.status === key)
  const visible = papers.filter(
    (x) =>
      match(x, scope) &&
      [x.title, x.authors, x.year, x.venue, x.arxiv, x.doi, x.method, x.tags]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  function compare(paperIds: number[]) {
    run('分析中…', async () => {
      show((await api('ai/paper-compare', 'POST', { paperIds })).insight)
    })
  }
  function facet(key: string, label: string) {
    return (
      <Action key={key} aria-pressed={scope === key} onClick={() => filter(key)}>
        {label} <small>{papers.filter((x) => match(x, key)).length}</small>
      </Action>
    )
  }
  const dialog = modal && (
    <Modal title={modal} close={() => open('')}>
      {modal === '引用格式' && p ? (
        (['gbt', 'ieee', 'apa', 'bibtex'] as const).map((k, i) => (
          <div className="study-card" key={k}>
            <Action onClick={() => navigator.clipboard.writeText(cite(p, k)).catch(failure)}>
              复制 {['GB/T', 'IEEE', 'APA', 'BibTeX'][i]}
            </Action>
            <p>{cite(p, k)}</p>
          </div>
        ))
      ) : (
        <form
          className="study-form"
          onSubmit={(e) => {
            e.preventDefault()
            const data: Data = Object.fromEntries(new FormData(e.currentTarget))
            data.title = data.title.trim()
            if (!data.title) return
            data.year = Number(data.year) || null
            data.tags = data.tags
              .split(/[,，、]/)
              .map((x: string) => x.trim())
              .filter(Boolean)
            data.collectionId = Number(data.collectionId) || null
            run('保存中…', async () => {
              if (p) {
                await patch(data)
                open('')
              } else await create(data)
            })
          }}
        >
          {Object.entries({
            title: '标题',
            authors: '作者',
            year: '年份',
            venue: '会议 / 期刊',
            doi: 'DOI',
            arxiv: 'arXiv',
            tags: '标签（逗号分隔）',
            method: '核心方法',
            dataset: '数据集',
            limitation: '局限',
          }).map(([k, v]) => (
            <label key={k}>
              {v}
              <FieldInput
                name={k}
                type={k === 'year' ? 'number' : 'text'}
                required={k === 'title'}
                defaultValue={p?.[k] ?? ''}
              />
            </label>
          ))}
          <label>
            专题合集
            <Picker aria-label="论文集" name="collectionId" defaultValue={p?.collectionId || ''}>
              <option value="">未分类</option>
              {groups.map((g) => (
                <option value={g.id} key={g.id}>
                  {g.name}
                </option>
              ))}
            </Picker>
          </label>
          <Action disabled={!!busy}>保存</Action>
          {p && (
            <Action
              type="button"
              onClick={() => {
                if (confirm('删除本篇论文及其笔记和高亮？'))
                  run('删除中…', async () => {
                    await queue.current
                    await api('papers/' + id, 'DELETE')
                    setPapers((l) => l.filter((x) => x.id !== id))
                    choose(ids.filter((n) => n !== id))
                    success(undefined)
                    location.hash = 'papers'
                    refresh?.()
                  })
              }}
            >
              删除论文
            </Action>
          )}
        </form>
      )}
    </Modal>
  )
  if (p)
    return (
      <div className="study">
        <div className="study-bar">
          <Action onClick={() => (location.hash = 'papers')}>← 返回文献库</Action>
          <strong className="study-fill truncate" title={p.title}>
            {p.title}
          </strong>
          <Picker aria-label="阅读状态"
            value={p.status}
            onChange={(e) => {
              const status = e.target.value
              patch({ status, completedAt: status === 'completed' ? new Date().toISOString() : null }).catch(
                failure,
              )
            }}
          >
            {Object.entries(stages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Picker>
          <Action aria-label="星标" onClick={() => patch({ starred: p.starred ? 0 : 1 }).catch(failure)}>
            <Star size={17} fill={p.starred ? 'currentColor' : 'none'} />
          </Action>
          {['引用格式', '元信息编辑'].map((v) => (
            <Action key={v} onClick={() => open(v)}>
              {v}
            </Action>
          ))}
        </div>
        <Desk key={id} p={p} patch={patch} />
        {dialog}
      </div>
    )
  return (
    <div
      className="study"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          hover(true)
        }
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) hover(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        hover(false)
        if (e.dataTransfer.files[0]) importPdf(e.dataTransfer.files[0])
      }}
    >
      {drag && <div className="study-drop">松开 PDF，自动提取并入库</div>}
      <h2 className="flex items-center gap-2">
        <Library size={21} />
        科研文献总台 <Chip size="sm" variant="soft">{papers.length} 篇</Chip>
      </h2>
      <form
        className="study-bar"
        onSubmit={(e) => {
          e.preventDefault()
          run('正在解析…', async () => {
            const result = await api('papers/resolve', 'POST', { input })
            if (!result.ok) throw Error(result.error)
            const { abstract, ...data } = result.paper
            await create(data)
          })
        }}
      >
        <FieldInput
          required
          className="study-fill"
          value={input}
          onChange={(e) => type(e.target.value)}
          placeholder="粘贴 arXiv 链接 / ID 或 DOI（回车一键解析入库）"
        />
        <Button size="sm" type="submit" className="study-primary" isDisabled={!!busy}>
          <ScanText size={15} />解析入库
        </Button>
        <label>
          拖入或选择 PDF 自动解析入库
          <FieldInput
            hidden
            type="file"
            accept=".pdf"
            onChange={(e) => {
              if (e.target.files?.[0]) importPdf(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
        <Button size="sm" variant="ghost" type="button" onPress={() => open('手动录入')}>
          <Plus size={15} />手动录入
        </Button>
      </form>
      {busy ||
        (added && (
          <div className="study-bar">
            <span className="study-fill truncate">已入库 · {added.title}</span>
            <Action onClick={() => (location.hash = 'papers/' + added.id)}>进入研读 →</Action>
            <Action onClick={() => success(undefined)}>关闭</Action>
          </div>
        ))}
      <div className="study-library">
        <div className="study-nav">
          <small>阅读阶段</small>
          {Object.entries({ all: '全部文献', ...stages, star: '星标' }).map(([k, v]) => facet(k, v))}
          <small>专题合集</small>
          {groups.map((g) => (
            <div className="flex" key={g.id}>
              {facet('g:' + g.id, g.name)}
              {!papers.some((x) => x.collectionId === g.id) && (
                <Action
                  title="删除空合集"
                  onClick={() =>
                    run('删除中…', async () => {
                      await api('paper_collections/' + g.id, 'DELETE')
                      setGroups(groups.filter((x) => x.id !== g.id))
                      filter('all')
                    })
                  }
                >
                  ×
                </Action>
              )}
            </div>
          ))}
          <Action
            onClick={() => {
              const name = prompt('合集名称')?.trim()
              if (name)
                run('新建中…', async () =>
                  setGroups([...groups, await api('paper_collections', 'POST', { name })]),
                )
            }}
          >
            ＋ 新建合集
          </Action>
          <small>标签</small>
          {tags.map((tag, i) => (
            <div key={tag} style={{ borderLeft: '3px solid hsl(' + (208 + i * 67) + ' 65% 65%)' }}>
              {facet('t:' + tag, tag)}
            </div>
          ))}
        </div>
        <div className="study-list">
          <div className="study-bar">
            <Button size="sm" variant="ghost" aria-pressed={!matrix} onPress={() => toggle(false)}>
              <LayoutList size={15} />文献列表 · {visible.length}
            </Button>
            <Button size="sm" variant="ghost" aria-pressed={matrix} onPress={() => toggle(true)}>
              <Table2 size={15} />复现对比矩阵
            </Button>
            <FieldInput
              type="search"
              className="study-fill"
              placeholder="搜索标题、作者、标签…"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
            {matrix && (
              <Action disabled={visible.length < 2 || !!busy} onClick={() => compare(visible.map((x) => x.id))}>
                AI 生成演进与创新洞察
              </Action>
            )}
          </div>
          {!visible.length && <div className="study-card">暂无匹配文献，可调整筛选条件或导入论文。</div>}
          {matrix && (
            <div className="study-grid">
              {['论文', '核心方法', '数据集与指标', '复现要点', '局限与突破点'].map((k) => (
                <strong key={k}>{k}</strong>
              ))}
            </div>
          )}
          {visible.map((x) =>
            matrix ? (
              <div className="study-grid" key={x.id}>
                <a href={'#papers/' + x.id}>{x.title}</a>
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} data-field={['', '核心方法', '数据集与指标', '复现要点', '局限与突破点'][i]}>{summary(x, i)}</span>
                ))}
              </div>
            ) : (
              <div key={x.id} className="study-row">
                <FieldInput
                  type="checkbox"
                  aria-label={'选择 ' + x.title}
                  checked={ids.includes(x.id)}
                  onChange={(e) => choose(e.target.checked ? [...ids, x.id] : ids.filter((n) => n !== x.id))}
                />
                <a href={'#papers/' + x.id} className="study-fill">
                  {x.pdfPath ? <PdfCover path={x.pdfPath} /> : <FileText className="float-left mr-3" size={34} />}
                  <strong>
                    {x.starred ? '★ ' : ''}
                    {x.title}
                  </strong>
                  <small>{[x.authors, x.year, x.venue].filter(Boolean).join(' · ')}</small>
                  <div className="truncate">{summary(x, 0)}</div>
                </a>
                <div>
                  <Chip size="sm" variant="soft" color={x.status === 'completed' ? 'success' : x.status === 'reading' ? 'accent' : 'default'}>{stages[x.status] || x.status}</Chip>
                  <small>
                    p.{x.currentPage} / {x.totalPages}
                  </small>
                </div>
              </div>
            ),
          )}
          {ids.length >= 2 && (
            <div className="study-bar study-compare">
              <Action className="study-primary" disabled={!!busy} onClick={() => compare(ids)}>
                <Sparkles className="inline" size={15}/> AI 横向对比 · {ids.length} 篇
              </Action>
              <Action onClick={() => choose([])}>清空</Action>
            </div>
          )}
        </div>
      </div>
      {dialog}
      {insight && (
        <Modal title="演进与创新洞察" close={() => show('')}>
          <div className="study-card">{insight}</div>
        </Modal>
      )}
    </div>
  )
}

function Desk({ p, patch }: { p: Data; patch: (data: Data) => Promise<void> }) {
  const [notes, notebook] = useState(false),
    [marks, setMarks] = useState<Data[]>([]),
    [targets, links] = useState<LinkTarget[]>([])
  const [draft, write] = useState<string>(p.thesisNote || ''),
    pending = useRef<string | null>(null),
    timer = useRef<number>(0)
  const [expanded, expand] = useState(true),
    [status, report] = useState(''),
    [loading, load] = useState(false)
  const [question, ask] = useState(''),
    [quote, select] = useState<{ page: number; text: string }>()
  const [chat, messages] = useState<Data[]>([]),
    [thinking, think] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null)
  const cache = useRef(new Map<number, string>()).current
  const started = useRef(false),
    generation = useRef(0)
  function flush() {
    clearTimeout(timer.current)
    const thesisNote = pending.current
    if (thesisNote === null) return
    pending.current = null
    patch({ thesisNote })
      .then(() => report('笔记已保存'))
      .catch((e) => {
        if (pending.current === null) pending.current = thesisNote
        failure(e)
      })
  }
  function edit(value: string, now = false) {
    write(value)
    pending.current = value
    clearTimeout(timer.current)
    report('保存中…')
    if (now) flush()
    else timer.current = window.setTimeout(flush, 550)
  }
  function append(label: string, value: string) {
    edit([draft, '## ' + label + '\n' + value].filter(Boolean).join('\n\n'), true)
  }
  async function analyze() {
    const token = ++generation.current
    load(true)
    expand(true)
    try {
      const result = await api('ai/paper-summary', 'POST', { paperId: p.id })
      if (token !== generation.current) return
      await patch({ summary: { ...p.summary, ...result.summary } })
      report(result.mode === 'local' ? '本地提取 · 请核对原文' : 'AI 拆解已保存')
    } catch (e) {
      failure(e)
    } finally {
      if (token === generation.current) load(false)
    }
  }
  useEffect(() => {
    if (!started.current) {
      started.current = true
      if (fields.some(([k]) => !p.summary?.[k])) void analyze()
      api<Data[]>('paper_annotations')
        .then((all) => setMarks(all.filter((m) => m.paperId === p.id)))
        .catch(failure)
      Promise.all([api<Data[]>('projects'), api<Data[]>('journal_entries')])
        .then(([projects, entries]) =>
          links([
            ...projects.map((x) => ({ label: x.title, kind: '项目', href: '#projects/' + x.id })),
            ...entries.map((x) => ({ label: x.date, context: x.title, kind: '小记', href: '#journal/' + x.id })),
          ]),
        )
        .catch(failure)
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])
  async function attach(file: File) {
    report('正在补全 PDF…')
    try {
      const data = await upload(file)
      generation.current++
      cache.clear()
      await patch({
        pdfPath: data.pdfPath,
        pages: data.pages,
        totalPages: data.totalPages,
        currentPage: 1,
        doi: p.doi || data.doi,
        arxiv: p.arxiv || data.arxiv,
        summary: {},
      })
      await analyze()
    } catch (e) {
      report('附件导入失败')
      failure(e)
    }
  }
  async function send(q: string, mode = 'chat', selection = quote) {
    if (thinking || !q.trim()) return
    const page = selection?.page || p.currentPage
    const text = selection?.text || ''
    notebook(false)
    expand(false)
    think(true)
    ask('')
    try {
      const result = await api('ai/paper-qa', 'POST', {
        paperId: p.id,
        question: q,
        mode,
        selection: text,
        page,
        pageText: cache.get(page),
        previous: cache.get(page - 1)?.slice(-800),
        next: cache.get(page + 1)?.slice(0, 800),
      })
      messages((list) => [...list, { q, page, text, answer: result.answer }])
      requestAnimationFrame(() => {
        if (log.current) log.current.scrollTop = log.current.scrollHeight
      })
    } catch (e) {
      ask(q)
      failure(e)
    } finally {
      think(false)
    }
  }
  async function action(mode: string, text: string) {
    const page = p.currentPage
    if (mode === 'save') {
      try {
        const mark = await api('paper_annotations', 'POST', { paperId: p.id, page, highlight: text, comment: '' })
        setMarks((all) => [mark, ...all])
        report('已存入高亮摘录 · p.' + page)
      } catch (e) {
        failure(e)
      }
      return
    }
    const selection = { page, text }
    select(selection)
    notebook(false)
    expand(false)
    if (mode === 'chat') requestAnimationFrame(() => input.current?.focus())
    else if (!thinking) void send(mode === 'translate' ? '学术翻译' : 'AI 解释与推导', mode, selection)
    else report('当前回答完成后可追问选区')
  }
  function jump(currentPage: number) {
    patch({ currentPage }).catch(failure)
  }
  return (
    <div className="study-desk">
      <PaperReader p={p} jump={jump} action={action} attach={attach} cache={cache} />
      <div className="study-side">
        <div className="study-bar">
          <Action aria-pressed={!notes} onClick={() => notebook(false)}>
            AI 导读与问答
          </Action>
          <Action aria-pressed={notes} onClick={() => notebook(true)}>
            我的研读笔记
          </Action>
        </div>
        {status && <small role="status">{status}</small>}
        {notes ? (
          <div className="study-book">
            <strong>高亮摘录 · {marks.length}</strong>
            {marks.map((m) => (
              <div key={m.id} className="study-card">
                <Action onClick={() => jump(m.page)}>p.{m.page}</Action> <mark>{m.highlight}</mark> {m.comment}
                <Action
                  onClick={() =>
                    api('paper_annotations/' + m.id, 'DELETE')
                      .then(() => setMarks((all) => all.filter((x) => x.id !== m.id)))
                      .catch(failure)
                  }
                >
                  删除
                </Action>
              </div>
            ))}
            <h3>研读笔记</h3>
            <small>输入 [[ 关联项目或每日小记</small>
            <LiveOutlineEditor
              journal
              markdown={draft}
              targets={targets}
              onChange={edit}
              onWikiClick={(label) => {
                const hit = targets.find((t) => t.label === label)
                if (hit) location.hash = hit.href
              }}
            />
          </div>
        ) : (
          <>
            <div className="study-bar">
              <Action onClick={() => expand(!expanded)}>{expanded ? '收起' : '展开'}六维导读</Action>
              <Action disabled={loading} onClick={analyze}>
                {loading ? '拆解中…' : 'AI 深度拆解'}
              </Action>
            </div>
            <div ref={log} className="study-log">
              {expanded &&
                fields.map(([key, label], i) => (
                  <div className="study-card" key={key}>
                    <strong>{label}</strong>
                    <Action onClick={() => append(label, summary(p, i))}>存入笔记</Action>
                    <p>{summary(p, i)}</p>
                  </div>
                ))}
              {chat.map((m, i) => (
                <div className="study-card" key={i}>
                  <strong>
                    p.{m.page} · {m.q}
                  </strong>
                  {m.text && <blockquote>{m.text}</blockquote>}
                  <p>{m.answer}</p>
                  <Action onClick={() => append('p.' + m.page + ' · ' + m.q, m.answer)}>一键存入研读笔记</Action>
                </div>
              ))}
              {thinking && '正在结合上下文分析…'}
            </div>
            <form
              className="study-compose"
              onSubmit={(e) => {
                e.preventDefault()
                void send(question)
              }}
            >
              {quote && (
                <Action
                  className="truncate w-full"
                  title={quote.text}
                  onClick={() => select(undefined)}
                  type="button"
                >
                  × 当前引用片段（p.{quote.page}）{quote.text}
                </Action>
              )}
              {['拆解核心公式', '分析消融实验', '复现步骤清单', '找 3 个创新点'].map((q, i) => (
                <Action
                  disabled={thinking}
                  type="button"
                  key={q}
                  onClick={() => send(q, ['explain', 'chat', 'reproduce', 'innovate'][i])}
                >
                  {q}
                </Action>
              ))}
              <div className="flex gap-2">
                <FieldArea
                  ref={input}
                  className="study-fill"
                  value={question}
                  onChange={(e) => ask(e.target.value)}
                  placeholder="划词或直接提问…"
                />
                <Action className="study-primary" disabled={thinking || !question.trim()}>
                  发送
                </Action>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
