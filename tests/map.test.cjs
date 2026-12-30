const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {sites, filterSites} = require('../.build/domain/catalog')
const {clusterPoints, mapView, nationalView, spacing} = require('../.build/domain/map')
const {mapMarkers} = require('../.build/app-core/map-markers')
const region = (west,east,south,north) => ({
  southwest:{longitude:west,latitude:south}, northeast:{longitude:east,latitude:north}
})
const china = region(72,137,2,55)
const east = region(117,123,27,31)
const catalog = filterSites('',[],[],'全部')

test('邻格合并、重算重心、按景区 ID 去重，无标记相互遮盖',()=>{
  const points = Array.from({length:400},(_,i)=>({id:String(i), x:i*53%370, y:i*67%590}))
  const groups = clusterPoints([...points,...points],p=>[p.x,p.y])
  assert.equal(groups.flatMap(g=>g.sites).length,400)
  for (const [i,a] of groups.entries()) {
    for (const b of groups.slice(i+1)) assert.ok(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))>=spacing)
    for (const key of ['x','y']) {
      const mean = a.sites.reduce((sum,p)=>sum+p[key],0)/a.sites.length
      assert.ok(Math.abs(a[key]-mean)<1e-8)
    }
  }
})

test('全国和局部视野的聚合数字加单点等于可见景区数，筛选后使用独立图钉',()=>{
  assert.equal(mapView(east,0),undefined)
  for (const width of [290,360,600,1024]) {
    const {members,markers} = mapMarkers(catalog,'huangshan',mapView(china,width))
    assert.deepEqual(Object.values(members).flat().sort(),sites.map(s=>s.id).sort())
    for (const m of markers) {
      const count = members[m.id].length
      if(count>1) assert.ok(m.iconPath.endsWith('-'+count+'.png'))
      else assert.match(m.iconPath,/pin-default.png$/)
      assert.equal(m.callout,undefined)
    }
  }
  const visible = mapMarkers(catalog,'',mapView(east,360))
  assert.deepEqual(Object.values(visible.members).flat().sort(),['huangshan','putuo','wuyishan','xidi','xihu'])
  const {markers} = mapMarkers(filterSites('杭州',['xihu'],[],'去过'),'',nationalView)
  assert.match(markers[0].iconPath,/pin-seen.png$/)
  assert.match(mapMarkers(filterSites('杭州',[],['xihu'],'想去'),'',nationalView).markers[0].iconPath,/pin-wanted.png$/)
  for(const color of ['default','seen','wanted']){
    const files = ['pin-'+color]
    if(color==='default') for(let n=2;n<=sites.length;n++) files.push('cluster-'+color+'-'+n)
    for(const name of files){
      const png = fs.readFileSync('miniprogram/assets/map/'+name+'.png')
      assert.equal(png.readUInt32BE(16),name.startsWith('pin')?84:120)
    }
  }
})

test('原生地图点击聚合、缩放拆分、单点选中、忽略过期视野、复位及重合候选',()=>{
  let page, fit
  const callbacks = []
  global.Page = p=>{page=p}
  global.wx = {
    createSelectorQuery:()=>({
      in(){return this},select(){return this},
      boundingClientRect(fn){fn({width:360});return this},exec(){}
    }),
    createMapContext:()=>({
      getRegion({success}){ callbacks.push(success) },
      includePoints(options){ fit=options }
    })
  }
  require('../.build/pages/explore/index')
  page.setData = (patch,cb)=>{Object.assign(page.data,patch);cb?.()}
  const mode = mode=>page.changeMode({currentTarget:{dataset:{mode}}})
  const end = ()=>page.regionChanged({type:'end',detail:{}})
  const tap = site=>page.selectMarker({detail:{markerId:Number(Object.keys(page.data.members).find(i=>page.data.members[i].includes(site)))}})
  mode('map')
  callbacks.shift()(china)
  assert.equal(page.data.selected,null)
  assert.ok(page.data.markers.every(m=>!m.iconPath.includes('cluster-seen')))
  tap('xihu')
  assert.equal(fit.points.length,5)
  end()
  page.regionChanged({type:'regionchange',detail:{type:'end'}})
  callbacks.pop()(east)
  callbacks.shift()(china)
  assert.equal(Object.values(page.data.members).flat().length,5)
  tap('xihu')
  assert.equal(page.data.selected.id,'xihu')
  assert.equal(page.data.results.length,16)
  mode('list')
  mode('map')
  assert.deepEqual(page.data.initialPoints,[east.southwest,east.northeast])
  callbacks.shift()(east)
  tap('huangshan')
  assert.equal(fit.points.length,2)
  end()
  callbacks.shift()(east)
  assert.equal(page.data.candidates.length,2)
  page.chooseCandidate({currentTarget:{dataset:{id:'xidi'}}})
  assert.equal(page.data.selected.id,'xidi')
  assert.equal(page.data.candidates.length,0)
  page.resetMap()
  fit.success()
  callbacks.shift()(china)
  assert.equal(Object.values(page.data.members).flat().length,16)
  tap('xihu')
  fit.fail()
  assert.equal(page.data.candidates.length,5)
  page.data.results=page.data.results.map(s=>({...s,longitude:118,latitude:30}))
  page.setData(mapMarkers(page.data.results,'',nationalView))
  tap('xihu')
  assert.equal(page.data.candidates.length,16)
})
