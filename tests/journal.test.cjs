const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { addVisit, summarize, localDay } = require('../.build/domain/visits')
const { journal } = require('../.build/services/journal')
const date = '2024-02-29'
let storage, confirmed, toast
beforeEach(() => {
  storage = new Map()
  confirmed = true
  toast = ''
  global.wx = {
    getStorageSync: key => storage.has(key) ? structuredClone(storage.get(key)) : '',
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    showToast: ({ title }) => { toast = title },
    showModal: ({ success }) => success({ confirm: confirmed })
  }
})

test('日期按设备本地时间，拒绝非法日期、未来日期和未知景区', () => {
  assert.equal(localDay(new Date(2024, 1, 29, 23, 59)), date)
  for (const bad of ['2023-02-29', '2024-02-30', '2024-03-01', '2024-2-1']) {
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
  require('../.build/pages/' + name + '/index')
  page.setData = data => Object.assign(page.data, data)
  return page
}

test('搜索、取消、保存、切换足迹、倒序展示和确认删除', async () => {
  const explore = loadPage('explore')
  const footprints = loadPage('footprints')
  await explore.onShow()
  explore.search({ detail: { value: ' 杭州 ' } })
  assert.deepEqual(explore.data.results.map(s => s.id), ['xihu'])
  const event = { currentTarget: { dataset: { id: 'xihu' } }, detail: { value: date } }
  // 模拟器在下一轮事件处理时读取异步弹窗回调的结果。
  const settle = () => new Promise(resolve => setImmediate(resolve))
  confirmed = false
  explore.chooseDate(event)
  await settle()
  assert.equal(storage.size, 0)
  confirmed = true
  explore.chooseDate(event)
  await settle()
  assert.equal(toast, '已记入足迹')
  assert.equal(explore.data.results[0].visited, true)
  await journal.record('huangshan', '2020-01-01')
  await footprints.onShow()
  assert.deepEqual(footprints.data.entries.map(v => v.date), [date, '2020-01-01'])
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
