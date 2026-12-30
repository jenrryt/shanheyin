import { areaOptions, byProvince, filterSites, Status, statuses } from '../../domain/catalog'
import { mapMarkers } from '../../app-core/map-markers'
import { mapView, MapView, nationalView, Point } from '../../domain/map'
import { personalView } from '../../app-core/personal'
import { changeWish, openVisit, openSite } from '../../services/actions'
import { journal, reportError } from '../../services/journal'

const nationwide = [{latitude: 53.6,longitude: 73.4},{latitude: 3.5,longitude: 135.2}]
const point = ({latitude,longitude}: Point) => ({latitude,longitude})

const initial = {
  keyword:'', status:'全部' as Status, province:'', city:'', onlyArea:false,
  visited:[] as string[], wanted:[] as string[], counts:{} as Record<string,number>
}
function selection(state: typeof initial, view:MapView, selectedId='') {
  const {keyword,visited,wanted,status,counts,province,city,onlyArea}=state
  const results=filterSites(keyword,visited,wanted,status,{province,city}).map(s=>({...s,count:counts[s.id]||0}))
  const selected=results.find(s=>s.id===selectedId) ?? null
  const map=mapMarkers(results, selectedId,view)
  const visible=new Set(Object.values(map.members).flat())
  const groups=byProvince(onlyArea ? results.filter(s=>visible.has(s.id)) : results)
  const {provinces,cities}=areaOptions(province)
  return { results, selected, ...map, groups, candidates:[] as typeof results,
    provinceLabels:['全部省份',...provinces.slice(1)],cityLabels:['全部城市',...cities.slice(1)],
    provinceIndex:provinces.indexOf(province), cityIndex:cities.indexOf(city) }
}

Page({
  view: nationalView,
  generation: 0,
  listOffset: 0,
  lastMarkerTap: 0,
  pending: [] as string[],
  data: {
    failed:false, mapFailed:false, locating:false, folded:{} as Record<string,boolean>,
    initialPoints:nationwide, statuses, mapMode:false, ...initial, ...selection(initial,nationalView)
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
      this.setData({ failed: false, counts, visited, wanted, ...selection({...this.data,visited,wanted,counts},this.view,this.data.selected?.id) }, () => this.readView())
    } catch (error) { this.setData({ failed: true }); reportError(error) }
  },
  clearKeyword() { this.updateResults({keyword:''}) },
  search(event: WechatMiniprogram.Input) { this.updateResults({keyword:event.detail.value}) },
  chooseProvince(e: WechatMiniprogram.CustomEvent<{value:string}>) {
    this.updateResults({province:areaOptions().provinces[Number(e.detail.value)],city:''})
  },
  chooseCity(e: WechatMiniprogram.CustomEvent<{value:string}>) {
    this.updateResults({city:areaOptions(this.data.province).cities[Number(e.detail.value)]})
  },
  toggleArea() { this.updateResults({onlyArea:!this.data.onlyArea},true) },
  resetFilters() { this.updateResults({status:'全部',province:'',city:'',onlyArea:false}) },
  updateResults(patch:Partial<typeof initial>,keep=false) {
    this.pending=[]
    this.generation++
    this.listOffset=0
    const state={...this.data,...patch}
    const retain=keep || state.onlyArea
    if (!retain) this.view=nationalView
    const next=selection(state,this.view,keep ? state.selected?.id : '')
    const folded={...this.data.folded}
    if (state.keyword.trim() || state.province) for (const group of next.groups) delete folded[group.province]
    this.setData({...patch,folded,...next,...(retain?{}:{initialPoints:nationwide})},()=>{
      if (!retain) this.resetMap()
    })
  },
  onPageScroll(e:WechatMiniprogram.Page.IPageScrollOption) {
    if (!this.data.mapMode) this.listOffset=e.scrollTop
  },
  mapError() {
    this.pending=[]
    this.generation++
    this.setData({mapFailed:true,mapMode:false,onlyArea:false,groups:byProvince(this.data.results)})
  },
  retryMap() {
    this.view=nationalView
    this.setData({mapFailed:false,mapMode:true,initialPoints:nationwide,
      ...selection(this.data,this.view)},()=>this.readView())
  },
  locate() {
    if (this.data.locating) return
    if (!wx.getLocation) return wx.showToast({title:'当前版本不支持定位',icon:'none'})
    this.setData({locating:true})
    wx.getLocation({type:'gcj02',
      success:({latitude,longitude})=>{
        if (!this.data.mapMode) return
        this.dismiss()
        wx.createMapContext('site-map',this).includePoints({
          points:[{latitude:latitude-.12,longitude:longitude-.12},{latitude:latitude+.12,longitude:longitude+.12}],
          padding:[0,0,0,0], success:()=>this.readView(), fail:()=>this.mapError()
        })
      },
      fail:()=>wx.showToast({title:'未获取位置，已保留原视野',icon:'none'}),
      complete:()=>this.setData({locating:false})
    })
  },
  blankTap() {
    if (Date.now()-this.lastMarkerTap>150) this.dismiss()
  },
  dismiss() {
    this.pending=[]
    this.setData({selected:null,candidates:[],...mapMarkers(this.data.results,'',this.view)})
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
    const scrollTop=mapMode ? 0 : this.listOffset
    this.setData({ mapMode,mapFailed:false,initialPoints,candidates:[] },()=>{
      wx.pageScrollTo?.({scrollTop,duration:0})
      this.readView()
    })
  },
  resetMap() {
    if (!this.data.mapMode || !this.data.results.length) return
    this.generation++
    this.dismiss()
    wx.createMapContext('site-map',this).includePoints({
      points: nationwide, padding: [0,0,0,0], success: () => this.readView(), fail:()=>this.mapError()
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
    if (!this.data.mapMode || !this.data.results.length) return
    const ticket = ++this.generation
    wx.createSelectorQuery().in(this).select('#site-map').boundingClientRect(rect => {
      if (ticket !== this.generation || !rect?.width) return
      wx.createMapContext('site-map',this).getRegion({ fail:()=>{if(ticket===this.generation) this.mapError()}, success: region => {
        if (ticket !== this.generation) return
        const view = mapView(region, rect.width)
        if (!view) return
        this.view = view
        const next = mapMarkers(this.data.results, this.data.selected?.id || '', view)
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
            JSON.stringify(next.members) !== JSON.stringify(this.data.members)) {
          const visible=new Set(Object.values(next.members).flat())
          this.setData(this.data.onlyArea ? {...next,groups:byProvince(this.data.results.filter(s=>visible.has(s.id)))} : next)
        }
      } })
    }).exec()
  },
  showCandidates(ids: string[]) {
    this.setData({ candidates: this.data.results.filter(site => ids.includes(site.id)) })
  },
  selectMarker(event: WechatMiniprogram.CustomEvent<{ markerId: number }>) {
    const ids = this.data.members[event.detail.markerId]
    if (!ids) return
    this.lastMarkerTap=Date.now()
    this.pending = []
    if (ids.length === 1) return this.pick(ids[0])
    this.dismiss()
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
    this.updateResults({status})
  },
  toggleWish(event: WechatMiniprogram.TouchEvent) {
    const site = this.data.results.find(s => s.id === event.currentTarget.dataset.id)
    if (site) return changeWish(site.id, !site.wanted, () => this.refresh())
  },
  openVisit
})
