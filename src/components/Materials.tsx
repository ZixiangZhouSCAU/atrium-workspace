import { Picker } from '../design-system/fields'
import { Action, FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { parseFolder } from '../utils/folderParser'
import { useState } from 'react'
import { Eye, EyeOff, Copy, Plus, Check } from 'lucide-react'
import Modal from './Modal'
import { api, assetUrl, failure, uploadFile, type Data } from '../api'
import { useI18n } from '../i18n'

const GROUP_EN: Record<number, string> = {
  3: 'Certificates & Honors',
  4: 'Competitions',
  5: 'Language',
  6: 'Academic',
}

export function MaterialEditor({
  item,
  groups,
  close,
  done,
}: {
  item: Data
  groups: Data[]
  close: () => void
  done: () => Promise<void>
}) {
  const { lang, t } = useI18n()
  const [file, set] = useState<File>(),
    [busy, wait] = useState(false),
    [type, change] = useState(item.type)
  const id = type === 'id_card',
    path = 'credentials' + (item.id ? '/' + item.id : '')
  async function submit(form: HTMLFormElement) {
    wait(true)
    try {
      const data = Object.fromEntries(new FormData(form))
      let filePath = item.filePath
      if (file) {
        filePath = await uploadMaterial(file)
      }
      await api(path, item.id ? 'PUT' : 'POST', {
        ...data,
        type,
        filePath,
        groupId: id ? 7 : Number(data.groupId),
      })
      await done()
      close()
    } catch (e) {
      failure(e)
    } finally {
      wait(false)
    }
  }
  return (
    <Modal
      title={
        item.id
          ? t('Material Details', '材料详情')
          : id
            ? t('Add ID Document', '添加证件')
            : t('Add Certificate', '添加证书')
      }
      close={close}
    >
      {item.filePath && (
        <a href={assetUrl(item.filePath)} target="_blank" rel="noreferrer">
          {/\.(png|jpe?g|gif|webp)$/i.test(item.filePath) ? (
            <img src={assetUrl(item.filePath)} alt={item.name} className="w-full max-h-64 object-contain" />
          ) : (
            <strong>打开附件 ↗ {item.name}</strong>
          )}
        </a>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.currentTarget)
        }}
      >
        {!item.id && (
          <Picker aria-label="材料类型" value={type} onChange={(e) => change(e.target.value)}>
            <option value="certificate">{t('Certificate', '证书')}</option>
            <option value="id_card">{t('ID Document', '证件')}</option>
          </Picker>
        )}
        <div className="pairs">
          <label>
            {t('Title', '名称')}
            <FieldInput name="name" defaultValue={item.name} required pattern=".*\S.*" />
          </label>
          {!id && (
            <label>
              {t('Group', '分组')}
              <Picker aria-label="材料分组" name="groupId" defaultValue={item.groupId}>
                {groups
                  .filter((g) => ![1, 2, 7].includes(g.id))
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {lang === 'zh' ? g.name : GROUP_EN[g.id] || g.name}
                    </option>
                  ))}
              </Picker>
            </label>
          )}
          {Object.entries({
            number: t('Document / Cert No.', '编号'),
            issuer: t('Issuing Authority', '颁发机构'),
            issueDate: t('Issue Date', '获证日期'),
            expiryDate: t('Expiry Date', '有效期至'),
          }).map(([k, label]) => (
            <label key={k}>
              {label}
              <FieldInput name={k} defaultValue={item[k] ?? ''} type={k.endsWith('Date') ? 'date' : 'text'} />
            </label>
          ))}
        </div>
        <label>
          {item.filePath ? t('Replace attachment', '替换附件') : t('Upload attachment', '上传附件')}
          <FieldInput
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
            onChange={(e) => set(e.target.files?.[0])}
          />
        </label>
        <footer>
          {item.id && (
            <Action
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!confirm(t('Delete this material?', '确定删除这份材料？'))) return
                try {
                  await api(path, 'DELETE')
                  await done()
                  close()
                } catch (e) {
                  failure(e)
                }
              }}
            >
              {t('Delete Entry', '删除条目')}
            </Action>
          )}
          <Button variant="outline" type="submit" isDisabled={busy} className="outlineBtn">
            {t('Save', '保存')}
          </Button>
        </footer>
      </form>
    </Modal>
  )
}

