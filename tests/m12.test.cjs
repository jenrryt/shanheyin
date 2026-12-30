const {test}=require('node:test')
const assert=require('node:assert/strict')
const {catalog,filterSites,byProvince,areaOptions}=require('../.build/domain/catalog')
const {createJournal}=require('../.build/domain/journal')
const {footprintView,deletionImpact}=require('../.build/domain/visits')
const {personalView,siteView}=require('../.build/app-core/personal')
const {initEditor}=require('../.build/app-core/editor')
const {provinceAt,drawAtlas}=require('../.build/atlas/footprint')
function device(legacy=[]) {
  const store=new Map([['shanheyin:visits:v1',legacy]])
  return createJournal({
    read:k=>structuredClone(store.get(k)??''),
    write:(k,v)=>store.set(k,structuredClone(v))
  },()=>new Date('2026-03-02T00:00:00Z'))
}
function counts(visits,year='') {
  const {stats}=footprintView(visits,year)
  return [stats.siteCount,stats.visitCount,stats.provinceCount,new Set(visits.map(v=>v.siteId)).size]
}
test('T01 联合景区两省可查、两市配对、全国按 ID 去重和别名排序',()=>{
  const all=filterSites('',[])
  const names=area=>filterSites('',[],[],'全部',area).map(s=>s.id)
  assert.deepEqual(names({province:'A省'}),['x','y'])
  assert.deepEqual(names({province:'B省'}),['x'])
  assert.deepEqual(names({province:'陕西',city:'临汾'}),[])
  assert.deepEqual(areaOptions('山西').cities,['','临汾'])
  assert.equal(all.filter(s=>s.id==='hukou').length,1)
  assert.deepEqual(byProvince(filterSites('壶口',[])).map(g=>g.province),['山西','陕西'])
  assert.deepEqual(filterSites('黄山',[]).map(s=>s.id),['huangshan','xidi'])
  assert.deepEqual(filterSites(' 壶 口 ',[],['hukou'],'想去',{province:'陕西',city:'延安'}).map(s=>s.id),['hukou'])
  assert.equal(filterSites('壶口',['hukou'],[],'未去',{province:'山西'}).length,0)
})
test('T02 原生地图选中及空白、视野开关、列表偏移、拒绝定位与重试',()=>{
  let page,offset=0,located=0,fail=false,fit
  global.Page=p=>page=p
  const east={southwest:{longitude:117,latitude:27},northeast:{longitude:123,latitude:31}}
  global.wx={
    createSelectorQuery:()=>({in(){return this},select(){return this},boundingClientRect(cb){cb({width:360});return this},exec(){}}),
    createMapContext:()=>({getRegion:opts=>fail?opts.fail():opts.success(east),includePoints:opts=>{fit=opts}}),
    pageScrollTo:opts=>{offset=opts.scrollTop},showToast(){},
    getLocation:opts=>{located++; if(located===1) opts.fail(); else opts.success({latitude:30,longitude:120}); opts.complete()}
  }
  require('../.build/pages/explore/index')
  page.setData=(patch,cb)=>{Object.assign(page.data,patch);cb?.()}
  const mode=mode=>page.changeMode({currentTarget:{dataset:{mode}}})
  page.onPageScroll({scrollTop:260})
  mode('map')
  assert.equal(located,0)
  assert.equal(page.data.selected,null)
  page.locate()
  assert.equal(fit,undefined)
  assert.equal(page.view.region,east)
  page.selectMarker({detail:{markerId:2}})
  assert.equal(page.data.selected.id,'xihu')
  mode('list')
  assert.equal(offset,260)
  assert.equal(page.data.groups.length,14)
  mode('map')
  assert.equal(page.data.selected.id,'xihu')
  page.lastMarkerTap=0
  page.blankTap()
  assert.equal(page.data.selected,null)
  page.toggleArea()
  mode('list')
  assert.equal(page.data.groups.flatMap(g=>g.items).length,5)
  mode('map')
  page.locate()
  assert.ok(fit.points[0].latitude<30 && fit.points[1].latitude>30)
  fail=true
  page.readView()
  assert.equal(page.data.mapMode,false)
  assert.equal(page.data.mapFailed,true)
  assert.equal(page.data.groups.length,14)
  page.search({detail:{value:'杭州'}})
  assert.equal(page.data.results[0].id,'xihu')
  fail=false
  page.retryMap()
  assert.equal(page.data.mapFailed,false)
  assert.equal(page.data.mapMode,true)
})
test('T03 想去不点亮，跨省到访一次两省，重复到访共享一枚章',async()=>{
  const j=device()
  await j.setWanted('x',true)
  assert.deepEqual(counts(await j.list()),[0,0,0,0])
  await j.record('x','2024-04')
  assert.equal((await j.pull()).wishes.length,0)
  assert.deepEqual(counts(await j.list()),[1,1,2,1])
  assert.equal('province' in await j.get(1),false)
  await j.record('x','2025-02')
  assert.deepEqual(counts(await j.list()),[1,2,2,1])
  assert.equal((await j.get(2)).stampSince,(await j.get(1)).stampSince)
})
test('T04 旧记录省份为空或只选一省均显示两省，编辑保留旧快照字段',async()=>{
  for (const province of ['A省',null,undefined]) {
    const j=device([{siteId:'x',id:1,date:'2025-01',province}])
    const rows=await j.list()
    assert.deepEqual(counts(rows),[1,1,2,1])
    for(const name of ['A省','B省']) {
      const view=footprintView(rows,'2025',name)
      assert.equal(view.places[0].count,1)
      assert.equal(view.entries[0].id,1)
    }
    assert.equal(footprintView(rows).entries.length,1)
    await j.execute({requestId:'e',id:1,version:1,siteId:'x',date:'2025-02'})
    assert.equal((await j.get(1)).province,province)
  }
})
test('T05 跨省删除预览不改变记录，只熄灭没有其他记录的省',async()=>{
  const j=device()
  await j.record('x','2024-01')
  await j.record('y','2024-02')
  const impact=deletionImpact(await j.list(),1)
  assert.match(impact,/B省将不再点亮/)
  assert.doesNotMatch(impact,/A省/)
  assert.deepEqual(counts(await j.list()),[2,2,2,2])
  await j.remove(1)
  assert.deepEqual(counts(await j.list()),[1,1,1,1])
  await j.remove(2)
  assert.deepEqual(counts(await j.list()),[0,0,0,0])
})
test('T06 年份筛选、重复标识、省内次数与全国统计独立',async()=>{
  const j=device()
  for(const date of ['2025-04','2025-09','2026-03']) await j.record('y',date)
  const rows=await j.list()
  assert.deepEqual(counts(rows),[1,3,1,1])
  assert.deepEqual(footprintView(rows).years,['全部年份','2026','2025'])
  const view=footprintView(rows,'2025','A省','y')
  assert.equal(view.places[0].count,2)
  assert.ok(view.entries.every(e=>e.repeated))
  assert.equal(footprintView(rows,'2026').entries[0].repeated,false)
  await j.record('xihu','2025-09')
  const scoped=footprintView(await j.list(),'2025','A省')
  assert.equal(scoped.stats.visitCount,3)
  assert.equal(scoped.entries.length,2)
})
test('T07 到访只允许有效年月，非法日期不能落盘',async()=>{
  const j=device()
  for(const date of ['2024-02','2024-03']) await j.record('x',date)
  for(const date of [null,'','-02','2024','2024-01-01','2024-13','2026-04']) await assert.rejects(j.record('x',date))
  assert.deepEqual(footprintView(await j.list()).entries.map(v=>v.date),['2024-03','2024-02'])
})
test('T08 跨年编辑重算新旧年份、清理无效下钻条件',async()=>{
  const j=device()
  await j.record('x','2025-10')
  await j.execute({requestId:'edit',siteId:'x',id:1,version:1,date:'2026-02'})
  const rows=await j.list()
  const past=footprintView(rows,'2025','A省','x')
  assert.deepEqual(past.provinces,[])
  assert.equal(past.province,'')
  assert.equal(past.entries.length,0)
  assert.deepEqual(footprintView(rows,'2026').provinces,['A省','B省'])
  assert.deepEqual(counts(rows),[1,1,2,1])
})
test('T09 更名旧名可搜，撤牌退出探索，历史可编辑删除、失效收藏可移除',async t=>{
  const site=catalog.get('y'), original=site.name
  t.after(()=>{site.name=original;delete site.aliases;delete site.inactive})
  const j=device(),other=device()
  await j.record('y','2025-01')
  await other.setWanted('y',true)
  site.aliases=[original]
  site.name='新名称'
  assert.equal(filterSites(original,[])[0].name,'新名称')
  assert.equal(siteView('y',await j.pull()).count,1)
  site.inactive=true
  assert.equal(filterSites(original,[]).length,0)
  assert.equal(personalView(await other.pull()).inactive.length,1)
  await other.setWanted('y',false)
  assert.equal((await other.pull()).wishes.length,0)
  await assert.rejects(other.setWanted('y',true))
  assert.throws(()=>initEditor('y'))
  await assert.rejects(j.record('y','2025-03'))
  await j.execute({requestId:'e',id:1,version:1,siteId:'y',date:'2025-02'})
  assert.equal((await j.get(1)).stampSince,1)
  assert.match(footprintView(await j.list()).entries[0].location,/历史景区/)
  assert.deepEqual(counts(await j.list()),[1,1,1,1])
  await j.remove(1)
  assert.equal((await j.list()).length,0)
})
test('足迹画布所有路径坐标有效，命中已点亮省份，边界线与区域分开绘制',()=>{
  let fills=0,strokes=0,points=0
  const ctx={scale(){},translate(){},beginPath(){},closePath(){},fill(){fills++},stroke(){strokes++},
    moveTo(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));points++},
    lineTo(x,y){this.moveTo(x,y)}}
  const canvas={getContext:()=>ctx}
  drawAtlas(canvas,340,280,2,['山西','陕西'],'山西')
  assert.equal(canvas.width,680)
  assert.equal(fills,34)
  assert.equal(strokes,35)
  assert.ok(points>10000)
  assert.equal(provinceAt(3120,1870,['山西','陕西']),'山西')
  assert.equal(provinceAt(2770,2270,['山西','陕西']),'陕西')
  assert.equal(provinceAt(3820,2770,['山西','陕西']),'')
})
