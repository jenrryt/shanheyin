import { byProvince, filterSites, Status, statuses } from '../../domain/catalog'
import { mapMarkers } from '../../app-core/map-markers'
import { mapView, MapView, nationalView, Point } from '../../domain/map'
import { personalView } from '../../app-core/personal'
import { changeWish, openVisit, openSite } from '../../services/actions'
import { journal, reportError } from '../../services/journal'

const nationwide = [{latitude: 53.6,longitude: 73.4},{latitude: 3.5,longitude: 135.2}]
const point = ({latitude,longitude}: Point) => ({latitude,longitude})

function selection(keyword: string, visited: string[], wanted: string[], status: Status, selectedId = '', counts: Record<string,number> = {}, view: MapView = nationalView) {
  const results = filterSites(keyword, visited, wanted, status).map(s => ({...s, count: counts[s.id] || 0}))
  const selected = results.find(s => s.id === selectedId) || results[0] || null
  return { results, selected, ...mapMarkers(results, selected?.id || '', view),
    groups: byProvince(results), candidates: [] as typeof results }
}

Page({
  view: nationalView,
  generation: 0,
  pending: [] as string[],
  data: {
    failed: false, counts: {} as Record<string,number>,
    folded: {} as Record<string,boolean>,
    initialPoints: nationwide,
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
      this.setData({ failed: false, counts, visited, wanted, ...selection(this.data.keyword, visited, wanted, this.data.status, this.data.selected?.id, counts, this.view) }, () => this.readView())
    } catch (error) { this.setData({ failed: true }); reportError(error) }
  },
  clearKeyword() {
    this.updateResults('', this.data.status)
  },
  search(event: WechatMiniprogram.Input) {
    this.updateResults(event.detail.value, this.data.status)
  },
  updateResults(keyword: string, status: Status) {
    this.pending = []
    this.generation++
    this.view = nationalView
    const next = selection(keyword, this.data.visited, this.data.wanted, status, '', this.data.counts)
    const folded = { ...this.data.folded }
    if (keyword.trim()) for (const group of next.groups) delete folded[group.province]
    this.setData({ keyword, status, folded, initialPoints: nationwide, ...next }, () => this.resetMap())
  },
  toggleProvince(event: WechatMiniprogram.TouchEvent) {
    const name = event.currentTarget.dataset.name
    this.setData({ folded: { ...this.data.folded, [name]: !this.data.folded[name] } })
  },
  changeMode(event: WechatMiniprogram.TouchEvent) {
    const mapMode = event.currentTarget.dataset.mode === 'map'
    if (mapMode === this.data.mapMode) return
    this.generation++
    this.pending = []
    const region = this.view.region
    const initialPoints = region ? [point(region.southwest),point(region.northeast)] : nationwide
    this.setData({ mapMode, initialPoints, candidates: [] }, () => this.readView())
  },
  resetMap() {
    if (!this.data.mapMode || !this.data.selected) return
    this.generation++
    this.pending = []
    this.setData({ candidates: [] })
    wx.createMapContext('site-map',this).includePoints({
      points: nationwide, padding: [0,0,0,0], success: () => this.readView()
    })
  },
  onResize() { this.readView() },
  onUnload() {
    this.generation++
    this.pending = []
  },
  regionChanged(event: WechatMiniprogram.CustomEvent<{type?: string}>) {
    this.generation++
    if ((event.detail?.type || event.type) === 'end') this.readView()
  },
  readView() {
    if (!this.data.mapMode || !this.data.selected) return
    const ticket = ++this.generation
    wx.createSelectorQuery().in(this).select('#site-map').boundingClientRect(rect => {
      if (ticket !== this.generation || !rect?.width) return
      wx.createMapContext('site-map',this).getRegion({ success: region => {
        if (ticket !== this.generation) return
        const view = mapView(region, rect.width)
        if (!view) return
        this.view = view
        const next = mapMarkers(this.data.results, this.data.selected.id, view)
        // 缩放到极限后仍重叠，改为让用户在卡片位置选择。
        const ids = this.pending
        this.pending = []
        const stillGrouped = (keys: string[]) => Object.values(next.members).some(group =>
          keys.every(id => group.includes(id)))
        if (ids.length && stillGrouped(ids)) this.showCandidates(ids)
        else if (this.data.candidates.length && !stillGrouped(this.data.candidates.map(s => s.id))) {
          this.setData({ candidates: [] })
        }
        if (JSON.stringify(next.markers) !== JSON.stringify(this.data.markers) ||
            JSON.stringify(next.members) !== JSON.stringify(this.data.members)) this.setData(next)
      } })
    }).exec()
  },
  showCandidates(ids: string[]) {
    this.setData({ candidates: this.data.results.filter(site => ids.includes(site.id)) })
  },
  selectMarker(event: WechatMiniprogram.CustomEvent<{ markerId: number }>) {
    const ids = this.data.members[event.detail.markerId]
    if (!ids) return
    this.pending = []
    if (ids.length === 1) return this.pick(ids[0])
    const points = this.data.results.filter(s => ids.includes(s.id)).map(point)
    if (points.every(p => p.latitude === points[0].latitude && p.longitude === points[0].longitude)) {
      return this.showCandidates(ids)
    }
    this.generation++
    this.pending = ids
    this.setData({ candidates: [] })
    wx.createMapContext('site-map',this).includePoints({
      points, padding: [42,32,28,32],
      // 视野未改变时部分客户端不会发出 regionchange。
      success: () => setTimeout(() => {
        if (this.pending === ids) this.readView()
      }, 650),
      fail: () => {
        if (this.pending !== ids) return
        this.pending = []
        this.showCandidates(ids)
      }
    })
  },
  chooseCandidate(event: WechatMiniprogram.TouchEvent) {
    this.pick(event.currentTarget.dataset.id)
  },
  pick(id: string) {
    const selected = this.data.results.find(s => s.id === id)
    if (selected) this.setData({ selected, candidates: [], ...mapMarkers(this.data.results,id,this.view) })
  },
  openSite,
  filterStatus(event: WechatMiniprogram.TouchEvent) {
    const status = event.currentTarget.dataset.status as Status
    this.updateResults(this.data.keyword, status)
  },
  toggleWish(event: WechatMiniprogram.TouchEvent) {
    const site = this.data.results.find(s => s.id === event.currentTarget.dataset.id)
    if (site) return changeWish(site.id, !site.wanted, () => this.refresh())
  },
  openVisit
})
