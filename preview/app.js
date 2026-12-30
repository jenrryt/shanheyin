import { areaOptions, statuses, filterSites, byProvince, siteLocation } from '../miniprogram/domain/catalog'
import { formState, initEditor, saveCommand } from '../miniprogram/app-core/editor'
import { activeId, session, attachment, temporary, root } from './demo'
import { profileUI, element as node, button } from './profile'
import { personalView, siteView } from '../miniprogram/app-core/personal'
import { deletionImpact, localMonth, footprintView, sampleVisits } from '../miniprogram/domain/visits'

import { halfHeight, dragHeight, settleHeight } from '../miniprogram/app-core/footprint-sheet'
import { china, showMap } from './map'

const $ = selector => document.querySelector(selector)
const image = name => 'data:image/jpeg;base64,' + SCENERY[name]
$('#logo').src = $('link[rel=icon]').href
$('.hero').style.setProperty('--cover', 'url(' + image('cover') + ')')
const query = $('#search input')
const content = $('#content')
const dialog = $('#visit')
const detail = $('#site-detail')
let status = '全部', wishes = [], readFailed = false
const year = $('#year')
const month = $('#month')
let mode = 'list', selectedId, disposeMap, sample = false
const confirm = $('#confirm')
const headings = {
  explore: ['探索山河', '选一处景，记一程路'],
  footprints: ['我的足迹', '沿着时间，重温山河'],
  me: ['我的山河', '一景一印，收藏旅途']
}
let page, visits = [], timer
let owner = activeId(), journal = owner ? session(owner) : null
let showingWishes = false, needsReload = false
const mapState = {notify}
let area = {}, onlyArea = false, footprint = {}
function filterChanged() {
  selectedId = undefined
  if (!onlyArea) mapState.view = mapState.contains = null
  mapState.listOffset=0
  draw()
}
function picker(label, options, selected, apply) {
  const field = node('select','picker')
  field.setAttribute('aria-label',label)
  for (const option of options) field.add(new Option(option||label,option))
  field.value=selected||''
  field.onchange=()=>apply(field.value)
  return field
}
const folded = new Set()
const profile = profileUI({
  get id() { return owner },
  get visits() { return visits },
  get wishes() { return wishes },
  changeUser, draw, notify, section, showSite, refresh,
  wishList() { showingWishes = true; draw() }
})
if (temporary) warn('浏览器禁用了本地存储，刷新或关闭后会重置演示数据。')

async function changeUser() {
  profile.reset()
  $('#discard').close()
  dialog.close()
  detail.close()
  detail.replaceChildren()
  $('#detail').textContent = ''
  $('#hint').textContent = ''
  year.replaceChildren()
  month.replaceChildren()
  confirm.onclick = null
  selectedId = undefined
  mapState.view = mapState.contains = null
  footprint={}
  area={}
  onlyArea=false
  visits = []
  wishes = []
  status = '全部'
  sample = showingWishes = false
  owner = activeId()
  journal = owner ? session(owner) : null
  return refresh()
}

