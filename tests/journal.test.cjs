const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { addVisit, summarize, localMonth } = require('../.build/domain/visits')
const { journal } = require('../.build/services/journal')
const date = '2024-02'
let storage, confirmed, toast, url, returned, warned
beforeEach(() => {
  storage = new Map()
  confirmed = true
  toast = ''
  returned = 0
  warned = false
  global.wx = {
    navigateTo: o => { url = o.url },
    navigateBack: o => { returned++; o?.success?.() },
    setNavigationBarTitle() {},
    enableAlertBeforeUnload() { warned = true },
    disableAlertBeforeUnload(o) { warned = false; o?.complete?.() },
    getStorageSync: key => storage.has(key) ? structuredClone(storage.get(key)) : '',
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    showToast: ({ title }) => { toast = title },
    showModal: ({ success }) => success({ confirm: confirmed })
  }
})

test('年月按北京时间，拒绝精确到日、非法年月、未来月份和未知景区', () => {
  assert.equal(localMonth(new Date('2024-02-29T15:59:59Z')), date)
  assert.equal(localMonth(new Date('2024-02-29T16:00:00Z')), '2024-03')
  for (const bad of [null,undefined,'','2024','2024-','2024-02-29', '2024-13', '2024-00', '2024-03', '2024-2', '1899-12']) {
    assert.throws(() => addVisit([], 'xihu', bad, date))
  }
  assert.throws(() => addVisit([], 'unknown', date, date))
})

test('重复到访只增加次数，删除指定记录后重新计算', async () => {
  assert.deepEqual(await journal.list(), [])
  await journal.record('xihu', date)
  await journal.record('xihu', date)
  await journal.record('huangshan', date)
  const visits = await journal.list()
  assert.deepEqual(summarize(visits), { siteCount: 2, visitCount: 3, provinceCount: 2 })
  await journal.remove(visits[0].id)
  assert.deepEqual(await journal.list(), visits.slice(1))
  await journal.remove(visits[1].id)
  assert.deepEqual(summarize(await journal.list()), { siteCount: 1, visitCount: 1, provinceCount: 1 })
})

test('异常存储不会被覆盖，写入失败会传给页面', async () => {
  await journal.record('xihu', date)
  const key = [...storage.keys()][0]
  storage.set(key, { broken: true })
  await assert.rejects(journal.record('xihu', date))
  await assert.rejects(journal.remove(1))
  assert.deepEqual(storage.get(key), { broken: true })
  storage.clear()
  wx.setStorageSync = () => { throw Error('full') }
  await assert.rejects(journal.record('xihu', date), /full/)
})

function loadPage(name) {
  let page
  global.Page = options => { page = options }
  const path = require.resolve('../.build/pages/' + name + '/index')
  delete require.cache[path]
  require(path)
  page.setData = data => Object.assign(page.data, data)
  return page
}

