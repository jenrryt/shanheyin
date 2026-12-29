const {test} = require('node:test')
const assert = require('node:assert/strict')
const {createJournal} = require('../.build/domain/journal')
const {filterSites, byProvince} = require('../.build/domain/catalog')
const {summarize, deletionImpact, timeline} = require('../.build/domain/visits')
const {siteView} = require('../.build/app-core/personal')

function device() {
  const store = new Map()
  const io = {
    read: k => structuredClone(store.get(k) ?? ''),
    write: (k,v) => store.set(k,structuredClone(v))
  }
  const restart = () => createJournal(io,()=>new Date('2026-03-01T00:00:00Z'))
  return {store,io,restart}
}
const query = (siteId, requestId, date='2024-04', province=null) => ({siteId,requestId,date,province})
const metrics = async j => Object.values(summarize(await j.list()))
const pointer = 'shanheyin:demo:v2:current'

test('M1.1 西湖从空数据到重启、修改同月顺序、逐次删除',async()=>{
  const {restart}=device()
  let j=restart()
  await j.setWanted('xihu',true)
  assert.deepEqual(await metrics(j),[0,0,0])
  await j.execute(query('xihu','1'))
  await j.execute(query('xihu','2','2025-03'))
  j=restart()
  assert.deepEqual(await metrics(j),[1,2,1])
  const view=siteView('xihu',await j.pull())
  assert.equal(view.latest,'2025-03')
  assert.equal(view.wanted,false)
  const old=await j.get(1)
  await j.execute({...query('xihu','3','2025-03'),id:1,version:1,note:'苏堤春晓'})
  j=restart()
  assert.deepEqual(timeline(await j.list()).map(v=>v.id),[2,1])
  const updated=await j.get(1)
  assert.equal(updated.note,'苏堤春晓')
  assert.equal(updated.createdAt,old.createdAt)
  assert.equal(updated.province,'浙江')
  assert.deepEqual(await metrics(j),[1,2,1])
  await j.remove(1)
  assert.deepEqual(await metrics(j),[1,1,1])
  await j.remove(2)
  assert.deepEqual(await metrics(restart()),[0,0,0])
  assert.equal((await j.pull()).wishes.length,0)
})

test('X/Y 联合景区的别名、省份、单条去重和实访地区规则', async()=>{
  const ids = key=>filterSites(key,[]).map(s=>s.id)
  for (const key of ['甲','乙','B 省']) assert.deepEqual(ids(key),['x'])
  assert.deepEqual(ids('A省'),['x','y'])
  assert.equal(byProvince(filterSites('B省',[]))[0].province,'B省')
  assert.equal(ids('').filter(id=>id==='x').length,1)
  const j=device().restart()
  await j.setWanted('x',true)
  await j.execute(query('x','1'))
  assert.deepEqual(await metrics(j),[1,1,0])
  await j.execute({...query('x','2','2025-01','A省'),id:1,version:1})
  assert.deepEqual(await metrics(j),[1,1,1])
  await j.execute(query('x','3','2024-01','B省'))
  assert.deepEqual(await metrics(j),[1,2,2])
  assert.match(deletionImpact(await j.list(),1),/A省将不再点亮/)
  await j.execute(query('y','4'))
  assert.doesNotMatch(deletionImpact(await j.list(),1),/不再点亮/)
  await j.remove(1)
  assert.deepEqual(await metrics(j),[2,2,2])
  await j.remove(2)
  assert.deepEqual(await metrics(j),[1,1,1])
  await j.remove(3)
  assert.deepEqual(await metrics(j),[0,0,0])
})

test('拒绝非法地区、日期、超长文字、换景区编辑、陈旧修改和删除',async()=>{
  const j=device().restart()
  const task=query('x','new')
  for(const invalid of [{province:'浙江'},{date:'2026-04'},{date:'2026'},{note:'🌲'.repeat(501)}]){
    await assert.rejects(j.execute({...task,...invalid}))
  }
  await j.execute({...task,note:'🌲'.repeat(500)})
  const update={...task,requestId:'edit',id:1,version:1}
  await assert.rejects(j.execute({...update,siteId:'y'}))
  await j.execute(update)
  await assert.rejects(j.execute({...update,requestId:'stale'}))
  await assert.rejects(j.remove(1,1))
  assert.equal((await j.get(1)).version,2)
})

test('同一请求连点或重启重试不重复，主动同月新增成功，删除后回放不能复活',async()=>{
  const {restart}=device()
  const j=restart()
  const task=query('y','same')
  assert.deepEqual(await Promise.all([j.execute(task),j.execute(task)]),[1,1])
  assert.equal(await restart().execute(task),1)
  await assert.rejects(j.execute({...task,note:'不同输入'}))
  await j.execute({...task,requestId:'next'})
  assert.deepEqual(await metrics(j),[1,2,1])
  await j.remove(1)
  await assert.rejects(restart().execute(task))
  assert.deepEqual(await metrics(j),[1,1,1])
})

test('首次写入中断、已提交回执丢失、指针缺失均不覆盖已有记录',async()=>{
  const {io,store,restart}=device()
  const save=query('xihu','retry')
  const normal=io.write
  io.write=(k,v)=>{ if(k===pointer && v==='a') throw Error('中断'); normal(k,v) }
  await assert.rejects(restart().execute(save),/中断/)
  assert.deepEqual(await metrics(restart()),[0,0,0])
  io.write=(k,v)=>{ normal(k,v); if(k===pointer) throw Error('回执丢失') }
  await assert.rejects(restart().execute(save),/回执丢失/)
  io.write=normal
  assert.equal(await restart().execute(save),1)
  assert.deepEqual(await metrics(restart()),[1,1,1])
  store.delete(pointer)
  const before=structuredClone(store)
  await assert.rejects(restart().record('y','2024-09'))
  assert.deepEqual(store,before)
})
