import { sites } from '../../domain/catalog'
import { localDay } from '../../domain/visits'
import { journal, reportError } from '../../services/journal'

function filterSites(keyword: string, visited: string[]) {
  return sites.filter(s => [s.name, s.city, s.province].some(v => v.includes(keyword.trim())))
    .map(s => ({ ...s, visited: visited.includes(s.id) }))
}

Page({
  data: {
    today: localDay(new Date()),
    keyword: '',
    visited: [] as string[],
    results: filterSites('', [])
  },
  async onShow() {
    this.setData({ today: localDay(new Date()) })
    await this.refresh()
  },
  async refresh() {
    try {
      const visited = (await journal.list()).map(v => v.siteId)
      this.setData({ visited, results: filterSites(this.data.keyword, visited) })
    } catch (error) { reportError(error) }
  },
  search(event: WechatMiniprogram.Input) {
    const keyword = event.detail.value
    this.setData({ keyword, results: filterSites(keyword, this.data.visited) })
  },
  chooseDate(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const site = sites.find(s => s.id === event.currentTarget.dataset.id)
    if (!site) return
    const date = event.detail.value
    wx.showModal({
      title: '记录到访',
      content: date + ' · ' + site.name + '\n每次确认都会新增一条到访记录。',
      confirmText: '记录',
      confirmColor: '#146152',
      success: async result => {
        if (!result.confirm) return
        try {
          await journal.record(site.id, date)
          await this.refresh()
          wx.showToast({ title: '已记入足迹' })
        } catch (error) { reportError(error) }
      }
    })
  }
})
