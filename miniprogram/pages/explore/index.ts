import { filterSites, sites } from '../../domain/catalog'
import { localMonth } from '../../domain/visits'
import { journal, reportError } from '../../services/journal'

function selection(keyword: string, visited: string[], selectedId = '') {
  const results = filterSites(keyword, visited)
  const selected = results.find(s => s.id === selectedId) || results[0] || null
  const markers = results.map(site => ({
    id: sites.findIndex(s => s.id === site.id) + 1,
    latitude: site.latitude, longitude: site.longitude,
    iconPath: '/assets/footprints-on.png', width: 30, height: 30,
    callout: {
      content: site.label + (site.visited ? ' · 已到访' : ''),
      display: site === selected ? 'ALWAYS' as const : 'BYCLICK' as const,
      color: '#ffffff', bgColor: '#146152', padding: 6, borderRadius: 6
    }
  }))
  return { results, selected, markers }
}

Page({
  data: {
    currentMonth: localMonth(new Date()), mapMode: false,
    keyword: '', visited: [] as string[], ...selection('', [])
  },
  async onShow() {
    this.setData({ currentMonth: localMonth(new Date()) })
    await this.refresh()
  },
  async refresh() {
    try {
      const visited = (await journal.list()).map(v => v.siteId)
      this.setData({ visited, ...selection(this.data.keyword, visited, this.data.selected?.id) })
    } catch (error) { reportError(error) }
  },
  search(event: WechatMiniprogram.Input) {
    const keyword = event.detail.value
    this.setData({ keyword, ...selection(keyword, this.data.visited) })
  },
  changeMode(event: WechatMiniprogram.TouchEvent) {
    this.setData({ mapMode: event.currentTarget.dataset.mode === 'map' })
  },
  selectMarker(event: WechatMiniprogram.CustomEvent<{ markerId: number }>) {
    const site = sites[event.detail.markerId - 1]
    if (site) this.setData(selection(this.data.keyword, this.data.visited, site.id))
  },
  chooseDate(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const site = sites.find(s => s.id === event.currentTarget.dataset.id)
    if (!site) return
    const month = event.detail.value
    wx.showModal({
      title: '记录到访',
      content: month + ' · ' + site.name + '\n每次确认都会新增一条到访记录。',
      confirmText: '确认记录',
      confirmColor: '#146152',
      success: async result => {
        if (!result.confirm) return
        try {
          await journal.record(site.id, month)
          await this.refresh()
          wx.showToast({ title: '已记入足迹' })
        } catch (error) { reportError(error) }
      }
    })
  }
})