test('搜索、取消、保存、切换足迹、倒序展示和确认删除', async () => {
  const explore = loadPage('explore')
  const footprints = loadPage('footprints')
  await explore.onShow()
  const toggle = name => explore.toggleProvince({currentTarget:{dataset:{name}}})
  toggle('安徽')
  toggle('浙江')
  toggle('安徽')
  assert.deepEqual(explore.data.folded, {安徽:false,浙江:true})
  explore.changeMode({ currentTarget: { dataset: { mode: 'map' } } })
  assert.equal(explore.data.mapMode, true)
  assert.equal(Object.values(explore.data.members).flat().length, 15)
  assert.ok(explore.data.markers.length < 15)
  explore.search({ detail: { value: ' 杭州 ' } })
  assert.deepEqual(explore.data.results.map(s => s.id), ['xihu'])
  assert.equal(explore.data.markers.length, 1)
  assert.ok(!explore.data.folded['浙江'])
  assert.equal(explore.data.markers[0].id, 2)
  explore.selectMarker({ detail: { markerId: 2 } })
  assert.equal(explore.data.selected.id, 'xihu')
  const event = { currentTarget: { dataset: { id: 'xihu' } }, detail: { value: date } }
  // 模拟器在下一轮事件处理时读取异步弹窗回调的结果。
  const settle = () => new Promise(resolve => setImmediate(resolve))
  explore.openVisit(event)
  assert.equal(url,'/pages/visit/index?site=xihu')
  const editor = loadPage('visit')
  await editor.onLoad({site:'xihu'})
  assert.equal(editor.data.valid,false)
  editor.chooseDate(event)
  confirmed = false
  editor.cancel()
  assert.equal(returned,0)
  assert.equal(storage.size, 0)
  await Promise.all([editor.save(),editor.save()])
  assert.equal(returned,1)
  await explore.onShow()
  assert.equal(toast, '已记入足迹')
  assert.equal(explore.data.results[0].visited, true)
  await journal.record('huangshan', '2020-01')
  await footprints.onShow()
  assert.deepEqual(footprints.data.entries.map(v => v.date), [date, '2020-01'])
  await footprints.toggleSample()
  assert.equal(footprints.data.stats.visitCount, 5)
  assert.equal(footprints.data.stats.siteCount, 4)
  assert.equal((await journal.list()).length, 2)
  await footprints.toggleSample()
  const selected = { currentTarget: { dataset: { id: footprints.data.entries[0].id } } }
  confirmed = false
  footprints.remove(selected)
  await settle()
  assert.equal(footprints.data.stats.visitCount, 2)
  confirmed = true
  footprints.remove(selected)
  await settle()
  assert.equal(footprints.data.stats.visitCount, 1)
  await explore.onShow()
  assert.equal(explore.data.results[0].visited, false)
})

test('旧到访记录按月展示，新增记录不补日、不覆盖旧日期', async () => {
  const { timeline } = require('../.build/domain/visits')
  const key = 'shanheyin:visits:v1'
  storage.set(key, [{ id: 1, siteId: 'xihu', date: '2024-02-29' }])
  await journal.record('gugong', '2024-02')
  await journal.record('huangshan', '2025-01')
  const rows = timeline(await journal.list())
  assert.deepEqual(rows.map(e => e.date), ['2025-01', '2024-02', '2024-02'])
  assert.deepEqual(rows.map(e => e.showYear), [true, true, false])
  assert.deepEqual((await journal.list()).map(e => e.date), ['2024-02-29','2024-02','2025-01'])
  assert.deepEqual(storage.get(key).map(e => e.date), ['2024-02-29'])
  storage.clear()
  storage.set(key, [{ id: 1, siteId: 'xihu', date: '2023-02-29' }])
  await assert.rejects(journal.list())
})

test('U02 与 S05：收藏倒序、幂等、首次到访移除、删完不恢复', async () => {
  const { personalView, siteView } = require('../.build/app-core/personal')
  const { filterSites } = require('../.build/domain/catalog')
  await Promise.all([journal.setWanted('xihu',true),journal.setWanted('gugong',true)])
  await journal.setWanted('xihu',true)
  const view = personalView(await journal.pull())
  assert.deepEqual(view.wanted,['gugong','xihu'])
  assert.equal(view.stats.visitCount,0)
  assert.deepEqual(filterSites('杭州',view.visited,view.wanted,'想去').map(s=>s.id),['xihu'])
  assert.equal(filterSites('杭州',view.visited,view.wanted,'未去').length,0)
  await journal.record('xihu',date)
  assert.deepEqual(personalView(await journal.pull()).wanted,['gugong'])
  await assert.rejects(journal.setWanted('xihu',true))
  await journal.record('xihu','2024-05')
  const data = await journal.pull()
  assert.equal(siteView('xihu',data).latest,'2024-05')
  assert.deepEqual(siteView('xihu',data).records.map(r=>r.date),['2024-05',date])
  assert.deepEqual(personalView(data).stats,{siteCount:1,visitCount:2,provinceCount:1})
  for (const v of data.visits) await journal.remove(v.id)
  assert.deepEqual(personalView(await journal.pull()).wanted,['gugong'])
  await journal.setWanted('gugong',false)
  assert.deepEqual((await journal.pull()).wishes,[])
})

