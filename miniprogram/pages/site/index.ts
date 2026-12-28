import { siteView } from '../../app-core/personal'
import { changeWish, confirmVisit } from '../../services/actions'
import { journal, reportError } from '../../services/journal'

Page({
  data: { siteId: '', site: null as ReturnType<typeof siteView>, failed: false },
  onLoad(options) { this.setData({ siteId: options.id || '' }) },
  async onShow() {
    try {
      const site = siteView(this.data.siteId, await journal.pull())
      this.setData({ site, failed: !site })
    } catch (error) { this.setData({ failed: true }); reportError(error) }
  },
  toggleWish() {
    const { site } = this.data
    if (site) return changeWish(site.id, !site.wanted, () => this.onShow())
  },
  chooseDate(event: WechatMiniprogram.CustomEvent<{ value: string | null }>) {
    if (this.data.site) confirmVisit(this.data.site, event.detail.value, () => this.onShow())
  },
  manage() { wx.switchTab({ url: '/pages/footprints/index' }) }
})
