import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
const path=mkdtempSync(join(tmpdir(),'grados-core-'))
process.env.GRADOS_DATA=path
const {db,rows,save,dashboard,search,tables,day}=await import('../server/db.ts')
const {ai,mask}=await import('../server/ai.ts')
const original=global.fetch
try{
 const d=dashboard()
 assert.equal(tables.length,19)
 assert.equal(rows('projects').length,4)
 assert.equal(rows('accounts').length,7)
 assert.equal(rows('paper_collections').length,4)
 assert.ok(rows('journal_entries').length>=2)
 assert.ok(d.assets.netWorth>20000)
 assert.equal(d.week.length,7)
 assert.ok(d.todos.length>=4)
 assert.equal(d.budget.spent,2400)
 assert.deepEqual([d.report.balance,d.report.papers,d.report.applications,d.report.interviews],[1180,6,9,3])
 assert.equal(search('陈屿')[0].page,'friends')
 assert.equal(search('3DGS').some(x=>x.page==='papers'||x.page==='projects'),true)
 const cities=db.prepare('SELECT city,count(*) n FROM friends GROUP BY city ORDER BY n DESC').all()
 assert.deepEqual(cities.map(r=>r.n),[12,8,5,4,3])
 console.log('dashboard',d.today,d.graduationDays,d.budget,d.report,'search',search('陈屿'),'cities',cities)
 const todo=save('todos',{title:'测试',date:day()})
 save('todos',{completed:true},todo.id)
 assert.equal(dashboard().todos.find(t=>t.id===todo.id).completed,true)
 assert.throws(()=>save('todos',{date:'2026-02-31',title:'测试'}))
 assert.throws(()=>save('transactions',{type:'expense',category:'测试',amount:-1,date:day()}))
 db.prepare('DELETE FROM friends WHERE id=?').run(1)
 assert.equal(rows('friend_interactions','WHERE friendId=1').length,0)
 assert.equal(rows('transactions',"WHERE splitType='aa'")[0].friendId,null)
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
 for(const task of ['chat','monthly-report','tailor-resume','paper-summary','parse-expense','autofill']){
 const result=await ai(task,{paperId:1,jobId:4})
 assert.equal(result.mode,'local')
 if(task==='autofill')assert.equal(result.fields.filter(f=>f.missing).length,1)
 if(task==='paper-summary')assert.equal(Object.keys(result.summary).length,6)
 }
 const input='身份证330100200405161234，手机13800001234，备用13900001234，银行卡6222000000000000，邮箱abc@example.com'
 const {safe,restore}=mask(input)
 assert.equal(restore(safe),input)
 assert.doesNotMatch(safe,/\d{5}|example/)
 save('profile',{postalCode:'012345',idCard:'440100200405165678'},1)
 const card=rows('credentials').find(c=>c.name==='居民身份证')
 assert.equal(card.number,'440100200405165678')
 save('credentials',{number:'440100200405161234'},card.id)
 assert.equal(rows('profile')[0].idCard,'440100200405161234')
 const filled=await ai('autofill',{})
 assert.deepEqual(filled.fields.map(f=>f.value),['林澈','440100200405161234','英语六级','012345'])
 assert.ok(filled.fields.every(f=>!f.missing))
 save('settings',{apiKey:'mock'},1)
 let mappingPrompt
 global.fetch=async(_,opts)=>{
 mappingPrompt=opts.body
 const fields=[{field:'收件区划编码',key:'postalCode'},{field:'姓名',key:'phone'}]
 return Response.json({choices:[{message:{content:JSON.stringify({fields})}}]})
 }
 const mapped=await ai('autofill',{fields:['姓名','收件区划编码','证件号码']})
 assert.equal(mapped.mode,'model')
 assert.doesNotMatch(mappingPrompt,/林澈|012345|440100200405161234/)
 assert.deepEqual(mapped.fields.map(f=>f.value),['林澈','012345','440100200405161234'])
 global.fetch=async(_,opts)=>{
 assert.ok(opts.body.includes('{{PHONE}}'))
 assert.doesNotMatch(opts.body,/13800001234/)
 return Response.json({choices:[{message:{content:JSON.stringify({answer:safe})}}]})
 }
 assert.deepEqual(await ai('chat',{text:input}),{mode:'model',answer:input})
 console.log('AI local x6 + mock roundtrip',safe)
 db.close()
 const check=new DatabaseSync(join(path,'grados.sqlite'))
 assert.equal(check.prepare('SELECT count(*) n FROM todos').get().n,7)
 check.close()
 console.log('CRUD, FK, persistence OK')
}finally{
 global.fetch=original
 if(db.isOpen)db.close()
 rmSync(path,{recursive:true,force:true})
}
