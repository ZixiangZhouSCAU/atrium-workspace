import { useState } from 'react'
import { Lock, ArrowRight, ShieldCheck } from 'lucide-react'
import { api } from '../api'
import { useI18n } from '../i18n'

export default function AuthGate({
  userName,
  email,
  hasPasscode,
  onUnlock,
}: {
  userName: string
  email: string
  hasPasscode: boolean
  onUnlock: () => void
}) {
  const { t } = useI18n()
  const [accountEmail, setAccountEmail] = useState(email || '')
  const [passcode, setPasscode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      const res = await api<{ ok: boolean }>('auth/login', 'POST', {
        email: accountEmail.trim(),
        passcode,
      })
      if (res.ok) onUnlock()
    } catch (error) {
      setErr(error instanceof Error ? error.message : t('Unable to sign in.', '登录失败，请检查密码。'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-overlay">
      <div className="auth-card">
        <div className="flex items-center gap-3">
          <img src="/icon.png" alt="Atrium" className="w-11 h-11 rounded-xl shadow-md" />
          <div>
            <h1 className="font-serif-formal text-2xl font-bold leading-tight">Atrium</h1>
            <small>{t('Personal Academic & Career Workspace', '个人学术与生涯数字工作台')}</small>
          </div>
        </div>

        <div>
          <h2 className="font-serif-formal text-lg font-bold !justify-start gap-2">
            <Lock className="!w-4 h-4 text-[#2563EB]" />
            <span>{hasPasscode ? t(`Welcome back, ${userName}`, `欢迎回来，${userName}`) : t('Sign in to your local workspace', '进入你的本地工作台')}</span>
          </h2>
          <small className="block mt-1">
            {hasPasscode
              ? t('Enter your workspace passcode to unlock local encrypted records.', '输入本地访问密码以解锁你的加密档案与数据。')
              : t('All data stays 100% local on your machine. Set a passcode anytime in Settings → Security.', '所有数据 100% 存储在本地电脑中，可在「设置 → 账号与安全」随时开启密码锁。')}
          </small>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <label className="block text-xs text-[var(--muted)]">
            {t('Workspace Account Email', '工作台账号邮箱')}
            <input
              type="email"
              value={accountEmail}
              onChange={(e) => setAccountEmail(e.target.value)}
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
                  : t('Continue to Workspace', '进入工作台')}
            </span>
            <ArrowRight className="!w-4 !h-4" />
          </button>
        </form>

        <div className="flex items-center gap-2 text-xs text-[var(--muted)] pt-2 border-t border-[var(--line)]">
          <ShieldCheck className="!w-4 h-4 text-[#2563EB]" />
          <span>{t('Local-first SQLite storage · Optional PII redaction before cloud AI calls', '本地优先 SQLite 存储 · 调用云端 AI 前支持本地隐私脱敏')}</span>
        </div>
      </div>
    </div>
  )
}
