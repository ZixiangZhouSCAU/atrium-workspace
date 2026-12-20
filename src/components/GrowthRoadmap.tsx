import { Picker } from '../design-system/fields'
import { Action } from '../design-system/actions'
import { useMemo, useState } from 'react'
import { Award, BookOpen, FolderKanban, GraduationCap, ArrowUpRight, ChevronDown, CalendarDays } from 'lucide-react'
import type { Data } from '../api'
import { useI18n } from '../i18n'
import { EmptyState, SegmentedControl } from '../design-system'
import './GrowthRoadmap3D.css'

const categories = {
  edu: { icon: GraduationCap, en: 'Education', zh: '教育' },
  cert: { icon: Award, en: 'Certificates', zh: '证书' },
  paper: { icon: BookOpen, en: 'Research', zh: '科研' },
  project: { icon: FolderKanban, en: 'Projects', zh: '项目' },
}
type Kind = keyof typeof categories
type Filter = Kind | 'all'
const kinds = Object.keys(categories) as Kind[]
type Milestone = {
  id: string
  kind: Kind
  date: string
  title: string
  summary: string
  detail: string
  source: Data
}
const join = (...values: unknown[]) => values.filter(Boolean).join(' · ')

// Preserve the supplied precision. A paper's publication year has no implied month or day.
function dateKey(value: unknown) {
  const parts = String(value ?? '')
    .trim()
    .match(/^([1-9]\d{3})(?:[-/.年](\d{1,2})(?:[-/.月](\d{1,2}))?)?(?:年|月|日)?(?:$|[T ])/)
  if (!parts) return ''
  const [, year, month, day] = parts
  if (month && (+month < 1 || +month > 12)) return ''
  if (day && (+day < 1 || +day > new Date(+year, +month, 0).getDate())) return ''
  return [year, month, day]
    .filter(Boolean)
    .map((x) => x.padStart(2, '0'))
    .join('-')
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
  const [kind, setKind] = useState<Filter>('all')
  const [year, setYear] = useState('*')
  const [expanded, setExpanded] = useState('')
  const records = useMemo(() => {
    const list: Milestone[] = []
    const studies: Data[] = profile.education?.length
      ? profile.education
      : profile.university
        ? [{ school: profile.university, end: profile.graduationYear }]
        : []
    studies.forEach((edu, index) => {
      list.push({
        id: 'edu-' + index,
        kind: 'edu',
        source: edu,
        title: edu.school || t('Education', '教育经历'),
        date: dateKey(edu.start) || dateKey(edu.end),
        summary: join(edu.degree, profile.major),
        detail: join(edu.start && t('Start ', '入学 ') + edu.start, edu.end && t('Graduation ', '毕业 ') + edu.end),
      })
    })
    for (const c of items.filter((x) => x.type === 'certificate')) {
      list.push({
        id: 'cert-' + c.id,
        kind: 'cert',
        source: c,
        date: dateKey(c.issueDate),
        title: c.name || t('Certificate', '证书'),
        summary: join(c.issuer, c.level),
        detail: join(
          c.issueDate && t('Issued ', '颁发日期 ') + c.issueDate,
          c.expiryDate && t('Expires ', '有效期至 ') + c.expiryDate,
          c.notes,
        ),
      })
    }
    const stages: Record<string, string> = {
      pending: t('Pending', '待初筛'),
      reading: t('Reading', '精读中'),
      completed: t('Completed', '已沉淀'),
    }
    for (const p of papers) {
      list.push({
        id: 'paper-' + p.id,
        kind: 'paper',
        source: p,
        date: dateKey(p.year),
        title: p.title || t('Paper', '论文'),
        summary: join(p.venue, stages[p.status] || p.status),
        detail: join(
          p.year && t('Published ', '发表年份 ') + p.year,
          p.authors,
          p.method,
          p.rmse != null && 'RMSE ' + p.rmse + ' cm',
        ),
      })
    }
    const projectStages: Record<string, string> = {
      active: t('Active', '进行中'),
      paused: t('Paused', '已暂停'),
      learning: t('Learning', '学习中'),
      completed: t('Completed', '已完成'),
    }
    for (const p of projects) {
      const date = dateKey(p.updatedAt)
      list.push({
        id: 'project-' + p.id,
        kind: 'project',
        source: p,
        date,
        title: p.title || t('Project', '项目'),
        summary: join(p.category, projectStages[p.status] || p.status),
        detail: date && t('Updated ', '最近更新 ') + date,
      })
    }
    return list.sort((a, b) => b.date.localeCompare(a.date))
  }, [profile, items, papers, projects, t])

  const years = [...new Set(records.map((r) => r.date.slice(0, 4)))]
  const activeYear = years.includes(year) ? year : '*'
  const dated = activeYear === '*' ? records : records.filter((r) => r.date.slice(0, 4) === activeYear)
  const visible = kind === 'all' ? dated : dated.filter((r) => r.kind === kind)
  const yearLabel = (y: string) => y || t('Undated', '日期未知')
  const label = (k: Kind) => t(categories[k].en, categories[k].zh)
  const actions = {
    edu: t('View profile', '查看档案'),
    cert: t('View certificate', '查看证书'),
    paper: t('Open paper', '打开论文'),
    project: t('Open project', '打开项目'),
  }
  function open(r: Milestone) {
    if (r.kind === 'edu') onProfile?.()
    else if (r.kind === 'cert') onSelectCert?.(r.source)
    else location.hash = (r.kind === 'paper' ? '#papers/' : '#projects/') + r.source.id
  }

  return (
    <div className="growth" data-embedded={embedded}>
      <div className="growth-head">
        <h2>{embedded ? t('Recent activity', '近期成长') : t('Growth timeline', '成长轨迹')}</h2>
        {embedded && (
          <a className="growth-action" href="#vault/growth">
            {t('View all', '查看全部')} ({records.length})<ArrowUpRight aria-hidden />
          </a>
        )}
        {!embedded && years.length > 1 && (
          <label>
            <CalendarDays aria-hidden />
            <Picker
              aria-label={t('Filter by year', '按年份筛选')}
              value={activeYear}
              onChange={(e) => {
                setYear(e.target.value)
                setExpanded('')
                setKind('all')
              }}
            >
              <option value="*">{t('All years', '全部年份')}</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {yearLabel(y)}
                </option>
              ))}
            </Picker>
          </label>
        )}
      </div>
      {!embedded && !!records.length && (
        <SegmentedControl<Filter>
          ariaLabel={t('Filter by type', '按类别筛选')}
          options={[
            { value: 'all', label: t('All', '全部'), count: dated.length },
            ...kinds.map((k) => ({
              value: k,
              label: label(k),
              count: dated.filter((r) => r.kind === k).length,
            })),
          ]}
          value={kind}
          onChange={(k) => {
            setKind(k)
            setExpanded('')
          }}
        />
      )}
      {!visible.length && (
        <EmptyState
          icon={Award}
          title={
            records.length
              ? t('No matching records', '没有符合条件的记录')
              : t('Your timeline is empty', '还没有成长记录')
          }
          description={
            !records.length
              ? t(
                  'Add your education to your profile to start your timeline.',
                  '在个人档案中填写教育经历，开始记录成长轨迹。',
                )
              : undefined
          }
          action={
            records.length ? (
              <Action
                className="growth-action"
                onClick={() => {
                  setKind('all')
                  setYear('*')
                }}
              >
                {t('Show all', '查看全部')}
              </Action>
            ) : (
              onProfile && (
                <Action className="growth-action" onClick={onProfile}>
                  {t('Edit profile', '完善档案')}
                </Action>
              )
            )
          }
        />
      )}
      <div className="growth-list">
        {(embedded ? visible.slice(0, 3) : visible).map((r, i) => {
          const Icon = categories[r.kind].icon
          const start = i === 0 || visible[i - 1].date.slice(0, 4) !== r.date.slice(0, 4)
          const isOpen = expanded === r.id
          const actionable = r.kind === 'edu' ? !!onProfile : r.kind === 'cert' ? !!onSelectCert : true
          return (
            <div className="growth-entry" key={r.id} data-start={start} data-kind={r.kind}>
              {start && <h3>{yearLabel(r.date.slice(0, 4))}</h3>}
              <div className="growth-record" data-open={isOpen}>
                <Action
                  type="button"
                  className="growth-summary"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded(isOpen ? '' : r.id)}
                >
                  <span className="growth-medal" aria-hidden>
                    <Icon />
                  </span>
                  <span className="growth-copy">
                    <span className="growth-meta">
                      {label(r.kind)}
                      {r.date.length > 4 && <time dateTime={r.date}>{r.date}</time>}
                    </span>
                    <strong>{r.title}</strong>
                    {r.summary && <span>{r.summary}</span>}
                  </span>
                  <ChevronDown aria-hidden />
                </Action>
                {isOpen && (
                  <div className="growth-details">{r.detail || t('No additional information', '暂无补充信息')}</div>
                )}
                {actionable && (
                  <Action
                    type="button"
                    className="growth-action"
                    onClick={() => open(r)}
                    aria-label={actions[r.kind] + ' ' + r.title}
                  >
                    {actions[r.kind]}
                    <ArrowUpRight aria-hidden />
                  </Action>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
