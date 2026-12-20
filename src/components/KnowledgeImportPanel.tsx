import { FieldInput } from '../design-system/actions'
import { Button, Spinner } from '@heroui/react'
import { BookOpen, FolderOpen, NotebookPen } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, getConnection, type Data } from '../api'
import { useI18n } from '../i18n'
import { classifyImports, markdownEntry, zoteroEntries, type Entry } from './knowledgeImport'
import './knowledgeImport.css'

type Row = Entry & { duplicate: boolean }
function destination() {
  const conn = getConnection()
  return conn.mode === 'local' ? '' : conn.serverUrl + ' · ' + (conn.user?.email || '')
}

export default function KnowledgeImport({ refresh }: { refresh: () => void }) {
  const { t } = useI18n()
  const [preview, setPreview] = useState<Row[]>([])
  const [chosen, choose] = useState(new Set<Row>())
  const [busy, setBusy] = useState(false)
  const [message, show] = useState('')
  const [target,setTarget] = useState('')
  const [limit,setLimit] = useState(50)
  const active = useRef(true)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  function reset() {
    setPreview([])
    choose(new Set())
    setLimit(50)
  }

  async function read(files: File[], papers: boolean) {
    if (!files.length || busy) return
    reset()
    setBusy(true)
    show('')
    setTarget(destination())
    try {
      const inputs = files.filter(f => papers ? /\.(json|rdf)$/i.test(f.name)
        : /\.md$/i.test(f.name) && !/(^|\/)\./.test(f.webkitRelativePath || f.name))
      if (inputs.reduce((n,f) => n + f.size,0) > 50 * 1024 * 1024) {
        show(t('Please select up to 50 MB at a time.', '请分批选择，每批不超过 50 MB。'))
        return
      }
      const entries: Entry[] = []
      for (const file of inputs) {
        if (!active.current) return
        const text = await file.text()
        if (papers) entries.push(...zoteroEntries(file.name,text))
        else entries.push(markdownEntry(file.webkitRelativePath || file.name, text, file.lastModified))
      }
      if (!entries.length) {
        show(t('No supported records found.', '未找到可导入的记录。'))
        return
      }
      const rows = classifyImports(entries, await api<Data[]>(entries[0].table))
      setPreview(rows)
      choose(new Set(rows.filter(row => !row.duplicate)))
    } catch {
      show(t('Check the file format and workspace connection.', '读取失败，请检查导出格式或工作台连接。'))
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!chosen.size || busy) return
    setBusy(true)
    let count = 0
    try {
      const selected = Array.from(chosen)
      const latest = await api<Data[]>(selected[0].table)
      for (const row of classifyImports(selected,latest)) {
        if (row.duplicate) continue
        if (!active.current || destination() !== target) throw Error()
        await api(row.table,'POST',row.data)
        count++
      }
      reset()
      show(t(`Imported ${count}. Existing records were skipped.`, `已导入 ${count} 条，已存在的记录已跳过。`))
    } catch {
      show(t(`Imported ${count} before stopping. Reselect files to retry.`,`已导入 ${count} 条后中断，请重新选择文件重试。`))
      reset()
    } finally {
      setBusy(false)
      if (count) refresh()
    }
  }

  return <details className="hub-import">
    <summary>{t('Import from Obsidian or Zotero','从 Obsidian 或 Zotero 导入')}</summary>
    <small>{t('Markdown → Journal. Zotero RDF (export notes) or CSL JSON → Library. Attachments are excluded.','Markdown 写入小记。Zotero RDF（勾选导出笔记）或 CSL JSON 写入文献库。不导入附件。')}</small>
    <div className="hub-file-pickers">
      {[t('Vault','笔记目录'),t('Markdown','小记文件'),'Zotero'].map((label,i) => {
        const Icon = [FolderOpen, NotebookPen, BookOpen][i]
        return <label key={label}><Icon size={16}/>{label}
          <FieldInput type="file" disabled={busy} multiple accept={i===2 ? '.json,.rdf' : '.md'}
            {...(i===0 ? {webkitdirectory:''} : {})}
            onChange={e => { void read(Array.from(e.target.files || []),i===2); e.target.value='' }}/>
        </label>
      })}
    </div>
    {busy && <Spinner size="sm"/>}
    <div role="status">{message}</div>
    {!!preview.length && <>
      <small>{t('Only checked records will be copied. Existing notes with the same folder and title or papers with matching DOI or title are skipped.', '仅复制勾选内容。同目录同名小记、相同 DOI 或同名文献跳过，已有记录不覆盖。')}</small>
      <div className="hub-import-list">
        {preview.slice(0,limit).map((row,i) => <div key={i}>
          <FieldInput type="checkbox" aria-label={row.data.title} disabled={busy || row.duplicate} checked={chosen.has(row)}
            onChange={e => { const next = new Set(chosen); if (e.target.checked) next.add(row); else next.delete(row); choose(next) }}/>
          <details>
            <summary>{row.data.title} {row.duplicate && t('· skipped','· 跳过')}</summary>
            <small>{[row.data.authors,row.data.year,row.data.doi,row.source].filter(Boolean).join(' · ')}</small>
            <pre>{row.data.content || row.data.thesisNote}</pre>
          </details>
        </div>)}
        {preview.length>limit && <Button variant="ghost" size="sm" onPress={() => setLimit(limit+50)}>{t('More','更多')}</Button>}
      </div>
      <small>{target ? t('Upload to cloud workspace ','将上传至云工作台 ') + target : t('Destination: local workspace','保存到本地工作台')}</small>
      <div className="hub-file-pickers">
        <Button size="sm" variant="ghost" isDisabled={busy} onPress={reset}>{t('Cancel','取消')}</Button>
        <Button size="sm" variant="secondary" isDisabled={busy} onPress={() => choose(new Set(chosen.size ? [] : preview.filter(r=>!r.duplicate)))}>
          {chosen.size ? t('Clear','清空选择') : t('Select all','全选')}
        </Button>
        <Button size="sm" isDisabled={busy || !chosen.size} onPress={save}>{target ? t('Upload','确认上传') : t('Import','确认导入')} · {chosen.size}</Button>
      </div>
    </>}
  </details>
}