test('U02：已失效想去独立显示，仍可移除',async()=>{
  const { personalView } = require('../.build/app-core/personal')
  await journal.setWanted('xihu',true)
  const prefix = 'shanheyin:demo:v2:'
  const active = storage.get(prefix + storage.get(prefix+'current'))
  active.wishes.push({siteId:'old',name:'旧名',wantedAt:123})
  const me = loadPage('me')
  await me.onShow()
  assert.equal(me.data.inactive[0].name,'旧名')
  assert.equal(me.data.active.length,1)
  await me.removeWish({currentTarget:{dataset:{id:'old'}}})
  assert.equal(personalView(await journal.pull()).inactive.length,0)
})

test('切换指针失败或备用槽损坏时保留原收藏，重启后可重试',async()=>{
  const { createJournal } = require('../.build/domain/journal')
  const prefix = 'shanheyin:demo:v2:'
  await journal.setWanted('xihu',true)
  const restart = () => createJournal({read: wx.getStorageSync, write: wx.setStorageSync})
  const write = wx.setStorageSync
  wx.setStorageSync = (key,value) => {
    if (key === prefix + 'current') throw Error('interrupted')
    write(key,value)
  }
  await assert.rejects(journal.record('xihu',date), /interrupted/)
  const original = await restart().pull()
  assert.equal(original.visits.length,0)
  assert.equal(original.wishes[0].siteId,'xihu')
  wx.setStorageSync = key => write(key, {})
  await assert.rejects(journal.record('xihu',date))
  assert.deepEqual(await restart().pull(),original)
  wx.setStorageSync = write
  await journal.record('xihu',date)
  await journal.record('xihu','2025-02')
  const data = await restart().pull()
  assert.equal(data.wishes.length,0)
  assert.deepEqual(data.visits.map(v=>v.date),[date,'2025-02'])
})

test('原生选择器只传递有效年月', () => {
  let picker
  global.Component = definition => {
    picker = { ...definition.methods, data: definition.data }
  }
  require('../.build/components/visit-picker/index')
  picker.setData = patch => Object.assign(picker.data, patch)
  const received = []
  picker.triggerEvent = (name, detail) => received.push([name, detail.value])
  for (const value of [null,'','2024','2024-15','2024-02-01','9999-12',date]) {
    picker.choose({ detail: { value } })
  }
  assert.deepEqual(received,[['chosen',date]])
})

test('从原生详情取消保存保留想去，第一次保存后清单和详情同时更新', async () => {
  await journal.setWanted('xihu',true)
  const site = loadPage('site')
  site.onLoad({ id: 'xihu' })
  await site.onShow()
  const event = { detail: { value: date } }
  assert.equal(site.data.site.wanted,true)
  site.openVisit({currentTarget:{dataset:{id:'xihu'}}})
  assert.equal(url,'/pages/visit/index?site=xihu')
  const editor = loadPage('visit')
  await editor.onLoad({site:'xihu'})
  editor.chooseDate(event)
  assert.equal(warned,true)
  editor.cancel()
  assert.equal(warned,false)
  assert.equal(returned,1)
  assert.equal((await journal.pull()).wishes.length,1)
  const retry=loadPage('visit')
  await retry.onLoad({site:'xihu'})
  retry.chooseDate(event)
  await retry.save()
  await site.onShow()
  assert.equal(site.data.site.count,1)
  assert.equal(site.data.site.wanted,false)
  assert.equal((await journal.pull()).wishes.length,0)
})

