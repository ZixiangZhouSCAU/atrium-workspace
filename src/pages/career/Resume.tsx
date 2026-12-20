import { Picker } from '../../design-system/fields'
import { Action, FieldArea } from '../../design-system/actions'
import { useRef, useState } from 'react'
import { ArrowLeft, Download, Printer, Sparkles } from 'lucide-react'
import { api, type Data } from '../../api'
import { useI18n } from '../../i18n'
import Modal from '../../components/Modal'
import { download } from '../../utils/formAutofill'
import paperStyle from './ResumePaper.css?inline'
import './ResumePaper.css'
import './Resume.css'

type Props = {
  jobs: Data[]
  selected: number
  profile: Data
  papers: Data[]
  certs: Data[]
  onSelect: (id: number) => void
  onBack: () => void
}
type Version = { paperId?: number; skills?: string[]; jd?: string }
const join = (...parts: unknown[]) => parts.filter(Boolean).join(' · ')

export default function Resume({ jobs, selected, profile, papers, certs, onSelect, onBack }: Props) {
  const { t, lang } = useI18n()
  const doc = useRef<HTMLElement>(null)
  const [versions, setVersions] = useState<Record<number, Version>>({})
  const [editor, setEditor] = useState<number>()
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const job = jobs.find((j) => j.id === selected && !j.archived)
  const id = job?.id ?? 0
  const version = versions[id] ?? {}
  const paper = papers.find((p) => p.id === version.paperId)
  const skills: string[] = profile.skills ?? []
  const orderedSkills = [...new Set([...(version.skills ?? []).filter(s => skills.includes(s)), ...skills])]
  const education: Data[] = profile.education?.length
    ? profile.education
    : profile.university
      ? [{ school: profile.university, end: profile.graduationYear }]
      : []
  const honors = certs.filter((c) => c.name && (!c.type || c.type === 'certificate'))
  const projects: Data[] = (profile.projects ?? []).filter((p: Data) => p.title || p.result)
  const hasContent = !!(profile.name || education.length || projects.length || skills.length || honors.length || paper)
  const update = (patch: Version) => setVersions((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))

  async function tailor() {
    if (!job || busy || !draft.trim()) return
    setBusy(true)
    setError('')
    try {
      const result = await api<{ resume: string }>('ai/tailor-resume', 'POST', { jobId: id, jd: draft.trim() })
      // Accept only known profile skills. Never add claims from a generated document.
      const ranked = (result.resume.split('\n').at(-2) ?? '')
        .split(' / ')
        .map((s) => s.trim())
        .filter((s) => skills.includes(s))
      if (!ranked.length) throw new Error('No matching skills')
      update({ skills: ranked, jd: draft })
      setEditor(undefined)
    } catch {
      setError(t('Could not reorder skills. Check your profile and retry.', '技能排序失败，请检查档案中的技能后重试。'))
    } finally {
      setBusy(false)
    }
  }

  function exportResume(print: boolean) {
    if (!doc.current) return
    const html =
      '<!doctype html><html lang="' +
      lang +
      '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
      t('Resume', '简历') +
      '</title><style>' +
      paperStyle +
      'body{margin:0}@page{size:A4;margin:16mm}</style></head><body>' +
      doc.current.outerHTML +
      '</body></html>'
    if (!print) {
      const name = [profile.name, job?.company, job?.position, t('Resume', '简历')].filter(Boolean).join('-')
      download(new Blob([html], { type: 'text/html;charset=utf-8' }), name + '.html')
      return
    }
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;pointer-events:none'
    frame.onload = () => {
      const win = frame.contentWindow
      if (!win) return frame.remove()
      win.onafterprint = () => frame.remove()
      win.print()
    }
    frame.srcdoc = html
    document.body.append(frame)
  }

  return (
    <div className="resume-studio">
      <div className="resume-tools">
        <Action type="button" onClick={onBack}>
          <ArrowLeft />
          {t('Back to applications', '返回投递')}
        </Action>
        <label>
          {t('Target role', '目标岗位')}
          <Picker aria-label="岗位" value={id} onChange={(e) => onSelect(+e.target.value)}>
            <option value={0}>{t('General resume', '通用简历')}</option>
            {jobs
              .filter((j) => !j.archived)
              .map((j) => (
                <option key={j.id} value={j.id}>
                  {join(j.company, j.position)}
                </option>
              ))}
          </Picker>
        </label>
        {job && skills.length > 0 && (
          <Action
            type="button"
            disabled={busy}
            onClick={() => {
              setDraft(version.jd ?? job.jdText ?? '')
              setEditor(id)
              setError('')
            }}
          >
            <Sparkles />
            {t('Match skills to role', '按岗位匹配技能')}
          </Action>
        )}
        {version.skills && (
          <Action type="button" onClick={() => update({ skills: undefined })}>
            {t('Restore profile order', '恢复档案排序')}
          </Action>
        )}
        {!!papers.length && (
          <label>
            {t('Your publication (optional)', '本人发表的论文（可选）')}
            <Picker aria-label="论文" value={paper?.id ?? 0} onChange={(e) => update({ paperId: +e.target.value })}>
              <option value={0}>{t('Omit publications', '不展示论文')}</option>
              {papers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Picker>
          </label>
        )}
        <p>
          {t('Changes apply to this role until you leave Career.', '定制内容仅用于当前岗位，离开求职页面后重置。')}{' '}
          <a href="#vault/profile">{t('Edit profile', '编辑个人档案')}</a>
        </p>
        <Action type="button" className="resume-export" disabled={!hasContent} onClick={() => exportResume(true)}>
          <Printer />
          {t('Print / Save PDF', '打印或保存 PDF')}
        </Action>
        <Action type="button" disabled={!hasContent} onClick={() => exportResume(false)}>
          <Download />
          {t('Export HTML', '导出网页版简历')}
        </Action>
      </div>
      {hasContent ? (
        <article className="resume-paper" ref={doc}>
          <h1>{profile.name}</h1>
          {job?.position && <strong>{job.position}</strong>}
          <p>{join(profile.email, profile.phone)}</p>
          {education.length > 0 && (
            <div>
              <h3>{t('Education', '教育经历')}</h3>
              {education.map((e, i) => (
                <p key={i}>
                  {join(
                    e.school,
                    e.degree,
                    e.major || (i === 0 && profile.major),
                    [e.start, e.end].filter(Boolean).join('–'),
                  )}
                </p>
              ))}
            </div>
          )}
          {!!skills.length && (
            <div>
              <h3>{t('Skills', '专业技能')}</h3>
              <p>{orderedSkills.join(' / ')}</p>
            </div>
          )}
          {!!projects.length && (
            <div>
              <h3>{t('Projects', '项目经历')}</h3>
              {projects.map((p, i) => (
                <p key={i}>
                  <strong>{p.title}</strong> {p.result}
                </p>
              ))}
            </div>
          )}
          {paper && (
            <div>
              <h3>{t('Publication', '代表论文')}</h3>
              <p>{join(paper.title, paper.venue, paper.year)}</p>
            </div>
          )}
          {!!honors.length && (
            <div>
              <h3>{t('Honors & certificates', '荣誉与证书')}</h3>
              <p>{honors.map((c) => c.name).join(' · ')}</p>
            </div>
          )}
        </article>
      ) : (
        <p>{t('Complete your profile to preview a resume.', '请完善个人档案后预览简历。')}</p>
      )}
      {editor === id && job && (
        <Modal title={t('Match skills to role', '按岗位匹配技能')} close={() => setEditor(undefined)}>
          <form
            className="resume-match"
            onSubmit={(e) => {
              e.preventDefault()
              void tailor()
            }}
          >
            <strong>{join(job.company, job.position)}</strong>
            <label>
              {t('Job description', '职位描述')}
              <FieldArea rows={7} autoFocus required value={draft} onChange={(e) => setDraft(e.target.value)} />
            </label>
            {error && <p role="alert">{error}</p>}
            <Action className="resume-export" disabled={busy || !draft.trim()}>
              {busy ? t('Matching…', '匹配中…') : t('Reorder skills', '应用技能排序')}
            </Action>
          </form>
        </Modal>
      )}
    </div>
  )
}
