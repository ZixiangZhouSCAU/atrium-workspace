export type Data = Record<string, any>
type DashboardResponse = ReturnType<typeof import('../server/db').dashboard>

type DashboardExtras = 'financeSummary' | 'recentJournals'
export type Dashboard = Omit<DashboardResponse, DashboardExtras | 'appearance'> &
  Partial<Pick<DashboardResponse, DashboardExtras>> & {
    appearance: Omit<DashboardResponse['appearance'], 'heroBg'> & { heroBg?: string }
  }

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
  }
}

export async function api<T = Data>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('/api/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw Error((await res.json().catch(() => null))?.error || 'Local workspace service unreachable')
  if (res.status === 204) return undefined as T
  return res.json()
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
