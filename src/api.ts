export type Data = Record<string, any>
type DashboardResponse = ReturnType<typeof import('../server/db').dashboard>

type DashboardExtras = 'financeSummary' | 'recentJournals'
export type Dashboard = Omit<DashboardResponse, DashboardExtras | 'appearance'> &
  Partial<Pick<DashboardResponse, DashboardExtras>> & {
    appearance: Omit<DashboardResponse['appearance'], 'heroBg'> & { heroBg?: string }
  }

export type ConnectionMode = 'local' | 'cloud'

export interface CloudUser {
  id: string
  email: string
  name: string
  createdAt?: string
}

export interface ConnectionConfig {
  mode: ConnectionMode
  serverUrl: string
  token: string
  user: CloudUser | null
}

const STORAGE_KEY = 'atrium-connection'
export const DEFAULT_CLOUD_SERVER = normalizeServerUrl(
  (import.meta as any).env?.VITE_CLOUD_SERVER_URL || 'http://8.138.37.150:3001',
)

declare global {
  interface Window {
    gradosWindow?: {
      minimize: () => void
      toggleMaximize: () => void
      close: () => void
      isMaximized: () => Promise<boolean>
      openExternal?: (url: string) => Promise<boolean>
      onMaximizeChange?: (cb: (max: boolean) => void) => () => void
    }
    Capacitor?: {
      isNativePlatform?: () => boolean
      getPlatform?: () => string
    }
  }
}

export function isNativeMobile(): boolean {
  if (typeof window === 'undefined') return false
  if (window.Capacitor?.isNativePlatform?.()) return true
  return /^(capacitor|ionic):$/i.test(window.location.protocol)
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return 'http://' + trimmed
}

export function getConnection(): ConnectionConfig {
  const fallbackMode: ConnectionMode = isNativeMobile() ? 'cloud' : 'local'
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (raw && typeof raw === 'object') {
      const mode: ConnectionMode = isNativeMobile()
        ? 'cloud'
        : raw.mode === 'cloud'
          ? 'cloud'
          : 'local'
      return {
        mode,
        serverUrl:
          typeof raw.serverUrl === 'string' && raw.serverUrl.trim()
            ? normalizeServerUrl(raw.serverUrl)
            : mode === 'cloud'
              ? DEFAULT_CLOUD_SERVER
              : '',
        token: typeof raw.token === 'string' ? raw.token : '',
        user: raw.user && typeof raw.user === 'object' ? raw.user : null,
      }
    }
  } catch {
    // ignore corrupted localStorage
  }
  return {
    mode: fallbackMode,
    serverUrl: fallbackMode === 'cloud' ? DEFAULT_CLOUD_SERVER : '',
    token: '',
    user: null,
  }
}

export function saveConnection(patch: Partial<ConnectionConfig>): ConnectionConfig {
  const current = getConnection()
  const next: ConnectionConfig = {
    mode: isNativeMobile() ? 'cloud' : (patch.mode ?? current.mode),
    serverUrl: patch.serverUrl !== undefined ? normalizeServerUrl(patch.serverUrl) : current.serverUrl,
    token: patch.token !== undefined ? patch.token : current.token,
    user: patch.user !== undefined ? patch.user : current.user,
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  window.dispatchEvent(new CustomEvent('atrium:connection-changed', { detail: next }))
  return next
}

export function clearCloudSession(): ConnectionConfig {
  return saveConnection({ token: '', user: null })
}

export function apiBaseUrl(overrideServerUrl?: string): string {
  if (overrideServerUrl !== undefined) return normalizeServerUrl(overrideServerUrl)
  const conn = getConnection()
  if (conn.mode === 'cloud') return conn.serverUrl
  return ''
}

export function assetUrl(path?: string | null): string {
  if (!path) return ''
  if (/^(https?:|data:|blob:)/i.test(path)) return path
  const conn = getConnection()
  if (!path.startsWith('/uploads/')) return path
  const base = conn.mode === 'cloud' ? conn.serverUrl : ''
  const sep = path.includes('?') ? '&' : '?'
  const auth = conn.mode === 'cloud' && conn.token ? `${sep}token=${encodeURIComponent(conn.token)}` : ''
  return `${base}${path}${auth}`
}

function deviceLabel(): string {
  if (isNativeMobile()) {
    const p = window.Capacitor?.getPlatform?.() || 'mobile'
    return `Atrium ${p.toUpperCase()} App`
  }
  if (typeof window !== 'undefined' && window.gradosWindow) return 'Atrium Windows Desktop'
  return 'Atrium Web'
}

function authHeaders(conn: ConnectionConfig, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) }
  if (conn.mode === 'cloud' && conn.token) {
    headers.Authorization = 'Bearer ' + conn.token
  }
  return headers
}

