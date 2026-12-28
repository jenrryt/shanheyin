import { filterSites, sites, Status, statuses } from '../../domain/catalog'
import { personalView } from '../../app-core/personal'
import { changeWish, confirmVisit, openSite } from '../../services/actions'
import { journal, reportError } from '../../services/journal'

function selection(keyword: string, visited: string[], wanted: string[], status: Status, selectedId = '') {
  const results = filterSites(keyword, visited, wanted, status)
  const selected = results.find(s => s.id === selectedId) || results[0] || null
  const markers = results.map(site => ({
    id: sites.findIndex(s => s.id === site.id) + 1,
    latitude: site.latitude, longitude: site.longitude,
    iconPath: '/assets/footprints-on.png', width: 30, height: 30,
    callout: {
      content: site.label + (site.visited ? ' · 已到访' : site.wanted ? ' · 想去' : ''),
      display: site === selected ? 'ALWAYS' as const : 'BYCLICK' as const,
      color: '#ffffff', bgColor: '#146152', padding: 6, borderRadius: 6
    }
  }))
  return { results, selected, markers }
}

Page({
  data: {
    statuses, status: '全部' as Status, mapMode: false, wanted: [] as string[],
    keyword: '', visited: [] as string[], ...selection('', [], [], '全部')
  },
  async onShow() {
    await this.refresh()
  },
  async refresh() {
    try {
      const { visited, wanted } = personalView(await journal.pull())
      this.setData({ visited, wanted, ...selection(this.data.keyword, visited, wanted, this.data.status, this.data.selected?.id) })
    } catch (error) { reportError(error) }
  },
  clearKeyword() {
    this.setData({ keyword: '', ...selection('', this.data.visited, this.data.wanted, this.data.status) })
  },
  search(event: WechatMiniprogram.Input) {
    const keyword = event.detail.value
    this.setData({ keyword, ...selection(keyword, this.data.visited, this.data.wanted, this.data.status) })
  },
  changeMode(event: WechatMiniprogram.TouchEvent) {
    this.setData({ mapMode: event.currentTarget.dataset.mode === 'map' })
  },
  selectMarker(event: WechatMiniprogram.CustomEvent<{ markerId: number }>) {
    const site = sites[event.detail.markerId - 1]
    if (site) this.setData(selection(this.data.keyword, this.data.visited, this.data.wanted, this.data.status, site.id))
  },
  openSite,
  filterStatus(event: WechatMiniprogram.TouchEvent) {
    const status = event.currentTarget.dataset.status as Status
    this.setData({ status, ...selection(this.data.keyword, this.data.visited, this.data.wanted, status) })
  },
  toggleWish(event: WechatMiniprogram.TouchEvent) {
    const site = this.data.results.find(s => s.id === event.currentTarget.dataset.id)
    if (site) return changeWish(site.id, !site.wanted, () => this.refresh())
  },
  chooseDate(event: WechatMiniprogram.CustomEvent<{ value: string | null }>) {
    const site = sites.find(s => s.id === event.currentTarget.dataset.id)
    if (site) confirmVisit(site, event.detail.value, () => this.refresh())
  }
})
