import { byProvince, filterSites, sites, Status, statuses } from '../../domain/catalog'
import { personalView } from '../../app-core/personal'
import { changeWish, confirmVisit, openSite } from '../../services/actions'
import { journal, reportError } from '../../services/journal'

function selection(keyword: string, visited: string[], wanted: string[], status: Status, selectedId = '', counts: Record<string,number> = {}) {
  const results = filterSites(keyword, visited, wanted, status).map(s => ({...s, count: counts[s.id] || 0}))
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
  return { results, selected, markers, groups: byProvince(results) }
}

Page({
  data: {
    counts: {} as Record<string,number>,
    folded: {} as Record<string,boolean>,
    nationwide: [{latitude: 53.6,longitude: 73.4},{latitude: 3.5,longitude: 135.2}],
    statuses, status: '全部' as Status, mapMode: false, wanted: [] as string[],
    keyword: '', visited: [] as string[], ...selection('', [], [], '全部')
  },
  async onShow() {
    await this.refresh()
  },
  async refresh() {
    try {
      const data = await journal.pull()
      const { visited, wanted } = personalView(data)
      const counts: Record<string,number> = {}
      for (const v of data.visits) counts[v.siteId] = (counts[v.siteId] || 0) + 1
      this.setData({ counts, visited, wanted, ...selection(this.data.keyword, visited, wanted, this.data.status, this.data.selected?.id, counts) })
    } catch (error) { reportError(error) }
  },
  clearKeyword() {
    this.setData({ keyword: '', ...selection('', this.data.visited, this.data.wanted, this.data.status, '', this.data.counts) })
  },
  search(event: WechatMiniprogram.Input) {
    const keyword = event.detail.value
    const next = selection(keyword, this.data.visited, this.data.wanted, this.data.status, '', this.data.counts)
    const folded = { ...this.data.folded }
    if (keyword.trim()) for (const group of next.groups) delete folded[group.province]
    this.setData({ keyword, folded, ...next })
  },
  toggleProvince(event: WechatMiniprogram.TouchEvent) {
    const name = event.currentTarget.dataset.name
    this.setData({ folded: { ...this.data.folded, [name]: !this.data.folded[name] } })
  },
  changeMode(event: WechatMiniprogram.TouchEvent) {
    this.setData({ mapMode: event.currentTarget.dataset.mode === 'map' })
  },
  selectMarker(event: WechatMiniprogram.CustomEvent<{ markerId: number }>) {
    const site = sites[event.detail.markerId - 1]
    if (site) this.setData(selection(this.data.keyword, this.data.visited, this.data.wanted, this.data.status, site.id, this.data.counts))
  },
  openSite,
  filterStatus(event: WechatMiniprogram.TouchEvent) {
    const status = event.currentTarget.dataset.status as Status
    this.setData({ status, ...selection(this.data.keyword, this.data.visited, this.data.wanted, status, '', this.data.counts) })
  },
  toggleWish(event: WechatMiniprogram.TouchEvent) {
    const site = this.data.results.find(s => s.id === event.currentTarget.dataset.id)
    if (site) return changeWish(site.id, !site.wanted, () => this.refresh())
  },
  chooseDate(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const site = sites.find(s => s.id === event.currentTarget.dataset.id)
    if (site) confirmVisit(site, event.detail.value, () => this.refresh())
  }
})
