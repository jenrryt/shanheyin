import { sites } from '../miniprogram/domain/catalog'
import { summarize, visitProvinces } from '../miniprogram/domain/visits'
import { china } from './map'
import { accounts, activeId, archive, closeAccount, login, logout, session, temporary } from './demo'

export function element(tag,cls,text) {
  const el = document.createElement(tag)
  el.className = cls
  if (text) el.textContent=text
  return el
}
const el=element
export function button(label,fn,cls='') {
  const b=el('button',cls,label)
  b.type='button'
  b.onclick=fn
  return b
}
const icons = {
  star:'M12 3l3 6 6.7 1-4.8 4.7 1.1 6.5-6-3.1-6 3.1 1.1-6.5L2.3 10 9 9z',
  book:'M4 3h15v18H4z M8 3v18 M11 9l2-3 2 3-2 3z',
  poster:'M4 3h16v18H4z M5 16l5-5 3 3 2-2 5 5 M15 8h1',
  file:'M4 15v5h16v-5 M12 3v12m-5-5 5 5 5-5',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  list:'M4 4h16v16H4z M8 9h8 M8 14h6',
  user:'M4 21a8 8 0 0 1 16 0 M12 11a4 4 0 1 1 0-8 4 4 0 1 1 0 8'
}
function icon(type) {
  const box=el('span','symbol')
  box.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[type]+'"/></svg>'
  return box
}
function row(type,label,sub,fn) {
  const b=button('',fn,'menu-row')
  b.append(icon(type),el('span','',label),el('small','',sub),el('span','arrow','›'))
  return b
}
const popup=document.createElement('dialog')
popup.className='sheet'
document.body.append(popup)
function hide() { popup.close(); popup.replaceChildren() }
function sheet(title,description,back) {
  const head=el('div','sheet-title')
  if(back) head.append(button('‹ 返回',back,'flat'))
  const x=button('×',hide,'dismiss')
  x.setAttribute('aria-label','关闭')
  head.append(el('h2','',title),x)
  popup.setAttribute('aria-label',title)
  popup.replaceChildren(head)
  if(description) popup.append(el('p','explain',description))
  if(!popup.open) popup.showModal()
  popup.scrollTop=0
  return popup
}
function pair(cancel,accept,fn,back=hide,danger=false) {
  const actions=el('div','actions')
  actions.append(button(cancel,back),button(accept,fn,danger?'danger':'primary'))
  popup.append(actions)
}
export function profileUI(app) {
  let syncFailed=false, failExport=false, conflict=false, task
  const reset = () => {
    hide()
    task=null
    syncFailed=failExport=conflict=false
  }
  function signIn(resume, switching=false) {
    sheet(switching?'切换演示账号':'微信登录演示',
      '正式版将用微信身份保存想去、到访和私人照片，方便换设备后找回。无需头像与手机号。此处仅模拟登录，不连接微信。')
    for(const id of Object.keys(accounts)) {
      const hint=id==='A'?'初始含旅行样例':'初始为空'
      const b=row('user',accounts[id],app.id===id?'当前账号':hint,async()=>{
        try {
          login(id)
          const loaded = await app.changeUser()
          if (loaded && resume) resume()
        } catch { sheet('登录失败','请检查浏览器存储权限后重试。') }
      })
      b.disabled=app.id===id
      popup.append(b)
    }
    popup.append(button('取消',hide,'wide'))
  }
  function stamps() {
    const unlocked=new Map()
    for(const visit of app.visits) {
      if(!unlocked.has(visit.siteId)) unlocked.set(visit.siteId,visit.stampSince ?? visit.id)
    }
    return [...unlocked].sort((a,b)=>b[1]-a[1]).map(([id])=>sites.find(s=>s.id===id)).filter(Boolean)
  }
  function album() {
    const items=stamps()
    sheet('我的印章册','全部年份 · '+items.length+' 枚。首次保存到访就能得章，重复到访不会重复发章。')
    const grid=el('div','seal-grid')
    for(const site of items) {
      const b=button('',()=>{hide();app.showSite(site.id)},'seal-button')
      const seal=el('span','seal-art')
      seal.innerHTML='<svg viewBox="0 0 80 48"><circle cx="57" cy="13" r="7" fill="currentColor" stroke="none"/><path d="M4 38L28 8l18 21 8-9 22 18M15 38l13-17 8 9m-29 8h66M23 44h34"/></svg>'
      seal.append(el('strong','',site.label))
      b.append(seal,el('small','',site.name))
      grid.append(b)
    }
    if(!items.length) popup.append(el('p','blank','去探索页记一次到访，点亮第一枚印章。'),
      button('去探索',()=>{ hide(); location.hash='explore' },'wide primary'))
    popup.append(grid)
  }
  function poster() {
    if (!app.visits.length) {
      sheet('足迹海报','还没有到访记录。记一次到访后，就可以生成足迹海报。')
      popup.append(button('去探索',()=>{ hide(); location.hash='explore' },'wide primary'))
      return
    }
    sheet('足迹海报','先选择范围。海报不会包含昵称、照片、随手记或具体到访年月。')
    const range=el('select','wide')
    range.setAttribute('aria-label','海报年份')
    range.add(new Option('全部年份',''))
    for(const year of [...new Set(app.visits.map(v=>v.date.slice(0,4)))].sort().reverse()) range.add(new Option(year+' 年',year))
    const paper=el('div','poster')
    function render() {
      const rows=app.visits.filter(v=>v.date.startsWith(range.value))
      const {siteCount,visitCount,provinceCount}=summarize(rows)
      const regions=rows.flatMap(visitProvinces).filter(Boolean)
      const map=el('div','poster-map')
      map.innerHTML=china(regions)
      const metrics=el('div','metrics')
      for(const [name,total] of [['到访景区',siteCount],['到访次数',visitCount],['点亮省份',provinceCount]]) {
        const cell=el('div','')
        cell.append(el('strong','',String(total)),el('small','',name))
        metrics.append(cell)
      }
      paper.replaceChildren(el('h2','','山河拾印'),el('small','',range.selectedOptions[0].text),map,metrics)
    }
    range.onchange=render
    render()
    popup.append(range,paper,el('small','notice','地图仅供交互评审，确认后不会实际发送。'))
    pair('取消','模拟分享',()=>{
      sheet('分享确认','确认分享当前预览的海报？仅演示操作，不会发送给任何人。')
      pair('取消','确认演示',()=>{ hide(); app.notify('演示结束，未发送') })
    })
  }
  function exportScreen(back) {
    sheet('导出我的数据','生成本机演示 ZIP，包含想去清单、到访年月、地区、随手记和关联照片示例。下载后请妥善保存。',back)
    pair('取消','生成导出包',async()=>{
      const owner=app.id, journal=session(owner)
      const request={}
      task=request
      sheet('正在生成','正在核对记录和附件…')
      const status=el('progress','wide')
      popup.append(status)
      try {
        const version=journal.revision()
        await new Promise(r=>setTimeout(r,650))
        if(task!==request || !status.isConnected || !popup.open) return
        if(failExport) { failExport=false; throw Error() }
        const data=await journal.pull()
        const blob=archive(owner,data.visits,data.wishes)
        const expires=Date.now()+86400000
        sheet('导出包已生成','仅限当前演示账号下载。24 小时内有效，数据变化后请重新生成。',back)
        const download=button('下载 ZIP',()=>{
          try {
            if(task!==request || Date.now()>=expires || version!==journal.revision()) throw Error()
            const link=el('a','')
            link.download='山河拾印-演示数据.zip'
            link.href=URL.createObjectURL(blob)
            link.click()
            setTimeout(()=>URL.revokeObjectURL(link.href),30000)
          } catch { retry() }
        },'wide primary')
        popup.append(download,el('small','explain','如内嵌预览禁止下载，请下载 HTML 后用浏览器打开。'))
      } catch { if(task===request) retry() }
      function retry(){
        sheet('导出失败或已失效','请检查当前账号和数据，重新生成。')
        pair('取消','重试',()=>exportScreen(back))
      }
    })
  }
  function cancelAccount(){
    const owner=app.id
    sheet('注销演示账号','将删除本机「'+accounts[owner]+'」的想去清单、到访、印章、关联照片和导出任务。不会影响真实微信账号。建议先导出。')
    popup.append(button('先导出我的数据',()=>exportScreen(cancelAccount),'wide'))
    pair('取消','继续注销',()=>{
      sheet('再次确认注销','此操作不可撤销。正式版计划在 7 天内清理在线数据及附件。重新登录此演示账号将从空白开始，旧的下载任务失效。')
      pair('取消','确认注销',async()=>{
        try {
          closeAccount(owner)
          await app.changeUser()
          app.notify('演示账号已注销')
        } catch {sheet('注销失败','请检查当前账号后重试。')}
      },hide,true)
    },hide,true)
  }
  function controls() {
    sheet('账号与演示设置','只在本浏览器模拟账号与设备，不连接微信或云端。切换账号后将清除当前视图。')
    popup.append(row('user','切换账号','',()=>signIn(null,true)),
      row('list','模拟换设备','重新登录',()=>{logout();app.changeUser()}),
      row('file','模拟同步失败','保留上次内容',()=>{syncFailed=true;hide();app.draw()}),
      row('list','模拟版本冲突','下次保存到访',()=>{conflict=true;hide();app.notify('下次记录到访时模拟冲突')}),
      row('file','模拟导出失败','可重试',()=>{failExport=true;exportScreen()}),
      button('退出演示登录',()=>{logout();app.changeUser()},'wide'))
  }
  function render(root) {
    if (LOCAL_BUILD) {
      const panel=el('div','panel settings')
      panel.append(row('star','想去清单',app.wishes.filter(w=>sites.some(s=>s.id===w.siteId && !s.inactive)).length+' 处',app.wishList),
        row('list','管理到访记录',app.visits.length+' 次',()=>{location.hash='footprints'}),
        row('lock','隐私与存储','仅本机',()=>sheet('隐私与存储',temporary?'已禁用本地存储，关闭页面会丢失临时记录。':'当前记录仅保存在此浏览器，不与微信同步。清理浏览器数据会移除本机记录。只在点击定位后请求位置，位置不写入记录。')))
      root.append(panel,el('small','edition','山河拾印 · M1.2 本机体验版'))
      return
    }
    const box=el('div','identity')
    const text=el('div','')
    text.append(el('h3','',accounts[app.id] || '游客模式'),el('small','',app.id?(temporary?'临时演示 · 刷新后重置':'本机演示 · 未接入微信'):'登录后查看个人内容'))
    box.append(icon('user'),text,button(app.id?'演示设置':'模拟登录',()=>app.id?controls():signIn()))
    root.append(box)
    if(syncFailed) root.append(button('同步失败，点击重试 · 内容未更新',async()=>{
      syncFailed=false
      if (await app.refresh()) app.notify('已重新读取演示记录')
    },'retry wide'))
    const gate=fn=>()=>app.id?fn():signIn(fn)
    const cards=el('div','collections')
    for(const [kind,title,note,fn] of [
      ['star','想去清单',app.id?app.wishes.filter(w=>sites.some(s=>s.id===w.siteId && !s.inactive)).length+' 处':'收藏的风景',()=>app.wishList()],
      ['book','印章册',app.id?stamps().length+' 枚':'一景一印',album],
      ['poster','足迹海报','按年份预览',poster]
    ]) {
      const b=button('',gate(fn),'collection '+kind)
      b.append(icon(kind),el('h3','',title),el('small','',note))
      cards.append(b)
    }
    root.append(cards)
    app.section('数据管理')
    const settings=el('div','panel settings')
    settings.append(
      row('list','管理到访记录',app.id?app.visits.length+' 次':'',gate(()=>{location.hash='footprints'})),
      row('file','导出我的数据','ZIP',gate(()=>exportScreen())),
      row('lock','隐私与存储','仅本人可见',()=>{
        sheet('隐私与存储','评审数据仅保存在当前浏览器或临时页面，不读取真实微信资料、不扫描相册、不调用分享接口。私人照片为占位示例。')
        popup.append(el('p','explain','正式版按账号隔离，用户主动选择照片，分享前须确认。计划在注销后 7 天内清理在线数据及附件，具体时限待云端验证。'))
      }),
      row('user','注销账号','',gate(cancelAccount)))
    root.append(settings,el('small','edition','交互评审版 · 微信与云端操作均为模拟'))
  }
  return { render, hide, reset, signIn, conflict:()=>{const value=conflict;conflict=false;return value} }
}
