import { Action, FieldInput, FieldArea } from '../design-system/actions'
import { Button } from '@heroui/react'
import { useState, useEffect } from 'react'
import { ArrowRight, Upload } from 'lucide-react'
import Modal from './Modal'
import { api, failure, type Data } from '../api'
import { useI18n } from '../i18n'
import { custom, parseForm, download } from '../utils/formAutofill'

const sample = custom('Full Name,ID Number,English Proficiency,Postal Code', 'Onboarding_Form.docx')

export default function Autofill({
  profile,
  items,
  save,
}: {
  profile: Data
  items: Data[]
  save: (patch: Data) => Promise<void>
}) {
  const { t } = useI18n()
  const [template, setTemplate] = useState(sample),
    [rows, setRows] = useState<Data[]>([])
  const [edits, setEdits] = useState(new Map<string, string>()),
    [edit, setEdit] = useState<Data>()
  const [show, setShow] = useState(false),
    [redact, setRedact] = useState(true),
    [busy, setBusy] = useState(false)
  const [retry, refresh] = useState(0),
    [status, setStatus] = useState('')

  useEffect(() => {
    if (location.hash === '#vault/autofill' && matchMedia('(max-width:1250px)').matches)
      document.getElementById('autofill')?.scrollIntoView({ block: 'center' })
  }, [])

  useEffect(() => {
    const settings = () =>
      api('settings')
        .then((s) => setRedact(!!s.redactSensitive))
        .catch(failure)
    settings()
    window.addEventListener('settingsChanged', settings)
    return () => window.removeEventListener('settingsChanged', settings)
  }, [])

  useEffect(() => {
    let active = true
    setStatus('Mapping fields…')
    api('ai/autofill', 'POST', { fields: template.fields })
      .then((r) => {
        if (active) {
          setRows(r.fields)
          setStatus('')
        }
      })
      .catch(() => {
        if (active) setStatus('Mapping failed — click to retry')
      })
    return () => {
      active = false
    }
  }, [template, profile, items, retry, redact])

  const data = rows.map((r) => ({
    ...r,
    field: String(r.field),
    source: edits.has(r.field) ? 'Manual Entry' : r.source,
    value: edits.get(r.field) ?? String(r.value ?? ''),
  }))
  const missing = data.filter((r) => !r.value),
    first = missing.find((r) => /邮编|邮政编码|postal|zip/i.test(r.field)) ?? missing[0]

  async function load(file?: File, text = '') {
    setBusy(true)
    try {
      const t = file ? await parseForm(file) : custom(text)
      if (!t.fields.length) throw Error('No fields detected. Check empty cells or placeholders.')
      setTemplate(t)
      setEdits(new Map())
      setRows([])
      setShow(false)
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  const postal = edit && /邮编|邮政编码|postal|zip/i.test(edit.field)

  return (
    <div className="mapping flex flex-col flex-1 min-h-0" id="autofill">
      <div>
        <h2>
          {t('AI Form Auto-Fill', 'AI 智能填表')}
          <Action onClick={() => setShow(true)}>
            <Upload />
            {t('Import Form', '导入表格')}
          </Action>
        </h2>
        <small>{template.name}</small>
      </div>
      <small>
        {redact ? t('Local PII Shield', '本地脱敏已开') : t('PII Shield Off', '脱敏已关')} <ArrowRight /> {t('Field Mapping', '字段映射')} <ArrowRight /> {t('Local Fill', '本地回填')}
      </small>
      <div className="mapRows">
        <div>
          <b>{t('Form Field', '表单字段')}</b>
          <b>{t('Source', '档案来源')}</b>
          <b>{t('Preview', '预览值')}</b>
        </div>
        {status ? (
          <Action onClick={() => refresh(retry + 1)}>{status}</Action>
        ) : (
          data.map((r) => (
            <div key={r.field}>
              <span>{r.field}</span>
              <span>{r.value ? r.source : 'Unmatched'}</span>
              <Action onClick={() => setEdit(r)} className={r.value ? '' : 'missing'}>
                {!r.value
                  ? 'Missing'
                  : /证件号|身份证|银行卡|idCard|id number|national id/i.test(r.field)
                    ? '****' + r.value.slice(-4)
                    : r.value}
              </Action>
            </div>
          ))
        )}
      </div>
      <div className="mapFoot">
        <small>
          {t(`Matched ${data.length - missing.length} / ${template.fields.length}`, `已匹配 ${data.length - missing.length} / ${template.fields.length}`)}
        </small>
        {first && (
          <Button  isDisabled={!!status} className="primary" onPress={() => setEdit(first)}>
            {t(`Fill ${first.field}`, `补充 ${first.field}`)}
          </Button>
        )}
        <Action
          className={first ? 'outlineBtn' : 'primary'}
          disabled={!!status || !data.length || busy}
          onClick={async () => {
            setBusy(true)
            try {
              download(
                await template.exportFile(new Map(data.map((r) => [r.field, r.value]))),
                'Filled-' + template.name,
              )
            } catch (e) {
              failure(e)
            } finally {
              setBusy(false)
            }
          }}
        >
          {t('Export Formatted', '按原排版导出')}
        </Action>
      </div>
      {show && (
        <Modal title="Import Form Template" close={() => setShow(false)}>
          <label>
            Select a Word (.docx), Excel (.xlsx), or Text (.txt) file
            <FieldInput
              type="file"
              accept=".docx,.xlsx,.txt"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) load(f)
                e.target.value = ''
              }}
            />
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              load(undefined, String(new FormData(e.currentTarget).get('fields')))
            }}
          >
            <FieldArea name="fields" placeholder="Or paste field names (one per line or comma-separated)" required rows={5} />
            <Button variant="outline" type="submit" isDisabled={busy} className="outlineBtn">
              Import Fields
            </Button>
          </form>
        </Modal>
      )}
      {edit && (
        <Modal title={`${edit.value ? 'Edit' : 'Fill'} ${edit.field}`} close={() => setEdit(undefined)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const value = String(new FormData(e.currentTarget).get('value')).trim()
              if (!value) return
              setBusy(true)
              try {
                if (postal) await save({ postalCode: value })
                else setEdits(new Map(edits).set(edit.field, value))
                setEdit(undefined)
              } catch (e) {
                failure(e)
              } finally {
                setBusy(false)
              }
            }}
          >
            <FieldInput
              autoFocus
              required
              name="value"
              placeholder={postal ? '6-digit postal code' : edit.field}
              pattern={postal ? '[0-9]{6}' : undefined}
              defaultValue={edit.value}
            />
            <Button variant="outline" type="submit" className="outlineBtn" isDisabled={busy}>
              {postal ? 'Save to Master Profile' : 'Confirm'}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  )
}
