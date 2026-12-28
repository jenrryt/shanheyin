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

export function confirmVisit(site: { id: string, name: string }, date: string | null, refresh: () => void | Promise<void>) {
  wx.showModal({
    title: '记录到访',
    content: (date || '日期不详') + ' · ' + site.name + '\n每次确认都会新增一条到访记录。',
    confirmText: '确认记录',
    confirmColor: '#146152',
    success: async result => {
      if (!result.confirm) return
      try {
        await journal.record(site.id, date)
        await refresh()
        wx.showToast({ title: '已记入足迹' })
      } catch (error) { reportError(error) }
    }
  })
}
