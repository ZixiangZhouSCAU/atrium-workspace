import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Award,
  BookOpen,
  Compass,
  FolderKanban,
  GraduationCap,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  ArrowUpRight,
} from 'lucide-react'
import type { Data } from '../api'
import { useI18n } from '../i18n'
import './GrowthRoadmap3D.css'

type BranchKind = 'edu' | 'cert' | 'paper' | 'project'
type FrameTier = 'task' | 'goal' | 'challenge'

interface Milestone {
  id: string
  date: string
  year: string
  kind: BranchKind
  tier: FrameTier
  title: string
  subtitle: string
  badge: string
  href?: string
}

const BRANCHES: Array<{
  kind: BranchKind
  labelEn: string
  labelZh: string
  shortZh: string
  icon: typeof GraduationCap
}> = [
  { kind: 'edu', labelEn: 'Education', labelZh: '教育基石', shortZh: '教育', icon: GraduationCap },
  { kind: 'cert', labelEn: 'Honors', labelZh: '荣誉勋章', shortZh: '证书', icon: Award },
  { kind: 'paper', labelEn: 'Research', labelZh: '科研跃迁', shortZh: '论文', icon: BookOpen },
  { kind: 'project', labelEn: 'Projects', labelZh: '项目引擎', shortZh: '项目', icon: FolderKanban },
]

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

