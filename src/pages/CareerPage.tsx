import { Picker } from '../design-system/fields'
import { FieldInput, FieldArea } from '../design-system/actions'
import { Button } from '@heroui/react'
import { useEffect, useState } from 'react'
import { Plus, BriefcaseBusiness } from 'lucide-react'
import { EmptyState, SegmentedControl } from '../design-system'
import Pipeline from './career/Pipeline'
import Decisions from './career/Decisions'
import Resume from './career/Resume'
import Explore from './career/Explore'
import './career/workflow.css'
import { api, failure, type Data } from '../api'
import { useI18n } from '../i18n'
import Modal from '../components/Modal'
const stages: Record<string, string> = {
  prepare: 'Prepare',
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
}

type View = 'board' | 'explore' | 'resume' | 'offers'
const today = () => new Date().toLocaleDateString('sv-SE')
export default function CareerPage({ refresh }: { refresh?: () => void }) {
  const { t } = useI18n()
  const stageNames: Record<string, string> = {
    prepare: '准备中',
    applied: '已投递',
    interview: '面试中',
    offer: '已录用',
  }
  const [view, setView] = useState<View>('board')
  const [jobs, setJobs] = useState<Data[]>([])
  const [criteria, setCriteria] = useState<Data[]>([])
  const [friends, setFriends] = useState<Data[]>([])
  const [profile, setProfile] = useState<Data>()
  const [papers, setPapers] = useState<Data[]>([])
  const [certs, setCerts] = useState<Data[]>([])
  const [selected, setSelected] = useState(0)
  const [modal, setModal] = useState<'' | 'add' | 'edit'>('')
  const [draft, setDraft] = useState<Data>({})
  const [busy, setBusy] = useState(false)

  const [failed, setFailed] = useState(false)
  const active = jobs.filter((j) => !j.archived)
  const offers = active.filter((j) => j.stage === 'offer')
  async function load() {
    setFailed(false)
    try {
      const [js, cs, fs, p, ps, cr] = await Promise.all(
        ['job_applications', 'offer_criteria', 'friends', 'profile', 'papers', 'credentials'].map((k) => api<any>(k)),
      )

      setJobs(js)
      setCriteria(cs)
      setFriends(fs)
      setProfile(p)
      setPapers(ps)
      setCerts(cr.filter((x: Data) => x.type === 'certificate'))

      const id = Number(location.hash.match(/^#career\/job_applications\/(\d+)$/)?.[1])
      if (js.some((j: Data) => j.id === id)) setSelected(id)
    } catch {
      setFailed(true)
    }
  }
  useEffect(() => {
    void load()
  }, [])
  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  function add(fields: Data = {}) {
    setDraft({ stage: 'prepare', date: today(), ...fields })
    setModal('add')
  }
  function edit(job: Data) {
    setDraft({ ...job })
    setModal('edit')
  }
  function updateLocal(saved: Data) {
    setJobs((old) =>
      old.some((j) => j.id === saved.id) ? old.map((j) => (j.id === saved.id ? saved : j)) : [saved, ...old],
    )
    refresh?.()
  }
  function patch(job: Data, changes: Data) {
    return run(async () => {
      const saved = await api('job_applications/' + job.id, 'PATCH', changes)
      updateLocal(saved)
      if ('archived' in changes) setSelected(0)
    })
  }
  function stage(job: Data, next: string) {
    if (next === 'interview' && !job.interviewAt) return edit({ ...job, stage: next })
    void patch(job, { stage: next, ...(next === 'applied' && !job.appliedAt ? { appliedAt: today() } : {}) })
  }
  function go(next: View, id?: number) {
    if (id !== undefined) setSelected(id)
    setView(next)
    const main = document.querySelector('main')
    main?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  }
  const back = () => go('board')
  return (
    <>
      <div className="career-heading">
        <h1>
          <BriefcaseBusiness aria-hidden />
          {t('Career', '求职规划')}
        </h1>
        <SegmentedControl<View>
          ariaLabel={t('Career tools', '求职工具')}
          value={view}
          onChange={(v) => go(v)}
          options={[
            { value: 'board', label: t('Applications', '投递跟进') },
            { value: 'explore', label: t('Explore', '探索方向') },
            { value: 'resume', label: t('Resume', '简历定制') },
            { value: 'offers', label: t('Offers', '录用决策') },
          ]}
        />
        <Button variant="primary" className="primary" isDisabled={!profile || busy} onPress={() => add()}>
          <Plus />
          {t('Add job', '添加岗位')}
        </Button>
      </div>
      {failed ? (
        <EmptyState
          title={t('Could not load applications', '岗位加载失败')}
          action={
            <Button variant="outline" className="outlineBtn" onPress={load}>
              {t('Retry', '重试')}
            </Button>
          }
        />
      ) : !profile ? (
        <p role="status">{t('Loading…', '正在加载岗位…')}</p>
      ) : (
        <>
          <div hidden={view !== 'board'}>
            <Pipeline
              jobs={jobs}
              friends={friends}
              selected={selected}
              busy={busy}
              onSelect={setSelected}
              onEdit={edit}
              onResume={(j) => go('resume', j.id)}
              onOffer={(j) => go('offers', j.id)}
              onArchive={(j) => patch(j, { archived: !j.archived })}
              onStage={stage}
              onAdd={() => add()}
              onExplore={() => go('explore')}
            />
          </div>
          <div hidden={view !== 'explore'}>
            <Explore profile={profile} setProfile={setProfile} onCreate={add} />
          </div>
          <div hidden={view !== 'resume'}>
            <Resume
              profile={profile}
              papers={papers}
              certs={certs}
              jobs={active}
              selected={active.some((j) => j.id === selected) ? selected : 0}
              onSelect={setSelected}
              onBack={back}
            />
          </div>
          <div hidden={view !== 'offers'}>
            <Decisions
              offers={offers}
              selected={selected}
              criteria={criteria}
              busy={busy}
              onBack={back}
              onWeight={(c, weight) =>
                run(async () => {
                  const saved = await api(
                    c.id ? 'offer_criteria/' + c.id : 'offer_criteria',
                    c.id ? 'PATCH' : 'POST',
                    c.id ? { weight } : { weight, name: c.name },
                  )
                  setCriteria((old) => (c.id ? old.map((x) => (x.id === c.id ? saved : x)) : [...old, saved]))
                })
              }
              onScore={(job, name, score) => patch(job, { scores: { ...job.scores, [name]: score } })}
            />
          </div>
        </>
      )}
      {(modal === 'add' || modal === 'edit') && (
        <Modal
          title={modal === 'edit' ? t('Edit Application', '编辑投递') : t('Add job', '添加岗位')}
          close={() => setModal('')}
        >
          <form
            className="career-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (busy || !draft.company?.trim()) return
              run(async () => {
                const payload = {
                  company: String(draft.company || '').trim(),
                  position: String(draft.position || '').trim(),
                  stage: draft.stage || 'prepare',
                  salary: String(draft.salary || '').trim(),

                  appliedAt: draft.appliedAt || null,
                  interviewAt: draft.interviewAt || null,
                  jdText: draft.jdText || '',
                  jdUrl: draft.jdUrl || '',
                  date: draft.date || '',
                  friendId: Number(draft.friendId) || null,
                  resumeVersion: String(draft.resumeVersion || '').trim(),
                }
                const saved = await api(
                  modal === 'edit' ? 'job_applications/' + draft.id : 'job_applications',
                  modal === 'edit' ? 'PATCH' : 'POST',
                  payload,
                )
                setModal('')

                updateLocal(saved)
                go('board', saved.id)
              })
            }}
          >
            <label>
              {t('Company / Lab', '公司或实验室')}
              <FieldInput
                required
                autoFocus
                value={draft.company ?? ''}
                onChange={(e) => setDraft({ ...draft, company: e.target.value })}
              />
            </label>
            <label>
              {t('Role / Program', '岗位或项目')}
              <FieldInput value={draft.position ?? ''} onChange={(e) => setDraft({ ...draft, position: e.target.value })} />
            </label>
            <label>
              {t('Stage', '投递阶段')}
              <Picker aria-label="投递阶段"
                value={draft.stage ?? 'prepare'}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    stage: e.target.value,
                    appliedAt: e.target.value === 'applied' && !draft.appliedAt ? today() : draft.appliedAt,
                  })
                }
              >
                {Object.entries(stages).map(([k, v]) => (
                  <option key={k} value={k}>
                    {t(v, stageNames[k])}
                  </option>
                ))}
              </Picker>
            </label>

            <label>
              {t('Applied on', '投递日期')}
              <FieldInput
                type="date"
                value={draft.appliedAt?.slice(0, 10) || ''}
                onChange={(e) => setDraft({ ...draft, appliedAt: e.target.value })}
              />
            </label>
            <label>
              {t('Interview date', '面试日期')}
              <FieldInput
                type="date"
                value={draft.interviewAt?.slice(0, 10) || ''}
                onChange={(e) => setDraft({ ...draft, interviewAt: e.target.value })}
              />
            </label>
            <label>
              {t('Salary Range', '薪资范围')}
              <FieldInput
                value={draft.salary ?? ''}
                onChange={(e) => setDraft({ ...draft, salary: e.target.value })}
                placeholder={t('e.g. 30k\u201345k', '例如 30k–45k')}
              />
            </label>
            <label>
              {t('Referral Contact', '内推人')}
              <Picker aria-label="关联好友" value={draft.friendId ?? ''} onChange={(e) => setDraft({ ...draft, friendId: e.target.value })}>
                <option value="">{t('None', '无')}</option>
                {friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} · {f.organization}
                  </option>
                ))}
              </Picker>
            </label>
            <label>
              {t('Resume Version', '简历版本')}
              <FieldInput
                value={draft.resumeVersion ?? ''}
                onChange={(e) => setDraft({ ...draft, resumeVersion: e.target.value })}
              />
            </label>

            <label className="wide">
              {t('Job link', '岗位链接')}
              <FieldInput value={draft.jdUrl || ''} onChange={(e) => setDraft({ ...draft, jdUrl: e.target.value })} />
            </label>
            <label className="wide">
              {t('Job description', '岗位描述')}
              <FieldArea
                rows={3}
                value={draft.jdText || ''}
                onChange={(e) => setDraft({ ...draft, jdText: e.target.value })}
              />
            </label>
            <Button variant="primary" type="submit" className="primary wide" isDisabled={busy || !draft.company?.trim()}>
              {t('Save Application', '保存投递')}
            </Button>
          </form>
        </Modal>
      )}
    </>
  )
}
