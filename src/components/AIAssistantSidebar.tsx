import { Action, FieldArea } from '../design-system/actions'
import { useEffect, useState } from 'react'
import { AssistantRuntimeProvider, MessagePrimitive, ThreadPrimitive, useLocalRuntime, useAuiState } from '@assistant-ui/react'
import { Send, Trash2, X, Sparkles, Settings2, BookOpen, FlaskConical, Link2, Goal, NotebookPen, CalendarDays, Paperclip } from 'lucide-react'
import { api, failure, getConnection } from '../api'
import { useI18n } from '../i18n'
import './knowledge-assistant.css'

type RecordPreview = { id: number; title: string; date: string; excerpt: string }
type Draft = { prompt?: string; source?: string; sources?: string[] }

function UserMessage() {
  return <MessagePrimitive.Root className="ai-msg user"><MessagePrimitive.Parts /></MessagePrimitive.Root>
}
function AssistantMessage() {
  const { t } = useI18n()
  const message = useAuiState(s => s.message)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<number>()
  async function saveDraft() {
    if (saved || saving) return
    setSaving(true)
    try {
      const now = new Date()
      const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
      const content = message.content.map(p => p.type === 'text' ? p.text : '').join('\n')
      const result = await api<{id:number}>('journal_entries','POST',{
        title: t('AI draft','AI 草稿') + ' · ' + date, date, content, tags:['AI'], mood:'Calm', folder:t('Drafts','草稿')
      })
      setSaved(result.id)
    } catch (error) { failure(error) }
    finally { setSaving(false) }
  }
  return <MessagePrimitive.Root className="ai-msg bot">
    <MessagePrimitive.Parts />
    {saved ? <a className="block mt-2 text-xs underline" href={'#journal/'+saved}>{t('Open draft','查看小记草稿')}</a> :
      message.status?.type === 'complete' && <Action className="mt-2 text-xs text-[var(--pine)]" disabled={saving} onClick={saveDraft}>
        <NotebookPen/>{t('Save as a new journal draft','另存为小记草稿')}
      </Action>}
  </MessagePrimitive.Root>
}
function Transcript() {
  const running = useAuiState(s => s.thread.isRunning)
  const { t } = useI18n()
  return <>
    <ThreadPrimitive.Messages components={{UserMessage, AssistantMessage}} />
    {running && <span role="status">{t('Thinking…', '思考中…')}</span>}
  </>
}

function route() {
  try {
    const mode = JSON.parse(localStorage.getItem('atrium-ai-prefs') || '{}').mode
    if (mode === 'cli' || mode === 'api') return mode
  } catch { /* use automatic routing */ }
  return 'auto'
}

