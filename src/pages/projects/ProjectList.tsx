import { Picker } from '../../design-system/fields'
import { Action, FieldInput } from '../../design-system/actions'
import { Button, Chip } from '@heroui/react'
import { useMemo, useState } from 'react'
import {
  BookOpen,
  BriefcaseBusiness,
  Code2,
  FlaskConical,
  Folder,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  SearchX,
  type LucideIcon,
} from 'lucide-react'
import type { Data } from '../../api'
import { EmptyState, SegmentedControl } from '../../design-system'
import { useI18n } from '../../i18n'
import './ProjectList.css'

type Props = {
  projects: Data[]
  onCreate: () => void
  onEdit: (project: Data) => void
}

const icons = new Map<string, LucideIcon>([
  ['Research', FlaskConical],
  ['科研课题', FlaskConical],
  ['学术科研', FlaskConical],
  ['Engineering', Code2],
  ['工程项目', Code2],
  ['Study Track', BookOpen],
  ['学习专题', BookOpen],
  ['技能成长', BookOpen],
  ['Internship', BriefcaseBusiness],
  ['实习实践', BriefcaseBusiness],
])

function timestamp(value: string | undefined) {
  if (!value) return 0
  // SQLite CURRENT_TIMESTAMP is UTC. PATCH responses already carry a timezone.
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(' ', 'T') + 'Z' : value
  return Date.parse(iso) || 0
}

export default function ProjectList({ projects, onCreate, onEdit }: Props) {
  const { t, lang } = useI18n()
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState('all')
  const [category, setCategory] = useState('')
  const stages: Record<string, string> = {
    active: t('Active', '进行中'),
    learning: t('Learning', '学习中'),
    paused: t('Paused', '已暂停'),
    completed: t('Completed', '已完成'),
  }
  const labels = new Map([
    ['Research', t('Research', '科研课题')],
    ['Engineering', t('Engineering', '工程项目')],
    ['Study Track', t('Study Track', '学习专题')],
    ['Internship', t('Internship', '实习实践')],
  ])
  const categoryName = (value: string) => labels.get(value) ?? value
  const categories = Array.from(new Set(projects.map((p) => categoryName(p.category)).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, lang),
  )
  // An edit may have moved the last project out of the selected category.
  const activeCategory = categories.includes(category) ? category : ''
  const sorted = useMemo(
    () => projects.map((project) => ({ project, time: timestamp(project.updatedAt) })).sort((a, b) => b.time - a.time),
    [projects],
  )
  const needle = query.trim().toLowerCase()
  const results = sorted.filter(
    ({ project: p }) =>
      (stage === 'all' || p.status === stage) &&
      (!activeCategory || activeCategory === categoryName(p.category)) &&
      [p.title, p.category, categoryName(p.category)].some((text) =>
        String(text || '')
          .toLowerCase()
          .includes(needle),
      ),
  )
  const today = new Date()
  const create = (
    <Button variant="primary" type="button" className="primary" onPress={onCreate}>
      <Plus aria-hidden />
      {t('New project', '新建项目')}
    </Button>
  )

  return (
    <div className="project-library">
      <div className="pl-heading">
        <h1>{t('Projects', '项目管理')}</h1>
        {projects.length > 0 && create}
      </div>
      <div className="pl-panel">
        {!projects.length ? (
          <EmptyState icon={FolderPlus} title={t('Create your first project', '创建第一个项目')} action={create} />
        ) : (
          <>
            <div className="pl-tools">
              <SegmentedControl
                ariaLabel={t('Project status', '项目状态')}
                options={[
                  { value: 'all', label: t('All', '全部') },
                  ...Object.entries(stages).map(([value, label]) => ({ value, label })),
                ]}
                value={stage}
                onChange={setStage}
              />
              <div className="pl-find">
                <Picker
                  aria-label={t('Category', '项目分类')}
                  value={activeCategory}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">{t('All categories', '全部分类')}</option>
                  {categories.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </Picker>
                <label>
                  <Search aria-hidden />
                  <FieldInput
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('Search projects', '搜索项目')}
                    aria-label={t('Search projects', '搜索项目')}
                  />
                </label>
              </div>
            </div>
            {!results.length ? (
              <EmptyState
                icon={SearchX}
                title={t('No matching projects', '没有匹配的项目')}
                action={
                  <Button variant="outline"
                    className="outlineBtn"
                    onPress={() => {
                      setQuery('')
                      setStage('all')
                      setCategory('')
                    }}
                  >
                    {t('Reset filters', '重置筛选')}
                  </Button>
                }
              />
            ) : (
              <ul>
                {results.map(({ project: p, time }) => {
                  const Icon = icons.get(p.category) ?? Folder
                  const progress = Math.max(0, Math.min(100, Number(p.progress) || 0))
                  const date = new Date(time)
                  const updated =
                    date.toDateString() === today.toDateString()
                      ? t('Today ', '今天 ') +
                        date.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', hour12: false })
                      : date.toLocaleDateString(lang, { year: 'numeric', month: 'short', day: 'numeric' })
                  const settings = t('Edit project ', '编辑项目 ') + p.title
                  return (
                    <li key={p.id}>
                      <a href={'#projects/' + p.id} data-status={p.status}>
                        <span className="pl-emblem">
                          <Icon aria-hidden />
                        </span>
                        <span className="pl-name">
                          <strong title={p.title}>{p.title}</strong>
                          <small>{categoryName(p.category)}</small>
                        </span>
                        <Chip size="sm" variant="soft" color={p.status === 'completed' ? 'success' : p.status === 'paused' ? 'default' : 'accent'} className="pl-state">{stages[p.status] ?? p.status}</Chip>
                        <span className="pl-progress">
                          <progress value={progress} max="100" aria-label={t('Progress', '进度')} />
                          {progress}%
                        </span>
                        {time ? (
                          <time dateTime={date.toISOString()} title={date.toLocaleString(lang)}>
                            <span className="sr-only">{t('Updated ', '更新于 ')}</span>
                            {updated}
                          </time>
                        ) : (
                          <span />
                        )}
                      </a>
                      <Action aria-label={settings} title={settings} onClick={() => onEdit(p)}>
                        <Pencil aria-hidden />
                      </Action>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  )
}
