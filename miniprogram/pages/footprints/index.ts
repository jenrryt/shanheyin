import { dragHeight, halfHeight, settleHeight } from '../../app-core/footprint-sheet'
import { drawAtlas, provinceAt } from '../../atlas/footprint'
import { openVisit } from '../../services/actions'
import { deletionImpact, sampleVisits, footprintView, Visit } from '../../domain/visits'
import { journal, reportError } from '../../services/journal'

Page({
  data: {
    ...footprintView([]), visits: [] as Visit[], sample:false, failed:false,
    mapMode:false, atlasFailed:false, pickerOptions:[] as string[], height:halfHeight, dragging:false
  },
  drawId:0,
  drag:null as {y:number, height:number, viewport:number} | null,
  projection: { scale:0, left:0, top:0 },
  async onShow() {
    try {
      const visits = this.data.sample ? sampleVisits : await journal.list()
      this.update(visits,this.data.year,this.data.province,this.data.siteId)
    } catch (error) {
      this.setData({ failed:true })
      reportError(error)
    }
  },
  update(visits:Visit[], year='', province='', siteId='') {
    const view=footprintView(visits,year,province,siteId)
    this.drag=null
    this.setData({
      visits, ...view, failed:false, dragging:false,
      pickerOptions:['请选择省份',...view.provinces],
      height:view.province && view.province===this.data.province ? this.data.height : halfHeight
    },()=>this.paint())
  },
  changeMode(e:WechatMiniprogram.TouchEvent) {
    const mapMode=e.currentTarget.dataset.mode==='map'
    if (mapMode===this.data.mapMode) return
    this.setData({mapMode,atlasFailed:false})
    this.update(this.data.visits,this.data.year)
    wx.pageScrollTo?.({scrollTop:0,duration:0})
  },
  closeSheet() {
    this.update(this.data.visits,this.data.year)
  },
  dragStart(e:WechatMiniprogram.TouchEvent) {
    if (!e.touches.length) return
    this.drag={y:e.touches[0].clientY,height:this.data.height,viewport:wx.getWindowInfo().windowHeight}
    this.setData({dragging:true})
  },
  dragMove(e:WechatMiniprogram.TouchEvent) {
    if (!this.drag || !e.touches.length) return
    const {height,y,viewport}=this.drag
    const next=dragHeight(height,e.touches[0].clientY-y,viewport)
    if (next!==this.data.height) this.setData({height:next})
  },
  dragEnd(e:WechatMiniprogram.TouchEvent) {
    if (!this.drag) return
    const {height,y}=this.drag
    const target=settleHeight(height,(e.changedTouches[0]?.clientY ?? y)-y)
    this.drag=null
    if (!target) return this.closeSheet()
    this.setData({height:target,dragging:false})
  },
  dragCancel() {
    if (this.drag) this.setData({height:this.drag.height,dragging:false})
    this.drag=null
  },
  blockScroll() {
    // 遮罩拦截下层页面的滚动。
  },
  onResize() { this.paint() },
  paint() {
    const ticket=++this.drawId
    if (!this.data.mapMode || this.data.atlasFailed || this.data.failed) return
    wx.createSelectorQuery().in(this).select('#atlas').fields({node:true,size:true}, res=>{
      if (ticket!==this.drawId) return
      try {
        if (!res?.node || !res.width || !res.height) throw Error('地图画布不可用')
        this.projection=drawAtlas(res.node,res.width,res.height,wx.getWindowInfo().pixelRatio,
          this.data.provinces,this.data.province)
      } catch {
        this.setData({atlasFailed:true})
      }
    }).exec()
  },
  tapAtlas(event:WechatMiniprogram.TouchEvent) {
    const {scale,left,top}=this.projection
    if (!scale) return
    const t=event.changedTouches?.[0] as {x?:number;y?:number;clientX:number;clientY:number}
    if (!t) return
    const hit=(x:number,y:number)=>{
      const name=provinceAt((x-left)/scale,(y-top)/scale,this.data.provinces)
      if (this.data.mapMode && !this.data.province && name) this.update(this.data.visits,this.data.year,name)
    }
    if (t.x!=null && t.y!=null) return hit(t.x,t.y)
    // 普通触摸事件只有视口坐标，按当前滚动位置换算到画布内部。
    wx.createSelectorQuery().in(this).select('#atlas').boundingClientRect(rect=>{
      if (rect) hit(t.clientX-rect.left,t.clientY-rect.top)
    }).exec()
  },
  chooseYear(e:WechatMiniprogram.CustomEvent<{value:string}>) {
    const index=Number(e.detail.value)
    this.update(this.data.visits,index ? this.data.years[index] : '')
  },
  clearYear() { this.update(this.data.visits) },
  chooseProvince(e:WechatMiniprogram.CustomEvent<{value:string}>) {
    const name=this.data.provinces[Number(e.detail.value)-1]
    if (name) this.update(this.data.visits,this.data.year,name)
  },
  choosePlace(e:WechatMiniprogram.TouchEvent) {
    this.update(this.data.visits,this.data.year,this.data.province,e.currentTarget.dataset.id || '')
  },
  onHide() {
    this.drawId++
    this.dragCancel()
    if (this.data.sample) this.setData({ sample:false,visits:[],...footprintView([]) })
  },
  async toggleSample() {
    this.setData({ sample:!this.data.sample,year:'',province:'',siteId:'' })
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
