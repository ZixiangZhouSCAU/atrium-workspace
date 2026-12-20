import { Picker } from '../../design-system/fields'
import { Action, FieldInput } from '../../design-system/actions'
import { Button } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Compass,
  FilePenLine,
  Pencil,
  Plus,
  Search,
  SearchX,
} from 'lucide-react'
import type { Data } from '../../api'
import { useI18n } from '../../i18n'
import { EmptyState, SegmentedControl } from '../../design-system'
import './Pipeline.css'

type JobAction = (job: Data) => void
interface Props {
  jobs: Data[]
  friends: Data[]
  selected: number
  busy: boolean
  onSelect: (id: number) => void
  onStage: (job: Data, stage: string) => void
  onEdit: JobAction
  onResume: JobAction
  onOffer: JobAction
  onArchive: JobAction
  onAdd: () => void
  onExplore: () => void
}

function interview(job: Data) {
  return job.stage === 'interview' ? job.interviewAt?.slice(0, 10) || '' : ''
}

function priority(job: Data, today: string) {
  const date = interview(job)
  if (date) return date >= today ? 0 : 1
  return job.stage === 'interview' ? 2 : job.stage === 'offer' ? 3 : job.stage === 'prepare' ? 4 : 5
}

export default function Pipeline({
  jobs,
  friends,
  selected,
  busy,
  onSelect,
  onEdit,
  onResume,
  onOffer,
  onArchive,
  onStage,
  onAdd,
  onExplore,
}: Props) {
  const { t } = useI18n()
  const focus = useRef<HTMLDivElement>(null)
  const chosen = jobs.find((j) => j.id === selected)
  const [filter, setFilter] = useState(chosen?.archived ? 'archive' : 'all')
  const [query, setQuery] = useState('')
  const stages = {
    prepare: t('Preparing', '准备中'),
    applied: t('Applied', '已投递'),
    interview: t('Interview', '面试中'),
    offer: t('Offer', '已录用'),
  }
  const today = new Date().toLocaleDateString('sv-SE')
  const contacts = new Map(friends.map((f) => [f.id, f.name]))
  function matches(job: Data) {
    return [job.company, job.position, job.resumeVersion, contacts.get(job.friendId)].some((value) =>
      String(value ?? '')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
  }

  // A new external selection (e.g. a just-saved application) must not be hidden by stale filters.
  useEffect(() => {
    if (!chosen) return
    if (!matches(chosen)) setQuery('')
    if (chosen.archived) setFilter('archive')
    else if (filter !== chosen.stage) setFilter('all')
  }, [selected, chosen?.stage, chosen?.company, chosen?.position])

  const live = jobs.filter((j) => !j.archived)
  const archived = jobs.filter((j) => j.archived)
  const options = [
    { value: 'all', label: t('Active', '全部'), count: live.length },
    ...Object.entries(stages).map(([value, label]) => ({
      value,
      label,
      count: live.filter((j) => j.stage === value).length,
    })),
    { value: 'archive', label: t('Archived', '已归档'), count: archived.length },
  ]
  const rows = (filter === 'archive' ? archived : live.filter((j) => filter === 'all' || j.stage === filter)).filter(
    matches,
  )
  rows.sort((a, b) => {
    const rank = priority(a, today)
    return (
      rank - priority(b, today) ||
      (rank === 0 ? interview(a).localeCompare(interview(b)) : interview(b).localeCompare(interview(a)))
    )
  })
  const current = rows.find((j) => j.id === selected) || rows[0]
  function next(job: Data): [string, string, JobAction] {
    switch (priority(job, today)) {
      case 0:
        return [
          interview(job) === today ? t('Interview today', '今天面试') : t('Upcoming interview', '即将面试'),
          t('Review resume', '查看简历'),
          onResume,
        ]
      case 1:
        return [t('Follow up after interview', '跟进面试结果'), t('Update progress', '更新进展'), onEdit]
      case 2:
        return [t('Interview date pending', '面试时间待定'), t('Set interview date', '记录面试时间'), onEdit]
      case 3:
        return [t('Evaluate this offer', '评估录用条件'), t('Compare offers', '比较录用'), onOffer]
      case 4:
        return [t('Prepare your application', '准备投递材料'), t('Tailor resume', '定制简历'), onResume]
      default:
        return [t('Check for a reply', '跟进投递反馈'), t('Update progress', '更新进展'), onEdit]
    }
  }
  const task = current && next(current)
  if (!jobs.length)
    return (
      <div className="career-pipeline">
        <EmptyState
          icon={BriefcaseBusiness}
          title={t('Start with a role', '从一个目标岗位开始')}
          description={t(
            'Save a role to tailor your resume and track interviews.',
            '添加岗位后，就能在这里定制简历、跟进投递和安排面试。',
          )}
          action={
            <div className="pipe-actions">
              <Button variant="primary" className="pipe-cta" onPress={onAdd}>
                <Plus />
                {t('Add role', '添加岗位')}
              </Button>
              <Action onClick={onExplore}>
                <Compass />
                {t('Explore paths', '探索方向')}
              </Action>
            </div>
          }
        />
      </div>
    )

  return (
    <div className="career-pipeline">
      {current && !current.archived && (
        <div className="pipe-focus" ref={focus}>
          <div className="pipe-stamp" aria-hidden>
            {interview(current) ? (
              <>
                <span>{interview(current).slice(0, 7)}</span>
                <strong>{interview(current).slice(8)}</strong>
              </>
            ) : (
              <BriefcaseBusiness />
            )}
          </div>
          <div className="pipe-task" aria-live="polite">
            <div>
              <b>{t('Next step', '下一步')}</b>
              {task[0]}
            </div>
            <strong>{current.company}</strong>
            <span>{current.position}</span>
            {interview(current) && <time dateTime={interview(current)}>{interview(current)}</time>}
          </div>
          <div className="pipe-actions">
            <Button variant="primary" className="pipe-cta" isDisabled={busy} onPress={() => task[2](current)}>
              {task[1]}
              <ArrowRight />
            </Button>
            {task[2] !== onEdit && (
              <Action disabled={busy} onClick={() => onEdit(current)}>
                {t('Update progress', '更新进展')}
              </Action>
            )}
          </div>
        </div>
      )}
      <div className="pipe-directory">
        <div className="pipe-controls">
          <SegmentedControl
            ariaLabel={t('Filter applications', '筛选投递')}
            options={options}
            value={filter}
            onChange={setFilter}
          />
          <label>
            <Search aria-hidden />
            <FieldInput
              type="search"
              aria-label={t('Search applications', '搜索投递')}
              placeholder={t('Company, role, referral', '公司、岗位、内推人')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        {!rows.length ? (
          <EmptyState
            icon={SearchX}
            title={live.length || query ? t('No matching roles', '没有匹配的岗位') : t('All roles are archived', '岗位均已归档')}
            action={
              <Button variant="primary"
                className="pipe-cta"
                onPress={() => {
                  setQuery('')
                  setFilter(live.length ? 'all' : 'archive')
                }}
              >
                {live.length ? t('Reset filters', '重置筛选') : t('Show archived roles', '查看已归档岗位')}
              </Button>
            }
          />
        ) : (
          rows.map((job) => {
            const name = [job.company, job.position].filter(Boolean).join(' · ')
            const contact = contacts.get(job.friendId)
            const archive = job.archived ? t('Restore', '恢复') : t('Archive', '归档')
            const ArchiveIcon = job.archived ? ArchiveRestore : Archive
            return (
              <div key={job.id} id={'job-' + job.id} className="pipe-row" data-current={job === current}>
                <Action
                  className="pipe-job"
                  aria-pressed={current === job}
                  onClick={() => {
                    onSelect(job.id)
                    if (!job.archived) focus.current?.scrollIntoView({ block: 'nearest' })
                  }}
                >
                  <strong>{job.company}</strong>
                  <span>{job.position}</span>
                  <small>
                    {[contact && t('Via ', '内推 ') + contact, job.salary, job.resumeVersion]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </Action>
                <div className="pipe-date">
                  {interview(job) || job.appliedAt ? (
                    <>
                      <CalendarDays aria-hidden />
                      {interview(job) ? t('Interview', '面试') : t('Applied', '投递')}{' '}
                      {(interview(job) || job.appliedAt).slice(0, 10)}
                    </>
                  ) : (
                    next(job)[0]
                  )}
                </div>
                <Picker
                  data-stage={job.stage}
                  value={job.stage}
                  aria-label={t('Change stage for ', '更改投递阶段 ') + job.company}
                  disabled={busy || !!job.archived}
                  onChange={(e) => onStage(job, e.target.value)}
                >
                  {Object.entries(stages).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Picker>
                <div className="pipe-tools">
                  {!job.archived && (
                    <>
                      <Action
                        title={t('Tailor resume', '定制简历')}
                        aria-label={t('Tailor resume for ', '定制简历 ') + name}
                        disabled={busy}
                        onClick={() => onResume(job)}
                      >
                        <FilePenLine />
                      </Action>
                      <Action
                        title={t('Edit', '编辑')}
                        aria-label={t('Edit ', '编辑 ') + name}
                        disabled={busy}
                        onClick={() => onEdit(job)}
                      >
                        <Pencil />
                      </Action>
                    </>
                  )}
                  <Action
                    title={archive}
                    aria-label={archive + ' ' + name}
                    disabled={busy}
                    onClick={() => onArchive(job)}
                  >
                    <ArchiveIcon />
                  </Action>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
