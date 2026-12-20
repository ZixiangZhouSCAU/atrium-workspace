import { Action, FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'
import {
  Eye,
  EyeOff,
  LoaderCircle,
  ArrowRight,
  Cloud,
  Laptop,
  Server,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import {
  api,
  cloudAuthRequest,
  CloudConnectionError,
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
  const [probeState, setProbeState] = useState<{
    ok: boolean
    text: string
  } | null>(null)
  const [probing, setProbing] = useState(false)

  // Cloud form fields
  const [cloudName, setCloudName] = useState('')
  const [cloudEmail, setCloudEmail] = useState(saved.user?.email || '')
  const [cloudPassword, setCloudPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Local unlock fields
  const [localEmail, setLocalEmail] = useState(email?.includes('@') ? email : '')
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
        setProbeState({
          ok: false,
          text: res.error || t('Connection failed', '连接失败'),
        })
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
      setShowServerConfig(true)
      setErr(
        t(
          'Please enter your cloud server URL (e.g. http://IP:3001).',
          '请先填写云端服务器地址（例如 http://你的IP:3001）。',
        ),
      )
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
      if (error instanceof CloudConnectionError) {
        setShowServerConfig(true)
        setProbeState(null)
        setErr(
          t('Cannot reach the cloud server. Check the server address and make sure the service is running.', error.message) +
            (allowLocal ? t(' You can also work offline.', '也可切换至本地离线模式。') : ''),
        )
        return
      }
      setErr(
        error instanceof Error
          ? error.message
          : t('Authentication failed.', '登录或注册失败，请检查网络与信息。'),
      )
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
      setErr(
        error instanceof Error
          ? error.message
          : t('Unable to sign in.', '解锁失败，请检查本地访问密码。'),
      )
    } finally {
      setBusy(false)
    }
  }

  const cloud = mode === 'cloud'
  const register = cloud && cloudTab === 'register'
  const [visible, setVisible] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    setVisible(false)
    const fields = Array.from(form.current?.querySelectorAll('input') ?? [])
    fields.find((field) => !field.value)?.focus()
  }, [mode, cloudTab, hasPasscode])

  return (
    <div className="auth-overlay">
      <div className="auth-card">
        <div className="auth-brand">
          <img src="/icon.png" alt="" />
          Atrium
        </div>
        <h1>
          {register
            ? t('Create cloud account', '创建云端账号')
            : cloud
              ? t('Sign in to Atrium', '登录工作台')
              : t('Unlock local workspace', '解锁本地工作台')}
        </h1>
        <form ref={form} onSubmit={cloud ? submitCloud : submitLocal}>
          {register && (
            <label>
              {t('Display name', '昵称')}
              <FieldInput
                autoComplete="nickname"
                value={cloudName}
                onChange={(e) => setCloudName(e.target.value)}
              />
            </label>
          )}
          <label>
            {cloud ? t('Email', '邮箱') : t('Local email', '本地邮箱')}
            <FieldInput
              type={cloud ? 'email' : 'text'}
              required={cloud}
              autoComplete="username"
              placeholder="name@example.com"
              value={cloud ? cloudEmail : localEmail}
              onChange={(e) => (cloud ? setCloudEmail : setLocalEmail)(e.target.value)}
            />
          </label>
          {(cloud || hasPasscode) && (
            <div>
              <label htmlFor="auth-password">
                {cloud ? t('Password', '密码') : t('Passcode', '访问密码')}
              </label>
              <div className="auth-secret">
                <FieldInput
                  id="auth-password"
                  type={visible ? 'text' : 'password'}
                  required
                  minLength={cloud ? 6 : undefined}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  placeholder={register ? t('At least 6 characters', '至少 6 位') : undefined}
                  value={cloud ? cloudPassword : passcode}
                  onChange={(e) => (cloud ? setCloudPassword : setPasscode)(e.target.value)}
                />
                <Action
                  type="button"
                  aria-label={
                    visible ? t('Hide password', '隐藏密码') : t('Show password', '显示密码')
                  }
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </Action>
              </div>
            </div>
          )}
          {register && (
            <label>
              {t('Confirm password', '确认密码')}
              <FieldInput
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>
          )}
          {err && (
            <div className="auth-alert" role="alert">
              <AlertCircle />
              {err}
            </div>
          )}
          <Button className="primary" isDisabled={busy} aria-busy={busy} type="submit">
            {busy
              ? t('Please wait…', '处理中…')
              : register
                ? t('Create account', '创建账号')
                : cloud
                  ? t('Sign in', '登录')
                  : hasPasscode
                    ? t('Unlock', '解锁')
                    : t('Continue', '进入工作台')}
            {busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
          </Button>
        </form>
        {cloud && (
          <div className="auth-switch">
            {register ? t('Already registered?', '已有账号？') : t('No account?', '没有账号？')}
            <Action
              disabled={busy}
              onClick={() => {
                setCloudTab(register ? 'login' : 'register')
                setErr('')
              }}
            >
              {register ? t('Sign in', '返回登录') : t('Sign up', '立即注册')}
            </Action>
          </div>
        )}
        {!cloudHost && (
          <div className="auth-options">
            {allowLocal && (
              <Action
                disabled={busy}
                onClick={() => {
                  setMode(cloud ? 'local' : 'cloud')
                  setCloudTab('login')
                  setErr('')
                }}
              >
                {cloud ? <Laptop /> : <Cloud />}
                {cloud ? t('Work offline', '本地离线模式') : t('Cloud sign-in', '返回云端登录')}
              </Action>
            )}
            {cloud && (
              <Action
                aria-expanded={showServerConfig}
                onClick={() => setShowServerConfig(!showServerConfig)}
              >
                <Server />
                {t('Server settings', '服务器设置')}
              </Action>
            )}
          </div>
        )}
        {cloud && !cloudHost && (
          <div className="auth-config" inert={!showServerConfig}>
            <div>
              <div className="flex gap-2 items-end">
                <FieldInput
                  type="text"
                  inputMode="url"
                  aria-label={t('Server URL', '服务器地址')}
                  disabled={probing}
                  placeholder={DEFAULT_CLOUD_SERVER}
                  value={serverUrl}
                  onChange={(e) => {
                    setServerUrl(e.target.value)
                    setProbeState(null)
                  }}
                />
                <Action disabled={probing} onClick={handleProbe}>
                  {probing ? t('Testing…', '检测中…') : t('Test', '测试连通')}
                </Action>
              </div>
              {probeState && (
                <div role="status" className="auth-alert" data-ok={probeState.ok}>
                  {probeState.ok ? <CheckCircle2 /> : <AlertCircle />}
                  {probeState.text}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
