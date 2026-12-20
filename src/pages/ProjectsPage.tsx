import { Action } from '../design-system/actions'
import { Button } from '@heroui/react'
import { useEffect, useState, useMemo, useRef } from 'react'
import { ArrowLeft, Settings2, NotebookPen, FolderOpen } from 'lucide-react'
import { api, type Data } from '../api'
import { useI18n } from '../i18n'
import LiveOutlineEditor from '../components/LiveOutlineEditor'
import { EmptyState, SegmentedControl } from '../design-system'
import ProjectList from './projects/ProjectList'
import ProjectMap from './projects/ProjectMap'
import ProjectNotes from './projects/ProjectNotes'
import ProjectForm from './projects/ProjectForm'
import { loadProjects, projectWrites, workspaceKey } from './projects/projectWrites'
import { findNode, markdownToTree, type MindNode } from '../utils/mindmap'
import './projects.css'
import './projects/editor.css'

import { flatten, renameData, editMarkdown } from './projects/outline'

type Props = { refresh?: () => void }
type Mode = 'outline' | 'map' | 'split'
export default function ProjectsPage({ refresh }: Props) {
  const { t } = useI18n()
  const [scope] = useState(workspaceKey)
  const [projects, setProjects] = useState<Data[]>()
  const [failed, setFailed] = useState(false)
  const [form, setForm] = useState<Data | null>()
  const [, rawId, nodeId] = location.hash.split('/')
  const current = projects?.find((p) => p.id === Number(rawId))
  function load() {
    setFailed(false)
    loadProjects(scope)
      .then(setProjects)
      .catch(() => setFailed(true))
  }
  useEffect(() => {
    load()
  }, [])
  if (failed)
    return (
      <EmptyState
        title={t('Could not load projects', '无法加载项目')}
        action={
          <Button variant="outline" className="outlineBtn" onPress={load}>
            {t('Retry', '重试')}
          </Button>
        }
      />
    )
  if (!projects) return <p role="status">{t('Loading projects…', '正在加载项目…')}</p>
  if (rawId && !current)
    return (
      <EmptyState
        icon={FolderOpen}
        title={t('Project not found', '未找到该项目')}
        action={
          <a className="outlineBtn" href="#projects">
            {t('All projects', '返回项目列表')}
          </a>
        }
      />
    )
  if (current) return <Editor key={current.id} initial={current} nodeId={nodeId} scope={scope} refresh={refresh} />
  return (
    <>
      <ProjectList projects={projects} onEdit={setForm} onCreate={() => setForm(null)} />
      {form !== undefined && (
        <ProjectForm
          project={form ?? undefined}
          close={() => setForm(undefined)}
          onSaved={(saved) => {
            if (form) setProjects(projects.map((p) => (p.id === saved.id ? saved : p)))
            else location.hash = '#projects/' + saved.id
            refresh?.()
          }}
          onDeleted={() => {
            setProjects(projects.filter((p) => p.id !== form?.id))
            refresh?.()
          }}
        />
      )}
    </>
  )
}