export function Certificate({ item, open }: { item: Data; open: () => void }) {
  const { t } = useI18n()
  const days = item.expiryDate
    ? Math.ceil((Date.parse(item.expiryDate + 'T23:59:59') - Date.now()) / 86400000)
    : Infinity
  const hasImage = Boolean(item.filePath && /\.(png|jpe?g|gif|webp)$/i.test(item.filePath))
  const dateLabel = item.issueDate ? String(item.issueDate).slice(0, 7).replace('-', '.') : ''
  const tags = [item.level, item.issuer, dateLabel].filter(Boolean) as string[]
  return (
    <Action className="certificate" onClick={open}>
      <div className="cert-media">
        {hasImage ? (
          <img src={assetUrl(item.filePath)} alt={item.name} />
        ) : (
          <div className="cert-placeholder">
            <span className="cert-seal" aria-hidden="true" />
            <span className="cert-placeholder-title">{item.name}</span>
          </div>
        )}
      </div>
      <div className="cert-meta">
        <strong title={item.name}>{item.name}</strong>
        <div className="cert-tags">
          {tags.map((tag, i) => (
            <span key={i} className={`cert-tag ${i === 0 && item.level ? 'accent' : ''}`}>
              {tag}
            </span>
          ))}
          {days <= 30 && (
            <span className="cert-tag warn">
              {days <= 0 ? t('Expired', '已过期') : t(`Expires in ${days}d`, `${days} 天后到期`)}
            </span>
          )}
        </div>
      </div>
    </Action>
  )
}