test('探索和搜索结果按省归类', () => {
  const { byProvince, filterSites } = require('../.build/domain/catalog')
  const groups = byProvince(filterSites('',[]))
  assert.equal(groups.length,11)
  assert.deepEqual(groups[0].items.map(s=>s.id),['huangshan','xidi'])
  assert.deepEqual(byProvince(filterSites('杭州',[])).map(g=>g.province),['浙江'])
})

test('年月必填，拒绝时保留想去，删除首条记录仍保留原得章顺序',async()=>{
  await journal.setWanted('xihu',true)
  for (const missing of [null,undefined,'','2024','2024-00']) {
    await assert.rejects(journal.record('xihu', missing))
  }
  assert.equal((await journal.pull()).wishes.length,1)
  await journal.record('xihu',date)
  await journal.record('huangshan',date)
  await journal.record('xihu','2023-12')
  await journal.remove(1)
  assert.equal((await journal.list())[1].stampSince,1)
  await journal.remove(3)
  await journal.record('xihu',date)
  assert.equal((await journal.list())[1].stampSince,4)
})

test('原生端实访地补选、跨年编辑、超限保留、写满重试和只读示例',async()=>{
  const editor=loadPage('visit')
  await editor.onLoad({site:'x'})
  assert.deepEqual(editor.data.editor.choices,['A省','B省'])
  editor.chooseDate({detail:{value:'2024-11'}})
  editor.noteInput({detail:{value:'山'.repeat(501)}})
  assert.equal(editor.data.excess,1)
  await editor.save()
  assert.equal((await journal.list()).length,0)
  assert.equal(editor.data.draft.note.length,501)
  editor.noteInput({detail:{value:'秋天的山谷'}})
  const write=wx.setStorageSync
  wx.setStorageSync=()=>{throw Error('quota')}
  await editor.save()
  assert.equal(editor.data.draft.note,'秋天的山谷')
  assert.match(editor.data.error,/重试/)
  const originalRequest = editor.command.requestId
  wx.setStorageSync=write
  await editor.save()
  assert.equal(editor.command.requestId,originalRequest)
  const list=loadPage('footprints')
  await list.onShow()
  assert.equal(list.data.stats.provinceCount,0)
  const event = {currentTarget:{dataset:{visit:1}}}
  list.edit(event)
  assert.equal(url,'/pages/visit/index?visit=1')
  const edit=loadPage('visit')
  await edit.onLoad({visit:'1'})
  assert.equal(edit.data.dirty,false)
  assert.equal(edit.data.draft.note,'秋天的山谷')
  edit.chooseProvince({currentTarget:{dataset:{province:'B省'}}})
  edit.chooseDate({detail:{value:'2025-04'}})
  await edit.save()
  await list.onShow()
  assert.deepEqual(list.data.stats,{siteCount:1,visitCount:1,provinceCount:1})
  assert.equal(list.data.entries[0].location,'B省')
  assert.equal(list.data.entries[0].year,'2025')
  assert.equal(list.data.entries[0].id,1)
  await list.toggleSample()
  url=''
  list.edit(event)
  assert.equal(url,'')
})

test('原生端旧记录仅年时须补月份，取消不改原值',async()=>{
  storage.set('shanheyin:visits:v1',[{id:8,siteId:'xihu',date:'2020'}])
  const editor=loadPage('visit')
  await editor.onLoad({visit:'8'})
  assert.equal(editor.data.draft.date,'2020')
  editor.noteInput({detail:{value:'旧游'}})
  await editor.save()
  assert.equal((await journal.get(8)).date,'2020')
  editor.cancel()
  assert.equal(storage.size,1)
  const edit=loadPage('visit')
  await edit.onLoad({visit:'8'})
  edit.chooseDate({detail:{value:'2020-09'}})
  await edit.save()
  assert.equal((await journal.get(8)).date,'2020-09')
  assert.equal(storage.get('shanheyin:visits:v1')[0].date,'2020')
})
