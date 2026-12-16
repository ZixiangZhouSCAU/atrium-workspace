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
  Sparkles,
  ArrowUpRight,
  Trophy,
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
  color: string
  soft: string
  icon: typeof GraduationCap
}> = [
  { kind: 'edu', labelEn: 'Education', labelZh: '教育基石', shortZh: '教育', color: '#2563EB', soft: '#EFF6FF', icon: GraduationCap },
  { kind: 'cert', labelEn: 'Honors', labelZh: '荣誉勋章', shortZh: '证书', color: '#D97706', soft: '#FFFBEB', icon: Award },
  { kind: 'paper', labelEn: 'Research', labelZh: '科研跃迁', shortZh: '论文', color: '#6366F1', soft: '#EEF2FF', icon: BookOpen },
  { kind: 'project', labelEn: 'Projects', labelZh: '项目引擎', shortZh: '项目', color: '#0D9488', soft: '#F0FDFA', icon: FolderKanban },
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
        badge: t('Education', '教育里程碑'),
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
        badge: p.status === 'completed' ? t('Mastered', '已精读') : t('Research', '研读中'),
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
        subtitle: `${pr.category || 'Project'} · ${t('Active workspace', '项目工作区')}`,
        badge: pr.category || t('Project', '项目'),
        href: '#projects/' + pr.id,
      })
    }

    // Sort chronologically (earliest -> latest) so advancement tree grows forward from left to right
    list.sort((a, b) => a.date.localeCompare(b.date))
    return list
  }, [profile, items, papers, projects, t])

  const [filterBranch, setFilterBranch] = useState<'all' | BranchKind>('all')
  const [selected, setSelected] = useState<Milestone | null>(null)
  const [hovered, setHovered] = useState<Milestone | null>(null)
  const [pan, setPan] = useState({ x: 36, y: 24, zoom: 1 })
  const [dragging, setDragging] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null)

  const visibleBranches = filterBranch === 'all' ? BRANCHES : BRANCHES.filter((b) => b.kind === filterBranch)

  // Compute Minecraft-style orthogonal tree layout (open-ended left -> right, NEVER a closed loop)
  const layout = useMemo(() => {
    const ROOT_X = 76
    const BRANCH_X = 236
    const NODE_START_X = 416
    const NODE_GAP_X = 144
    const ROW_GAP_Y = 124
    const TOP_PAD = 72

    const rows = visibleBranches.map((branch, idx) => {
      const nodes = milestones.filter((m) => m.kind === branch.kind)
      const y = TOP_PAD + idx * ROW_GAP_Y
      return { branch, nodes, y }
    })

    const maxCols = Math.max(1, ...rows.map((r) => r.nodes.length))
    const rootY = rows.length ? (rows[0].y + rows[rows.length - 1].y) / 2 : TOP_PAD
    const width = Math.max(760, NODE_START_X + (maxCols + 1) * NODE_GAP_X + 80)
    const height = Math.max(embedded ? 360 : 500, TOP_PAD * 2 + Math.max(0, rows.length - 1) * ROW_GAP_Y + 40)

    return { ROOT_X, BRANCH_X, NODE_START_X, NODE_GAP_X, rootY, rows, width, height }
  }, [visibleBranches, milestones, embedded])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setPan((p) => ({ ...p, zoom: clamp(p.zoom * Math.exp(-e.deltaY * 0.0012), 0.55, 1.8) }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const resetView = () => setPan({ x: 36, y: 24, zoom: 1 })
  const activePreview = hovered || selected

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
    <div className={`adv-tree ${embedded ? 'embedded' : ''}`}>
      <header className="adv-head">
        <div className="adv-title">
          <Trophy size={18} className="text-[#D97706]" />
          <strong>{t('Growth Advancements', '成长成就树')}</strong>
          <span className="adv-count">
            <Sparkles size={12} />
            {t(`${milestones.length} Unlocked`, `已解锁 ${milestones.length} 项成就`)}
          </span>
        </div>
        <nav className="adv-tabs">
          <button aria-pressed={filterBranch === 'all'} onClick={() => { setFilterBranch('all'); resetView() }}>
            {t('All', '全部')}
          </button>
          {BRANCHES.map((b) => (
            <button
              key={b.kind}
              aria-pressed={filterBranch === b.kind}
              onClick={() => {
                setFilterBranch(b.kind)
                resetView()
              }}
            >
              {t(b.labelEn, b.shortZh)}
            </button>
          ))}
        </nav>
      </header>

      <div
        ref={stageRef}
        className={`adv-viewport ${dragging ? 'dragging' : ''}`}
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
          className="adv-canvas"
          style={{
            width: layout.width,
            height: layout.height,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${pan.zoom})`,
          }}
        >
          {/* Orthogonal Minecraft-style advancement connectors (strictly branching tree, never a loop) */}
          <svg className="adv-lines" width={layout.width} height={layout.height}>
            {layout.rows.map(({ branch, nodes, y }) => {
              const midX = (layout.ROOT_X + layout.BRANCH_X) / 2
              const trunkPath = `M ${layout.ROOT_X} ${layout.rootY} H ${midX} V ${y} H ${layout.BRANCH_X}`
              const lastNodeX = nodes.length
                ? layout.NODE_START_X + (nodes.length - 1) * layout.NODE_GAP_X
                : layout.BRANCH_X
              const nextLockX = nodes.length
                ? layout.NODE_START_X + nodes.length * layout.NODE_GAP_X
                : layout.NODE_START_X
              return (
                <g key={branch.kind}>
                  {/* Outer stroke + inner lit stroke (Minecraft advancement connector feel) */}
                  <path d={trunkPath} className="adv-line-casing" />
                  <path d={trunkPath} className="adv-line-core" style={{ stroke: branch.color }} />
                  {nodes.length > 0 && (
                    <>
                      <path d={`M ${layout.BRANCH_X} ${y} H ${lastNodeX}`} className="adv-line-casing" />
                      <path
                        d={`M ${layout.BRANCH_X} ${y} H ${lastNodeX}`}
                        className="adv-line-core"
                        style={{ stroke: branch.color }}
                      />
                    </>
                  )}
                  {/* Open-ended dashed continuation toward next locked milestone */}
                  <path d={`M ${lastNodeX} ${y} H ${nextLockX}`} className="adv-line-future" />
                </g>
              )
            })}
          </svg>

          {/* Root Origin Node */}
          <button
            type="button"
            className="adv-node adv-root"
            style={{ left: layout.ROOT_X, top: layout.rootY }}
            onClick={() => onProfile?.()}
            title={t('Starting Point · Master Profile', '启航起点 · 个人档案')}
          >
            <span className="adv-frame tier-goal" style={{ borderColor: '#2563EB', background: '#EFF6FF' }}>
              <Compass size={24} className="text-[#2563EB]" />
            </span>
            <span className="adv-label">{t('Origin', '启航起点')}</span>
          </button>

          {/* 4 Branch Hubs + Chronological Advancement Nodes + Open-Ended Future Slot */}
          {layout.rows.map(({ branch, nodes, y }, rowIdx) => {
            const BranchIcon = branch.icon
            const futureX = nodes.length
              ? layout.NODE_START_X + nodes.length * layout.NODE_GAP_X
              : layout.NODE_START_X
            return (
              <div key={branch.kind}>
                <button
                  type="button"
                  className="adv-node adv-hub"
                  style={{ left: layout.BRANCH_X, top: y }}
                  onClick={() => setFilterBranch(filterBranch === branch.kind ? 'all' : branch.kind)}
                >
                  <span
                    className="adv-frame tier-goal"
                    style={{ borderColor: branch.color, background: branch.soft, color: branch.color }}
                  >
                    <BranchIcon size={22} />
                  </span>
                  <span className="adv-label">
                    {t(branch.labelEn, branch.labelZh)}
                    <small>{nodes.length}</small>
                  </span>
                </button>

                {nodes.map((m, colIdx) => {
                  const x = layout.NODE_START_X + colIdx * layout.NODE_GAP_X
                  const isSel = selected?.id === m.id
                  return (
                    <button
                      type="button"
                      key={m.id}
                      className={`adv-node adv-item ${isSel ? 'selected' : ''}`}
                      style={{
                        left: x,
                        top: y,
                        animationDelay: `${(rowIdx * 4 + colIdx) * 45}ms`,
                      }}
                      onMouseEnter={() => setHovered(m)}
                      onMouseLeave={() => setHovered((cur) => (cur?.id === m.id ? null : cur))}
                      onClick={() => setSelected(m)}
                      onDoubleClick={() => openMilestone(m)}
                    >
                      <span
                        className={`adv-frame tier-${m.tier}`}
                        style={{
                          borderColor: m.tier === 'challenge' ? '#F59E0B' : branch.color,
                          background: m.tier === 'challenge' ? 'linear-gradient(135deg, #FFFBEB, #FEF3C7)' : '#FFFFFF',
                          color: m.tier === 'challenge' ? '#B45309' : branch.color,
                        }}
                      >
                        <BranchIcon size={20} />
                        {m.tier === 'challenge' && <span className="adv-star" aria-hidden="true">★</span>}
                      </span>
                      <span className="adv-label" title={m.title}>
                        {m.title}
                        <small>{m.year}</small>
                      </span>
                    </button>
                  )
                })}

                {/* Open-ended next unlockable slot */}
                <div
                  className="adv-node adv-locked"
                  style={{ left: futureX, top: y }}
                  title={t('Next milestone awaits…', '下一项里程碑待解锁…')}
                >
                  <span className="adv-frame tier-locked">
                    <Lock size={16} />
                  </span>
                  <span className="adv-label">{t('Next…', '待解锁…')}</span>
                </div>
              </div>
            )
          })}
        </div>

        {/* Minecraft-style Achievement Tooltip / Inspector Card */}
        {activePreview && (
          <div className="adv-toast">
            <div className="adv-toast-head">
              <span className={`adv-tier-pill tier-${activePreview.tier}`}>
                {activePreview.tier === 'challenge'
                  ? t('Challenge Unlocked', '稀有挑战成就')
                  : activePreview.tier === 'goal'
                    ? t('Goal Reached', '阶段目标达成')
                    : t('Advancement', '进度成就')}
              </span>
              <time>{activePreview.date}</time>
            </div>
            <strong>{activePreview.title}</strong>
            <p>{activePreview.subtitle}</p>
            <div className="adv-toast-foot">
              <span className="adv-badge">{activePreview.badge}</span>
              <button type="button" className="adv-open-btn" onClick={() => openMilestone(activePreview)}>
                {t('Open', '查看详情')} <ArrowUpRight size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      <footer className="adv-foot">
        <div className="adv-legend">
          <span>
            <i className="dot task" /> {t('Task', '常规成就')}
          </span>
          <span>
            <i className="dot goal" /> {t('Goal', '阶段目标')}
          </span>
          <span>
            <i className="dot challenge" /> {t('Challenge', '稀有挑战')}
          </span>
        </div>
        <div className="adv-controls">
          <button title={t('Zoom out', '缩小')} onClick={() => setPan((p) => ({ ...p, zoom: clamp(p.zoom * 0.86, 0.55, 1.8) }))}>
            <Minus size={14} />
          </button>
          <span className="tabular-nums">{Math.round(pan.zoom * 100)}%</span>
          <button title={t('Zoom in', '放大')} onClick={() => setPan((p) => ({ ...p, zoom: clamp(p.zoom / 0.86, 0.55, 1.8) }))}>
            <Plus size={14} />
          </button>
          <button title={t('Reset view', '重置视角')} onClick={resetView}>
            <RotateCcw size={14} />
          </button>
        </div>
        <small>{t('Drag canvas to pan · Scroll to zoom · Click node to inspect', '拖动画布自由漫游 · 滚轮缩放 · 点击成就查看详情')}</small>
      </footer>
    </div>
  )
}