function Editor({ initial, nodeId, scope, refresh }: Props & { initial: Data; nodeId?: string; scope: string }) {
  const { t } = useI18n()
  const [project, setProject] = useState(initial)
  const [journals, setJournals] = useState<Data[]>([])
  const [journalFailed, setJournalFailed] = useState(false)
  const [mode, setMode] = useState<Mode>(nodeId ? 'map' : 'outline')
  const [selected, select] = useState(nodeId || 'n-0')
  const [notesOpen, showNotes] = useState(false)
  const [settings, showSettings] = useState(false)
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 960px)').matches)
  const writes = useMemo(() => projectWrites(scope, initial.id), [scope, initial.id])
  const [status, setStatus] = useState(writes.pending() ? 'error' : 'idle')
  const timer = useRef<number>(0)
  const alive = useRef(true)
  const markdown = project.markdown ?? '# ' + project.title
  const tree = useMemo(() => markdownToTree(markdown, project.title), [markdown, project.title])
  const nodes = useMemo(() => flatten(tree), [tree])
  const active = findNode(tree, selected) ?? tree
  const view = compact && mode === 'split' ? 'outline' : mode

  async function save() {
    clearTimeout(timer.current)
    if (!writes.pending()) return
    if (alive.current) setStatus('saving')
    try {
      await writes.flush()
      if (alive.current && !writes.pending()) {
        setStatus('saved')
        refresh?.()
      }
    } catch {
      if (alive.current) setStatus('error')
    }
  }
  function change(patch: Data) {
    setProject((prev) => ({ ...prev, ...patch }))
    writes.stage(patch)
    setStatus('saving')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(save, 320)
  }
  function loadJournals() {
    api<Data[]>('journal_entries')
      .then((list) => {
        setJournals(list)
        setJournalFailed(false)
      })
      .catch(() => setJournalFailed(true))
  }
  useEffect(() => {
    alive.current = true
    loadJournals()
    const media = matchMedia('(max-width: 960px)')
    const resize = () => setCompact(media.matches)
    const hide = () => {
      if (document.hidden) void save()
    }
    const warn = (event: BeforeUnloadEvent) => {
      if (writes.pending()) {
        void save()
        event.preventDefault()
        event.returnValue = true
      }
    }
    media.addEventListener('change', resize)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('beforeunload', warn)
    return () => {
      alive.current = false
      media.removeEventListener('change', resize)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('beforeunload', warn)
      void save()
    }
  }, [writes])

  function fromMap(next: MindNode, id: string) {
    const nextNodes = flatten(next)
    const index = nextNodes.findIndex((n) => n.id === id)
    const original = findNode(tree, id)
    const label = nextNodes[index]?.text
    const metadata = original && label ? renameData(project, nodes, nextNodes, original.text, label) : {}
    change({ ...metadata, markdown: editMarkdown(markdown, nodes, next) })
    select('n-' + Math.max(index, 0))
  }
  function fromOutline(next: string) {
    const after = flatten(markdownToTree(next, project.title))
    const changed = after.filter((n, i) => nodes[i]?.text !== n.text)
    let metadata: Data = {}
    if (after.length === nodes.length && changed.length === 1) {
      const n = changed[0]
      metadata = renameData(project, nodes, after, nodes[after.indexOf(n)].text, n.text)
      select(n.id)
    }
    change({ ...metadata, markdown: next })
  }
  const targets = journals.map((j) => ({
    label: j.date,
    context: j.title,
    kind: t('Journal', '小记'),
    href: '#journal/' + j.id,
  }))
  return (
    <div className="project-desk">
      <div className="pd-bar">
        <a href="#projects" aria-label={t('All projects', '返回项目列表')} title={t('All projects', '返回项目列表')}>
          <ArrowLeft />
          {view !== 'map' && project.title === tree.text && t('Projects', '项目列表')}
        </a>
        <h1 title={project.title} className={view !== 'map' && project.title === tree.text ? 'pd-implicit' : undefined}>
          {project.title}
        </h1>
        {status === 'error' ? (
          <Action className="pd-error" onClick={save}>
            {t('Retry save', '保存失败，重试')}
          </Action>
        ) : (
          <small role="status">
            {status === 'saving' ? t('Saving…', '保存中…') : status === 'saved' ? t('Saved', '已保存') : ''}
          </small>
        )}
        <SegmentedControl<Mode>
          ariaLabel={t('View', '项目视图')}
          value={view}
          onChange={setMode}
          options={[
            { value: 'outline', label: t('Outline', '大纲') },
            { value: 'map', label: t('Mind map', '思维导图') },
            ...(compact ? [] : [{ value: 'split' as const, label: t('Split', '双栏') }]),
          ]}
        />
        {view === 'outline' && (
          <Button variant="ghost" size="sm"
            onPress={() => showNotes(true)}
            aria-label={t('Node notes', '节点笔记')}
          >
            <NotebookPen />
            <span>{t('Notes', '笔记')}</span>
          </Button>
        )}
        <Button variant="ghost" isIconOnly size="sm"
          aria-label={t('Project settings', '项目设置')}
          onPress={() => {
            void save()
            showSettings(true)
          }}
        >
          <Settings2 />
        </Button>
      </div>
      {journalFailed && (
        <Action className="pd-error" onClick={loadJournals}>
          {t('Retry loading journal links', '小记链接加载失败，重试')}
        </Action>
      )}
      <div className="pd-space" data-view={view}>
        {view !== 'map' && (
          <div className="pd-outline">
            <LiveOutlineEditor
              tasks
              markdown={markdown}
              targets={targets}
              activeNodeText={active.text}
              onChange={fromOutline}
              onSelectLineText={(txt) => {
                const hit = nodes.find((n) => n.text === txt)
                if (hit) select(hit.id)
              }}
              onWikiClick={(label) => {
                const hit = journals.find((j) => j.date === label || j.title === label)
                location.hash = hit ? '#journal/' + hit.id : '#journal'
              }}
            />
          </div>
        )}
        {view !== 'outline' && (
          <div className="pd-map">
            <ProjectMap
              tree={tree}
              positions={project.nodePositions || {}}
              selectedId={active.id}
              notes={project.nodeNotes || {}}
              onSelect={select}
              onTree={fromMap}
              onPositions={(nodePositions) => change({ nodePositions })}
              onNotes={() => showNotes(true)}
            />
          </div>
        )}
      </div>
      {notesOpen && (
        <ProjectNotes
          project={project}
          tree={tree}
          selectedId={active.id}
          notes={project.nodeNotes || {}}
          journals={journals}
          onSelect={select}
          onChange={(nodeNotes) => change({ nodeNotes })}
          onClose={() => showNotes(false)}
        />
      )}
      {settings && (
        <ProjectForm
          project={project}
          close={() => showSettings(false)}
          onSaved={(saved) => {
            setProject(saved)
            setStatus('saved')
            refresh?.()
          }}
          onDeleted={() => {
            location.hash = '#projects'
            refresh?.()
          }}
        />
      )}
    </div>
  )
}
