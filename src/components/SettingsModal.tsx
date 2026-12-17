import { useEffect, useRef, useState } from 'react'
import {
  User,
  Palette,
  Sparkles,
  Shield,
  Link2,
  Database,
  Keyboard,
  X,
  CheckCircle2,
  AlertCircle,
  Download,
  Upload,
  Lock,
  Cloud,
  Laptop,
  LogOut,
  Trash2,
} from 'lucide-react'
import {
  api,
  cloudChangePassword,
  cloudDeleteAccount,
  cloudLogout,
  failure,
  getConnection,
  isNativeMobile,
  saveConnection,
  type Data,
} from '../api'
import { useI18n } from '../i18n'

const PROVIDERS = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'gemini', label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-3.5-sonnet' },
  { id: 'ollama', label: 'Ollama (Local)', baseUrl: 'http://127.0.0.1:11434/v1', model: 'llama3.2' },
]

const ACCENTS = [
  { name: 'Architectural Cobalt', zh: '建筑钴蓝', hex: '#2563EB' },
  { name: 'Royal Indigo', zh: '皇家靛蓝', hex: '#4F46E5' },
  { name: 'Ocean Azure', zh: '海洋蔚蓝', hex: '#0284C7' },
  { name: 'Editorial Slate', zh: '墨石深灰', hex: '#1E293B' },
]

type TabKey = 'general' | 'appearance' | 'ai' | 'security' | 'data' | 'about'

