// 检查真实 WXML 生成的节点、绑定和 WXSS 编译。wx 平台接口由内存替身提供。
const mp = require('miniprogram-compiler')
const assert = require('node:assert/strict')
const path = require('node:path')
const root = path.resolve('miniprogram')
global.window = {}
const template = new Function('global',mp.wxmlToJs(root))({})
new Function('global',mp.wxssToJs(root))
const store = new Map()
global.wx = {
  getStorageSync:k=>structuredClone(store.get(k) ?? ''),
  setStorageSync:(k,v)=>store.set(k,structuredClone(v)),
  enableAlertBeforeUnload(){}, disableAlertBeforeUnload(o){o?.complete?.()},
  navigateBack(){}, setNavigationBarTitle(){}
}
const {journal} = require('../.build/services/journal')
function mount(name) {
  let page
  global.Page = p=>{page=p}
  const file = require.resolve('../.build/pages/'+name+'/index')
  delete require.cache[file]
  require(file)
  page.setData = patch=>Object.assign(page.data,patch)
  const render = template('pages/'+name+'/index.wxml')
  function nodes() {
    const result=[]
    function walk(node){
      if (typeof node==='string') return
      result.push(node)
      for (const [key,handler] of Object.entries(node.attr ?? {})) {
        if (/^(bind|catch)/.test(key)) assert.equal(typeof page[handler],'function',name+' '+handler)
      }
      node.children?.forEach(walk)
    }
    walk(render(page.data))
    return result
  }
  return { page, nodes, text:()=>JSON.stringify(nodes().map(n=>n.children?.filter(c=>typeof c==='string'))) }
}
;(async()=>{
  const explore=mount('explore')
  await explore.page.onShow()
  assert.match(explore.text(),/西湖风景名胜区/)
  assert.equal(explore.nodes().find(n=>n.tag==='wx-landscape').attr.compact,true)
  assert.equal(explore.nodes().filter(n=>n.attr?.bindtap==='openVisit').length,18)
  explore.page.changeMode({currentTarget:{dataset:{mode:'map'}}})
  const map=explore.nodes().find(n=>n.tag==='wx-map').attr
  assert.equal(map.bindregionchange,'regionChanged')
  assert.ok(map.markers.length < 16)
  assert.equal(map.markers.reduce((n,m)=>n+explore.page.data.members[m.id].length,0),16)
  assert.equal(explore.nodes().some(n=>n.tag==='wx-landscape'),false)
  const toolbar=explore.nodes().find(n=>n.attr?.class==='toolbar')
  assert.deepEqual(toolbar.children.map(n=>n.attr.class),['search','modes'])
  assert.equal(explore.nodes().filter(n=>n.attr?.bindtap==='openVisit').length,0)
  explore.page.showCandidates(['huangshan','xidi'])
  assert.equal(explore.nodes().filter(n=>n.attr?.bindtap==='chooseCandidate').length,2)
  assert.equal(explore.nodes().filter(n=>n.attr?.bindtap==='openVisit').length,0)
  explore.page.chooseCandidate({currentTarget:{dataset:{id:'xidi'}}})
  assert.equal(explore.nodes().find(n=>n.attr?.bindtap==='openVisit').attr['data-id'],'xidi')
  const blank=mount('footprints')
  await blank.page.onShow()
  assert.match(blank.text(),/还没有足迹/)
  await journal.setWanted('x',true)
  const me=mount('me')
  await me.page.onShow()
  assert.match(me.text(),/联合景区 X/)
  const edit=mount('visit')
  await edit.page.onLoad({site:'x'})
  const saveDisabled=()=>edit.nodes().find(n=>n.attr?.bindtap==='save').attr.disabled
  assert.equal(saveDisabled(),true)
  assert.doesNotMatch(edit.text(),/暂不确定|实际到访省份/)
  edit.page.chooseDate({detail:{value:'2024-04'}})
  edit.page.noteInput({detail:{value:'春日踏青'}})
  assert.equal(saveDisabled(),false)
  assert.ok(edit.nodes().find(n=>n.tag==='wx-visit-picker').attr.value==='2024-04')
  await edit.page.save()
  await me.page.onShow()
  assert.doesNotMatch(me.text(),/联合景区 X/)
  const footprints=mount('footprints')
  await footprints.page.onShow()
  assert.match(footprints.text(),/春日踏青/)
  assert.match(footprints.text(),/B省/)
  assert.equal(footprints.nodes().find(n=>n.attr?.bindtap==='edit').attr['data-visit'],1)
  assert.equal(footprints.page.data.stats.provinceCount,2)
  assert.equal(footprints.nodes().some(n=>n.tag==='wx-canvas'),false)
  assert.equal(footprints.nodes().some(n=>n.tag==='wx-landscape'),true)
  const mode=mode=>footprints.page.changeMode({currentTarget:{dataset:{mode}}})
  mode('map')
  assert.equal(footprints.nodes().some(n=>n.tag==='wx-landscape'),false)
  assert.equal(footprints.nodes().some(n=>n.attr?.bindtap==='edit'),false)
  assert.equal(footprints.nodes().find(n=>n.tag==='wx-canvas').attr.id,'atlas')
  footprints.page.chooseYear({detail:{value:'1'}})
  footprints.page.chooseProvince({detail:{value:'2'}})
  assert.equal(footprints.page.data.province,'B省')
  assert.equal(footprints.nodes().find(n=>n.tag==='wx-scroll-view').attr.scrollY,true)
  assert.equal(footprints.nodes().some(n=>n.attr?.bindtap==='closeSheet'),true)
  assert.equal(footprints.nodes().find(n=>n.attr?.bindtap==='choosePlace').attr['data-id'],'x')
  footprints.page.choosePlace({currentTarget:{dataset:{id:'x'}}})
  assert.match(footprints.text(),/春日踏青/)
  assert.equal(footprints.page.data.year,'2024')
  footprints.page.choosePlace({currentTarget:{dataset:{}}})
  assert.equal(footprints.page.data.province,'B省')
  footprints.page.closeSheet()
  assert.equal(footprints.nodes().some(n=>n.tag==='wx-scroll-view'),false)
  mode('list')
  assert.equal(footprints.page.data.year,'2024')
  assert.equal(footprints.nodes().find(n=>n.attr?.bindtap==='edit').attr['data-visit'],1)
  const site=mount('site')
  site.page.onLoad({id:'x'})
  await site.page.onShow()
  assert.match(site.text(),/春日踏青/)
  assert.equal(site.nodes().find(n=>n.attr?.bindtap==='toggleWish').attr.disabled,true)
  const single=mount('visit')
  await single.page.onLoad({site:'xihu'})
  assert.doesNotMatch(single.text(),/实际到访省份/)
  console.log('微信模板编译及五页渲染通过，含事件绑定、地图卡片、表单和保存后的页面联动')
})()
