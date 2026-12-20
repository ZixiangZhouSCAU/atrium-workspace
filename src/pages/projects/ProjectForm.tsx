import { Picker } from '../../design-system/fields'
import { Action, FieldInput } from '../../design-system/actions'
import { Button } from '@heroui/react'
import { renameProject } from './outline'
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api, type Data } from '../../api'
import { useI18n } from '../../i18n'
import Modal from '../../components/Modal'
import { projectWrites, workspaceKey } from './projectWrites'
import './projectForm.css'

export default function ProjectForm({
  project,
  close,
  onSaved,
  onDeleted,
}: {
  project?: Data
  close: () => void
  onSaved: (saved: Data) => void
  onDeleted?: () => void
}) {
  const { t } = useI18n()
  const [scope] = useState(workspaceKey)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [status, setStatus] = useState(project?.status ?? 'active')
  const [progress, setProgress] = useState(project?.progress ?? 0)
  const categories: Record<string, string> = {
    Research: t('Research', '科研课题'),
    Engineering: t('Engineering', '工程项目'),
    'Study Track': t('Study track', '学习专题'),
    Internship: t('Internship', '实习实践'),
  }
  async function submit(form?: FormData) {
    if (busy) return
    if (
      !form &&
      !confirm(
        t(
          'Delete this project and all its notes? This cannot be undone.',
          '确定删除「' + project?.title + '」及所有节点笔记？此操作无法撤销。',
        ),
      )
    )
      return
    setBusy(true)
    setFailed(false)
    try {
      if (project) await projectWrites(scope, project.id).flush()
      if (scope !== workspaceKey()) throw Error()
      if (!form) {
        await api('projects/' + project!.id, 'DELETE')
        onDeleted?.()
      } else {
        const title = String(form.get('title')).trim()
        const category = String(form.get('category'))
        const data = {
          ...(project ? renameProject(project, title) : {}),
          title,
          category,
          status: project ? status : category === 'Study Track' ? 'learning' : 'active',
          progress: status === 'completed' ? 100 : progress,
        }
        const saved = project
          ? await api('projects/' + project.id, 'PATCH', data)
          : await api('projects', 'POST', { ...data, markdown: '# ' + title })
        onSaved(saved)
      }
      close()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={project ? t('Project settings', '项目设置') : t('New project', '新建项目')}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="workspace-project-form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit(new FormData(e.currentTarget))
        }}
      >
        <label>
          {t('Project name', '项目名称')}
          <FieldInput autoFocus required pattern=".*\S.*" name="title" defaultValue={project?.title} />
        </label>
        <label>
          {t('Category', '项目分类')}
          <Picker aria-label="项目分类" name="category" defaultValue={project?.category || 'Research'}>
            {project?.category && !Object.hasOwn(categories, project.category) && <option>{project.category}</option>}
            {Object.entries(categories).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </Picker>
        </label>
        {project && (
          <>
            <label>
              {t('Status', '项目状态')}
              <Picker aria-label="项目状态" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">{t('In progress', '进行中')}</option>
                <option value="learning">{t('Learning', '学习中')}</option>
                <option value="paused">{t('Paused', '已暂停')}</option>
                <option value="completed">{t('Completed', '已完成')}</option>
              </Picker>
            </label>
            <label>
              {t('Progress (%)', '进度 (%)')}
              <FieldInput
                type="number"
                disabled={status === 'completed'}
                min="0"
                max="100"
                required
                value={status === 'completed' ? 100 : progress}
                onChange={(e) => setProgress(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </label>
          </>
        )}
        {failed && (
          <p role="alert">
            {t('Could not save. Check your connection and try again.', '操作失败，请检查连接后重试。')}
          </p>
        )}
        <div>
          {project && onDeleted && (
            <Action type="button" disabled={busy} onClick={() => void submit()}>
              <Trash2 />
              {t('Delete project', '删除项目')}
            </Action>
          )}
          <Button variant="primary" type="submit" className="primary" isDisabled={busy}>
            {project ? t('Save', '保存设置') : t('Create and open', '创建并打开')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