export default function GrowthRoadmap({
  onProfile,
  embedded = false,
  profile,
  items,
  papers,
  projects,
  onSelectCert,
}: {
  onProfile?: () => void
  embedded?: boolean
  profile: Data
  items: Data[]
  papers: Data[]
  projects: Data[]
  onSelectCert?: (c: Data) => void
}) {
  const { t } = useI18n()

  const milestones = useMemo<Milestone[]>(() => {
    const list: Milestone[] = []

    for (const edu of profile.education?.length
      ? profile.education
      : profile.university
        ? [{ school: profile.university, start: '—', end: profile.graduationYear }]
        : []) {
      list.push({
        id: 'edu-' + edu.school + edu.start,
        date: `${edu.start || 2023}-09-01`,
        year: String(edu.start || 2023),
        kind: 'edu',
        tier: /硕士|博士|Master|PhD/i.test(String(edu.degree || '')) ? 'challenge' : 'goal',
        title: String(edu.school || 'University'),
        subtitle: `${profile.major || ''} · ${edu.degree || 'Bachelor'} (${edu.start}–${edu.end})`,
        badge: t('Education', '教育'),
      })
    }

    for (const c of items.filter((x) => x.type === 'certificate')) {
      const d = c.issueDate || '2025-01-01'
      const isHigh = /国家|特等|一等|金奖|软著|专利|National|First/i.test(`${c.level || ''} ${c.name || ''}`)
      list.push({
        id: 'cert-' + c.id,
        date: d,
        year: String(d).slice(0, 4),
        kind: 'cert',
        tier: isHigh ? 'challenge' : 'task',
        title: c.name,
        subtitle: [c.issuer, c.level].filter(Boolean).join(' · ') || t('Certificate & Honor', '荣誉证书'),
        badge: c.level || t('Certificate', '证书'),
      })
    }

    for (const p of papers) {
      const d = `${p.year || 2025}-06-01`
      const isTop = Boolean(p.starred) || /Q1|CVPR|ICRA|SIGGRAPH|一作|First/i.test(`${p.venue || ''} ${(p.tags || []).join(' ')}`)
      list.push({
        id: 'paper-' + p.id,
        date: d,
        year: String(p.year || '—'),
        kind: 'paper',
        tier: isTop ? 'challenge' : p.status === 'completed' ? 'goal' : 'task',
        title: p.title,
        subtitle: `${p.venue || 'Research Library'}${p.method ? ' · ' + p.method : ''}${p.rmse != null ? ` · RMSE ${p.rmse} cm` : ''}`,
        badge: p.status === 'completed' ? t('Mastered', '已精读') : t('Reading', '研读中'),
        href: '#papers/' + p.id,
      })
    }

    for (const pr of projects) {
      const d = (pr.updatedAt || '2026-01-01').slice(0, 10)
      list.push({
        id: 'proj-' + pr.id,
        date: d,
        year: d.slice(0, 4),
        kind: 'project',
        tier: pr.status === 'completed' ? 'challenge' : 'goal',
        title: pr.title,
        subtitle: `${pr.category || 'Project'} · ${t('Workspace', '项目工作区')}`,
        badge: pr.category || t('Project', '项目'),
        href: '#projects/' + pr.id,
      })
    }

    list.sort((a, b) => a.date.localeCompare(b.date))
    return list
  }, [profile, items, papers, projects, t])

  const [filterBranch, setFilterBranch] = useState<'all' | BranchKind>('all')
  const [selected, setSelected] = useState<Milestone | null>(null)
  const [hovered, setHovered] = useState<Milestone | null>(null)
  const [pan, setPan] = useState({ x: 32, y: 20, zoom: 1 })
  const [dragging, setDragging] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null)

  const visibleBranches = filterBranch === 'all' ? BRANCHES : BRANCHES.filter((b) => b.kind === filterBranch)
  const activePreview = hovered || selected
  const activeBranch = activePreview?.kind || (filterBranch !== 'all' ? filterBranch : null)

  const layout = useMemo(() => {
    const ROOT_X = 68
    const BRANCH_X = 212
    const NODE_START_X = 376
    const NODE_GAP_X = 148
    const ROW_GAP_Y = 116
    const TOP_PAD = 68

    const rows = visibleBranches.map((branch, idx) => {
      const nodes = milestones.filter((m) => m.kind === branch.kind)
      const y = TOP_PAD + idx * ROW_GAP_Y
      return { branch, nodes, y }
    })

    const maxCols = Math.max(1, ...rows.map((r) => r.nodes.length))
    const rootY = rows.length ? (rows[0].y + rows[rows.length - 1].y) / 2 : TOP_PAD
    const width = Math.max(760, NODE_START_X + (maxCols + 1) * NODE_GAP_X + 72)
    const height = Math.max(embedded ? 360 : 488, TOP_PAD * 2 + Math.max(0, rows.length - 1) * ROW_GAP_Y + 32)

    return { ROOT_X, BRANCH_X, NODE_START_X, NODE_GAP_X, rootY, rows, width, height }
  }, [visibleBranches, milestones, embedded])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setPan((p) => ({ ...p, zoom: clamp(p.zoom * Math.exp(-e.deltaY * 0.0011), 0.55, 1.75) }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const resetView = () => setPan({ x: 32, y: 20, zoom: 1 })

  function openMilestone(m: Milestone) {
    if (m.href) {
      location.hash = m.href
      return
    }
    if (m.kind === 'cert') {
      const c = items.find((x) => 'cert-' + x.id === m.id)
      if (c && onSelectCert) {
        onSelectCert(c)
        return
      }
    }
    onProfile?.()
  }

  return (
    <div className={`adv-shell ${embedded ? 'is-embedded' : ''}`}>
      <div className="adv-topbar">
        <div className="adv-heading">
          <strong className="font-serif-formal">{t('Growth Advancements', '成长成就树')}</strong>
          <span className="adv-counter tabular-nums">
            {t(`${milestones.length} unlocked`, `${milestones.length} 项已解锁`)}
          </span>
        </div>

        <div className="adv-filter-row" role="tablist" aria-label={t('Filter branches', '筛选成就分支')}>
          <button
            type="button"
            className="adv-filter-btn"
            aria-pressed={filterBranch === 'all'}
            onClick={() => {
              setFilterBranch('all')
              resetView()
            }}
          >
            {t('All', '全部')}
          </button>
          {BRANCHES.map((b) => (
            <button
              type="button"
              key={b.kind}
              className="adv-filter-btn"
              aria-pressed={filterBranch === b.kind}
              onClick={() => {
                setFilterBranch(b.kind)
                resetView()
              }}
            >
              {t(b.labelEn, b.shortZh)}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={stageRef}
        className={`adv-stage ${dragging ? 'is-dragging' : ''}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          if ((e.target as HTMLElement).closest('button')) return
          dragRef.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y, moved: false }
        }}
        onPointerMove={(e) => {
          const d = dragRef.current
          if (!d || !e.buttons) return
          const dx = e.clientX - d.sx
          const dy = e.clientY - d.sy
          if (!d.moved && Math.hypot(dx, dy) < 4) return
          d.moved = true
          setDragging(true)
          setPan((p) => ({ ...p, x: d.ox + dx, y: d.oy + dy }))
        }}
        onPointerUp={() => {
          setDragging(false)
          dragRef.current = null
        }}
        onPointerCancel={() => {
          setDragging(false)
          dragRef.current = null
        }}
      >
        <div
          className="adv-board"
          style={{
            width: layout.width,
            height: layout.height,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${pan.zoom})`,
          }}
        >
          <svg className="adv-svg" width={layout.width} height={layout.height}>
            {layout.rows.map(({ branch, nodes, y }) => {
              const midX = (layout.ROOT_X + layout.BRANCH_X) / 2
              const trunkPath = `M ${layout.ROOT_X} ${layout.rootY} H ${midX} V ${y} H ${layout.BRANCH_X}`
              const lastX = nodes.length
                ? layout.NODE_START_X + (nodes.length - 1) * layout.NODE_GAP_X
                : layout.BRANCH_X
              const nextX = nodes.length
                ? layout.NODE_START_X + nodes.length * layout.NODE_GAP_X
                : layout.NODE_START_X
              const lit = activeBranch === branch.kind
              return (
                <g key={branch.kind}>
                  <path d={trunkPath} className={`adv-edge ${lit ? 'is-lit' : ''}`} />
                  {nodes.length > 0 && (
                    <path d={`M ${layout.BRANCH_X} ${y} H ${lastX}`} className={`adv-edge ${lit ? 'is-lit' : ''}`} />
                  )}
                  <path d={`M ${lastX} ${y} H ${nextX}`} className="adv-edge-future" />
                </g>
              )
            })}
          </svg>

          {/* Origin Root */}
          <button
            type="button"
            className="adv-node adv-node-root"
            style={{ left: layout.ROOT_X, top: layout.rootY }}
            onClick={() => onProfile?.()}
          >
            <span className="adv-tile is-origin">
              <Compass size={19} strokeWidth={1.6} />
            </span>
            <span className="adv-caption">{t('Origin', '启航起点')}</span>
          </button>

          {/* Open-Ended Advancement Branches */}
          {layout.rows.map(({ branch, nodes, y }, rowIdx) => {
            const BranchIcon = branch.icon
            const futureX = nodes.length
              ? layout.NODE_START_X + nodes.length * layout.NODE_GAP_X
              : layout.NODE_START_X
            const branchLit = activeBranch === branch.kind
            return (
              <div key={branch.kind}>
                <button
                  type="button"
                  className={`adv-node adv-node-hub ${branchLit ? 'is-lit' : ''}`}
                  style={{ left: layout.BRANCH_X, top: y }}
                  onClick={() => setFilterBranch(filterBranch === branch.kind ? 'all' : branch.kind)}
                >
                  <span className="adv-tile is-hub">
                    <BranchIcon size={18} strokeWidth={1.6} />
                  </span>
                  <span className="adv-caption">
                    {t(branch.labelEn, branch.labelZh)}
                    <em className="tabular-nums">{nodes.length}</em>
                  </span>
                </button>

                {nodes.map((m, colIdx) => {
                  const x = layout.NODE_START_X + colIdx * layout.NODE_GAP_X
                  const isSel = selected?.id === m.id
                  const isHov = hovered?.id === m.id
                  return (
                    <button
                      type="button"
                      key={m.id}
                      className={`adv-node ${isSel || isHov ? 'is-active' : ''}`}
                      style={{
                        left: x,
                        top: y,
                        animationDelay: `${(rowIdx * 3 + colIdx) * 35}ms`,
                      }}
                      onMouseEnter={() => setHovered(m)}
                      onMouseLeave={() => setHovered((cur) => (cur?.id === m.id ? null : cur))}
                      onClick={() => setSelected(m)}
                      onDoubleClick={() => openMilestone(m)}
                    >
                      <span className={`adv-tile tier-${m.tier}`}>
                        <BranchIcon size={17} strokeWidth={1.6} />
                      </span>
                      <span className="adv-caption" title={m.title}>
                        {m.title}
                        <em className="tabular-nums">{m.year}</em>
                      </span>
                    </button>
                  )
                })}

                <div className="adv-node is-locked" style={{ left: futureX, top: y }}>
                  <span className="adv-tile tier-locked">
                    <Lock size={14} strokeWidth={1.5} />
                  </span>
                  <span className="adv-caption">{t('Next', '待解锁')}</span>
                </div>
              </div>
            )
          })}
        </div>

        {activePreview && (
          <div className="adv-inspector">
            <div className="adv-inspector-top">
              <span className={`adv-tier-label tier-${activePreview.tier}`}>
                {activePreview.tier === 'challenge'
                  ? t('Challenge', '稀有挑战')
                  : activePreview.tier === 'goal'
                    ? t('Milestone', '阶段目标')
                    : t('Advancement', '常规成就')}
              </span>
              <time className="tabular-nums">{activePreview.date}</time>
            </div>
            <strong className="font-serif-formal">{activePreview.title}</strong>
            <p>{activePreview.subtitle}</p>
            <div className="adv-inspector-foot">
              <span className="adv-meta-tag">{activePreview.badge}</span>
              <button type="button" className="adv-open-link" onClick={() => openMilestone(activePreview)}>
                {t('Open', '查看详情')} <ArrowUpRight size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="adv-bottombar">
        <div className="adv-key-row">
          <span className="adv-key-item">
            <span className="adv-swatch swatch-task" />
            {t('Task', '常规成就')}
          </span>
          <span className="adv-key-item">
            <span className="adv-swatch swatch-goal" />
            {t('Goal', '阶段目标')}
          </span>
          <span className="adv-key-item">
            <span className="adv-swatch swatch-challenge" />
            {t('Challenge', '稀有挑战')}
          </span>
        </div>

        <div className="adv-zoom-row">
          <button
            type="button"
            className="adv-zoom-btn"
            title={t('Zoom out', '缩小')}
            onClick={() => setPan((p) => ({ ...p, zoom: clamp(p.zoom * 0.86, 0.55, 1.75) }))}
          >
            <Minus size={13} />
          </button>
          <span className="adv-zoom-val tabular-nums">{Math.round(pan.zoom * 100)}%</span>
          <button
            type="button"
            className="adv-zoom-btn"
            title={t('Zoom in', '放大')}
            onClick={() => setPan((p) => ({ ...p, zoom: clamp(p.zoom / 0.86, 0.55, 1.75) }))}
          >
            <Plus size={13} />
          </button>
          <button type="button" className="adv-zoom-btn" title={t('Reset view', '重置视角')} onClick={resetView}>
            <RotateCcw size={13} />
          </button>
        </div>
      </div>
    </div>
  )
}
