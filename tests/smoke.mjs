import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
process.env.NODE_ENV='test'
const path=mkdtempSync(join(tmpdir(),'grados-http-'))
process.env.GRADOS_DATA=path
const {app}=await import('../server/index.ts')
const {db}=await import('../server/db.ts')
const server=app.listen(0,'127.0.0.1')
try{
 await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port
 async function request(route,method='GET',body){
 const res=await fetch(url+'/api/'+route,{method,headers:body?{'Content-Type':'application/json'}:{},body:JSON.stringify(body)})
 assert.ok(res.ok,route+' '+res.status)
 return res.status===204?null:res.json()
 }
 const d=await request('dashboard')
 const job=await request('job_applications','POST',{company:'工作流测试',position:'研发',stage:'prepare',jdText:'Python',resumeVersion:'A'})
 const jobPath='job_applications/'+job.id
 await request(jobPath,'PATCH',{stage:'applied',appliedAt:'2026-04-20'})
 await request(jobPath,'PATCH',{stage:'interview',interviewAt:'2026-04-25'})
 await request(jobPath,'PATCH',{stage:'offer',scores:{growth:8}})
 assert.ok((await request(jobPath,'PATCH',{archived:true})).archived)
 await request(jobPath,'PATCH',{archived:false})
 const restoredJob=(await request('job_applications')).find(r=>r.id===job.id)
 assert.ok(!restoredJob.archived)
 assert.deepEqual([restoredJob.stage,restoredJob.appliedAt,restoredJob.interviewAt,restoredJob.jdText,restoredJob.resumeVersion,restoredJob.scores],
   ['offer','2026-04-20','2026-04-25','Python','A',{growth:8}])
 await request(jobPath,'DELETE')
 assert.equal(d.todos.length,6)
 const hits=await request('search?q='+encodeURIComponent('陈屿'))
 assert.ok(hits.some(x=>x.title==='陈屿'))
 console.log('GET dashboard',d.today,d.budget,d.report,'GET search',hits)
 const row=await request('todos','POST',{title:'测试',date:d.today})
 assert.equal((await request('todos/'+row.id,'PATCH',{completed:true})).completed,true)
 await request('todos/'+row.id,'DELETE')
 assert.equal((await request('todos')).length,6)
 for(const task of ['chat','monthly-report','tailor-resume','paper-summary','parse-expense','autofill']){
 assert.equal((await request('ai/'+task,'POST',{text:'午餐 23 元'})).mode,'local')
 }
 const form=new FormData()
 form.append('file',new Blob(['GradOS']),'test.txt')
 const file=await (await fetch(url+'/api/upload',{method:'POST',body:form})).json()
 assert.equal(await (await fetch(url+file.path)).text(),'GradOS')
 const backup=await request('backup/export')
 assert.equal(backup.friends.length,32)
 assert.equal(Object.keys(backup.uploads).length,1)
 assert.equal(backup.settings[0].apiKey,undefined)
 assert.ok(backup.manifest?.app==='Atrium')
 // Verify full symmetric backup restore across all tables & uploads
 await request('workspace/reset','POST',{mode:'empty'})
 assert.equal((await request('friends')).length,0)
 assert.equal((await request('papers')).length,0)
 const restored=await request('backup/import','POST',backup)
 assert.equal(restored.ok,true)
 assert.equal((await request('friends')).length,32)
 assert.equal((await request('papers')).length,7)
 assert.equal((await request('transactions')).length,backup.transactions.length)
 assert.equal((await fetch(url+'/papers')).status,200)
 console.log('HTTP CRUD, AI x6, upload, symmetric backup/restore, SPA OK')
}finally{
 await new Promise(resolve=>server.close(resolve))
 db.close()
 rmSync(path,{recursive:true,force:true})
}
