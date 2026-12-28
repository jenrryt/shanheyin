import { sites, filterSites } from '../miniprogram/domain/catalog'
import { createJournal } from '../miniprogram/domain/journal'
import { localMonth, summarize, sampleVisits, timeline } from '../miniprogram/domain/visits'

import { showMap } from './map'

const $ = selector => document.querySelector(selector)
const image = name => 'data:image/jpeg;base64,' + SCENERY[name]
$('#logo').src = $('link[rel=icon]').href
$('.hero').style.setProperty('--cover', 'url(' + image('cover') + ')')
const query = $('#search input')
const content = $('#content')
const dialog = $('dialog')
const year = $('#year')
const month = $('#month')
let mode = 'list', selectedId, disposeMap, sample = false
const confirm = $('#confirm')
const headings = {
  explore: ['探索山河', '选一处景，记一程路'],
  footprints: ['我的足迹', '沿着时间，重温山河'],
  me: ['我的山河', '本机旅行手记']
}
let page, visits = [], timer
const memory = new Map()
let useMemory = false
try {
  void localStorage.length
} catch {
  useMemory = true
  warn('浏览器禁用了本地存储，本次记录只保留到关闭或刷新页面。')
}
const journal = createJournal({
  read(key) {
    if (useMemory) return memory.get(key) ?? ''
    const data = localStorage.getItem(key)
    return data === null ? '' : JSON.parse(data)
  },
  write(key, records) {
    if (useMemory) memory.set(key, records)
    else {
      try { localStorage.setItem(key, JSON.stringify(records)) }
      catch {
        useMemory = true
        memory.set(key, records)
        warn('无法写入浏览器存储，当前改动仅在本次预览中有效。')
      }
    }
  }
})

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
function node(tag, className, text) {
  const element = document.createElement(tag)
  element.className = className
  if (text) element.textContent = text
  return element
}
function section(title, note) {
  const heading = node('div', 'section')
  heading.append(node('h2', '', title), node('span', '', note))
  content.append(heading)
  return heading
}
function item(site) {
  const {visited} = site
  const entry = node('article', 'card')
  const photo = node('img', 'art')
  photo.alt = ''
  photo.src = image(site.art)
  const info = node('div', 'info')
  const location = node('div', 'location', site.province + ' · ' + site.city)
  location.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/></svg>')
  info.append(node('h3', '', site.name), location)
  const action = node('button', 'record', visited ? '再记一次' : '记到访')
  action.onclick = () => openDialog(site)
  entry.append(photo, info, action)
  if (visited) entry.append(node('span', 'stamp', '已到访'))
  return entry
}
function explore() {
  const results = filterSites(query.value, visits.map(v => v.siteId))
  const heading = section('景区名录')
  const modes = node('div','modes')
  for (const [value, label] of [['list','列表'],['map','地图']]) {
    const button = node('button','',label)
    button.setAttribute('aria-pressed', String(mode === value))
    button.onclick = () => { mode = value; draw() }
    modes.append(button)
  }
  heading.append(modes)
  if (mode === 'map' && results.length) {
    disposeMap = showMap(content, results, selectedId, site => {
      selectedId = site.id
      return item(site)
    })
    return
  }
  const grid = node('div', 'grid')
  for (const site of results) grid.append(item(site))
  if (!results.length) {
    const clear = node('button', '', '清空搜索')
    clear.onclick = () => { query.value = ''; draw(); query.focus() }
    const empty = node('div', 'empty', '没有找到景区，试试其他地名')
    empty.append(clear)
    content.append(empty)
  }
  content.append(grid)
}
function footprints() {
  const records = sample ? sampleVisits : visits
  const stats = summarize(records)
  const summary = node('div', 'stats')
  for (const [label, count] of [['到访景区',stats.siteCount],['到访次数',stats.visitCount],['点亮省份',stats.provinceCount]]) {
    const metric = node('div', '', label)
    metric.append(node('strong', '', String(count)))
    summary.append(metric)
  }
  content.append(summary)
  const heading = section(sample ? '足迹示例' : '到访记录')
  const toggle = node('button', 'sample', sample ? '返回我的足迹' : '查看示例')
  toggle.onclick = () => { sample = !sample; draw() }
  heading.append(toggle)
  if (sample) content.append(node('small', 'notice', '示例数据，不计入你的足迹'))
  const list = node('div', 'timeline')
  for (const visit of timeline(records)) {
    if (visit.showYear) list.append(node('h3', 'year', visit.year + ' 年'))
    const row = node('article','entry')
    const photo = node('img','art')
    photo.alt = ''
    photo.src = image(visit.art)
    const info = node('div','info')
    info.append(node('h3','',visit.name),node('div','location',visit.location))
    row.append(node('time','',visit.month + ' 月'),photo,info)
    if (!sample) {
      const remove = node('button','remove','删除')
      remove.onclick = () => openDialog(visit, visit.date, visit.id)
      row.append(remove)
    }
    list.append(row)
  }
  if (!records.length) {
    list.innerHTML = '<div class="empty">还没有足迹，从去过的第一处景区开始吧<a href="#explore">去记到访</a></div>'
  }
  content.append(list)
}
function draw() {
  disposeMap?.()
  disposeMap = null
  content.replaceChildren()
  if (page === 'explore') explore()
  if (page === 'footprints') footprints()
  if (page === 'me') {
    section('数据与隐私')
    content.insertAdjacentHTML('beforeend', '<div class="panel"><a href="#footprints">管理到访记录 <span>›</span></a><p>记录只保存在当前浏览器，不会同步到微信。清除浏览器数据可能会丢失记录。</p></div>')
    section('关于山河拾印', '浏览器预览版 · M1.1')
    content.insertAdjacentHTML('beforeend', '<div class="panel"><p>当前收录五处示例景区，可手动选择到访年月，无需授权定位。</p></div>')
  }
}
async function refresh() {
  try { visits = await journal.list() }
  catch { warn('无法读取本地记录，请检查浏览器存储设置。原记录未被覆盖。') }
  draw()
}
function navigate() {
  const hash = location.hash.slice(1)
  sample = false
  page = Object.hasOwn(headings, hash) ? hash : 'explore'
  dialog.close()
  for (const tab of document.querySelectorAll('nav a')) {
    if (tab.hash === '#' + page) {
      tab.setAttribute('aria-current', 'page')
      document.title = '山河拾印 · ' + tab.textContent
    } else tab.removeAttribute('aria-current')
  }
  $('#heading').textContent = headings[page][0]
  $('#caption').textContent = headings[page][1]
  $('#search').hidden = page !== 'explore'
  $('.hero').classList.toggle('compact', page !== 'explore')
  window.scrollTo(0,0)
  refresh()
}
function setPeriod() {
  const current = localMonth(new Date())
  const thisYear = Number(current.slice(0,4))
  year.replaceChildren()
  for (let n = thisYear; n >= 1900; n--) year.add(new Option(n + ' 年', n))
  function months(selected) {
    const max = Number(year.value) === thisYear ? Number(current.slice(5)) : 12
    month.replaceChildren()
    for (let n = 1; n <= max; n++) month.add(new Option(n + ' 月', String(n).padStart(2, '0')))
    month.selectedIndex = Math.min(selected, max) - 1
  }
  year.onchange = () => months(Number(month.value))
  months(Number(current.slice(5)))
}

function openDialog(site, period, id) {
  const deleting = Boolean(period)
  $('#question').textContent = deleting ? '删除这次到访？' : '记录到访'
  $('#detail').textContent = site.name + (period ? ' · ' + period : '')
  $('#period').hidden = deleting
  if (!deleting) setPeriod()
  $('#hint').textContent = deleting ? '删除后无法恢复。' : '每次确认都会新增一条到访记录。'
  $('#error').hidden = true
  confirm.textContent = deleting ? '删除' : '确认记录'
  confirm.classList.toggle('danger', deleting)
  confirm.onclick = async () => {
    confirm.disabled = true
    try {
      if (deleting) await journal.remove(id)
      else await journal.record(site.id, year.value + '-' + month.value)
      dialog.close()
      await refresh()
      notify(deleting ? '已删除这次到访' : '已记入足迹')
    } catch {
      $('#error').hidden = false
      $('#error').textContent = '操作失败，请检查年月与浏览器存储权限。'
    } finally { confirm.disabled = false }
  }
  dialog.showModal()
}
$('#cancel').onclick = () => dialog.close()
query.oninput = draw
window.addEventListener('hashchange', navigate)
window.addEventListener('storage', refresh)
navigate()