export default function AIAssistantSidebar({
  open, close, aiConfig, onOpenSettings,
}: {
  open: boolean
  close: () => void
  aiConfig?: { provider: string; model: string; configured: boolean; redactSensitive: boolean }
  onOpenSettings: () => void
}) {
  const { lang, t } = useI18n()
  const [input, setInput] = useState('')
  const [sources, setSources] = useState<string[]>([])
  const [kind, setKind] = useState('')
  const [records, setRecords] = useState<RecordPreview[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const preference = route()
  const mode = preference === 'auto' && !aiConfig?.configured ? 'workspace' : preference
  const connection = getConnection()
  const target = mode === 'cli' ? 'CLI' : aiConfig?.configured || mode === 'api'
    ? [aiConfig?.provider, aiConfig?.model].join(' · ') : t('Workspace search','工作台检索')
  const destination = (connection.mode === 'cloud' ? connection.serverUrl + ' → ' : '') + target
  const workflows = [
    [NotebookPen, t('Daily notes','每日整理'), t('Organize today’s facts, questions and next actions.', '整理今天的事实、疑问和明天的第一步。')],
    [CalendarDays, t('Weekly review','每周复盘'), t('Compare weekly plans with results and blockers. Suggest three priorities.', '对照本周计划、实际产出和阻碍，列出下周最多三项优先任务。')],
    [Link2, t('Connections','知识关联'), t('Find shared concepts and conflicting claims across selected notes.', '对照新旧记录，找出共同概念与矛盾，解释关联理由。')],
    [FlaskConical, t('Experiments','实验分析'), t('Separate observations, hypotheses, alternative explanations and next tests.', '区分实验观察、推测、替代解释和待验证问题，标明缺失条件。')],
    [BookOpen, t('Writing','创作选题'), t('Draft a public outline with audience and redaction suggestions.', '从授权材料中提炼公开选题、适合读者、脱敏提纲与隐私风险。')],
    [Goal, t('Goals','目标检查'), t('Compare targets and results against baseline and deadline. Flag missing evidence.', '对照基线、目标、期限与最新证据，指出偏差。缺少依据时不计算进度。')],
  ] as const
  const kinds = [['journal_entries',t('Notes','小记')],['papers',t('Papers','论文')],['projects',t('Projects','项目')],['todos',t('Tasks','待办')]]

  useEffect(() => {
    const receive = (event: Event) => {
      const detail = (event as CustomEvent<Draft>).detail
      if (!detail) return
      setInput(detail.prompt || '')
      setSources(detail.sources || (detail.source ? [detail.source] : []))
      setKind('')
      setPreview(false)
    }
    window.addEventListener('atrium:assistant', receive)
    return () => window.removeEventListener('atrium:assistant', receive)
  }, [])

  useEffect(() => {
    if (!kind) return
    let current = true
    setRecords([])
    setStatus(lang === 'zh' ? '正在读取…' : 'Loading…')
    api<RecordPreview[]>('assistant/sources?kind=' + kind).then(items => {
      if (!current) return
      setRecords(items)
      setStatus(items.length ? '' : lang === 'zh' ? '暂无记录' : 'No records')
    }).catch(e => { if (current) setStatus(String(e)) })
    return () => { current = false }
  }, [kind, lang])

  const runtime = useLocalRuntime({
    async run({ messages }) {
      const message = messages.at(-1)?.content.find(p => p.type === 'text')?.text
      try {
        const res = await api<{ answer: string; engine: string }>('assistant/chat', 'POST', {
          message, mode, scoped: true, includeContext: false, sources, lang,
        })
        return { content: [{ type: 'text', text: res.engine + '\n\n' + res.answer }] }
      } catch (e) {
        return { content: [{ type: 'text', text: String(e) }] }
      } finally { setBusy(false) }
    },
  })

  if (!open) return null

  function send() {
    if (busy || !input.trim() || sources.length > 12) return
    if (!preview && (sources.length || mode !== 'workspace' || connection.mode === 'cloud')) {
      setPreview(true)
      setKind('')
      return
    }
    setBusy(true)
    runtime.thread.append(input.trim())
    setInput('')
    setPreview(false)
    setKind('')
  }

  return <AssistantRuntimeProvider runtime={runtime}>
    <aside className="ai-drawer knowledge-ai" aria-label={t('AI Assistant Sidebar', 'AI 助手侧边栏')}>
      <div className="ai-head">
        <strong><Sparkles size={18}/>{t('AI Assistant','AI 助手')}</strong>
        <div className="flex">
          <Action title={t('AI Settings','AI 设置')} onClick={onOpenSettings}><Settings2 /></Action>
          <Action title={t('Clear conversation','清空对话')} disabled={busy} onClick={() => {
            runtime.thread.reset()
            setInput(''); setPreview(false); setSources([]); setKind('')
          }}><Trash2 /></Action>
          <Action title={t('Close panel','收起侧栏')} onClick={close}><X /></Action>
        </div>
      </div>
      <ThreadPrimitive.Root className="knowledge-thread" onClick={e => { if ((e.target as Element).closest('a[href^="#journal/"]')) close() }}>
        <ThreadPrimitive.Viewport className="ai-msgs" aria-live="polite">
          <ThreadPrimitive.Empty>
            <div className="knowledge-intro">
              <h3>{t('Work with your knowledge','从你的记录出发')}</h3>
              <p>{t('Pick a question and attach evidence, or ask about your workspace.', '选择问题后可附上资料，也可以直接查询工作台。')}</p>
              <div>{workflows.map(([Icon,label,prompt]) =>
                <Action key={label} onClick={() => {
                  setInput(prompt)
                  setPreview(false)
                  if (!sources.length) setKind(Icon === Goal ? 'projects' : Icon === FlaskConical ? 'papers' : 'journal_entries')
                }}><Icon />{label}</Action>)}</div>
            </div>
          </ThreadPrimitive.Empty>
          <Transcript />
        </ThreadPrimitive.Viewport>
        <section className="knowledge-files">
          <div className="knowledge-row"><Paperclip size={14}/>{kinds.map(([id,label]) =>
            <Action key={id} disabled={busy} aria-pressed={kind===id} onClick={() => {setPreview(false);setKind(kind === id ? '' : id)}}>{label}</Action>)}</div>
          {(kind || sources.length>0) && <div className="knowledge-list">
            {sources.map((source,i) => <div key={i}>
              <Action disabled={busy} title={t('Remove','移除')} onClick={() => {setPreview(false);setSources(sources.filter((_,j) => i!==j))}}><X /></Action>
              [{i+1}] {preview ? source : source.slice(0,48)}
            </div>)}
            {kind && <>{status}{records.map(r => {
              const source = r.date + ' · ' + r.title + ' (#' + r.id + ')\n' + r.excerpt
              return <Action key={r.id} disabled={busy || sources.includes(source) || sources.length>=12}
                onClick={() => {setSources([...sources,source]);setKind('')}}>
                {r.date} · {r.title}<small>{r.excerpt.slice(0,60)}</small>
              </Action>
            })}</>}
          </div>}
          <p>{preview ? t('Review before sending to ','确认发送至 ') : ''}{destination} {sources.length ? ' · ' + sources.length + '/12' : ''}</p>
        </section>
        <div className="ai-input">
          <FieldArea rows={2} value={input} placeholder={t('Ask anything…','输入问题…')} onChange={e => {setPreview(false);setInput(e.target.value)}}
            onKeyDown={e => {
              if (e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {e.preventDefault(); if (!preview) send()}
            }}/>
          <Action className="primary" disabled={busy || !input.trim() || sources.length>12} onClick={send} aria-label={t('Send message','发送消息')}>
            {preview ? t('Confirm','确认发送') : <Send/>}
          </Action>
        </div>
      </ThreadPrimitive.Root>
    </aside>
  </AssistantRuntimeProvider>
}
