import { openVisit } from '../../services/actions'
import { deletionImpact, sampleVisits, summarize, timeline, Visit } from '../../domain/visits'
import { journal, reportError } from '../../services/journal'

Page({
  data: { stats: summarize([]), visits: [] as Visit[], entries: timeline([]), sample: false, failed: false },
  async onShow() {
    try {
      const visits = this.data.sample ? sampleVisits : await journal.list()
      this.setData({ visits, entries: timeline(visits), stats: summarize(visits), failed: false })
    } catch (error) {
      this.setData({ failed: true })
      reportError(error)
    }
  },
  onHide() {
    if (this.data.sample) this.setData({ sample: false, visits: [], entries: [], stats: summarize([]) })
  },
  async toggleSample() {
    this.setData({ sample: !this.data.sample })
    await this.onShow()
  },
  explore() { wx.switchTab({ url: '/pages/explore/index' }) },
  edit(event: WechatMiniprogram.TouchEvent) {
    if (!this.data.sample) openVisit(event)
  },
  remove(event: WechatMiniprogram.TouchEvent) {
    const entry = this.data.entries.find(v => v.id === Number(event.currentTarget.dataset.id))
    if (this.data.sample || !entry) return
    wx.showModal({
      title: '删除这次到访？',
      content: entry.dateLabel + ' · ' + entry.name + '\n' + deletionImpact(this.data.visits, entry.id),
      confirmText: '删除',
      confirmColor: '#ae4734',
      success: async result => {
        if (!result.confirm) return
        try {
          await journal.remove(entry.id, entry.version ?? 1)
          await this.onShow()
        } catch (error) { reportError(error) }
      }
    })
  }
})
