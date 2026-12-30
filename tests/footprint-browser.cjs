const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')

module.exports = async function checkFootprints(browser) {
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(7000)
  const html=readFileSync('.build/shanhe-shiyin.html','utf8')
  await p.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({body:html,contentType:'text/html;charset=utf-8'}):r.abort())
  await p.addInitScript(()=>{
    const visits=Array.from({length:12},(_,i)=>({id:i+1,siteId:'xihu',date:'2025-'+String(i+1).padStart(2,'0')}))
    visits.push({id:13,siteId:'putuo',date:'2025-04'},{id:14,siteId:'huangshan',date:'2025-09'},
      {id:15,siteId:'xidi',date:'2025-07'},{id:16,siteId:'gugong',date:'2024-03'})
    localStorage.setItem('shanhe:m11:local:1',JSON.stringify({current:'a',a:{schemaVersion:2,revision:1,nextId:17,visits,wishes:[]}}))
  })
  await p.goto('http://localhost:3000/#footprints')
  const year=p.locator('[aria-label=足迹年份]')
  const sheet=p.locator('.foot-sheet')
  const stats=()=>p.locator('.stats strong').allTextContents()
  const shot=async name=>{
    if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+name+'.png'})
  }
  await year.selectOption('2025')
  assert.equal(await p.locator('.timeline .entry').count(),15)
  await p.locator('.foot-switch button:last-child').tap()
  assert.equal(await p.locator('.hero').isVisible(),false)
  await p.selectOption('[aria-label=已点亮省份]','浙江')
  assert.match(await p.locator('.foot-head').innerText(),/2025 年 · 去过 2 个景区 · 到访 13 次/)
  assert.deepEqual(await stats(),['4','15','2'])
  for(const [width,height] of [[320,568],[375,667],[393,852],[430,932],[390,844]]) {
    await p.setViewportSize({width,height})
    const panel=await sheet.boundingBox()
    const first=await p.locator('.foot-scroll .place').first().boundingBox()
    const tabs=await p.locator('nav').boundingBox()
    assert.ok(Math.abs(panel.height-height*.45)<1)
    assert.ok(first.y>panel.y && first.y+first.height<=tabs.y && panel.y+panel.height<=tabs.y+1)
    assert.deepEqual(await p.evaluate(()=>[window.scrollY,document.body.scrollWidth]),[0,width])
    if (width===320) await shot('small')
  }
  await shot('zhejiang')
  await p.locator('.place').filter({hasText:'西湖'}).tap()
  await p.locator('.foot-scroll .entry').first().waitFor()
  assert.equal(await p.locator('.foot-scroll .entry').count(),12)
  // 真正派发触摸事件，区分内容滚动和上方标题栏拖动。
  const client=await p.context().newCDPSession(p)
  async function swipe(selector,offset) {
    const box=await p.locator(selector).boundingBox()
    const x=box.x+box.width/2, y=box.y+box.height/2
    const touch=(type,dy)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:y+dy}]})
    await touch('touchStart',0)
    for(let step=1;step<=6;step++) await touch('touchMove',offset*step/6)
    // 松手前短暂停住，避免惯性滚动吞掉下一次轻触。
    await p.waitForTimeout(180)
    await touch('touchEnd')
  }
  await swipe('.foot-scroll',-100)
  await p.waitForFunction(()=>document.querySelector('.foot-scroll').scrollTop>0)
  assert.ok(Math.abs((await sheet.boundingBox()).height-844*.45)<1)
  assert.equal(await p.evaluate(()=>window.scrollY),0)
  await swipe('.foot-head',-105)
  await p.waitForFunction(()=>Math.abs(document.querySelector('.foot-sheet').clientHeight-innerHeight*.82)<1)
  await p.locator('.foot-scroll').evaluate(el=>el.scrollTop=0)
  await shot('expanded')
  await p.locator('.foot-back').tap()
  await p.locator('.place').first().waitFor()
  assert.ok(Math.abs((await sheet.boundingBox()).height-844*.82)<1)
  await swipe('.foot-head',95)
  await sheet.waitFor({state:'detached'})
  assert.equal(await year.inputValue(),'2025')
  await p.locator('.foot-switch button:first-child').tap()
  await p.locator('.timeline .entry').first().waitFor()
  assert.equal(await year.inputValue(),'2025')
  assert.deepEqual(await stats(),['4','15','2'])
  assert.equal(await p.locator('.timeline .entry').count(),15)
  assert.deepEqual(errors,[])
  await p.close()
  console.log('足迹双视图通过，5 种视口首行可见、触摸滚动、展开、返回、下拉关闭和年份保留')
}