export default function SettingsModal({
  initialTab = 'general',
  close,
  refresh,
  onLockNow,
}: {
  initialTab?: TabKey
  close: () => void
  refresh: () => void
  onLockNow?: () => void
}) {
  const { lang, setLang, t } = useI18n()
  const [tab, setTab] = useState<TabKey>(initialTab)
  const [cfg, setCfg] = useState<Data>()
  const [stats, setStats] = useState<{ counts: Record<string, number>; dbPath: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [passcodeDraft, setPasscodeDraft] = useState('')
  const [authStatus, setAuthStatus] = useState<{ hasPasscode: boolean; requireSignIn: boolean; email: string } | null>(null)
  const [conn, setConn] = useState(() => getConnection())
  const [curCloudPwd, setCurCloudPwd] = useState('')
  const [newCloudPwd, setNewCloudPwd] = useState('')
  const [delCloudPwd, setDelCloudPwd] = useState('')
  const [aiPrefs, setAiPrefs] = useState<{ mode: 'auto' | 'api' | 'cli'; includeContext: boolean }>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('atrium-ai-prefs') || '{}')
      return {
        mode: ['auto', 'api', 'cli'].includes(raw.mode) ? raw.mode : 'auto',
        includeContext: raw.includeContext !== false,
      }
    } catch {
      return { mode: 'auto', includeContext: true }
    }
  })
  const updateAiPrefs = (patch: Partial<{ mode: 'auto' | 'api' | 'cli'; includeContext: boolean }>) => {
    setAiPrefs((prev) => {
      const next = { ...prev, ...patch }
      localStorage.setItem('atrium-ai-prefs', JSON.stringify(next))
      return next
    })
  }
  const dialogRef = useRef<HTMLDialogElement>(null)
  const importRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
    Promise.all([api<Data>('settings'), api<any>('stats'), api<any>('auth/status')])
      .then(([s, st, au]) => {
        setCfg(s)
        setStats(st)
        setAuthStatus(au)
      })
      .catch(failure)
  }, [])

  async function savePatch(patch: Data, msg?: string) {
    setBusy(true)
    setSavedNotice('')
    try {
      const updated = await api<Data>('settings', 'PUT', patch)
      setCfg(updated)
      window.dispatchEvent(new Event('settingsChanged'))
      refresh()
      setSavedNotice(msg || t('Settings saved', '设置已保存'))
      setTimeout(() => setSavedNotice(''), 2500)
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  async function runConnectionTest() {
    if (!cfg) return
    setBusy(true)
    setTestResult(null)
    try {
      const res = await api<{ ok: boolean; message: string }>('ai/test-connection', 'POST', {
        baseUrl: cfg.baseUrl,
        apiKey: cfg.apiKey,
        model: cfg.model,
      })
      setTestResult(res)
    } catch (e) {
      setTestResult({ ok: false, message: e instanceof Error ? e.message : t('Connection test failed.', '连接测试失败。') })
    } finally {
      setBusy(false)
    }
  }

  async function saveSecurity(opts: { passcode?: string; requireSignIn?: boolean; email?: string }) {
    setBusy(true)
    try {
      const res = await api<any>('auth/setup', 'POST', opts)
      setAuthStatus({ hasPasscode: res.hasPasscode, requireSignIn: res.requireSignIn, email: res.email })
      setPasscodeDraft('')
      refresh()
      setSavedNotice(t('Security settings updated', '安全设置已更新'))
      setTimeout(() => setSavedNotice(''), 2500)
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  async function handleImportBackup(file: File) {
    setBusy(true)
    try {
      const json = JSON.parse(await file.text())
      const res = await api<{ ok: boolean; imported: Record<string, number> }>('backup/import', 'POST', json)
      const summary = Object.entries(res.imported)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ')
      alert(t(`Backup imported successfully (${summary || 'no new rows'}).`, `备份导入成功（${summary || '无新增记录'}）。`))
      refresh()
      setStats(await api('stats'))
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  const navItems: Array<{ key: TabKey; label: string; icon: any }> = [
    { key: 'general', label: t('General & Profile', '常规与语言'), icon: User },
    { key: 'appearance', label: t('Appearance & Glass', '外观与毛玻璃'), icon: Palette },
    { key: 'ai', label: t('AI Assistant & API', 'AI 助手与接口'), icon: Sparkles },
    { key: 'security', label: t('Account & Security', '账号与安全'), icon: Shield },

    { key: 'data', label: t('Data & Backup', '数据与备份'), icon: Database },
    { key: 'about', label: t('Shortcuts & About', '快捷键与关于'), icon: Keyboard },
  ]

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) close()
      }}
    >
      <div className="settings-shell">
        <div className="settings-nav">
          <div className="px-3 pb-3 mb-2 border-b border-[var(--line)]">
            <div className="font-serif-formal font-bold text-lg text-[var(--ink)]">{t('Settings', '系统设置')}</div>
            <small>Atrium Workspace v4.3</small>
          </div>
          {navItems.map(({ key, label, icon: Icon }) => (
            <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
              <Icon className="!w-4 !h-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="settings-pane">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
            <div>
              <h2 className="font-serif-formal text-xl font-bold">{navItems.find((x) => x.key === tab)?.label}</h2>
              {savedNotice && <small className="text-[#2563EB] font-medium">{savedNotice}</small>}
            </div>
            <button aria-label={t('Close settings', '关闭设置')} onClick={close}>
              <X />
            </button>
          </div>

          {!cfg ? (
            <small>{t('Loading preferences…', '加载设置中…')}</small>
          ) : (
            <>
              {tab === 'general' && (
                <div className="space-y-4 text-sm">
                  <div>
                    <small className="font-semibold text-[var(--ink)] block mb-2">{t('Interface Language', '界面语言')}</small>
                    <div className="seg-tabs">
                      <button
                        aria-pressed={lang === 'en'}
                        onClick={() => {
                          setLang('en')
                          setSavedNotice('Switched to English')
                        }}
                      >
                        English
                      </button>
                      <button
                        aria-pressed={lang === 'zh'}
                        onClick={() => {
                          setLang('zh')
                          setSavedNotice('已切换为简体中文')
                        }}
                      >
                        简体中文
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <label className="text-xs text-[var(--muted)]">
                      {t('Display Name', '显示名称')}
                      <input
                        value={cfg.userName || ''}
                        onChange={(e) => setCfg({ ...cfg, userName: e.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-[var(--line)] rounded-lg text-[var(--ink)]"
                      />
                    </label>
                    <label className="text-xs text-[var(--muted)]">
                      {t('Graduation Date', '毕业倒计时日期')}
                      <input
                        type="date"
                        value={cfg.graduationDate || ''}
                        onChange={(e) => setCfg({ ...cfg, graduationDate: e.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-[var(--line)] rounded-lg text-[var(--ink)]"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <label className="text-xs text-[var(--muted)]">
                      {t('Default Weather City', '默认天气城市')}
                      <select
                        value={cfg.weatherCity || 'Guangzhou'}
                        onChange={(e) => setCfg({ ...cfg, weatherCity: e.target.value })}
                        className="mt-1 w-full h-10 px-3 border border-[var(--line)] rounded-lg text-[var(--ink)] bg-white"
                      >
                        {['Guangzhou', 'Chongqing', 'Shanghai', 'Beijing', 'Shenzhen', 'Hangzhou', 'Chengdu', 'Wuhan', 'Nanjing'].map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-[var(--muted)] flex flex-col justify-end">
                      <span className="inline-flex items-center gap-2 py-2.5 text-sm text-[var(--ink)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfg.clock24h !== false}
                          onChange={(e) => setCfg({ ...cfg, clock24h: e.target.checked })}
                        />
                        {t('Use 24-hour clock format', '使用 24 小时制时钟')}
                      </span>
                    </label>
                  </div>
                  <button
                    className="primary text-sm"
                    disabled={busy}
                    onClick={() =>
                      savePatch({
                        userName: cfg.userName,
                        graduationDate: cfg.graduationDate,
                        weatherCity: cfg.weatherCity,
                        clock24h: cfg.clock24h,
                        language: lang,
                      })
                    }
                  >
                    {t('Save General Preferences', '保存常规偏好')}
                  </button>
                  <div className="pt-3 border-t border-[var(--line)]">
                    <small className="font-semibold text-[var(--ink)] block mb-2">
                      {t('Workspace Modules (hide unused sidebar entries without deleting data)', '模块管理（隐藏不需要的侧边栏入口，保留全部数据）')}
                    </small>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          ['projects', t('Projects', '项目管理')],
                          ['journal', t('Journal', '每日小记')],
                          ['vault', t('Personal Vault', '个人档案')],
                          ['papers', t('Papers', '论文研读')],
                          ['finance', t('Finance', '个人财务')],
                          ['friends', t('Friends Map', '好友地图')],
                          ['career', t('Career', '求职规划')],
                        ] as const
                      ).map(([modKey, label]) => {
                        const allMods = ['projects', 'journal', 'vault', 'papers', 'finance', 'friends', 'career']
                        const currentList: string[] = Array.isArray(cfg.enabledModules) && cfg.enabledModules.length ? cfg.enabledModules : allMods
                        const on = currentList.includes(modKey)
                        return (
                          <button
                            key={modKey}
                            type="button"
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${on ? 'bg-[var(--tint)] border-[var(--tint-border)] text-[var(--pine)]' : 'bg-white border-[var(--line)] text-[var(--muted)]'}`}
                            onClick={() => {
                              const next = on ? currentList.filter((x) => x !== modKey) : [...currentList, modKey]
                              if (!next.length) return
                              setCfg({ ...cfg, enabledModules: next })
                              void savePatch({ enabledModules: next }, t('Workspace modules updated', '模块显示配置已更新'))
                            }}
                          >
                            {on ? '✓ ' : '+ '}
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'appearance' && (
                <div className="space-y-5 text-sm">
                  <div>
                    <small className="font-semibold text-[var(--ink)] block mb-2">{t('Accent Color', '主题强调色')}</small>
                    <div className="grid grid-cols-2 gap-2.5">
                      {ACCENTS.map((a) => (
                        <button
                          key={a.hex}
                          className={`flex items-center gap-3 p-3 rounded-xl border text-left ${cfg.accentColor === a.hex ? 'border-[#2563EB] bg-[#EFF6FF]' : 'border-[var(--line)] bg-white'}`}
                          onClick={() => savePatch({ accentColor: a.hex }, t(`Switched accent to ${a.name}`, `已切换主题色为${a.zh}`))}
                        >
                          <span className="w-5 h-5 rounded-full flex-none" style={{ background: a.hex }} />
                          <div>
                            <div className="font-semibold text-xs text-[var(--ink)]">{t(a.name, a.zh)}</div>
                            <small className="font-mono text-[11px]">{a.hex}</small>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <small className="font-semibold text-[var(--ink)] block mb-2">{t('Frosted Glass (Glassmorphism) Intensity', '毛玻璃质感强度')}</small>
                    <div className="seg-tabs">
                      {(
                        [
                          ['rich', t('Rich Frosted Glass', '通透毛玻璃')],
                          ['subtle', t('Subtle Translucent', '轻透磨砂')],
                          ['solid', t('Crisp Solid Paper', '纯白纸感')],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button key={k} aria-pressed={(cfg.glassMode || 'rich') === k} onClick={() => savePatch({ glassMode: k })}>
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <small className="font-semibold text-[var(--ink)] block mb-2">{t('Typography Scale', '字号缩放比例')}</small>
                    <div className="seg-tabs">
                      {(
                        [
                          ['compact', t('Compact', '紧凑')],
                          ['standard', t('Standard', '标准')],
                          ['comfortable', t('Comfortable', '舒展')],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button key={k} aria-pressed={(cfg.fontScale || 'standard') === k} onClick={() => savePatch({ fontScale: k })}>
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'ai' && (
                <div className="space-y-4 text-sm">
                  <div>
                    <small className="font-semibold text-[var(--ink)] block mb-2">{t('Provider Presets (OpenAI-Compatible)', '模型服务商预设（兼容 OpenAI 接口）')}</small>
                    <div className="flex flex-wrap gap-2">
                      {PROVIDERS.map((p) => (
                        <button
                          key={p.id}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium border ${cfg.provider === p.id ? 'bg-[#EFF4FF] text-[#3370FF] border-[#C2D4FF]' : 'border-[var(--line)] bg-white text-[var(--ink)]'}`}
                          onClick={() => setCfg({ ...cfg, provider: p.id, baseUrl: p.baseUrl, model: p.model })}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-xs text-[var(--muted)]">
                      {t('API Base URL', '接口地址 (Base URL)')}
                      <input
                        value={cfg.baseUrl || ''}
                        onChange={(e) => setCfg({ ...cfg, baseUrl: e.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-[var(--line)] rounded-lg text-[var(--ink)]"
                      />
                    </label>
                    <label className="text-xs text-[var(--muted)]">
                      {t('Model Name', '模型名称')}
                      <input
                        value={cfg.model || ''}
                        onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-[var(--line)] rounded-lg text-[var(--ink)]"
                      />
                    </label>
                  </div>

                  <label className="block text-xs text-[var(--muted)]">
                    {t('API Key (stored strictly locally in SQLite)', 'API Key（仅存储于本地 SQLite）')}
                    <input
                      type="password"
                      value={cfg.apiKey || ''}
                      placeholder={t('sk-… (leave empty for local Ollama or local knowledge engine)', 'sk-…（留空则使用本地 Ollama 或内置知识引擎）')}
                      onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
                      className="mt-1 w-full px-3 py-2 border border-[var(--line)] rounded-lg text-[var(--ink)]"
                    />
                  </label>

                  <label className="block text-xs text-[var(--muted)]">
                    {t('Custom Assistant System Persona (Optional)', '自定义助手系统提示词（可选）')}
                    <textarea
                      rows={2}
                      value={cfg.systemPrompt || ''}
                      onChange={(e) => setCfg({ ...cfg, systemPrompt: e.target.value })}
                      placeholder={t('e.g. Answer concisely as a senior 3D vision researcher and engineering mentor.', '例如：请以三维视觉科研与工程导师的身份简洁回答。')}
                      className="mt-1 w-full p-2.5 border border-[var(--line)] rounded-lg text-[var(--ink)] text-xs"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-3 pt-1">
                    <div>
                      <small className="font-semibold text-[var(--ink)] block mb-1.5">{t('Assistant Routing Mode', 'AI 助手路由模式')}</small>
                      <div className="seg-tabs">
                        {(
                          [
                            ['auto', t('Auto Route', '智能路由')],
                            ['api', t('Custom API', '自定义 API')],
                            ['cli', t('Local CLI', '本地 CLI')],
                          ] as const
                        ).map(([k, lbl]) => (
                          <button key={k} aria-pressed={aiPrefs.mode === k} onClick={() => updateAiPrefs({ mode: k })}>
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiPrefs.includeContext}
                        onChange={(e) => updateAiPrefs({ includeContext: e.target.checked })}
                      />
                      <span>{t('Inject live workspace context into AI Assistant', '向 AI 助手注入当前工作台实时上下文')}</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.redactSensitive !== false}
                        onChange={(e) => setCfg({ ...cfg, redactSensitive: e.target.checked })}
                      />
                      <span>
                        {t(
                          'Enable Local PII Redaction Shield (masks ID cards, phones, emails & bank cards before cloud calls)',
                          '开启本地隐私脱敏护盾（调用云端接口前自动屏蔽身份证、手机号、邮箱与银行卡）',
                        )}
                      </span>
                    </label>
                  </div>

                  {testResult && (
                    <div
                      className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${testResult.ok ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]' : 'bg-red-50 border-red-200 text-red-700'}`}
                    >
                      {testResult.ok ? <CheckCircle2 className="!w-4 !h-4" /> : <AlertCircle className="!w-4 !h-4" />}
                      <span>{testResult.message}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      className="primary text-sm"
                      disabled={busy}
                      onClick={() =>
                        savePatch(
                          {
                            provider: cfg.provider,
                            baseUrl: cfg.baseUrl,
                            model: cfg.model,
                            apiKey: cfg.apiKey,
                            systemPrompt: cfg.systemPrompt,
                            redactSensitive: cfg.redactSensitive,
                          },
                          t('AI provider configuration saved', 'AI 接口配置已保存'),
                        )
                      }
                    >
                      {t('Save AI Provider', '保存模型配置')}
                    </button>
                    <button className="outlineBtn text-sm" disabled={busy} onClick={runConnectionTest}>
                      {t('Test Connection', '测试连通性')}
                    </button>
                  </div>
                </div>
              )}

              {tab === 'security' && (
                <div className="space-y-4 text-sm">
                  <div className="p-4 rounded-xl bg-[var(--canvas)] border border-[var(--line)] space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {conn.mode === 'cloud' ? (
                          <Cloud className="!w-5 h-5 text-[#2563EB] flex-none" />
                        ) : (
                          <Laptop className="!w-5 h-5 text-[var(--muted)] flex-none" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--ink)]">
                            {conn.mode === 'cloud'
                              ? t('Cloud Sync Account (Desktop & Mobile)', '云端账号模式（电脑与手机互通）')
                              : t('Local Offline Workspace', '本地单机模式')}
                          </div>
                          <small className="block truncate">
                            {conn.mode === 'cloud'
                              ? `${conn.user?.email || ''}${conn.serverUrl ? ' · ' + conn.serverUrl : ''}`
                              : authStatus?.email || 'user@atrium.local'}
                          </small>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!isNativeMobile() && conn.mode === 'local' && onLockNow && (
                          <button
                            className="primary text-xs inline-flex items-center gap-1.5"
                            onClick={() => {
                              saveConnection({ mode: 'cloud' })
                              close()
                              onLockNow()
                            }}
                          >
                            <Cloud className="!w-3.5 !h-3.5" />
                            {t('Sign In to Cloud', '登录云端账号')}
                          </button>
                        )}
                        {!isNativeMobile() && conn.mode === 'cloud' && (
                          <button
                            className="outlineBtn text-xs inline-flex items-center gap-1.5"
                            onClick={() => {
                              saveConnection({ mode: 'local' })
                              setConn(getConnection())
                              close()
                              refresh()
                            }}
                          >
                            <Laptop className="!w-3.5 !h-3.5" />
                            {t('Switch to Local', '切回本地单机')}
                          </button>
                        )}
                        {conn.mode === 'cloud' && (
                          <button
                            className="outlineBtn text-xs inline-flex items-center gap-1.5 text-[#DC2626]"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true)
                              try {
                                await cloudLogout()
                                setConn(getConnection())
                                close()
                                onLockNow?.()
                              } finally {
                                setBusy(false)
                              }
                            }}
                          >
                            <LogOut className="!w-3.5 !h-3.5" />
                            {t('Sign Out', '退出登录')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {conn.mode === 'cloud' ? (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl border border-[var(--line)] space-y-3">
                        <div className="font-semibold text-xs text-[var(--ink)]">
                          {t('Change Cloud Account Password', '修改云端账号密码')}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="password"
                            value={curCloudPwd}
                            onChange={(e) => setCurCloudPwd(e.target.value)}
                            placeholder={t('Current password', '当前密码')}
                            className="px-3 py-2 text-xs border border-[var(--line)] rounded-lg text-[var(--ink)]"
                          />
                          <input
                            type="password"
                            value={newCloudPwd}
                            onChange={(e) => setNewCloudPwd(e.target.value)}
                            placeholder={t('New password (min 6 chars)', '新密码（至少 6 位）')}
                            className="px-3 py-2 text-xs border border-[var(--line)] rounded-lg text-[var(--ink)]"
                          />
                        </div>
                        <button
                          className="primary text-xs"
                          disabled={busy || !curCloudPwd || newCloudPwd.length < 6}
                          onClick={async () => {
                            setBusy(true)
                            try {
                              await cloudChangePassword(curCloudPwd, newCloudPwd)
                              setCurCloudPwd('')
                              setNewCloudPwd('')
                              setSavedNotice(t('Cloud password updated', '云端密码已修改'))
                              setTimeout(() => setSavedNotice(''), 2500)
                            } catch (e) {
                              failure(e)
                            } finally {
                              setBusy(false)
                            }
                          }}
                        >
                          {t('Update Password', '更新密码')}
                        </button>
                      </div>

                      <div className="p-4 rounded-xl border border-red-200 bg-red-50/40 space-y-2.5">
                        <div className="font-semibold text-xs text-[#DC2626] flex items-center gap-1.5">
                          <Trash2 className="!w-3.5 !h-3.5" />
                          {t('Delete Cloud Account Permanently', '注销云端账号并永久删除数据')}
                        </div>
                        <small className="block text-xs text-[var(--muted)]">
                          {t(
                            'This permanently deletes your cloud account, database, and uploaded files. Export a backup first if needed.',
                            '此操作将永久删除你的云端账号、所有业务数据及上传附件，无法恢复。建议先在「数据」页导出备份。',
                          )}
                        </small>
                        <div className="flex gap-2">
                          <input
                            type="password"
                            value={delCloudPwd}
                            onChange={(e) => setDelCloudPwd(e.target.value)}
                            placeholder={t('Confirm password to delete…', '输入密码确认注销…')}
                            className="flex-1 px-3 py-1.5 text-xs border border-red-200 rounded-lg bg-white text-[var(--ink)]"
                          />
                          <button
                            className="outlineBtn text-xs text-[#DC2626] border-red-300"
                            disabled={busy || !delCloudPwd}
                            onClick={async () => {
                              if (!confirm(t('Permanently delete your cloud account and all data?', '确定永久注销云端账号并清除所有云端数据吗？'))) return
                              setBusy(true)
                              try {
                                await cloudDeleteAccount(delCloudPwd)
                                setDelCloudPwd('')
                                close()
                                onLockNow?.()
                              } catch (e) {
                                failure(e)
                              } finally {
                                setBusy(false)
                              }
                            }}
                          >
                            {t('Delete Account', '确认注销')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="p-4 rounded-xl bg-[var(--canvas)] border border-[var(--line)] flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-[var(--ink)]">{t('Local Workspace Passcode Lock', '本地工作台锁屏密码')}</div>
                          <small>{authStatus?.email || 'user@atrium.local'}</small>
                        </div>
                        {onLockNow && (
                          <button
                            className="outlineBtn text-xs inline-flex items-center gap-1.5 text-[#2563EB] font-semibold"
                            onClick={() => {
                              close()
                              onLockNow()
                            }}
                          >
                            <Lock className="!w-3.5 !h-3.5" /> {t('Lock Workspace Now', '立即锁定工作台')}
                          </button>
                        )}
                      </div>

                      <label className="block text-xs text-[var(--muted)]">
                        {t('Account Email', '本地账号邮箱')}
                        <input
                          type="email"
                          value={authStatus?.email || ''}
                          onChange={(e) => setAuthStatus((prev) => (prev ? { ...prev, email: e.target.value } : prev))}
                          className="mt-1 w-full px-3 py-2 border border-[var(--line)] rounded-lg text-[var(--ink)]"
                        />
                      </label>

                      <label className="block text-xs text-[var(--muted)]">
                        {authStatus?.hasPasscode
                          ? t('Change Workspace Passcode (min 4 characters)', '修改访问密码（至少 4 位）')
                          : t('Set Workspace Passcode (optional, min 4 characters)', '设置访问密码（可选，至少 4 位）')}
                        <input
                          type="password"
                          value={passcodeDraft}
                          onChange={(e) => setPasscodeDraft(e.target.value)}
                          placeholder={t('Enter new passcode…', '输入新密码…')}
                          className="mt-1 w-full px-3 py-2 border border-[var(--line)] rounded-lg text-[var(--ink)]"
                        />
                      </label>

                      <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(authStatus?.requireSignIn)}
                          onChange={(e) => saveSecurity({ requireSignIn: e.target.checked })}
                        />
                        <span>{t('Require Sign-In screen every time Atrium launches', '每次启动 Atrium 时要求登录解锁')}</span>
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          className="primary text-sm"
                          disabled={busy}
                          onClick={() =>
                            saveSecurity({
                              email: authStatus?.email,
                              ...(passcodeDraft.length >= 4 ? { passcode: passcodeDraft } : {}),
                            })
                          }
                        >
                          {t('Save Security Settings', '保存安全设置')}
                        </button>
                        {authStatus?.hasPasscode && (
                          <button
                            className="outlineBtn text-sm text-[#DC2626]"
                            disabled={busy}
                            onClick={() => confirm(t('Remove workspace passcode?', '确认移除访问密码？')) && saveSecurity({ passcode: '' })}
                          >
                            {t('Remove Passcode', '移除密码')}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}



              {tab === 'data' && (
                <div className="space-y-4 text-sm">
                  {stats && (
                    <div className="p-4 rounded-xl bg-[var(--canvas)] border border-[var(--line)] space-y-2">
                      <div className="font-semibold text-xs text-[var(--ink)]">{t('Local SQLite Storage', '本地 SQLite 数据库')}</div>
                      <small className="font-mono block break-all">{stats.dbPath}</small>
                      <div className="grid grid-cols-4 gap-2 pt-2 text-xs tabular-nums">
                        {['projects', 'journal_entries', 'credentials', 'papers', 'friends', 'accounts', 'transactions', 'todos'].map((k) => (
                          <div key={k} className="p-2 rounded-lg bg-white border border-[var(--line)]">
                            <small className="block capitalize">{k.replace('_', ' ')}</small>
                            <strong>{stats.counts[k] ?? 0}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-3 flex-wrap">
                    <a
                      href="/api/backup/export"
                      download="atrium-backup.json"
                      className="primary inline-flex items-center gap-1.5 text-sm"
                    >
                      <Download className="!w-4 !h-4" /> {t('Export Full JSON Backup', '导出完整 JSON 备份')}
                    </a>
                    <button
                      className="outlineBtn inline-flex items-center gap-1.5 text-sm"
                      disabled={busy}
                      onClick={() => importRef.current?.click()}
                    >
                      <Upload className="!w-4 !h-4" /> {t('Import JSON Backup', '导入 JSON 备份')}
                    </button>
                    <input
                      ref={importRef}
                      type="file"
                      accept=".json"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        if (f) void handleImportBackup(f)
                      }}
                    />
                  </div>
                  <div className="pt-3 border-t border-[var(--line)] space-y-2">
                    <small className="font-semibold text-[var(--ink)] block">
                      {t('Workspace Initialization (Reset Mode)', '工作台初始化与模式切换')}
                    </small>
                    <small className="block text-[var(--muted)]">
                      {t(
                        'Exports automatically exclude API keys and passcodes. You can reset to a blank workspace or load fictional demo data anytime.',
                        '导出备份会自动排除 API 密钥与访问密码。你可以随时切换为空白工作台或重新载入虚构演示数据。',
                      )}
                    </small>
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <button
                        className="outlineBtn text-xs"
                        disabled={busy}
                        onClick={async () => {
                          if (!confirm(t('Reset to an empty blank workspace? Please export a backup first.', '确定重置为空白工作台？建议先导出备份。'))) return
                          setBusy(true)
                          try {
                            await api('workspace/reset', 'POST', { mode: 'empty' })
                            refresh()
                            setSavedNotice(t('Blank workspace initialized', '已初始化空白工作台'))
                          } catch (e) {
                            failure(e)
                          } finally {
                            setBusy(false)
                          }
                        }}
                      >
                        {t('Initialize Blank Workspace', '初始化空白工作台')}
                      </button>
                      <button
                        className="outlineBtn text-xs"
                        disabled={busy}
                        onClick={async () => {
                          if (!confirm(t('Load fictional demo dataset? Current data will be replaced.', '确定加载虚构演示数据？当前工作台数据将被替换。'))) return
                          setBusy(true)
                          try {
                            await api('workspace/reset', 'POST', { mode: 'demo' })
                            refresh()
                            setSavedNotice(t('Demo workspace loaded', '已加载演示数据'))
                          } catch (e) {
                            failure(e)
                          } finally {
                            setBusy(false)
                          }
                        }}
                      >
                        {t('Load Demo Workspace', '加载演示工作台')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'about' && (
                <div className="space-y-4 text-sm">
                  <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-xl overflow-hidden">
                    {[
                      [t('Command Palette & Global Search', '全局搜索与快捷指令'), 'Ctrl + K'],
                      [t('Toggle AI Assistant Drawer', '展开 / 收起 AI 助手'), 'Ctrl + Shift + A'],
                      [t('Open Settings Center', '打开系统设置'), 'Ctrl + ,'],
                      [t('Maximize / Restore Window', '窗口最大化 / 还原'), t('Double-click Header', '双击顶部标题栏')],
                    ].map(([action, key]) => (
                      <div key={action} className="px-4 py-2.5 flex items-center justify-between bg-white">
                        <span>{action}</span>
                        <kbd className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--line)] text-xs font-mono">{key}</kbd>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs text-[var(--muted)] leading-relaxed space-y-2">
                    <div>
                      <strong>Atrium Desktop v4.3</strong> ·{' '}
                      {t(
                        'Bilingual (EN/ZH) local-first workspace synced with your Figma Design System. All personal files, credentials, and databases reside strictly on your own computer.',
                        '支持中英文无缝切换的本地优先数字工作台，已与 Figma 设计系统实时同步。所有个人文件、证件与数据库均仅保存在你的电脑本地。',
                      )}
                    </div>
                    <a
                      href="https://www.figma.com/design/mR6vYDcqcIBMsNTdPkqRT2"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-[var(--accent)] font-semibold hover:underline"
                    >
                      {t('Open Atrium Design System in Figma ↗', '在 Figma 中打开 Atrium 设计系统 ↗')}
                    </a>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}
