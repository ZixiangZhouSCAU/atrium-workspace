import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
process.env.NODE_ENV = 'test'
process.env.ATRIUM_CLOUD_MODE = '0'
process.env.GRADOS_DATA = mkdtempSync(join(tmpdir(),'atrium-review-test-'))
const {configureReviews, periodAt, reviewSettings, runReviews, resetReviews} = await import('../server/reviews.ts')
const {rows,workspace} = await import('../server/db.ts')
const now = new Date(2025,7,31,21,1)
const journals = () => rows('journal_entries')
const before = journals().length
assert.deepEqual(periodAt('weekly','21:00',now),{start:'2025-08-25',end:'2025-08-31'})
assert.deepEqual(periodAt('monthly','21:00',new Date(2024,2,1,1)),{start:'2024-02-01',end:'2024-02-29'})
await runReviews(now)
assert.equal(journals().length,before)
const cfg={...reviewSettings(),daily:true,weekly:true,monthly:true}
assert.throws(()=>configureReviews({...cfg,model:true,target:'bad'},now))
configureReviews(cfg,now)
await runReviews(new Date(2025,7,31,20,59))
assert.equal(journals().length,before)
await Promise.all([runReviews(now),runReviews(now)])
await runReviews(now)
assert.equal(journals().length,before+3)
assert.ok(journals().slice(-3).every(j=>j.folder==='复盘草稿'))
await runReviews(new Date(2025,8,3,7,5))
assert.equal(journals().length,before+4)
resetReviews()
await runReviews(new Date(2025,8,4,7,5))
assert.equal(journals().length,before+4)
const {save} = await import('../server/db.ts')
save('settings',{baseUrl:'http://localhost:11434/v1',model:'mock',systemPrompt:'PRIVATE_PROMPT'},1)
save('todos',{date:'2025-08-31',title:'PRIVATE_TASK'})
const originalFetch = globalThis.fetch
const sent = []
globalThis.fetch = async (_,request) => {
  sent.push(request.body)
  return Response.json({choices:[{message:{content:'AI review suggestion'}}]})
}
try {
  configureReviews({...reviewSettings(),daily:true,model:true},now)
  await Promise.all([runReviews(now),runReviews(now)])
  assert.equal(sent.length,1)
  assert.doesNotMatch(sent[0],/PRIVATE_/)
  assert.match(journals().at(-1).content,/AI review suggestion/)
} finally { globalThis.fetch = originalFetch }
workspace().db.close()
console.log('Review schedule tests passed')
import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
const {userWorkspace, runInWorkspace, closeUserWorkspace} = await import('../server/db.ts')
const a = userWorkspace({id: randomUUID(), email:'a@example.com',name:'alpha'})
const b = userWorkspace({id: randomUUID(), email:'b@example.com',name:'beta'})
async function isolated(ws,action) {
  const result = new EventEmitter()
  try { await runInWorkspace(ws,result,action) } finally { result.emit('close') }
}
await isolated(a,async()=>{
  configureReviews(cfg,now)
  await runReviews(now)
  assert.equal(journals().length,3)
})
await isolated(b,async()=>{
  await runReviews(now)
  assert.equal(reviewSettings().daily,false)
  assert.equal(journals().length,0)
})
assert.ok(closeUserWorkspace(a.userId))
assert.ok(closeUserWorkspace(b.userId))
console.log('Review workspace isolation passed')
