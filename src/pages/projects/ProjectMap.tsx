import { Action, FieldInput } from '../../design-system/actions'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ChevronRight, ChevronDown, Plus, Minus, Maximize, Network, Pencil, StickyNote, Trash2 } from 'lucide-react'
import Modal from '../../components/Modal'
import { useI18n } from '../../i18n'
import {
  addChildNode,
  addSiblingNode,
  deleteMindNode,
  findNode,
  layoutMindmap,
  renameMindNode,
  type MindNode,
} from '../../utils/mindmap'
import './ProjectMap.css'

type Point = { x: number; y: number }
type Camera = Point & { scale: number }
type Positions = Record<string, Point>
interface Props {
  tree: MindNode
  selectedId: string
  positions: Positions
  notes?: Record<string, string>
  onSelect: (id: string) => void
  onPositions: (positions: Positions) => void
  onTree: (tree: MindNode, selectedId: string) => void
  onNotes: () => void
}

function zoomAt(camera: Camera, center: Point, factor: number) {
  const scale = Math.max(0.16, Math.min(2.5, camera.scale * factor))
  const ratio = scale / camera.scale
  return { scale, x: center.x - (center.x - camera.x) * ratio, y: center.y - (center.y - camera.y) * ratio }
}

export default function ProjectMap({
  tree,
  selectedId,
  positions,
  onSelect,
  onPositions,
  onTree,
  onNotes,
  notes,
}: Props) {
  const { t } = useI18n()
  const stage = useRef<HTMLDivElement>(null)
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, scale: 1 })
  const [collapsed, setCollapsed] = useState(new Set<string>())
  const [editor, setEditor] = useState<'' | 'child' | 'sibling' | 'rename'>('')
  const [text, setText] = useState('')
  const [preview, move] = useState<{ id: string; point: Point } | null>(null)
  const drag = useRef<{ pointer: number; start: Point; origin: Point; id?: string; next?: Point } | null>(null)
  const selected = useMemo(() => findNode(tree, selectedId) ?? tree, [tree, selectedId])
  const root = selected.id === tree.id
  const labels = {
    child: t('Add child', '添加子节点'),
    sibling: t('Add sibling', '添加同级节点'),
    rename: t('Rename node', '重命名节点'),
  }
  const layout = useMemo(() => layoutMindmap(tree, collapsed).nodes, [tree, collapsed])
  // Legacy layouts are keyed by text. Only the first occurrence can use that saved position.
  const owners = useMemo(() => {
    const first = new Map<string, string>()
    for (const { node } of layout) if (!first.has(node.text)) first.set(node.text, node.id)
    return first
  }, [layout])
  const nodes = useMemo(
    () =>
      layout.map((n) => {
        if (owners.get(n.node.text) !== n.node.id) return n
        const p = positions[n.node.text]
        const point = preview?.id === n.node.id ? preview.point : p
        return point && Number.isFinite(point.x) && Number.isFinite(point.y) ? { ...n, x: point.x, y: point.y } : n
      }),
    [layout, owners, positions, preview],
  )
  const byId = new Map(nodes.map((n) => [n.node.id, n]))

  function frame(all: boolean) {
    const el = stage.current
    if (!el || !el.clientWidth || !el.clientHeight) return
    let w = 0,
      h = 0
    for (const n of nodes) {
      w = Math.max(w, n.x + n.width + 48)
      h = Math.max(h, n.y + n.height + 44)
    }
    const scale = Math.max(
      all ? 0.16 : 0.7,
      Math.min(1, (el.clientWidth - 24) / Math.max(1, w - 96), el.clientHeight / h),
    )
    const focus = byId.get(selected.id) ?? nodes[0]
    function axis(space: number, extent: number, middle: number) {
      const room = space - extent * scale
      return room >= 0 ? room / 2 : Math.max(room, Math.min(0, space / 2 - middle * scale))
    }
    setCamera({
      scale,
      x:
        (w - 96) * scale <= el.clientWidth - 12
          ? (el.clientWidth - w * scale) / 2
          : axis(el.clientWidth, w, focus.x + focus.width / 2),
      y: axis(el.clientHeight, h, focus.y + focus.height / 2),
    })
  }
  const frameNext = useRef(false)
  const frameRef = useRef(frame)
  useLayoutEffect(() => {
    frameRef.current = frame
  })
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => frameRef.current(false))
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (!byId.has(selected.id)) {
      setCollapsed(new Set())
      return
    }
    if (frameNext.current) {
      frameNext.current = false
      frame(false)
      return
    }
    const el = stage.current!
    const n = byId.get(selected.id)!
    const x = camera.x + n.x * camera.scale,
      y = camera.y + n.y * camera.scale
    if (x < 0 || y < 0 || x + n.width * camera.scale > el.clientWidth || y + n.height * camera.scale > el.clientHeight)
      frame(false)
  }, [selected.id, tree, positions, collapsed])

  useEffect(() => {
    const el = stage.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (drag.current) return
      const rect = el.getBoundingClientRect()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1)
      setCamera((c) => zoomAt(c, { x: e.clientX - rect.left, y: e.clientY - rect.top }, Math.exp(-delta * 0.0015)))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  function zoom(factor: number) {
    const el = stage.current!
    setCamera((c) => zoomAt(c, { x: el.clientWidth / 2, y: el.clientHeight / 2 }, factor))
  }
  function start(e: PointerEvent<HTMLElement>, id?: string) {
    if (e.button !== 0 || drag.current) return
    e.stopPropagation()
    if (id && owners.get(byId.get(id)!.node.text) !== id) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      pointer: e.pointerId,
      start: { x: e.clientX, y: e.clientY },
      origin: id ? byId.get(id)! : camera,
      id,
    }
  }
  function update(e: PointerEvent) {
    const d = drag.current
    if (!d || e.pointerId !== d.pointer) return
    const dx = e.clientX - d.start.x,
      dy = e.clientY - d.start.y
    if (!d.next && Math.hypot(dx, dy) < 5) return
    if (d.id) {
      d.next = {
        x: Math.max(12, Math.round(d.origin.x + dx / camera.scale)),
        y: Math.max(12, Math.round(d.origin.y + dy / camera.scale)),
      }
      move({ id: d.id, point: d.next })
    } else {
      d.next = { x: d.origin.x + dx, y: d.origin.y + dy }
      setCamera({ ...d.next, scale: camera.scale })
    }
  }
  function end(e: PointerEvent, commit: boolean) {
    const d = drag.current
    if (!d || e.pointerId !== d.pointer) return
    drag.current = null
    move(null)
    const item = d.id && byId.get(d.id)
    if (commit && item && d.next) onPositions({ ...positions, [item.node.text]: d.next })
  }
  function open(mode: 'child' | 'sibling' | 'rename', node = selected) {
    setText(mode === 'rename' ? node.text : '')
    setEditor(mode)
  }
  function submit() {
    const value = text.trim()
    if (!value) return
    setEditor('')
    if (editor === 'rename') {
      if (selected.text !== value) onTree(renameMindNode(tree, selected.id, value), selected.id)
    } else {
      const add = editor === 'child' ? addChildNode : addSiblingNode
      const result = add(tree, selected.id, value)
      setCollapsed(new Set())
      onTree(result.tree, result.createdId)
    }
  }
  function remove() {
    if (
      root ||
      !confirm(t('Delete this node and all its children?', '删除此节点及其全部子节点？') + '\n' + selected.text)
    )
      return
    setCollapsed(new Set())
    onTree(deleteMindNode(tree, selected.id), byId.get(selected.id)?.parentId ?? tree.id)
  }
  const tools = [
    [labels.rename, Pencil, () => open('rename')],
    [t('Node notes', '节点笔记'), StickyNote, onNotes],
    [
      t('Auto-layout', '自动排版'),
      Network,
      () => {
        frameNext.current = true
        setCollapsed(new Set())
        onPositions({})
      },
    ],
    [t('Delete node', '删除节点'), Trash2, remove],
  ] as const
  return (
    <div className="project-map">
      <div className="pm-tools" role="group" aria-label={t('Node actions', '节点操作')}>
        <Action aria-label={labels.child} onClick={() => open('child')}>
          <Plus />
          {t('Child', '子节点')}
        </Action>
        <Action aria-label={labels.sibling} disabled={root} onClick={() => open('sibling')}>
          <Plus />
          {t('Sibling', '同级')}
        </Action>
        {tools.map(([label, Icon, action]) => (
          <Action key={label} aria-label={label} title={label} disabled={action === remove && root} onClick={action}>
            <Icon />
          </Action>
        ))}
      </div>
      <div
        ref={stage}
        className="pm-stage"
        onPointerDown={(e) => start(e)}
        onPointerMove={update}
        onPointerUp={(e) => end(e, true)}
        onPointerCancel={(e) => end(e, false)}
        onLostPointerCapture={(e) => end(e, false)}
      >
        <div
          className="pm-world"
          style={{ transform: 'translate(' + camera.x + 'px,' + camera.y + 'px) scale(' + camera.scale + ')' }}
        >
          <svg aria-hidden="true" className="pm-links" width="1" height="1">
            {nodes.map((n) => {
              const parent = n.parentId && byId.get(n.parentId)
              if (!parent) return null
              const x = parent.x + parent.width,
                y = parent.y + parent.height / 2,
                mid = (x + n.x) / 2,
                dy = n.y + n.height / 2
              return (
                <path
                  key={n.node.id}
                  d={'M ' + x + ' ' + y + ' C ' + mid + ' ' + y + ' ' + mid + ' ' + dy + ' ' + n.x + ' ' + dy}
                  fill="none"
                  stroke={selected.id === n.node.id ? '#2563eb' : n.depth === 1 ? '#93b7e8' : '#c1cfe1'}
                  strokeWidth={selected.id === n.node.id ? 2.5 : 1.6}
                />
              )
            })}
          </svg>
          {nodes.map(({ node, x, y, width, height, depth, collapsed: folded }) => {
            const label = t(folded ? 'Expand' : 'Collapse', folded ? '展开' : '折叠') + ' ' + node.text
            return (
              <div key={node.id} className="pm-entry" style={{ left: x, top: y, width, height }}>
                <Action
                  className="pm-node"
                  data-depth={depth}
                  aria-pressed={node.id === selected.id}
                  title={node.text}
                  onPointerDown={(e) => start(e, node.id)}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(':focus-visible')) onSelect(node.id)
                  }}
                  onClick={() => onSelect(node.id)}
                  onDoubleClick={() => {
                    onSelect(node.id)
                    open('rename', node)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'F2') {
                      onSelect(node.id)
                      open('rename', node)
                    }
                  }}
                >
                  {node.text}
                  {typeof notes?.[node.text] === 'string' && notes[node.text].trim() && (
                    <i aria-label={t('Has notes', '有笔记')} />
                  )}
                </Action>
                {!!node.children.length && (
                  <Action
                    className="pm-fold"
                    aria-expanded={!folded}
                    aria-label={label}
                    title={label}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      const next = new Set(collapsed)
                      if (folded) next.delete(node.id)
                      else {
                        next.add(node.id)
                        if (findNode(node, selected.id)) onSelect(node.id)
                      }
                      setCollapsed(next)
                    }}
                  >
                    {folded ? <ChevronRight /> : <ChevronDown />}
                  </Action>
                )}
              </div>
            )
          })}
        </div>
      </div>
      <div className="pm-zoom">
        <Action onClick={() => zoom(0.8)} aria-label={t('Zoom out', '缩小')}>
          <Minus />
        </Action>
        <Action
          onClick={() => {
            const el = stage.current!
            setCamera((c) => zoomAt(c, { x: el.clientWidth / 2, y: el.clientHeight / 2 }, 1 / c.scale))
          }}
          title={t('Reset zoom', '重置缩放')}
        >
          {Math.round(camera.scale * 100)}%
        </Action>
        <Action onClick={() => zoom(1.25)} aria-label={t('Zoom in', '放大')}>
          <Plus />
        </Action>
        <Action onClick={() => frame(true)} title={t('Fit map', '适应画布')} aria-label={t('Fit map', '适应画布')}>
          <Maximize />
        </Action>
      </div>
      {editor && (
        <Modal title={labels[editor]} close={() => setEditor('')}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <label>
              {t('Node name', '节点名称')}
              <FieldInput
                autoFocus
                required
                value={text}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <Action className="primary" disabled={!text.trim()}>
              {t('Confirm', '确定')}
            </Action>
          </form>
        </Modal>
      )}
    </div>
  )
}