export async function probeServer(
  serverUrl?: string,
): Promise<{ ok: boolean; mode?: 'local' | 'cloud'; version?: string; error?: string }> {
  const base = serverUrl !== undefined ? normalizeServerUrl(serverUrl) : apiBaseUrl()
  if (isNativeMobile() && !base) {
    return { ok: false, error: '请填写云端服务器地址（例如 http://你的IP:3001）' }
  }
  try {
    const res = await fetch(`${base}/api/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `服务器返回状态 ${res.status}` }
    }
    return {
      ok: true,
      mode: data.mode === 'cloud' ? 'cloud' : 'local',
      version: data.version,
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `无法连接服务器：${err.message}` : '无法连接服务器',
    }
  }
}

export async function api<T = Data>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const conn = getConnection()
  const base = conn.mode === 'cloud' ? conn.serverUrl : ''
  const res = await fetch(`${base}/api/${path}`, {
    method,
    headers: authHeaders(conn, body !== undefined ? { 'Content-Type': 'application/json' } : undefined),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401 && conn.mode === 'cloud') {
    clearCloudSession()
    window.dispatchEvent(new CustomEvent('atrium:auth-expired'))
    throw Error((await res.json().catch(() => null))?.error || '登录已失效，请重新登录')
  }
  if (!res.ok) {
    throw Error((await res.json().catch(() => null))?.error || 'Workspace service unreachable')
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

export async function uploadFile(file: File): Promise<string> {
  const conn = getConnection()
  const base = conn.mode === 'cloud' ? conn.serverUrl : ''
  const form = new FormData()
  form.append('file', file, file.name)
  const res = await fetch(`${base}/api/upload`, {
    method: 'POST',
    headers: authHeaders(conn),
    body: form,
  })
  if (res.status === 401 && conn.mode === 'cloud') {
    clearCloudSession()
    window.dispatchEvent(new CustomEvent('atrium:auth-expired'))
    throw Error('登录已失效，请重新登录')
  }
  const result = await res.json().catch(() => null)
  if (!res.ok || !result?.path) {
    throw Error(result?.error || '上传失败，请检查文件格式和大小（上限 30 MB）')
  }
  return result.path
}

export class CloudConnectionError extends Error {
  constructor() {
    super('无法连接云端服务器，请检查服务是否已启动、服务器地址是否正确。')
  }
}

export async function cloudAuthRequest(
  action: 'register' | 'login',
  payload: { email: string; password: string; name?: string },
  serverUrl: string,
): Promise<{ ok: boolean; token: string; user: CloudUser }> {
  const base = normalizeServerUrl(serverUrl)
  if (isNativeMobile() && !base) throw Error('请先输入云端服务器地址')
  const body = JSON.stringify({ ...payload, deviceName: deviceLabel() })
  let res: Response
  let data
  try {
    res = await fetch(`${base}/api/cloud/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
    data = await res.json().catch((error) => {
      if (error instanceof SyntaxError) return null
      throw error
    })
  } catch {
    throw new CloudConnectionError()
  }
  if (!res.ok || !data?.token) {
    throw Error(data?.error || (action === 'register' ? '注册失败，请检查输入信息' : '登录失败，请检查邮箱和密码'))
  }
  saveConnection({
    mode: 'cloud',
    serverUrl: base,
    token: data.token,
    user: data.user,
  })
  return data
}

export async function cloudMe(): Promise<{ ok: boolean; user: CloudUser }> {
  return api<{ ok: boolean; user: CloudUser }>('cloud/me')
}

export async function cloudLogout(): Promise<void> {
  try {
    await api('cloud/logout', 'POST')
  } catch {
    // ignore network errors on logout
  } finally {
    clearCloudSession()
  }
}

export async function cloudChangePassword(currentPassword: string, newPassword: string): Promise<void> {
  await api('cloud/change-password', 'POST', { currentPassword, newPassword })
}

export async function cloudDeleteAccount(password: string): Promise<void> {
  await api('cloud/account', 'DELETE', { password })
  clearCloudSession()
}

export function failure(e: unknown) {
  alert(e instanceof Error ? e.message : 'Action failed')
}

export const money = (n: number) => '¥' + n.toLocaleString('en-US', { maximumFractionDigits: 2 })

export const labels = {
  home: 'Dashboard',
  projects: 'Projects',
  journal: 'Journal',
  vault: 'Vault',
  friends: 'Network',
  papers: 'Library',
  finance: 'Finance',
  career: 'Career',
}
export type Page = keyof typeof labels
export const pages = Object.keys(labels) as Page[]
