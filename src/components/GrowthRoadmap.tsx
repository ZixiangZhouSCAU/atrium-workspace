import { useEffect, useRef, useState } from 'react'
import { RotateCcw, Orbit, Plus, Minus, ArrowUpRight } from 'lucide-react'
import './GrowthRoadmap3D.css'
const zones = [
  ['edu', '教育基石', '教育', GraduationCap, -175, -124, '#245aaa'],
  ['cert', '荣誉勋章', '证书', Award, 175, -124, '#815920'],
  ['paper', '科研跃迁', '论文', BookOpen, -175, 124, '#5845b4'],
  ['project', '项目引擎', '项目', FolderKanban, 175, 124, '#06786e'],
] as const
const initial = { pitch: 24, yaw: -14, x: 0, y: 0, zoom: 1 }
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
import { Award, BookOpen, FolderKanban, GraduationCap } from 'lucide-react'
import type { Data } from '../api'
import { useI18n } from '../i18n'

interface Milestone {
  id: string
  date: string
  year: string
  kind: 'edu' | 'cert' | 'paper' | 'project'
  title: string
  subtitle: string
  badge: string
  href?: string
}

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
  const milestones: Milestone[] = []

  for (const edu of profile.education?.length
    ? profile.education
    : profile.university
      ? [{ school: profile.university, start: '—', end: profile.graduationYear }]
      : []) {
    milestones.push({
      id: 'edu-' + edu.school + edu.start,
      date: `${edu.start || 2023}-09-01`,
      year: String(edu.start || 2023),
      kind: 'edu',
      title: `${edu.school}`,
      subtitle: `${profile.major || ''} · ${edu.degree || 'Bachelor'} (${edu.start}–${edu.end})`,
      badge: 'Education',
    })
  }

  for (const c of items.filter((x) => x.type === 'certificate')) {
    const d = c.issueDate || '—'
    milestones.push({
      id: 'cert-' + c.id,
      date: d,
      year: d.slice(0, 4),
      kind: 'cert',
      title: c.name,
      subtitle: [c.issuer, c.level].filter(Boolean).join(' · ') || 'Certificate & Honor',
      badge: c.level || 'Certificate',
    })
  }

  for (const p of papers) {
    const d = `${p.year || '—'}`
    milestones.push({
      id: 'paper-' + p.id,
      date: d,
      year: String(p.year || '—'),
      kind: 'paper',
      title: p.title,
      subtitle:
        `${p.venue || 'Research Library'} · ${p.method || ''} ${p.rmse != null ? `RMSE ${p.rmse} cm` : ''}`.trim(),
      badge: 'Publication',
      href: '#papers',
    })
  }

  for (const pr of projects) {
    const d = (pr.updatedAt || '—').slice(0, 10)
    milestones.push({
      id: 'proj-' + pr.id,
      date: d,
      year: d.slice(0, 4),
      kind: 'project',
      title: pr.title,
      subtitle: `${pr.category} · 项目工作区`,
      badge: '项目',
      href: '#projects/' + pr.id,
    })
  }

  milestones.sort((a, b) => b.date.localeCompare(a.date))
  const [camera, move] = useState(initial),
    [zone, select] = useState(-1),
    [auto, orbit] = useState(false)
  const [detail, inspect] = useState<Milestone>(),
    [pages, page] = useState<Record<string, number>>({})
  const stage = useRef<HTMLDivElement>(null),
    [fit, resize] = useState(1)
  const drag = useRef<{ x: number; y: number; pan: boolean; view: typeof initial; moved: boolean } | null>(null)
  const [moving, setMoving] = useState(false)
  function zoom(factor: number) {
    move((c) => ({ ...c, zoom: clamp(c.zoom * factor, 0.45, 3.5) }))
  }
  useEffect(() => {
    const el = stage.current!
    const observer = new ResizeObserver(() => resize(Math.min(el.clientWidth / 790, el.clientHeight / 600)))
    observer.observe(el)
    function wheel(e: WheelEvent) {
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * 0.001))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('wheel', wheel)
    }
  }, [])
  useEffect(() => {
    if (!auto) return
    const timer = setInterval(() => move((c) => ({ ...c, yaw: Math.sin(performance.now() / 6500) * 24 })), 80)
    return () => clearInterval(timer)
  }, [auto])
  function fly(i: number) {
    select(i)
    orbit(false)
    inspect(undefined)
    move(i < 0 ? initial : { ...initial, pitch: 9, yaw: -5, zoom: 2.05 })
  }
  const { pitch, yaw, x, y, zoom: z } = camera
  const center = zones[zone]
  return (
    <div className={'growth ' + (embedded ? 'embedded' : '')}>
      <header>
        <strong>{t('Growth roadmap', '成长航道')}</strong>
        <small>{milestones.length} MILESTONES</small>
        <nav>
          {['全部', ...zones.map((k) => k[2])].map((label, i) => (
            <button key={label} aria-pressed={zone === i - 1} onClick={() => fly(i - 1)}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <div
        ref={stage}
        className="growth-space"
        data-moving={moving}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.button !== 2) return
          drag.current = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2, view: camera, moved: false }
          orbit(false)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !e.buttons) return
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y,
            c = d.view
          if (!d.moved && Math.hypot(dx, dy) < 4) return
          e.currentTarget.setPointerCapture(e.pointerId)
          d.moved = true
          setMoving(true)
          move(
            d.pan
              ? { ...c, x: c.x + dx, y: c.y + dy }
              : { ...c, pitch: clamp(c.pitch - dy * 0.24, -48, 68), yaw: clamp(c.yaw + dx * 0.25, -70, 70) },
          )
        }}
        onPointerUp={() => {
          setMoving(false)
          drag.current = null
        }}
        onPointerCancel={() => {
          setMoving(false)
          drag.current = null
        }}
      >
        <div
          className="growth-world"
          style={{
            transform: `translate(${x}px,${y}px) scale3d(${fit * z},${fit * z},${fit * z}) rotateX(${pitch}deg) rotateY(${yaw}deg) translate(${center ? -center[4] : 0}px,${center ? -center[5] : 0}px)`,
          }}
        >
          <div className="growth-grid" />
          <svg width="700" height="500" className="growth-path">
            <path d="M175 126 C350 28 350 212 525 126 S710 374 525 374 S350 270 175 374 S-10 126 175 126" />
          </svg>
          {zones.map(([kind, title, , Icon, left, top, color], i) => {
            const list = milestones.filter((m) => m.kind === kind),
              n = Math.ceil(list.length / 2),
              index = (pages[kind] || 0) % Math.max(1, n)
            return (
              <div
                key={kind}
                className={'growth-island ' + (i === zone ? 'lit' : '')}
                style={{ left, top, color, opacity: zone < 0 || zone === i ? 1 : 0.32 }}
              >
                <div className="growth-base">
                  <i />
                  <i />
                </div>
                <div className="growth-name">
                  <Icon size={18} />
                  {title}
                  <small>
                    0{i + 1} / {list.length}
                  </small>
                  {n > 1 && (
                    <button onClick={() => page({ ...pages, [kind]: (index + 1) % n })}>
                      {index + 1}/{n} ›
                    </button>
                  )}
                </div>
                {!list.length && <small className="growth-empty">暂无里程碑</small>}
                {list.slice(index * 2, index * 2 + 2).map((m, j) => (
                  <div className="growth-lift" key={m.id} style={{ animationDelay: (i * 2 + j) * 65 + 'ms' }}>
                    <button className="growth-card" onClick={() => inspect(m)} title={m.title}>
                      <span>
                        <Icon size={14} />
                        {m.year}
                      </span>
                      <div>
                        <b>{m.title}</b>
                        <small>{m.subtitle}</small>
                      </div>
                      <em>{m.badge}</em>
                    </button>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
      {detail && (
        <div className="growth-detail">
          <div>
            <small>
              {detail.date} · {detail.badge}
            </small>
            <b>{detail.title}</b>
            {detail.subtitle}
          </div>
          <button
            onClick={() => {
              if (detail.href) location.hash = detail.href
              else if (detail.kind === 'cert') {
                const c = items.find((c) => 'cert-' + c.id === detail.id)
                if (c) onSelectCert?.(c)
              } else onProfile?.()
            }}
          >
            打开 <ArrowUpRight size={14} />
          </button>
          <button onClick={() => inspect(undefined)}>×</button>
        </div>
      )}
      <footer>
        {(['等轴测', '俯瞰', '沉浸'] as const).map((label, i) => (
          <button
            key={label}
            onClick={() => {
              orbit(false)
              move((c) => ({ ...c, pitch: [30, 0, 8][i], yaw: [-25, 0, 0][i], zoom: i === 2 ? 1.35 : 1, x: 0, y: 0 }))
            }}
          >
            {label}
          </button>
        ))}
        <button title="自动巡航" aria-pressed={auto} onClick={() => orbit(!auto)}>
          <Orbit />
          巡航
        </button>
        <button title="缩小" onClick={() => zoom(0.85)}>
          <Minus />
        </button>
        {Math.round(z * 100)}%
        <button title="放大" onClick={() => zoom(1 / 0.85)}>
          <Plus />
        </button>
        <button title="重置" onClick={() => fly(-1)}>
          <RotateCcw />
        </button>
      </footer>
      <small>拖动旋转 · Shift 或右键平移 · 滚轮缩放</small>
    </div>
  )
}
