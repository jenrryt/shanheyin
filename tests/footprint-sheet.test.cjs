const {test} = require('node:test')
const assert = require('node:assert/strict')

let definition
global.Page=page=>{ definition=page }
require('../.build/pages/footprints/index')
const visits=[
  {id:1,siteId:'xihu',date:'2025-05'},
  {id:2,siteId:'putuo',date:'2025-04'},
  {id:3,siteId:'xihu',date:'2025-03'},
  {id:4,siteId:'xidi',date:'2025-01'},
  {id:5,siteId:'gugong',date:'2024-08'}
]
function setup() {
  global.wx={getWindowInfo:()=>({windowHeight:800,pixelRatio:2})}
  const page={...definition,data:structuredClone(definition.data),setData(data){Object.assign(this.data,data)}}
  page.update(visits)
  return page
}
const pick=value=>({detail:{value:String(value)}})
const tap=dataset=>({currentTarget:{dataset}})
const touch=clientY=>({touches:[{clientY}],changedTouches:[{clientY}]})

test('足迹默认时间轴，切换、下钻与关闭保留年份，省内统计独立于当年全国统计',()=>{
  const p=setup(), d=p.data
  assert.equal(d.mapMode,false)
  p.chooseYear(pick(1))
  p.changeMode(tap({mode:'map'}))
  assert.equal(d.province,'')
  assert.deepEqual(d.pickerOptions,['请选择省份','浙江','安徽'])
  p.projection={scale:0.1,left:2,top:8}
  p.tapAtlas({changedTouches:[{x:384,y:285}]})
  assert.equal(d.province,'浙江')
  assert.equal(d.places.length,2)
  assert.equal(d.provinceVisits,3)
  p.choosePlace(tap({id:'xihu'}))
  assert.deepEqual(d.entries.map(v=>v.id),[1,3])
  assert.equal(d.stats.visitCount,4)
  p.choosePlace(tap({}))
  assert.equal(d.province,'浙江')
  p.closeSheet()
  assert.equal(d.mapMode,true)
  p.changeMode(tap({mode:'list'}))
  assert.equal(d.year,'2025')
  assert.deepEqual(d.entries.map(v=>v.id),[1,2,3,4])
})

test('足迹面板轻触、取消、上拉、进入记录与下拉关闭',()=>{
  const p=setup(), d=p.data
  p.changeMode(tap({mode:'map'}))
  p.chooseProvince(pick(1))
  p.dragStart(touch(450))
  p.dragMove(touch(370))
  assert.equal(d.height,55)
  p.dragCancel()
  assert.equal(d.height,45)
  p.dragStart(touch(450))
  p.dragEnd(touch(440))
  assert.equal(d.height,45)
  p.dragStart(touch(450))
  p.dragMove(touch(10))
  assert.equal(d.height,82)
  p.dragEnd(touch(10))
  p.choosePlace(tap({id:'xihu'}))
  assert.equal(d.height,82)
  p.dragStart(touch(160))
  p.dragEnd(touch(240))
  assert.equal(d.province,'')
  assert.equal(d.siteId,'')
  assert.equal(d.height,45)
  assert.equal(d.dragging,false)
})

test('旧画布回调失效，绘制失败仍可选省，删空该年后清除无效明细并保留年份',()=>{
  const p=setup(), d=p.data
  const callbacks=[]
  global.wx.createSelectorQuery=()=>({
    in(){return this},select(){return this},fields(_,fn){callbacks.push(fn);return this},exec(){}
  })
  p.changeMode(tap({mode:'map'}))
  p.paint()
  p.changeMode(tap({mode:'list'}))
  p.paint()
  callbacks.shift()(null)
  assert.equal(d.atlasFailed,false)
  p.changeMode(tap({mode:'map'}))
  p.paint()
  callbacks.shift()(null)
  assert.equal(d.atlasFailed,true)
  p.chooseYear(pick(2))
  p.chooseProvince(pick(1))
  p.choosePlace(tap({id:'gugong'}))
  assert.equal(d.province,'北京')
  p.update(visits.slice(0,-1),d.year,d.province,d.siteId)
  assert.equal(d.province,'')
  assert.equal(d.siteId,'')
  assert.equal(d.years[d.yearIndex],'2024')
  assert.equal(d.entries.length,0)
  p.clearYear()
  assert.equal(d.entries.length,4)
})
