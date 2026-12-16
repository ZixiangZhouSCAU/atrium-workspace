import { lazy, Suspense, useRef, useEffect, useState } from 'react'
import { ChevronDown, FolderClosed, FileText, IdCard, Plus, Trash2, Upload, GitCommitHorizontal } from 'lucide-react'
import { api, failure, type Data } from '../api'
import { useI18n } from '../i18n'
import Modal from '../components/Modal'
import ProfileEditor from '../components/ProfileEditor'
import GrowthRoadmap from '../components/GrowthRoadmap'
import { FolderPreview, Certificate, MaterialEditor, Wallet } from '../components/Materials'
import './vault.css'

const Autofill = lazy(() => import('../components/Autofill'))
const Watermark = lazy(() => import('../components/Watermark'))

const PROFILE = 1,
  ALL = 2,
  HONORS = 3,
  WALLET = 7,
  ROADMAP = -1

const GROUP_EN: Record<number, string> = {
  1: 'Master Profile',
  2: 'All Materials',
  3: 'Certificates & Honors',
  4: 'Competitions',
  5: 'Language',
  6: 'Academic',
  7: 'ID Wallet',
}

export function groupLabel(g: Data) {
  return GROUP_EN[g.id] || g.name
}

export default function VaultPage() {
  const { lang, t } = useI18n()
  const picker = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [groups, setGroups] = useState<Data[]>([]),
    [items, setItems] = useState<Data[]>([]),
    [profile, setProfile] = useState<Data>(),
    [papers, setPapers] = useState<Data[]>([]),
    [projects, setProjects] = useState<Data[]>([])
  const [selected, select] = useState(ALL),
    [expanded, toggle] = useState(true)
  const [dialog, open] = useState(''),
    [draft, edit] = useState<Data>()

  async function load() {
    const [g, c, p, ps, prs] = await Promise.all([
      api<Data[]>('credential_groups'),
      api<Data[]>('credentials'),
      api('profile'),
      api<Data[]>('papers'),
      api<Data[]>('projects'),
    ])
    setGroups(g)
    setItems(c)
    setProfile(p)
    setPapers(ps)
    setProjects(prs)
  }

  useEffect(() => {
    load().catch(failure)
  }, [])

  async function save(patch: Data) {
    const p = await api('profile', 'PUT', patch)
    setProfile(p)
    if ('idCard' in patch || 'studentId' in patch) setItems(await api<Data[]>('credentials'))
  }

  const matches = (g: number, c: Data) =>
    g === ALL || g === c.groupId || (g === HONORS && groups.some((x) => x.id === c.groupId && x.parentId === HONORS))

  function branch(g: Data) {
    const count = items.filter((c) => matches(g.id, c)).length
    const Icon = g.id === PROFILE ? FileText : g.id === WALLET ? IdCard : FolderClosed
    const label = lang === 'zh' ? g.name : groupLabel(g)
    return (
      <div className={g.parentId ? 'child' : ''} key={g.id} aria-current={selected === g.id ? 'true' : undefined}>
        <button
          onClick={() => {
            select(g.id)
            if (g.id === HONORS) toggle(true)
          }}
        >
          {!g.parentId && <Icon />}
          {label}
          {g.id > HONORS && <small>{count}</small>}
        </button>
        {g.id === HONORS && (
          <button
            aria-label="Toggle certificates sub-groups"
            aria-expanded={expanded}
            onClick={() => toggle(!expanded)}
          >
            <ChevronDown />
          </button>
        )}
        {g.id > WALLET && !count && (
          <button
            aria-label={'Delete ' + label}
            onClick={async () => {
              if (!confirm(`Delete empty group "${label}"?`)) return
              try {
                await api('credential_groups/' + g.id, 'DELETE')
                if (g.id === selected) select(ALL)
                await load()
              } catch (e) {
                failure(e)
              }
            }}
          >
            <Trash2 />
          </button>
        )}
      </div>
    )
  }

  const certs = items.filter((c) => c.type === 'certificate' && matches(selected, c))
  const add = () =>
    edit(
      selected === WALLET ? { type: 'id_card' } : { type: 'certificate', groupId: selected <= ALL ? HONORS : selected },
    )
  const close = () => open('')
  const activeGroup = groups.find((g) => g.id === selected)

  return (
    <>
      <div className="title justify-between flex-wrap">
        <div className="flex items-center gap-3">
          <h1>{t('Personal Vault', '个人档案')}</h1>
          <div className="seg-tabs">
            <button aria-pressed={selected !== ROADMAP} onClick={() => select(ALL)}>
              {t('Archive & Certificates', '档案与证书')}
            </button>
            <button aria-pressed={selected === ROADMAP} onClick={() => select(ROADMAP)}>
              {t('Growth Roadmap', '成长路线图')}
            </button>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            {...{ webkitdirectory: '', directory: '' }}
            onChange={(e) => {
              setFiles(Array.from(e.target.files || []))
              e.target.value = ''
            }}
          />
          <button className="outlineBtn" disabled={!profile} onClick={() => picker.current?.click()}>
            导入文件夹
          </button>
          <button
            className="outlineBtn"
            disabled={!profile}
            onClick={async () => {
              try {
                const { exportMaterials } = await import('../utils/materialsExport')
                exportMaterials(profile!, items, groups)
              } catch (err) {
                failure(err)
              }
            }}
          >
            导出 Excel (.xlsx)
          </button>
          <button className="outlineBtn flex gap-2 items-center" onClick={add}>
            <Upload />
            {t('Upload Item', '上传材料')}
          </button>
        </div>
      </div>
      {!!files.length && <FolderPreview files={files} groups={groups} close={() => setFiles([])} done={load} />}
      {profile && (
        <div className={selected === ROADMAP ? 'vault roadmap-view' : 'vault'}>
          <section className="tree">
            <div>
              <div aria-current={selected === ROADMAP ? 'true' : undefined}>
                <button onClick={() => select(ROADMAP)}>
                  <GitCommitHorizontal />
                  {t('Growth Roadmap', '成长路线图')}
                </button>
              </div>
            </div>
            {groups
              .filter((g) => !g.parentId)
              .map((g) => (
                <div key={g.id}>
                  {branch(g)}
                  {expanded && g.id === HONORS && groups.filter((x) => x.parentId === HONORS).map(branch)}
                </div>
              ))}
            <button onClick={() => open('group')}>
              <Plus />
              {t('New Sub-Group', '新建小类分组')}
            </button>
          </section>

          <div className="materials">
            {selected === ROADMAP ? (
              <GrowthRoadmap
                onProfile={() => select(PROFILE)}
                profile={profile}
                items={items}
                papers={papers}
                projects={projects}
                onSelectCert={(c) => edit(c)}
              />
            ) : selected === PROFILE ? (
              <ProfileEditor profile={profile} save={save} />
            ) : (
              <>
                {selected !== WALLET && (
                  <>
                    <h2>
                      {selected <= HONORS
                        ? t('Certificate & Honor Wall', '证书荣誉墙')
                        : activeGroup
                          ? lang === 'zh'
                            ? activeGroup.name
                            : groupLabel(activeGroup)
                          : t('Certificates', '证书')}
                      <button onClick={add}>
                        <Plus />
                        {t('Add Certificate', '添加证书')}
                      </button>
                    </h2>
                    <div className="wall">
                      {certs.map((c) => (
                        <Certificate key={c.id} item={c} open={() => edit(c)} />
                      ))}
                      {!certs.length && <small>No certificates in this group yet.</small>}
                    </div>
                  </>
                )}
                {(selected === ALL || selected === WALLET) && (
                  <Wallet
                    cards={items.filter((c) => c.type === 'id_card')}
                    name={profile.name}
                    edit={edit}
                    watermark={() => (items.length ? open('water') : alert('Please add an ID or certificate first.'))}
                  />
                )}
                {selected === ALL && (
                  <div className="mt-6">
                    <GrowthRoadmap
                      embedded
                      onProfile={() => select(PROFILE)}
                      profile={profile}
                      items={items}
                      papers={papers}
                      projects={projects}
                      onSelectCert={(c) => edit(c)}
                    />
                  </div>
                )}
              </>
            )}
          </div>

          <section className="mapping !p-0 flex flex-col">
            <Suspense fallback={<div className="p-5 text-sm text-[var(--muted)]">Loading AI Auto-Fill…</div>}>
              <Autofill profile={profile} items={items} save={save} />
            </Suspense>
          </section>

          {dialog === 'water' && (
            <Suspense>
              <Watermark items={items} name={profile.name} close={close} />
            </Suspense>
          )}
          {draft && <MaterialEditor item={draft} groups={groups} close={() => edit(undefined)} done={load} />}
          {dialog === 'group' && (
            <Modal title="New Certificate Sub-Group" close={close}>
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  const data = new FormData(e.currentTarget),
                    name = String(data.get('name')).trim(),
                    parentId = Number(data.get('parentId')) || null
                  if (!name || groups.some((g) => g.name === name)) return alert('Please enter a unique group name.')
                  try {
                    const g = await api('credential_groups', 'POST', { name, parentId })
                    setGroups([...groups, g])
                    select(g.id)
                    toggle(true)
                    close()
                  } catch (e) {
                    failure(e)
                  }
                }}
              >
                <label>
                  Group Name
                  <input name="name" autoFocus required maxLength={30} placeholder="e.g. Scholarships, Patents" />
                </label>
                <select name="parentId" defaultValue="3">
                  <option value="3">Certificates &amp; Honors (Sub-group)</option>
                  <option value="">Top-Level Group</option>
                </select>
                <button className="primary">Create Group</button>
              </form>
            </Modal>
          )}
        </div>
      )}
    </>
  )
}