function warn(text) {
  $('#warning').hidden = false
  $('#warning').textContent = text
}
function notify(message) {
  const toast = $('output')
  toast.textContent = message
  toast.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => { toast.hidden = true }, 1800)
}
function section(title, note) {
  const heading = node('div', 'section')
  heading.append(node('h2', '', title), node('span', '', note))
  content.append(heading)
  return heading
}
function wishAction(site, remove = false) {
  const isWanted = remove || site.wanted
  const action = node('button','wish', remove ? '取消想去' : isWanted ? '已想去' : '想去')
  action.setAttribute('aria-pressed',String(isWanted))
  action.disabled = Boolean(site.visited || site.count)
  if (action.disabled) action.title = '去过的景区无法再加入想去清单'
  action.onclick = async () => {
    if (!owner) {
      const inDetail = detail.open
      return profile.signIn(() => {
        const current = siteView(site.id,{ visits, wishes })
        if (inDetail) showSite(site.id)
        if (current && !current.count && !current.wanted) wishAction(current).click()
        else notify(current.count ? '已经去过这里' : '已在想去清单中')
      })
    }
    action.disabled = true
    try {
      await journal.setWanted(site.id,!isWanted)
      await refresh()
      notify(isWanted ? '已移出想去清单' : '已加入想去清单')
    } catch {
      action.disabled = false
      if (detail.open) detail.querySelector('.failure').hidden = false
      else notify('未能保存，请检查本机存储后重试')
    }
  }
  return action
}
function showSite(id) {
  const site = siteView(id,{ visits, wishes })
  if (!site) return detail.close()
  detail.dataset.id = id
  const close = node('button','close','×')
  close.setAttribute('aria-label','关闭详情')
  close.onclick = () => detail.close()
  const photo = node('img','site-art')
  photo.src = image(site.art)
  photo.alt = ''
  const body = node('div','site-body')
  const title = node('h2','',site.name)
  title.append(node('span','grade',site.inactive ? '历史景区' : site.fixture ? '样例' : '5A'))
  body.append(title,node('small','',siteLocation(site)))
  const actions = node('div','actions')
  if (site.count) {
    body.append(node('p','site-count','去过 ' + site.count + ' 次' + (site.latest ? ' · 最近到访 ' + site.latest : '')))
    const records = node('div','site-history')
    for (const visit of site.records) {
      records.append(button(visit.dateLabel + ' · ' + visit.location + '　编辑 ›',()=>openDialog(site,visit),'history-edit'))
      if (visit.note) records.append(node('p','memo',visit.note))
      const media = attachment(owner,visit)
      if (media) {
        const img = node('img','private-photo')
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(media.svg)
        img.alt = '私人照片示例'
        records.append(img,node('small','',media.note))
      }
    }
    const manage = node('a','manage','管理到访记录 ›')
    manage.href = '#footprints'
    body.append(records,manage)
  }
  const record = node('button','site-record','去过')
  record.onclick = () => openDialog(site)
  const error = node('p','failure','保存失败，请检查本机存储后重试')
  error.hidden = true
  if (!site.inactive) actions.append(record,wishAction(site))
  body.append(actions,error)
  detail.replaceChildren(photo,close,body)
  if (!detail.open) detail.showModal()
}
function item(site) {
  const {visited} = site
  const entry = node('article', 'card')
  const photo = node('img', 'art')
  photo.alt = ''
  photo.src = image(site.art)
  const info = node('div', 'info')
  const location = node('div', 'location', siteLocation(site))
  location.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/></svg>')
  info.append(node('h3', '', site.name), location)
  const more = node('button','card-main')
  more.append(photo,info)
  more.onclick = () => showSite(site.id)
  const action = node('button', 'record', '去过')
  action.onclick = () => openDialog(site)
  const buttons = node('div','card-actions')
  buttons.append(action,wishAction(site))
  entry.append(more, buttons)
  if (visited) {
    const count = visits.filter(v=>v.siteId === site.id).length
    entry.append(node('span', 'stamp', '去过 ' + count + ' 次'))
  }
  return entry
}
function explore() {
  const view = personalView({ visits, wishes })
  const candidates = filterSites(query.value, view.visited, view.wanted, status,area)
  const results = onlyArea && mode==='list' && mapState.contains ? candidates.filter(mapState.contains) : candidates
  const modes = $('.modes')
  modes.replaceChildren()
  for (const [value, label] of [['list','列表'],['map','地图']]) {
    const button = node('button','',label)
    button.setAttribute('aria-pressed', String(mode === value))
    button.onclick = () => {
      if (mode === value) return
      if (mode === 'list') mapState.listOffset = window.scrollY
      mode = value
      draw()
      if (mode === 'map') window.scrollTo(0,0)
      else window.scrollTo(0,mapState.listOffset || 0)
    }
    modes.append(button)
  }
  const filters = node('div','filters')
  for (const value of statuses) {
    const option = node('button','',value)
    option.setAttribute('aria-pressed', String(value === status))
    const apply = () => { status = value; filterChanged() }
    option.onclick = () => value !== '全部' && !owner ? profile.signIn(apply) : apply()
    filters.append(option)
  }
  content.append(filters)
  const areas=node('div','areas')
  const {provinces,cities}=areaOptions(area.province)
  areas.append(picker('全部省份',provinces,area.province,province=>{
    area={province}
    folded.delete(province)
    filterChanged()
  }))
  if (area.province) areas.append(picker('全部城市',cities,area.city,city=>{
    area.city=city
    folded.delete(area.province)
    filterChanged()
  }))
  const scope=button('仅看本区域',()=>{onlyArea=!onlyArea; draw()},'scope')
  scope.setAttribute('aria-pressed',String(onlyArea))
  areas.append(scope)
  content.append(areas)
  if (mode === 'map' && results.length) {
    try {
      disposeMap = showMap(content, results, selectedId, site => {
        selectedId = site?.id
        return site && item(site)
      }, mapState)
      return
    } catch {
      content.querySelector('.map')?.remove()
      content.append(button('地图暂不可用，点此重试',draw,'flat'))
    }
  }
  const grid = node('div','provinces')
  for (const {province, items} of byProvince(results)) {
    const group = node('details','province')
    group.open = !folded.has(province)
    const title = node('summary','',province)
    title.append(node('small','',items.length + ' 处'))
    group.append(title)
    for (const site of items) group.append(item(site))
    title.onclick = () => {
      if (group.open) folded.add(province)
      else folded.delete(province)
    }
    grid.append(group)
  }
  if (!results.length) {
    const clear = node('button', '', '清空搜索')
    clear.onclick = () => { query.value = ''; filterChanged(); query.focus() }
    const empty = node('div', 'empty', '没有符合条件的景区')
    const reset = node('button','','重置筛选')
    reset.onclick = () => { status = '全部'; area={}; onlyArea=false; filterChanged() }
    if (query.value) empty.append(clear)
    if (status !== '全部' || onlyArea || area.province) empty.append(reset)
    content.append(empty)
  }
  content.append(grid)
}
function footprints() {
  if (!owner && !sample) {
    const empty = node('div','empty','登录后查看你的到访记录')
    empty.append(button('模拟登录',()=>profile.signIn()),button('查看示例',()=>{ sample=true; draw() }))
    content.append(empty)
    return
  }
  const records = sample ? sampleVisits : visits
  const view=footprintView(records,footprint.year,footprint.province,footprint.siteId)
  const {stats,provinces,province,siteId,entries}=view
  const mapMode=!!footprint.map
  const change=(year,province='',siteId='')=>{
    const height=province && province===footprint.province ? footprint.height : halfHeight
    footprint={year,province,siteId,map:mapMode,height}
    draw()
  }
  const choose=name=>change(view.year,name)
  if (!province) {
    footprint.province=''
    footprint.siteId=''
  }
  const summary = node('div', 'stats')
  for (const [label, count] of [['到访景区',stats.siteCount],['到访次数',stats.visitCount],['点亮省份',stats.provinceCount]]) {
    const metric = node('div', '', label)
    metric.append(node('strong', '', String(count)))
    summary.append(metric)
  }
  content.append(summary)
  const toolbar=node('div','foot-tools')
  const modes=node('div','modes foot-switch')
  modes.setAttribute('role','group')
  modes.setAttribute('aria-label','切换足迹视图')
  for (const [map,label] of [[false,'列表'],[true,'地图']]) {
    const tab=button(label,()=>{
      if (map===mapMode) return
      footprint={map,year:view.year}
      draw()
      window.scrollTo(0,0)
    })
    tab.setAttribute('aria-pressed',String(map===mapMode))
    modes.append(tab)
  }
  toolbar.append(picker('足迹年份',view.years,view.year||'全部年份',v=>change(v==='全部年份'?'':v)),modes)
  content.append(toolbar)
  const example=button(sample?'返回我的足迹':'查看示例',()=>{sample=!sample;change('')},'sample')
  if (mapMode) {
    const atlas=node('div','atlas')
    const mapHeading=node('div','atlas-heading')
    mapHeading.append(node('small','',sample?'只读示例':'点击点亮的省份'))
    if (provinces.length) mapHeading.append(picker('已点亮省份',['',...provinces],'',choose))
    const sketch=node('div','sketch')
    try {
      sketch.innerHTML=china(provinces)
      for (const path of sketch.querySelectorAll('path')) {
        const name=provinces.find(p=>path.dataset.region.startsWith(p))
        if (!name) continue
        path.dataset.lit=name
        path.onclick=()=>choose(name)
        path.classList.toggle('focused',province===name)
      }
    } catch {sketch.textContent='地图暂不可用，请从「已点亮省份」查看记录'}
    atlas.append(mapHeading,sketch,node('small','legend','青绿色 · 到访景区所属地区　｜　天地图示意'))
    content.append(atlas,example)
    if (province) {
      const sheet=provinceSheet(view,()=>choose(''),()=>choose(province))
      if (siteId) sheet.append(timelineList(entries))
      else for (const place of view.places) {
        const row=button('',()=>change(view.year,province,place.id),'place')
        const photo=node('img')
        photo.src=image(place.art)
        photo.alt=''
        row.append(photo,node('span','',place.name),node('small','',place.count+' 次 ›'))
        sheet.append(row)
      }
    }
  } else {
    section(sample?'足迹示例':'到访记录').append(example)
    if (sample) content.append(node('small','notice','示例数据，不计入你的足迹'))
    content.append(timelineList(entries))
  }
  if (!entries.length && view.year) {
    const empty=node('div','empty',view.year+' 年暂无到访记录')
    empty.append(button('全部年份',()=>change('')))
    content.append(empty)
  } else if (!entries.length) {
    const empty=node('div','empty','还没有足迹，从去过的第一处景区开始吧')
    const link=node('a','','去记到访')
    link.href='#explore'
    empty.append(link)
    content.append(empty)
  }
}

