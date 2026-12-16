import { useEffect, useRef, useState } from 'react'
import { Send, Trash2, X, Sparkles, Settings2 } from 'lucide-react'
import { api } from '../api'
import { useI18n } from '../i18n'

interface Message {
  id: number
  role: 'user' | 'bot'
  text: string
  engine?: string
}

function readAiPrefs(): { mode: 'auto' | 'api' | 'cli'; includeContext: boolean } {
  try {
    const raw = JSON.parse(localStorage.getItem('atrium-ai-prefs') || '{}')
    return {
      mode: ['auto', 'api', 'cli'].includes(raw.mode) ? raw.mode : 'auto',
      includeContext: raw.includeContext !== false,
    }
  } catch {
    return { mode: 'auto', includeContext: true }
  }
}

export default function AIAssistantSidebar({
  open,
  close,
  aiConfig,
  onOpenSettings,
}: {
  open: boolean
  close: () => void
  aiConfig?: { provider: string; model: string; configured: boolean; redactSensitive: boolean }
  onOpenSettings: () => void
}) {
  const { lang, t } = useI18n()
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      role: 'bot',
      text:
        lang === 'zh'
          ? '你好，有什么我可以帮你的？需要切换模型、路由或上下文设置请点击右上角设置图标。'
          : 'Hi! How can I help? Use the top-right Settings icon to configure models, routing, or context.',
    },
  ])
  const listRef = useRef<HTMLDivElement>(null)

  const quickPrompts =
    lang === 'zh'
      ? ['总结我当前的待办与甘特图安排', '我现在正在跟进哪些项目？', '查看我的净资产与本月预算', '我目前正在精读哪篇论文？']
      : [
          'Summarize my active tasks & Gantt schedule',
          'Which projects am I currently tracking?',
          'Check my net worth and monthly budget',
          'What paper am I currently reading?',
        ]

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  if (!open) return null

  async function send(textArg?: string) {
    const q = (textArg ?? input).trim()
    if (!q || busy) return
    setInput('')
    const uid = Date.now()
    setMessages((prev) => [...prev, { id: uid, role: 'user', text: q }])
    setBusy(true)
    try {
      const { mode, includeContext } = readAiPrefs()
      const res = await api<{ answer: string; engine: string }>('assistant/chat', 'POST', {
        message: q,
        mode,
        includeContext,
      })
      setMessages((prev) => [...prev, { id: uid + 1, role: 'bot', text: res.answer, engine: res.engine }])
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { id: uid + 1, role: 'bot', engine: t('Error', '错误'), text: e instanceof Error ? e.message : t('Request failed.', '请求失败。') },
      ])
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside className="ai-drawer" aria-label={t('AI Assistant Sidebar', 'AI 助手侧边栏')}>
      <div className="ai-head">
        <div
          className="flex items-center gap-2 font-serif-formal font-bold text-[16px]"
          title={
            aiConfig?.configured
              ? `${aiConfig.provider.toUpperCase()} · ${aiConfig.model}`
              : t('Local Knowledge Mode (Configure API in Settings)', '本地知识引擎模式（可在设置中接入 API）')
          }
        >
          <Sparkles className="text-[#2563EB]" />
          <span>{t('AI Assistant', 'AI 助手')}</span>
          <span className={`w-1.5 h-1.5 rounded-full ${aiConfig?.configured ? 'bg-[#2563EB]' : 'bg-amber-400'}`} />
        </div>
        <div className="flex items-center gap-1">
          <button title={t('AI Settings (Model, Routing & Context)', 'AI 设置（模型、路由与上下文）')} onClick={onOpenSettings}>
            <Settings2 className="!w-4 !h-4" />
          </button>
          <button
            title={t('Clear conversation', '清空对话')}
            onClick={() =>
              setMessages([
                {
                  id: Date.now(),
                  role: 'bot',
                  text: t('Conversation cleared. How can I help?', '对话已清空，有什么可以帮你？'),
                },
              ])
            }
          >
            <Trash2 className="!w-4 !h-4" />
          </button>
          <button title={t('Close panel', '收起侧栏')} onClick={close}>
            <X className="!w-4 !h-4" />
          </button>
        </div>
      </div>

      <div className="ai-msgs" ref={listRef}>
        {messages.map((m) => (
          <div key={m.id} className={'ai-msg ' + m.role}>
            {m.engine && <span className="engine-tag">{m.engine}</span>}
            {m.text}
          </div>
        ))}
        {busy && (
          <div className="ai-msg bot">
            <span className="engine-tag">{t('Thinking…', '思考中…')}</span>
            {t('Analyzing workspace context and composing response…', '正在分析工作台上下文并生成回复…')}
          </div>
        )}
      </div>

      <div className="ai-prompts">
        {quickPrompts.map((p) => (
          <button key={p} disabled={busy} onClick={() => send(p)}>
            {p}
          </button>
        ))}
      </div>

      <div className="ai-input">
        <textarea
          rows={2}
          value={input}
          placeholder={t('Ask anything… (Enter to send)', '输入任何问题…（回车发送）')}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send()
            }
          }}
        />
        <button className="primary !p-2.5 !rounded-xl" disabled={busy || !input.trim()} onClick={() => send()} aria-label={t('Send message', '发送消息')}>
          <Send />
        </button>
      </div>
    </aside>
  )
}
