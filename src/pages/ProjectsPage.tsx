import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  GitBranch,
  FileText,
  StickyNote,
  Edit3,
  ChevronRight,
  ChevronDown,
  LayoutGrid,
  Link2,
} from 'lucide-react'
import { api, failure, type Data } from '../api'
import { useI18n } from '../i18n'
import Modal from '../components/Modal'
import LiveOutlineEditor from '../components/LiveOutlineEditor'
import {
  addChildNode,
  addSiblingNode,
  deleteMindNode,
  findNode,
  layoutMindmap,
  markdownToTree,
  renameMindNode,
  treeToMarkdown,
  type MindNode,
} from '../utils/mindmap'
import './projects.css'

export default function ProjectsPage({ refresh }: { refresh?: () => void }) {
  const { t } = useI18n()
  const [projects, setProjects] = useState<Data[]>([])
  const [journals, setJournals] = useState<Data[]>([])
  const [activeId, setActiveId] = useState<number>(0)
  const [viewMode, setViewMode] = useState<'split' | 'mindmap' | 'markdown'>('mindmap')
  const [markdown, setMarkdown] = useState('')
  const [nodeNotes, setNodeNotes] = useState<Record<string, string>>({})
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({})
  const [selectedNodeId, setSelectedNodeId] = useState('n-0')
  const [editingNodeId, setEditingNodeId] = useState('')
  const [editingText, setEditingText] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [zoom, setZoom] = useState(0.9)
  const [saveTip, setSaveTip] = useState('Synced')
  const [createOpen, setCreateOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const saveTimer = useRef<number | null>(null)
  const pan = useRef({x:0,y:0})
  const grip = useRef<{id:number,x:number,y:number}|null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    nodeText: string
    startX: number
    startY: number
    origX: number
    origY: number
    moved: boolean
  } | null>(null)

  useEffect(()=>{
    const stage=stageRef.current
    if(!stage)return
    function wheel(e:WheelEvent){
      if(!stage || (e.target as Element).closest('input,textarea'))return
      e.preventDefault()
      const inner=stage.querySelector<HTMLElement>('.mindmap-inner')
      if(!inner || grip.current)return
      const box=inner.getBoundingClientRect()
      const old=Number(inner.dataset.scale || zoom)
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1)
      const next=Math.max(.4,Math.min(2.5,old*Math.exp(-delta*.0015)))
      const k=1-next/old
      const x=pan.current.x+(e.clientX-box.left)*k
      const y=pan.current.y+(e.clientY-box.top)*k
      pan.current={x,y}
      stage.style.setProperty('--pan','translate3d('+x+'px,'+y+'px,0)')
      inner.dataset.scale=String(next)
      inner.style.transform='var(--pan,translate(0)) scale('+next+')'
      setZoom(next)
    }
    stage.addEventListener('wheel',wheel,{passive:false})
    return ()=>stage.removeEventListener('wheel',wheel)
  },[viewMode,activeId,zoom])

  async function load(selectId?: number) {
    const [list, jList] = await Promise.all([api<Data[]>('projects'), api<Data[]>('journal_entries')])
    setProjects(list)
    setJournals(jList)
    const hashId = Number(location.hash.split('/')[1])
    const target = list.find((p) => p.id === (selectId || hashId || activeId)) || list[0]
    if (target) selectProject(target)
  }

  function selectProject(p: Data) {
    setActiveId(p.id)
    setMarkdown(p.markdown || `# ${p.title}\n## Core Objectives\n- First milestone`)
    setNodeNotes(p.nodeNotes || {})
    setNodePositions(p.nodePositions || {})
    pan.current={x:0,y:0}
    stageRef.current?.style.removeProperty('--pan')
    setSelectedNodeId(Number(location.hash.split('/')[1])===p.id && /^n-\d+$/.test(location.hash.split('/')[2]) ? location.hash.split('/')[2] : 'n-0')
    setEditingNodeId('')
    setCollapsed(new Set())
    setSaveTip('Synced')
  }

  useEffect(() => {
    load().catch(failure)
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
    }
  }, [])

  const current = projects.find((p) => p.id === activeId)
  const tree: MindNode = useMemo(() => markdownToTree(markdown, current?.title || 'Project Mindmap'), [markdown, current?.title])
  const baseLayout = useMemo(() => layoutMindmap(tree, collapsed), [tree, collapsed])

  const finalLayout = useMemo(() => {
    const placedMap = new Map<string, { x: number; y: number; width: number; height: number }>()
    let maxX = baseLayout.width
    let maxY = baseLayout.height

    const nodes = baseLayout.nodes.map((item) => {
      const custom = nodePositions[item.node.text]
      const x = custom ? custom.x : item.x
      const y = custom ? custom.y : item.y
      placedMap.set(item.node.id, { x, y, width: item.width, height: item.height })
      maxX = Math.max(maxX, x + item.width + 120)
      maxY = Math.max(maxY, y + item.height + 120)
      return { ...item, x, y }
    })

    const edges = nodes
      .filter((n) => n.parentId && placedMap.has(n.parentId))
      .map((n) => {
        const p = placedMap.get(n.parentId!)!
        return {
          fromX: p.x + p.width,
          fromY: p.y + p.height / 2,
          toX: n.x,
          toY: n.y + n.height / 2,
          depth: n.depth,
          targetId: n.node.id,
        }
      })

    return { nodes, edges, width: maxX, height: maxY }
  }, [baseLayout, nodePositions])

  const selectedNode = useMemo(() => findNode(tree, selectedNodeId) ?? tree, [tree, selectedNodeId])

  function scheduleSave(
    nextMd: string,
    nextNotes: Record<string, string>,
    nextPositions: Record<string, { x: number; y: number }> = nodePositions,
  ) {
    if (!activeId) return
    setSaveTip('Saving…')
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(async () => {
      try {
        const updated = await api<Data>('projects/' + activeId, 'PATCH', {
          markdown: nextMd,
          nodeNotes: nextNotes,
          nodePositions: nextPositions,
        })
        setProjects((prev) => prev.map((p) => (p.id === activeId ? updated : p)))
        setSaveTip('Saved')
        refresh?.()
      } catch (e) {
        setSaveTip('Save Failed')
        failure(e)
      }
    }, 320)
  }

  function applyTree(nextTree: MindNode, nextNotes = nodeNotes, selectNextId?: string, nextPos = nodePositions) {
    const nextMd = treeToMarkdown(nextTree)
    setMarkdown(nextMd)
    if (nextNotes !== nodeNotes) setNodeNotes(nextNotes)
    if (nextPos !== nodePositions) setNodePositions(nextPos)
    if (selectNextId) setSelectedNodeId(selectNextId)
    scheduleSave(nextMd, nextNotes, nextPos)
  }

  function handleAutoLayout() {
    setNodePositions({})
    pan.current={x:0,y:0}
    stageRef.current?.style.removeProperty('--pan')
    setZoom(0.92)
    scheduleSave(markdown, nodeNotes, {})
    stageRef.current?.scrollTo({ left: 0, top: 0, behavior: 'smooth' })
  }

  function handleAddChild() {
    const { tree: nextTree, createdId } = addChildNode(tree, selectedNode.id, 'New Child')
    const nextCollapsed = new Set(collapsed)
    nextCollapsed.delete(selectedNode.id)
    setCollapsed(nextCollapsed)
    applyTree(nextTree, nodeNotes, createdId)
    setEditingNodeId(createdId)
    setEditingText('New Child')
  }

  function handleAddSibling() {
    const { tree: nextTree, createdId } = addSiblingNode(tree, selectedNode.id, 'New Sibling')
    applyTree(nextTree, nodeNotes, createdId)
    setEditingNodeId(createdId)
    setEditingText('New Sibling')
  }

  function commitRename() {
    if (!editingNodeId) return
    const target = findNode(tree, editingNodeId)
    const trimmed = editingText.trim()
    setEditingNodeId('')
    if (!target || !trimmed || trimmed === target.text) return
    const nextNotes = { ...nodeNotes }
    if (nextNotes[target.text] !== undefined && nextNotes[trimmed] === undefined) {
      nextNotes[trimmed] = nextNotes[target.text]
      delete nextNotes[target.text]
    }
    const nextPos = { ...nodePositions }
    if (nextPos[target.text] !== undefined && nextPos[trimmed] === undefined) {
      nextPos[trimmed] = nextPos[target.text]
      delete nextPos[target.text]
    }
    applyTree(renameMindNode(tree, editingNodeId, trimmed), nextNotes, undefined, nextPos)
  }

  function handleDeleteNode() {
    if (selectedNode.id === tree.id) return
    applyTree(deleteMindNode(tree, selectedNode.id), nodeNotes, tree.id)
  }

  function toggleCollapse(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function startNodeDrag(e: React.PointerEvent, nodeText: string, origX: number, origY: number) {
    if (editingNodeId) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    dragRef.current = { nodeText, startX: e.clientX, startY: e.clientY, origX, origY, moved: false }
  }

  function moveNodeDrag(e: React.PointerEvent) {
    const d = dragRef.current
    if (!d) return
    const dx = (e.clientX - d.startX) / zoom
    const dy = (e.clientY - d.startY) / zoom
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true
    if (!d.moved) return
    const nx = Math.max(16, Math.round(d.origX + dx))
    const ny = Math.max(16, Math.round(d.origY + dy))
    setNodePositions((prev) => ({ ...prev, [d.nodeText]: { x: nx, y: ny } }))
  }

  function endNodeDrag(e: React.PointerEvent) {
    const d = dragRef.current
    if (!d) return
    dragRef.current = null
    if (d.moved) {
      const dx = (e.clientX - d.startX) / zoom
      const dy = (e.clientY - d.startY) / zoom
      const nextPos = {
        ...nodePositions,
        [d.nodeText]: { x: Math.max(16, Math.round(d.origX + dx)), y: Math.max(16, Math.round(d.origY + dy)) },
      }
      setNodePositions(nextPos)
      scheduleSave(markdown, nodeNotes, nextPos)
    }
  }

  const backlinks = useMemo(() => {
    const keys = [selectedNode.text, current?.title, current?.title+'#'+selectedNode.text].filter(Boolean) as string[]
    return journals.filter((j) => keys.some((k) => (j.content || '').includes(`[[${k}]]`)))
  }, [journals, selectedNode.text, current?.title])

  const currentNote = nodeNotes[selectedNode.text] ?? ''
  const noteEntries = Object.entries(nodeNotes).filter(([, v]) => v && v.trim())

  return (
    <>
      <div className="proj-bar">
        <h1 className="mr-1">{t('Projects', '项目管理')}</h1>
        <select
          aria-label={t('Select active project', '切换项目')}
          className="proj-select"
          value={activeId}
          onChange={(e) => {
            const p = projects.find((x) => x.id === Number(e.target.value))
            if (p) {
              selectProject(p)
              location.hash = '#projects/' + p.id
            }
          }}
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              [{p.category}] {p.title}
            </option>
          ))}
        </select>

        {current && <span className="pill-blue">{current.category}</span>}

        <div className="ml-auto flex items-center gap-2 flex-wrap">
          <div className="seg-tabs" role="group" aria-label={t('View mode', '视图模式')}>
            <button aria-pressed={viewMode === 'split'} onClick={() => setViewMode('split')}>
              {t('Outline + Map', '双栏对照')}
            </button>
            <button aria-pressed={viewMode === 'mindmap'} onClick={() => setViewMode('mindmap')}>
              {t('Mindmap Only', '仅思维导图')}
            </button>
            <button aria-pressed={viewMode === 'markdown'} onClick={() => setViewMode('markdown')}>
              {t('Outline Only', '仅大纲')}
            </button>
          </div>
          {saveTip !== 'Synced' && <small role="status">{t(saveTip, saveTip === 'Saving…' ? '保存中…' : saveTip === 'Saved' ? '已保存' : '保存失败')}</small>}
          <button className="primary inline-flex items-center gap-1.5 text-sm" onClick={() => setCreateOpen(true)}>
            <Plus className="!w-4 !h-4" /> {t('New Project', '新建项目')}
          </button>
          {current && projects.length > 1 && (
            <button
              title="Delete current project"
              className="outlineBtn !p-2 text-[var(--muted)]"
              onClick={async () => {
                if (!confirm(`Delete project "${current.title}"?`)) return
                await api('projects/' + current.id, 'DELETE')
                await load()
                refresh?.()
              }}
            >
              <Trash2 className="!w-4 !h-4" />
            </button>
          )}
        </div>
      </div>

      <div className={`proj-workspace mode-${viewMode}`}>
        {(viewMode === 'split' || viewMode === 'markdown') && (
          <section className="md-pane">
            <div className="pane-head">
              <h2 className="inline-flex items-center !justify-start gap-1.5">
                <FileText className="!w-4 !h-4 text-[#2563EB]" />
                <span>{t('Live Outline', '实时大纲')}</span>
              </h2>
            </div>
            <LiveOutlineEditor
              markdown={markdown}
              activeNodeText={selectedNode.text}
              onChange={(next) => {
                setMarkdown(next)
                scheduleSave(next, nodeNotes)
              }}
              onSelectLineText={(txt) => {
                const hit = finalLayout.nodes.find((n) => n.node.text === txt)
                if (hit) setSelectedNodeId(hit.node.id)
              }}
              onWikiClick={() => {
                location.hash = '#journal'
              }}
            />
          </section>
        )}

        {(viewMode === 'split' || viewMode === 'mindmap') && (
          <section className="mindmap-pane">
            <div className="pane-head flex-wrap">
              <h2 className="inline-flex items-center !justify-start gap-1.5">
                <GitBranch className="!w-4 !h-4 text-[#2563EB]" />
                <span>{t('Freeform Mindmap', '自由思维导图')}</span>
              </h2>
              <div className="mindmap-toolbar">
                <button onClick={handleAddChild}>{t('+ Child', '+ 子节点')}</button>
                <button onClick={handleAddSibling} disabled={selectedNode.id === tree.id}>
                  {t('+ Sibling', '+ 同级')}
                </button>
                <button
                  onClick={() => {
                    setEditingNodeId(selectedNode.id)
                    setEditingText(selectedNode.text)
                  }}
                >
                  <Edit3 className="!w-3.5 !h-3.5" /> {t('Rename', '重命名')}
                </button>
                <button
                  className="!border-[#BFDBFE] !bg-[#EFF6FF] !text-[#1D4ED8] font-semibold"
                  title={t('Reset all dragged nodes to clean structured tree alignment', '一键规范化排版所有拖拽节点')}
                  onClick={handleAutoLayout}
                >
                  <LayoutGrid className="!w-3.5 !h-3.5" /> {t('Auto-Align', '一键排版')}
                </button>
                <button onClick={handleDeleteNode} disabled={selectedNode.id === tree.id} title="Delete node">
                  <Trash2 className="!w-3.5 !h-3.5" />
                </button>
                <button aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))}>
                  <ZoomOut className="!w-3.5 !h-3.5" />
                </button>
                <small className="px-0.5 tabular-nums">{Math.round(zoom * 100)}%</small>
                <button aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.1).toFixed(2)))}>
                  <ZoomIn className="!w-3.5 !h-3.5" />
                </button>
                <button
                  aria-label="Reset zoom"
                  onClick={() => {
                    pan.current={x:0,y:0}
    stageRef.current?.style.removeProperty('--pan')
    setZoom(0.92)
                    stageRef.current?.scrollTo({ left: 0, top: 0, behavior: 'smooth' })
                  }}
                >
                  <RotateCcw className="!w-3.5 !h-3.5" />
                </button>
              </div>
            </div>

            <div className="mindmap-stage" ref={stageRef}
              style={{touchAction:'none',cursor:'grab'}}
              onPointerDown={e=>{
                if(e.button!==0 || (e.target as Element).closest('.mm-node,button,input,textarea')) return
                e.currentTarget.setPointerCapture(e.pointerId)
                grip.current={id:e.pointerId,x:e.clientX-pan.current.x,y:e.clientY-pan.current.y}
                e.currentTarget.style.cursor='grabbing'
              }}
              onPointerMove={e=>{
                const g=grip.current
                if(g?.id!==e.pointerId)return
                const x=e.clientX-g.x,y=e.clientY-g.y
                pan.current={x,y}
                e.currentTarget.style.setProperty('--pan', 'translate3d('+x+'px,'+y+'px,0)')
              }}
              onLostPointerCapture={e=>{grip.current=null;e.currentTarget.style.cursor='grab'}}>
              <div
                className="mindmap-inner" data-scale={zoom}
                style={{
                  width: finalLayout.width,
                  height: finalLayout.height,
                  transition:'none', transform: `var(--pan,translate(0)) scale(${zoom})`,
                }}
              >
                <svg className="mindmap-svg" width={finalLayout.width} height={finalLayout.height}>
                  {finalLayout.edges.map((edge, idx) => {
                    const midX = (edge.fromX + edge.toX) / 2
                    const active = edge.targetId === selectedNode.id
                    return (
                      <path
                        key={idx} className={active?'flow-edge':''} pathLength={100}
                        d={`M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX} ${edge.toY}`}
                        fill="none"
                        stroke={active ? '#2563EB' : edge.depth === 1 ? '#93C5FD' : '#CBD5E1'}
                        strokeWidth={active ? 2.4 : edge.depth === 1 ? 1.8 : 1.4}
                      />
                    )
                  })}
                </svg>

                {finalLayout.nodes.map(({ node, depth, x, y, width, height, collapsed: isCol }) => {
                  const isSel = node.id === selectedNode.id
                  const hasNote = Boolean(nodeNotes[node.text]?.trim())
                  const isEdit = editingNodeId === node.id
                  return (
                    <div
                      key={node.id}
                      className={`mm-node depth-${Math.min(depth, 2)} ${isSel ? 'selected' : ''}`}
                      style={{ left: x, top: y, width, height }}
                      onPointerDown={(e) => startNodeDrag(e, node.text, x, y)}
                      onPointerMove={moveNodeDrag}
                      onPointerUp={endNodeDrag}
                      onClick={() => {
                        if (!dragRef.current?.moved) setSelectedNodeId(node.id)
                      }}
                      onDoubleClick={() => {
                        setSelectedNodeId(node.id)
                        setEditingNodeId(node.id)
                        setEditingText(node.text)
                      }}
                    >
                      {isEdit ? (
                        <input
                          autoFocus
                          value={editingText}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => setEditingText(e.target.value)}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename()
                            if (e.key === 'Escape') setEditingNodeId('')
                          }}
                        />
                      ) : (
                        <span className="mm-node-text" title={t('Drag to move · Double-click to rename', '拖动位置，双击重命名')}>
                          {node.text}
                        </span>
                      )}
                      {hasNote && <span className="mm-note-dot" title="Contains node notes" />}
                      {node.children.length > 0 && (
                        <button
                          className="mm-collapse no-lift"
                          title={isCol ? 'Expand children' : 'Collapse children'}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleCollapse(node.id)
                          }}
                        >
                          {isCol ? <ChevronRight className="!w-3 !h-3" /> : <ChevronDown className="!w-3 !h-3" />}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        <section className="note-pane">
          <div className="pane-head">
            <h2 className="inline-flex items-center !justify-start gap-1.5">
              <StickyNote className="!w-4 !h-4 text-[#2563EB]" />
              <span>{t('Node Notes', '节点笔记')}</span>
            </h2>
          </div>
          <div className="note-body">
            <div>
              <small>{t('Selected Node', '当前选中节点')}</small>
              <div className="font-serif-formal font-bold text-[15px] text-[#1E3A8A] mt-0.5">{selectedNode.text}</div>
            </div>
            <textarea
              className="note-textarea"
              value={currentNote}
              placeholder={t(
                `Write notes for "${selectedNode.text}". Use [[YYYY-MM-DD]] to create a backlink with your Daily Journal…`,
                '写笔记…',
              )}
              onChange={(e) => {
                const nextNotes = { ...nodeNotes, [selectedNode.text]: e.target.value }
                if (!e.target.value.trim()) delete nextNotes[selectedNode.text]
                setNodeNotes(nextNotes)
                scheduleSave(markdown, nextNotes)
              }}
            />

            {backlinks.length > 0 && (
              <div className="note-list">
                <small className="inline-flex items-center gap-1 text-[#2563EB] font-medium">
                  <Link2 className="!w-3.5 !h-3.5" /> {t(`Journal Backlinks (${backlinks.length})`, `每日小记反向链接 (${backlinks.length})`)}
                </small>
                {backlinks.map((j) => (
                  <a key={j.id} href={'#journal/' + j.id} className="note-chip block">
                    <div className="font-medium text-[var(--ink)]">
                      {j.date} · {j.title || t('Daily Note', '每日小记')}
                    </div>
                    <small className="line-clamp-2">{j.content}</small>
                  </a>
                ))}
              </div>
            )}

            <div className="note-list">
              <small>{t(`Saved Node Notes (${noteEntries.length})`, `已记录笔记节点 (${noteEntries.length})`)}</small>
              {noteEntries.map(([title, body]) => (
                <button
                  key={title}
                  className="note-chip"
                  onClick={() => {
                    const hit = finalLayout.nodes.find((n) => n.node.text === title)
                    if (hit) setSelectedNodeId(hit.node.id)
                  }}
                >
                  <div className="font-medium text-[var(--ink)]">{title}</div>
                  <small className="line-clamp-1">{body}</small>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {createOpen && (
        <Modal title={t('New Project / Study Track', '新建项目 / 学习方向')} close={() => setCreateOpen(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              const title = String(fd.get('title') || '').trim()
              const category = String(fd.get('category') || 'Engineering')
              if (!title) return
              setBusy(true)
              try {
                const created = await api<Data>('projects', 'POST', {
                  title,
                  category,
                  status: category === 'Study Track' ? 'learning' : 'active',
                  progress: 0,
                  markdown: `# ${title}\n## Core Objectives\n- Milestone 1\n- Milestone 2\n## Notes & References\n- Key findings`,
                  nodeNotes: {},
                  nodePositions: {},
                })
                setCreateOpen(false)
                await load(created.id)
                refresh?.()
              } catch (err) {
                failure(err)
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              {t('Title', '项目名称')}
              <input name="title" autoFocus required placeholder={t('e.g. Low-Altitude Embodied SLAM', '例如：低空具身 SLAM 复现')} />
            </label>
            <label>
              {t('Category', '项目分类')}
              <select name="category" defaultValue="Research">
                <option value="Research">{t('Research', '科研课题')}</option>
                <option value="Engineering">{t('Engineering', '工程项目')}</option>
                <option value="Study Track">{t('Study Track', '学习专题')}</option>
                <option value="Internship">{t('Internship', '实习实践')}</option>
              </select>
            </label>
            <button className="primary" disabled={busy}>
              {t('Create & Open Mindmap', '创建并打开思维导图')}
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