function provinceSheet(view,close,back) {
  const {province,siteId,placeName,places,provinceVisits,entries}=view
  const mask=node('div','foot-mask')
  mask.onclick=close
  const sheet=node('section','foot-sheet')
  sheet.setAttribute('role','dialog')
  sheet.setAttribute('aria-label',placeName || province)
  const head=node('div','foot-head')
  const title=node('div','foot-title')
  if (siteId) title.append(button('‹ '+province,back,'foot-back'))
  const exit=button('×',close,'foot-close')
  exit.setAttribute('aria-label','关闭省份明细')
  title.append(node('h2','',placeName || province),exit)
  const counts=siteId ? '到访 '+entries.length+' 次' : '去过 '+places.length+' 个景区 · 到访 '+provinceVisits+' 次'
  head.append(node('div','grip'),title,node('small','',(view.year ? view.year+' 年' : '全部年份')+' · '+counts))
  const rows=node('div','foot-scroll')
  sheet.append(head,rows)
  for (const el of content.children) el.inert=true
  content.append(mask,sheet)
  exit.focus({preventScroll:true})
  sheet.onkeydown=e=>{ if(e.key==='Escape') close() }
  const size=height=>sheet.style.height=height+'%'
  size(footprint.height)
  let start
  head.onpointerdown=e=>{
    if (e.button!==0 || e.target.closest('button') || !e.isPrimary) return
    head.setPointerCapture(e.pointerId)
    start=e.clientY
    sheet.classList.add('dragging')
  }
  head.onpointermove=e=>{
    if (start==null || !head.hasPointerCapture(e.pointerId)) return
    size(dragHeight(footprint.height,e.clientY-start,document.documentElement.clientHeight))
  }
  head.onpointerup=e=>{
    if (start==null || !head.hasPointerCapture(e.pointerId)) return
    const target=settleHeight(footprint.height,e.clientY-start)
    if (!target) return close()
    footprint.height=target
    size(target)
  }
  head.onlostpointercapture=()=>{
    start=undefined
    sheet.classList.remove('dragging')
    size(footprint.height)
  }
  return rows
}

