import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve('release/win-unpacked')
const resources = join(root, 'resources')
const blocker = createServer()
try {
  blocker.listen(3001, '127.0.0.1')
  await once(blocker, 'listening')
} catch (err) {
  if (err.code !== 'EADDRINUSE') throw err
}
const data = mkdtempSync(join(tmpdir(), 'atrium-check-'))
const child = spawn(join(root, 'Atrium.exe'), [join(resources, 'server/index.cjs')], {
  cwd: data,
  stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  env: {
    ...process.env,
    NODE_ENV: 'production',
    ELECTRON_RUN_AS_NODE: '1',
    ATRIUM_DESKTOP: '1',
    ATRIUM_DIST_DIR: join(resources, 'dist'),
    GRADOS_DATA: data,
    PORT: '3001',
  },
})
const exited = once(child, 'exit')
try {
  const [{ port }] = await Promise.race([
    once(child, 'message', { signal: AbortSignal.timeout(15000) }),
    exited.then(() => { throw new Error('Server exited before startup') }),
  ])
  assert.notEqual(port, 3001)
  for (const route of ['/api/health', '/api/dashboard', '/', '/friends']) {
    const response = await fetch('http://127.0.0.1:' + port + route, { signal: AbortSignal.timeout(5000) })
    console.log(route, response.status)
    assert.equal(response.status, 200)
    if (route === '/api/health') {
      const health = await response.json()
      console.log(health)
      assert.equal(health.ok, true)
      assert.equal(health.dataDir, data)
    } else if (route === '/api/dashboard') await response.json()
    else assert.match(await response.text(), /id="root"/)
  }
} finally {
  blocker.close()
  if (child.pid) {
    child.kill()
    await exited
  }
  rmSync(data, { recursive: true, force: true, maxRetries: 3 })
}
