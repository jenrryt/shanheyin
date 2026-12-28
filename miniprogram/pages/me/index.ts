import { personalView } from '../../app-core/personal'
import { changeWish, openSite } from '../../services/actions'
import { journal, reportError } from '../../services/journal'

Page({
  data: { ...personalView({ visits: [], wishes: [] }), failed: false, privacy: false },
  async onShow() {
    try {
      this.setData({ ...personalView(await journal.pull()), failed: false })
    } catch (error) { this.setData({ failed: true }); reportError(error) }
  },
  openSite,
  removeWish(event: WechatMiniprogram.TouchEvent) {
    return changeWish(event.currentTarget.dataset.id, false, () => this.onShow())
  },
  explore() { wx.switchTab({ url: '/pages/explore/index' }) },
  togglePrivacy() { this.setData({ privacy: !this.data.privacy }) },
  openJournal() { wx.switchTab({ url: '/pages/footprints/index' }) }
})
