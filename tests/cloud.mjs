import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
const root = mkdtempSync(join(tmpdir(), 'atrium-cloud-'))
Object.assign(process.env, {
  GRADOS_DATA: root,
  NODE_ENV: 'test',
  ATRIUM_CLOUD_MODE: '1',
})
const { app } = await import('../server/index.ts')
const { closeUserWorkspace } = await import('../server/db.ts')
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const ids = []
async function call(
  path,
  token,
  body,
  status = 200,
  method = body ? 'POST' : 'GET',
) {
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }
  const r = await fetch('http://127.0.0.1:' + server.address().port + path, {
    method,
    headers,
    body,
  })
  const text = await r.text()
  assert.equal(r.status, status, path.split('?')[0] + ' ' + r.status)
  return r.headers.get('content-type')?.includes('json')
    ? JSON.parse(text)
    : text
}
try {
  const health = await call('/api/health')
  assert.equal(health.mode, 'cloud')
  assert.ok(!health.dataDir)
  for (const path of ['/api/dashboard', '/api/transactions', '/uploads/a.txt'])
    assert.equal((await call(path, null, null, 401)).error, '请先登录账号')
  const password = 'secret123'
  const users = await Promise.all(
    ['A', 'B'].map(async (name) => {
      const email = name + '@example.org'
      const { token, user } = await call(
        '/api/cloud/register',
        null,
        { email, password, name },
        201,
      )
      ids.push(user.id)
      assert.equal(user.email, email.toLowerCase())
      assert.equal((await call('/api/profile', token)).name, name)
      assert.deepEqual(await call('/api/transactions', token), [])
      await call(
        '/api/transactions',
        token,
        { type: 'expense', amount: 1, category: name, date: '2026-12-01' },
        201,
      )
      const form = new FormData()
      form.append('file', new Blob([name]), 'test.txt')
      const { path } = await call('/api/upload', token, form, 201)
      return { name, token, path, email, user }
    }),
  )
  for (const [i, { name, token, path }] of users.entries()) {
    assert.deepEqual(
      (await call('/api/transactions', token)).map((t) => t.category),
      [name],
    )
    assert.equal(await call(path + '?token=' + token), name)
    await call(users[1 - i].path, token, null, 404)
    assert.deepEqual(Object.keys((await call('/api/backup', token)).uploads), [
      path.split('/').pop(),
    ])
    await call('/api/dashboard', token)
  }
  const { token, email, user } = users[0]
  const login = (p) => call('/api/cloud/login', null, { email, password: p })
  const other = await login(password)
  await call('/api/cloud/logout', other.token, {})
  await call('/api/cloud/me', other.token, null, 401)
  const old = await login(password)
  const next = 'new-password'
  await call('/api/cloud/change-password', token, {
    currentPassword: password,
    newPassword: next,
  })
  await call('/api/cloud/me', old.token, null, 401)
  await call('/api/cloud/login', null, { email, password }, 401)
  const fresh = await login(next)
  await call(
    '/api/cloud/account',
    fresh.token,
    { password: next },
    200,
    'DELETE',
  )
  assert.ok(!existsSync(join(root, 'users', user.id)))
  await call('/api/cloud/me', token, null, 401)
  await call('/api/cloud/login', null, { email, password: next }, 401)
  assert.equal(await call(users[1].path, users[1].token), 'B')
  assert.ok(!existsSync(join(root, 'grados.sqlite')))
  const accounts = new (await import('node:sqlite')).DatabaseSync(
    join(root, 'accounts.sqlite'),
  )
  try {
    const session = accounts.prepare('SELECT tokenHash FROM sessions').get()
    assert.equal(
      session.tokenHash,
      (await import('node:crypto'))
        .createHash('sha256')
        .update(users[1].token)
        .digest('hex'),
    )
    accounts.exec("UPDATE sessions SET expiresAt='2000-01-01 00:00:00'")
    await call('/api/cloud/me', users[1].token, null, 401)
  } finally {
    accounts.close()
  }
  // Two rejected logins above already count against this IP.
  for (let i = 2; i < 30; i++)
    await call('/api/cloud/login', null, { email, password: 'x' }, 400)
  await call('/api/cloud/login', null, { email, password }, 429)
  console.log('Cloud isolation, uploads, sessions and deletion OK')
} finally {
  await new Promise((resolve) => server.close(resolve))
  ids.forEach(closeUserWorkspace)
  app.emit('shutdown')
  rmSync(root, { recursive: true, force: true, maxRetries: 3 })
}

