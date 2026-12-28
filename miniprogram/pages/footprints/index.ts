import { sites } from '../../domain/catalog'
import { summarize, Visit } from '../../domain/visits'
import { journal, reportError } from '../../services/journal'

function entries(visits: Visit[]) {
  return visits.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .map(v => {
      const site = sites.find(s => s.id === v.siteId)
      return { ...v, name: site?.name ?? v.siteId, art: site?.art ?? 'peaks' }
    })
}

Page({
  data: { stats: summarize([]), entries: entries([]), failed: false },
  async onShow() {
    try {
      const visits = await journal.list()
      this.setData({ entries: entries(visits), stats: summarize(visits), failed: false })
    } catch (error) {
      this.setData({ failed: true })
      reportError(error)
    }
  },
  explore() { wx.switchTab({ url: '/pages/explore/index' }) },
  remove(event: WechatMiniprogram.TouchEvent) {
    const entry = this.data.entries.find(v => v.id === Number(event.currentTarget.dataset.id))
    if (!entry) return
    wx.showModal({
      title: '删除这次到访？',
      content: entry.date + ' · ' + entry.name + '\n删除后无法恢复。',
      confirmText: '删除',
      confirmColor: '#ae4734',
      success: async result => {
        if (!result.confirm) return
        try {
          await journal.remove(entry.id)
          await this.onShow()
        } catch (error) { reportError(error) }
      }
    })
  }
})