function timelineList(entries) {
  const list = node('div', 'timeline')
  for (const visit of entries) {
    if (visit.showYear) list.append(node('h3', 'year', visit.yearLabel))
    const row = node('article','entry')
    const photo = node('img','art')
    photo.alt = ''
    photo.src = image(visit.art)
    const info = node('div','info')
    info.append(node('h3','',visit.name),node('div','location',visit.location))
    if (visit.repeated) info.append(node('small','repeat','多次到访'))
    row.append(node('time','',visit.monthLabel),photo,info)
    if (!sample) {
      if (visit.note) info.append(node('p','memo',visit.note))
      const edit = button('编辑',()=>openDialog(visit,visit),'edit')
      row.append(edit)
      const remove = node('button','remove','删除')
      remove.onclick = () => openDialog(visit, visit, true)
      row.append(remove)
    }
    list.append(row)
  }
  return list
}
function wishList() {
  content.append(button('‹ 返回我的',()=>{ showingWishes=false; draw() },'flat'))
  const { active, inactive } = personalView({ visits, wishes })
  section('想去清单', active.length + ' 处 · 最近收藏在前')
  const list = node('div','panel wishlist')
  for (const site of active) {
    const row = node('div','wish-row')
    const button = node('button','wish-detail')
    const thumb = node('img','')
    thumb.src = image(site.art)
    thumb.alt = ''
    const text = node('div','')
    text.append(node('h3','',site.name + ' ›'),node('small','',siteLocation(site)))
    button.append(thumb,text)
    button.onclick = () => showSite(site.id)
    row.append(button,wishAction(site,true))
    list.append(row)
  }
  if (!active.length) {
    list.innerHTML = '<div class="wish-empty"><h3>想去哪里走走？</h3><p>在探索页点「想去」，就能把景区留在这里。</p><a href="#explore">去探索</a></div>'
  }
  content.append(list)
  if (inactive.length) {
    section('已失效')
    const history = node('div','panel wishlist history')
    for (const wish of inactive) {
      const row = node('div','wish-row')
      const remove = wishAction({id:wish.siteId},true)
      remove.textContent = '移除'
      row.append(node('span','',wish.name),remove)
      history.append(row)
    }
    content.append(history)
  }
}
function draw() {
  document.body.classList.toggle('foot-mode',page==='footprints')
  document.body.classList.toggle('map-mode', page === 'explore' && mode === 'map')
  const footMap=page==='footprints' && footprint.map===true
  document.body.classList.toggle('foot-map',footMap)
  $('.hero').hidden = footMap || (page==='explore' && mode==='map')
  disposeMap?.()
  disposeMap = null
  content.replaceChildren()
  if (page === 'explore') explore()
  if (page === 'footprints') footprints()
  if (page === 'me') showingWishes ? wishList() : profile.render(content)
}
async function refresh() {
  try {
    const source = journal
    const data = source ? await source.pull() : { visits:[], wishes:[] }
    if (source !== journal) return
    visits = data.visits
    wishes = data.wishes
    if (readFailed) $('#warning').hidden = true
    readFailed = false
  } catch {
    readFailed = true
    warn('本机记录读取失败，原数据未被覆盖。')
    const retry = node('button','','重试')
    retry.onclick = refresh
    $('#warning').append(retry)
  }
  if (readFailed) {
    detail.close()
    content.replaceChildren()
    return false
  }
  draw()
  if (detail.open) showSite(detail.dataset.id)
  return true
}
function navigate() {
  const hash = location.hash.slice(1)
  if (sample) footprint = {}
  sample = showingWishes = false
  profile.hide()
  page = Object.hasOwn(headings, hash) ? hash : 'explore'
  $('#discard').close()
  dialog.close()
  detail.close()
  for (const tab of document.querySelectorAll('nav a')) {
    if (tab.hash === '#' + page) {
      tab.setAttribute('aria-current', 'page')
      document.title = '山河拾印 · ' + tab.textContent
    } else tab.removeAttribute('aria-current')
  }
  $('#heading').textContent = headings[page][0]
  $('#caption').textContent = headings[page][1]
  $('#tools').hidden = page !== 'explore'
  $('.hero').classList.toggle('compact', page !== 'explore')
  window.scrollTo(0,0)
  refresh()
}
const note = $('#note')
let dirty = false
function setupForm(editor) {
  const { draft } = editor
  const current = localMonth(new Date())
  const thisYear = Number(current.slice(0,4))
  year.replaceChildren(new Option('选择年份',''))
  for (let n = thisYear; n >= 1900; n--) year.add(new Option(n + ' 年', n))
  year.value = draft.date.slice(0,4)
  function months(selected) {
    const max = Number(year.value) === thisYear ? Number(current.slice(5)) : 12
    month.disabled = !year.value
    month.replaceChildren(new Option('选择月份',''))
    for (let n = 1; n <= max; n++) month.add(new Option(n + ' 月', String(n).padStart(2, '0')))
    month.value = Number(selected) <= max ? selected : ''
  }
  months(draft.date.slice(5))
  note.value = draft.note
  const read = () => ({
    date: year.value + (month.value ? '-' + month.value : ''),
    note: note.value
  })
  function update() {
    const state = formState(read(), draft)
    dirty = state.dirty
    confirm.disabled = needsReload || !state.valid || !dirty
    $('#remaining').textContent = state.excess ? '超出 ' + state.excess + ' 字，请缩短' : '还可写 ' + state.remaining + ' 字'
    $('#remaining').classList.toggle('failure',Boolean(state.excess))
  }
  year.onchange = () => { months(month.value); update() }
  month.onchange = note.oninput = update
  update()
  return { read, update }
}