export function Wallet({
  cards,
  name,
  edit,
  watermark,
}: {
  cards: Data[]
  name: string
  edit: (item: Data) => void
  watermark: () => void
}) {
  const { t } = useI18n()
  const [top, front] = useState<number>(),
    [visible, reveal] = useState(false),
    [copied, mark] = useState(false)
  const card = cards.find((c) => c.id === top) ?? cards.find((c) => /身份证|ID/i.test(c.name || '')) ?? cards.at(-1)
  const num = String(card?.number || '')
  return (
    <div className="wallet">
      <h2>
        {t('ID Wallet', '证件卡包')}
        <span>
          <Action onClick={() => edit({ type: 'id_card' })}>
            <Plus />
            {t('Add ID', '添加证件')}
          </Action>
          <Action onClick={watermark}>{t('Watermarked Copy', '生成水印复印件')}</Action>
        </span>
      </h2>
      {cards
        .filter((c) => c !== card)
        .map((c) => (
          <Action
            className="backCard"
            key={c.id}
            onClick={() => {
              front(c.id)
              reveal(false)
              mark(false)
            }}
          >
            {c.name}
          </Action>
        ))}
      {card ? (
        <div className="frontCard">
          <svg className="weave" viewBox="-180 -180 360 360" aria-hidden="true">
            {Array.from({ length: 64 }, (_, i) => (
              <path
                key={i}
                d="M0 -170 Q20 -65 160 -25 Q28 0 60 165 Q-8 70 -143 90 Q-65 -20 -115 -130 Q-50 -80 0 -170Z"
                transform={'rotate(' + i * 1.1 + ') scale(' + (1 - i * 0.009) + ')'}
              />
            ))}
          </svg>
          <h2>
            <Action onClick={() => edit(card)}>{card.name}</Action>
            <span>
              <Action
                aria-label={visible ? t('Hide number', '隐藏号码') : t('Reveal number', '显示号码')}
                onClick={() => reveal(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </Action>
              <Action
                aria-label={t('Copy number', '复制号码')}
                disabled={!num}
                onClick={() =>
                  navigator.clipboard
                    .writeText(num)
                    .then(() => {
                      mark(true)
                      setTimeout(() => mark(false), 1600)
                    })
                    .catch(failure)
                }
              >
                {copied ? <Check /> : <Copy />}
              </Action>
            </span>
          </h2>
          <div className="identity">
            <svg viewBox="0 0 60 60">
              <circle cx="30" cy="21" r="12" />
              <path d="M6 60C6 33 54 33 54 60Z" />
            </svg>
            <div>
              <strong>{name}</strong>
              <code>
                {visible
                  ? num
                  : num.length > 8
                    ? num.slice(0, 4) + '*'.repeat(num.length - 8) + num.slice(-4)
                    : '****' + num.slice(-2)}
              </code>
            </div>
          </div>
        </div>
      ) : (
        <small>{t('No ID cards stored yet.', '暂无证件')}</small>
      )}
    </div>
  )
}

async function uploadMaterial(file: File): Promise<string> {
  return uploadFile(file)
}
type Row = ReturnType<typeof parseFolder>[number]
export function FolderPreview({
  files,
  groups,
  close,
  done,
}: {
  files: File[]
  groups: Data[]
  close: () => void
  done: () => Promise<void>
}) {
  const [rows, update] = useState(() => parseFolder(files, groups))
  const [progress, tick] = useState<number | null>(null)
  const [created, remember] = useState<Data[]>([])
  const busy = progress !== null
  const existing = [...groups, ...created].filter((g) => g.id >= 3 && g.id !== 7)
  const ids = new Map<string, number>(existing.map((g) => [g.name, g.id]))
  const names = [...new Set([...ids.keys(), ...rows.filter((r) => r.type === 'certificate').map((r) => r.groupName)])]
  const selected = rows.filter((r) => r.checked)
  const valid = rows.filter((r) => !r.blocked)
  const pending = [
    ...new Set(selected.filter((r) => r.type === 'certificate' && !ids.has(r.groupName)).map((r) => r.groupName)),
  ]
  function patch(row: Row, changes: Partial<Row>) {
    update(rows.map((r) => (r === row ? { ...r, ...changes } : r)))
  }
  async function confirmImport() {
    if (busy || !selected.length) return
    tick(0)
    const completed = new Set<File>()
    const changes = new Map<File, Partial<Row>>()
    try {
      for (const name of pending) {
        const group = await api('credential_groups', 'POST', { name, parentId: 3 })
        ids.set(name, group.id)
        remember((prev) => [...prev, group])
      }
      for (const [i, r] of selected.entries()) {
        let filePath = r.filePath
        try {
          filePath ||= await uploadMaterial(r.file)
          const { name, type, level, issueDate, issuer } = r
          await api('credentials', 'POST', {
            name: name.trim(),
            type,
            level,
            issueDate,
            issuer,
            filePath,
            groupId: type === 'id_card' ? 7 : ids.get(r.groupName),
          })
          completed.add(r.file)
        } catch (err) {
          changes.set(r.file, { filePath, error: err instanceof Error ? err.message : '导入失败' })
        }
        tick(i + 1)
      }
    } catch (err) {
      failure(err)
    } finally {
      update(rows.filter((r) => !completed.has(r.file)).map((r) => ({ ...r, ...changes.get(r.file) })))
      try {
        await done()
      } catch (err) {
        failure(err)
      }
      tick(null)
      if (completed.size || changes.size)
        alert('成功导入 ' + completed.size + ' 份材料' + (changes.size ? '，失败 ' + changes.size + ' 份，可重试' : ''))
      if (completed.size === selected.length) close()
    }
  }
  return (
    <Modal
      title="文件夹解析预览"
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="folder-preview">
        <strong>
          扫描 {files.length} · 有效 {valid.length} · 已识别分组{' '}
          {new Set(valid.filter((r) => r.groupId).map((r) => r.groupId)).size} · 待新建 {pending.length}
        </strong>
        <p>已跳过 {files.length - rows.length} 个隐藏或不支持的文件。仅有年月时默认填入 1 日。</p>
        <fieldset disabled={busy}>
          <div className="folder-table">
            <table>
              <thead>
                <tr>
                  <th>
                    <FieldInput
                      type="checkbox"
                      aria-label="全选"
                      checked={!!valid.length && selected.length === valid.length}
                      onChange={(e) => update(rows.map((r) => ({ ...r, checked: !r.blocked && e.target.checked })))}
                    />
                  </th>
                  {['材料名称 / 路径', '类型', '目标分组', '获证日期', '等级', '颁发机构'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.file.webkitRelativePath || r.file.name}>
                    <td>
                      <FieldInput
                        type="checkbox"
                        disabled={r.blocked}
                        checked={r.checked}
                        onChange={(e) => patch(r, { checked: e.target.checked })}
                      />
                    </td>
                    <td>
                      <FieldInput value={r.name} onChange={(e) => patch(r, { name: e.target.value })} />
                      <small>{r.file.webkitRelativePath || r.file.name}</small>
                      {r.error && <p className="text-red-600">{r.error}</p>}
                    </td>
                    <td>
                      <Picker aria-label="材料类型"
                        value={r.type}
                        onChange={(e) =>
                          patch(r, {
                            type: e.target.value,
                            groupName:
                              e.target.value === 'id_card' ? '证件卡包' : existing.find((g) => g.id === 3)?.name,
                          })
                        }
                      >
                        <option value="certificate">证书</option>
                        <option value="id_card">证件</option>
                      </Picker>
                    </td>
                    <td>
                      <Picker aria-label="材料分组"
                        value={r.groupName}
                        disabled={r.type === 'id_card'}
                        onChange={(e) => patch(r, { groupName: e.target.value })}
                      >
                        {r.type === 'id_card' ? (
                          <option>证件卡包</option>
                        ) : (
                          names.map((n) => (
                            <option key={n} value={n}>
                              {ids.has(n) ? n : '新建 · ' + n}
                            </option>
                          ))
                        )}
                      </Picker>
                    </td>
                    <td>
                      <FieldInput
                        type="date"
                        value={r.issueDate}
                        onChange={(e) => patch(r, { issueDate: e.target.value })}
                      />
                    </td>
                    <td>
                      <FieldInput value={r.level} onChange={(e) => patch(r, { level: e.target.value })} />
                    </td>
                    <td>
                      <FieldInput value={r.issuer} onChange={(e) => patch(r, { issuer: e.target.value })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer>
            {busy && (
              <>
                <progress value={progress} max={selected.length} />
                {progress} / {selected.length}
              </>
            )}
            <Button variant="outline"
              className="outlineBtn"
              isDisabled={!selected.length || selected.some((r) => !r.name.trim())}
              onPress={confirmImport}
            >
              确认批量导入（{selected.length}）
            </Button>
          </footer>
        </fieldset>
      </div>
    </Modal>
  )
}
