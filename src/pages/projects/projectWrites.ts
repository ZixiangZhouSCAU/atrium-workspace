import { api, getConnection, type Data } from '../../api'

// Writes must survive a hash navigation (AppShell remounts the page on each route).
// Keep failures in memory, isolated by connection, without storing note contents on disk.
type Pending = { patch: Data; running?: Promise<void> }
const writes = new Map<string, Pending>()

export function workspaceKey() {
  const c = getConnection()
  return c.mode === 'local' ? 'local' : JSON.stringify([c.serverUrl, c.user?.id, c.token])
}

export function projectWrites(scope: string, id: number) {
  const key = scope + ':' + id
  function stage(changes: Data) {
    const item = writes.get(key) ?? { patch: {} }
    Object.assign(item.patch, changes)
    writes.set(key, item)
  }
  async function flush(): Promise<void> {
    const item = writes.get(key)
    if (!item) return
    if (item.running) return item.running
    async function drain(entry: Pending) {
      while (Object.keys(entry.patch).length) {
        if (workspaceKey() !== scope) throw Error('Workspace changed')
        const patch = entry.patch
        entry.patch = {}
        try {
          await api('projects/' + id, 'PATCH', patch)
        } catch (error) {
          entry.patch = { ...patch, ...entry.patch }
          throw error
        }
      }
      writes.delete(key)
    }
    item.running = drain(item).finally(() => {
      item.running = undefined
    })
    return item.running
  }
  return { stage, flush, pending: () => writes.has(key), draft: () => writes.get(key)?.patch }
}

export async function loadProjects(scope: string) {
  const pending = [...writes.keys()].filter((k) => k.startsWith(scope + ':'))
  await Promise.allSettled(pending.map((k) => projectWrites(scope, Number(k.slice(scope.length + 1))).flush()))
  if (workspaceKey() !== scope) throw Error('Workspace changed')
  const projects = await api<Data[]>('projects')
  return projects.map((p) => ({ ...p, ...projectWrites(scope, p.id).draft() }))
}
