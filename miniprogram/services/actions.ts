import { journal, reportError } from './journal'

export function openSite(event: WechatMiniprogram.TouchEvent) {
  wx.navigateTo({ url: '/pages/site/index?id=' + encodeURIComponent(event.currentTarget.dataset.id) })
}

export async function changeWish(siteId: string, wanted: boolean, refresh: () => void | Promise<void>) {
  try {
    await journal.setWanted(siteId, wanted)
    await refresh()
    wx.showToast({ title: wanted ? '已加入想去清单' : '已移出想去清单', icon: 'none' })
  } catch (error) { reportError(error) }
}

export function openVisit(event: WechatMiniprogram.TouchEvent) {
  const { id, visit } = event.currentTarget.dataset
  const target = visit ? 'visit=' + Number(visit) : 'site=' + encodeURIComponent(id)
  wx.navigateTo({ url: '/pages/visit/index?' + target })
}