function openDialog(site, visit, deleting = false) {
  if (!owner) {
    const inDetail = detail.open
    return profile.signIn(() => {
      if (inDetail) showSite(site.id)
      openDialog(site)
    })
  }
  let version = journal.revision()
  let command
  const editor = initEditor(visit?.siteId ?? site.id, visit)
  const error = $('#error')
  dirty = needsReload = false
  confirm.disabled = false
  $('#question').textContent = deleting ? '删除这次到访？' : visit ? '编辑到访' : '记录到访'
  $('#detail').textContent = editor.name + ' · ' + (deleting ? visit.dateLabel : editor.location)
  $('#period').hidden = $('#fields').hidden = deleting
  const form = deleting ? null : setupForm(editor)
  $('#hint').textContent = deleting ? deletionImpact(visits,visit.id) : visit
    ? '保存修改将更新原记录，不增加到访次数。' : '年份和月份均必填。保存后将自动移出想去清单。'
  error.hidden = true
  confirm.textContent = deleting ? '删除' : visit ? '保存修改' : '确认记录'
  confirm.classList.toggle('danger', deleting)
  confirm.onclick = async () => {
    confirm.disabled = true
    try {
      if (!deleting && (profile.conflict() || journal.revision() !== version)) {
        needsReload = true
        error.hidden = false
        error.replaceChildren('版本冲突，未保存。已保留本次输入。',button('重新加载',async()=>{
          if (!await refresh()) return
          const latest = visits.find(v=>v.id === visit?.id)
          if (visit && (!latest || (latest.version ?? 1) !== editor.version)) {
            error.textContent = '原记录已变更，请复制随手记并重新打开。'
            return
          }
          needsReload = false
          version = journal.revision()
          error.hidden = true
          form.update()
        }))
        return
      }
      if (deleting) await journal.remove(visit.id,editor.version)
      else {
        command = saveCommand(editor,form.read(),command)
        await journal.execute(command)
      }
      dirty = false
      dialog.close()
      await refresh()
      notify(deleting ? '已删除这次到访' : visit ? '已更新到访' : '已记入足迹')
    } catch {
      error.hidden = false
      error.textContent = '无法确认操作，请检查本机空间或重新读取记录。'
      if (form) form.update()
      else confirm.disabled = false
    }
  }
  dialog.showModal()
}

function discard() {
  if (dirty) $('#discard').showModal()
  else dialog.close()
}
$('#keep').onclick = () => $('#discard').close()
$('#discard .danger').onclick = () => {
  dirty = false
  $('#discard').close()
  dialog.close()
}
dialog.oncancel = event => { event.preventDefault(); discard() }
$('#cancel').onclick = discard
window.addEventListener('beforeunload',event=>{
  if (dialog.open && dirty) { event.preventDefault(); event.returnValue = '' }
})
query.oninput = () => {
  if (query.value.trim()) {
    for (const group of byProvince(filterSites(query.value,[]))) folded.delete(group.province)
  }
  filterChanged()
}
window.addEventListener('hashchange', navigate)
window.addEventListener('storage', event => {
  if (event.key === null || event.key === root + 'session' || activeId() !== owner) changeUser()
  else if (event.key.startsWith(root)) refresh()
})
navigate()
