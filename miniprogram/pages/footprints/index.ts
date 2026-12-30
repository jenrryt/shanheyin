import { drawAtlas, provinceAt } from '../../atlas/footprint'
import { openVisit } from '../../services/actions'
import { deletionImpact, sampleVisits, footprintView, Visit } from '../../domain/visits'
import { journal, reportError } from '../../services/journal'

Page({
  data: { ...footprintView([]), visits: [] as Visit[], sample:false, failed:false, atlasFailed:false },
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
    this.setData({ visits, ...footprintView(visits,year,province,siteId), failed:false },()=>this.paint())
  },
  onResize() { this.paint() },
  paint() {
    if (this.data.atlasFailed) return
    wx.createSelectorQuery().in(this).select('#atlas').fields({node:true,size:true}, res=>{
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
      if (name) this.update(this.data.visits,this.data.year,name)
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
  chooseProvince(e:WechatMiniprogram.TouchEvent) {
    this.update(this.data.visits,this.data.year,e.currentTarget.dataset.name || '')
  },
  choosePlace(e:WechatMiniprogram.TouchEvent) {
    this.update(this.data.visits,this.data.year,this.data.province,e.currentTarget.dataset.id || '')
  },
  onHide() {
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
