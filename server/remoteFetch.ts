// Only operator-approved public endpoints may receive tenant-controlled requests.
export function remoteFetch(url: string, options: RequestInit) {
  if (process.env.ATRIUM_CLOUD_MODE !== '1') return fetch(url, options)
  const target = new URL(url)
  const origins = (process.env.ATRIUM_REMOTE_ORIGINS ?? 'https://api.openai.com').split(',').map(s => s.trim())
  if (target.protocol !== 'https:' || !origins.includes(target.origin)) throw Error('Remote origin not allowed')
  return fetch(target, { ...options, redirect: 'error' })
}
