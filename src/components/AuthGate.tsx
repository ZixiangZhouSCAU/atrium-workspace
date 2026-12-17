import { useState } from 'react'
import {
  Lock,
  ArrowRight,
  ShieldCheck,
  Cloud,
  Laptop,
  Server,
  CheckCircle2,
  AlertCircle,
  UserPlus,
  LogIn,
} from 'lucide-react'
import {
  api,
  cloudAuthRequest,
  DEFAULT_CLOUD_SERVER,
  getConnection,
  isNativeMobile,
  normalizeServerUrl,
  probeServer,
  saveConnection,
  type ConnectionMode,
} from '../api'
import { useI18n } from '../i18n'

export default function AuthGate({
  userName,
  email,
  hasPasscode,
  cloudHost = false,
  initialMode,
  onUnlock,
}: {
  userName: string
  email: string
  hasPasscode: boolean
  cloudHost?: boolean
  initialMode?: ConnectionMode
  onUnlock: () => void
}) {
  const { t } = useI18n()
  const nativeMobile = isNativeMobile()
  const allowLocal = !nativeMobile && !cloudHost
  const saved = getConnection()

  const [mode, setMode] = useState<ConnectionMode>(
    allowLocal ? (initialMode ?? saved.mode) : 'cloud',
  )
  const [cloudTab, setCloudTab] = useState<'login' | 'register'>('login')
  const [serverUrl, setServerUrl] = useState(saved.serverUrl || DEFAULT_CLOUD_SERVER)
  const [showServerConfig, setShowServerConfig] = useState(false)
  const [probeState, setProbeState] = useState<{ ok: boolean; text: string } | null>(null)
  const [probing, setProbing] = useState(false)

  // Cloud form fields
  const [cloudName, setCloudName] = useState('')
  const [cloudEmail, setCloudEmail] = useState(saved.user?.email || '')
  const [cloudPassword, setCloudPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Local unlock fields
  const [localEmail, setLocalEmail] = useState(email || '')
  const [passcode, setPasscode] = useState('')

  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleProbe() {
    setProbing(true)
    setProbeState(null)
    setErr('')
    try {
      const res = await probeServer(cloudHost && !serverUrl.trim() ? '' : serverUrl)
      if (res.ok) {
        if (res.mode !== 'cloud') {
          setProbeState({
            ok: false,
            text: t(
              'Connected, but server is running in Local mode (set ATRIUM_CLOUD_MODE=1 on server).',
              '已连通，但该服务为单机模式（请在云端设置 ATRIUM_CLOUD_MODE=1）。',
            ),
          })
        } else {
          setProbeState({
            ok: true,
            text: t(
              `Connected to Atrium Cloud v${res.version || ''}`,
              `已连接到 Atrium 云端服务 v${res.version || ''}`,
            ),
          })
        }
      } else {
        setProbeState({ ok: false, text: res.error || t('Connection failed', '连接失败') })
      }
    } finally {
      setProbing(false)
    }
  }

  async function submitCloud(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    const targetServer = cloudHost && !serverUrl.trim() ? '' : normalizeServerUrl(serverUrl)
    if (!cloudHost && !targetServer) {
      setErr(t('Please enter your cloud server URL (e.g. http://IP:3001).', '请先填写云端服务器地址（例如 http://你的IP:3001）。'))
      return
    }
    if (cloudTab === 'register' && cloudPassword !== confirmPassword) {
      setErr(t('Passwords do not match.', '两次输入的密码不一致。'))
      return
    }
    if (cloudPassword.length < 6) {
      setErr(t('Password must be at least 6 characters.', '密码长度至少需要 6 位。'))
      return
    }
    setBusy(true)
    try {
      await cloudAuthRequest(
        cloudTab,
        {
          email: cloudEmail.trim(),
          password: cloudPassword,
          ...(cloudTab === 'register' ? { name: cloudName.trim() } : {}),
        },
        targetServer,
      )
      onUnlock()
    } catch (error) {
      setErr(error instanceof Error ? error.message : t('Authentication failed.', '登录或注册失败，请检查网络与信息。'))
    } finally {
      setBusy(false)
    }
  }

  async function submitLocal(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      saveConnection({ mode: 'local' })
      const res = await api<{ ok: boolean }>('auth/login', 'POST', {
        email: localEmail.trim(),
        passcode,
      })
      if (res.ok) onUnlock()
    } catch (error) {
      setErr(error instanceof Error ? error.message : t('Unable to sign in.', '解锁失败，请检查本地访问密码。'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-overlay">
      <div className="auth-card">
        <div className="flex items-center gap-3">
          <img src="/icon.png" alt="Atrium" className="w-11 h-11 rounded-xl shadow-md" />
          <div className="min-w-0 flex-1">
            <h1 className="font-serif-formal text-2xl font-bold leading-tight">Atrium</h1>
            <small>{t('Personal Academic & Career Workspace', '个人学术与生涯数字工作台')}</small>
          </div>
        </div>

        {allowLocal && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--canvas)] border border-[var(--line)]">
            <button
              type="button"
              onClick={() => {
                setMode('cloud')
                setErr('')
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                mode === 'cloud'
                  ? 'bg-white text-[#2563EB] shadow-sm border border-[var(--line)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Cloud className="!w-3.5 !h-3.5" />
              <span>{t('Cloud Sync Account', '云端账号（多端互通）')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('local')
                setErr('')
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                mode === 'local'
                  ? 'bg-white text-[#2563EB] shadow-sm border border-[var(--line)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Laptop className="!w-3.5 !h-3.5" />
              <span>{t('Local Offline Mode', '本地单机模式')}</span>
            </button>
          </div>
        )}

        {mode === 'cloud' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-[var(--canvas)] p-0.5 border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => {
                    setCloudTab('login')
                    setErr('')
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${
                    cloudTab === 'login' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'
                  }`}
                >
                  <LogIn className="!w-3.5 !h-3.5" />
                  <span>{t('Sign In', '登录')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCloudTab('register')
                    setErr('')
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${
                    cloudTab === 'register' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'
                  }`}
                >
                  <UserPlus className="!w-3.5 !h-3.5" />
                  <span>{t('Register', '注册新账号')}</span>
                </button>
              </div>
              <small className="text-[11px] text-[var(--muted)]">
                {t('Desktop & Mobile Sync', '电脑与手机实时互通')}
              </small>
            </div>

            {!cloudHost && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1">
                    <Server className="!w-3.5 !h-3.5 text-[#2563EB]" />
                    官方云服务器已自动配置
                  </span>
                  <button
                    type="button"
                    className="text-xs text-[#2563EB] hover:underline bg-transparent border-0 p-0"
                    onClick={() => setShowServerConfig((v) => !v)}
                  >
                    {showServerConfig ? '收起' : '自定义服务器'}
                  </button>
                </div>
                {showServerConfig && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={serverUrl}
                      onChange={(e) => {
                        setServerUrl(e.target.value)
                        setProbeState(null)
                      }}
                      placeholder={DEFAULT_CLOUD_SERVER}
                      className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-xl bg-[#f5f6f8] text-[var(--ink)] outline-none border-0"
                    />
                    <button
                      type="button"
                      disabled={probing}
                      onClick={handleProbe}
                      className="text-xs px-3 py-2 rounded-xl bg-[#eff6ff] text-[#2563EB] font-medium whitespace-nowrap border-0"
                    >
                      {probing ? '检测中…' : '测试连通'}
                    </button>
                  </div>
                )}
                {probeState && (
                  <div
                    className={`text-xs flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${
                      probeState.ok
                        ? 'bg-[#EFF6FF] text-[#1E40AF]'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {probeState.ok ? (
                      <CheckCircle2 className="!w-3.5 !h-3.5 flex-none" />
                    ) : (
                      <AlertCircle className="!w-3.5 !h-3.5 flex-none" />
                    )}
                    <span className="truncate">{probeState.text}</span>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={submitCloud} className="space-y-2.5">
              {cloudTab === 'register' && (
                <label className="block text-xs text-[var(--muted)]">
                  {t('Display Name', '昵称')}
                  <input
                    type="text"
                    value={cloudName}
                    onChange={(e) => setCloudName(e.target.value)}
                    placeholder={t('Your name', '请输入你的称呼')}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[var(--line)] rounded-xl bg-white/90 text-[var(--ink)] focus:border-[#2563EB] outline-none"
                  />
                </label>
              )}
              <label className="block text-xs text-[var(--muted)]">
                {t('Email', '邮箱地址')}
                <input
                  type="email"
                  required
                  value={cloudEmail}
                  onChange={(e) => setCloudEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[var(--line)] rounded-xl bg-white/90 text-[var(--ink)] focus:border-[#2563EB] outline-none"
                />
              </label>
              <label className="block text-xs text-[var(--muted)]">
                {t('Password (min 6 characters)', '密码（至少 6 位）')}
                <input
                  type="password"
                  required
                  minLength={6}
                  value={cloudPassword}
                  onChange={(e) => setCloudPassword(e.target.value)}
                  placeholder={t('Enter password…', '请输入密码…')}
                  className="mt-1 w-full px-3 py-2 text-sm border border-[var(--line)] rounded-xl bg-white/90 text-[var(--ink)] focus:border-[#2563EB] outline-none"
                />
              </label>
              {cloudTab === 'register' && (
                <label className="block text-xs text-[var(--muted)]">
                  {t('Confirm Password', '确认密码')}
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t('Re-enter password…', '请再次输入密码…')}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[var(--line)] rounded-xl bg-white/90 text-[var(--ink)] focus:border-[#2563EB] outline-none"
                  />
                </label>
              )}

              {err && <div className="text-xs text-[#DC2626] font-medium">{err}</div>}

              <button
                type="submit"
                disabled={busy}
                className="primary w-full inline-flex items-center justify-center gap-2 text-sm py-2.5"
              >
                <span>
                  {busy
                    ? t('Please wait…', '处理中…')
                    : cloudTab === 'register'
                      ? t('Create Account & Sync', '注册并进入云端工作台')
                      : t('Sign In to Cloud Workspace', '登录云端工作台')}
                </span>
                <ArrowRight className="!w-4 !h-4" />
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <h2 className="font-serif-formal text-lg font-bold !justify-start gap-2">
                <Lock className="!w-4 h-4 text-[#2563EB]" />
                <span>
                  {hasPasscode
                    ? t(`Welcome back, ${userName}`, `欢迎回来，${userName}`)
                    : t('Sign in to your local workspace', '进入你的本地单机工作台')}
                </span>
              </h2>
              <small className="block mt-1">
                {hasPasscode
                  ? t('Enter your workspace passcode to unlock local encrypted records.', '输入本地访问密码以解锁你的数据。')
                  : t('All data stays 100% local on this computer. Switch to Cloud tab anytime for phone sync.', '数据仅保存在本机电脑中；随时可切至「云端账号」与手机实时互通。')}
              </small>
            </div>

            <form onSubmit={submitLocal} className="space-y-3">
              <label className="block text-xs text-[var(--muted)]">
                {t('Workspace Account Email', '本地工作台邮箱')}
                <input
                  type="email"
                  value={localEmail}
                  onChange={(e) => setLocalEmail(e.target.value)}
                  placeholder="name@university.edu"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[var(--line)] rounded-xl bg-white/90 text-[var(--ink)] focus:border-[#2563EB] outline-none"
                />
              </label>
              {hasPasscode && (
                <label className="block text-xs text-[var(--muted)]">
                  {t('Workspace Passcode', '访问密码')}
                  <input
                    type="password"
                    autoFocus
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={t('Enter passcode…', '输入访问密码…')}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[var(--line)] rounded-xl bg-white/90 text-[var(--ink)] focus:border-[#2563EB] outline-none"
                  />
                </label>
              )}
              {err && <div className="text-xs text-[#DC2626] font-medium">{err}</div>}
              <button
                type="submit"
                disabled={busy}
                className="primary w-full inline-flex items-center justify-center gap-2 text-sm py-2.5"
              >
                <span>
                  {busy
                    ? t('Unlocking…', '解锁中…')
                    : hasPasscode
                      ? t('Unlock Workspace', '解锁工作台')
                      : t('Continue to Local Workspace', '进入本地工作台')}
                </span>
                <ArrowRight className="!w-4 !h-4" />
              </button>
            </form>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-[var(--muted)] pt-2 border-t border-[var(--line)]">
          <ShieldCheck className="!w-4 h-4 text-[#2563EB] flex-none" />
          <span>
            {mode === 'cloud'
              ? t('Per-user isolated workspace · Token-authenticated sync across Desktop & Android', '独立用户数据隔离 · 桌面端与手机端账号实时同步')
              : t('Local-first SQLite storage · Optional PII redaction before cloud AI calls', '本地优先 SQLite 存储 · 调用云端 AI 前支持本地隐私脱敏')}
          </span>
        </div>
      </div>
    </div>
  )
}
