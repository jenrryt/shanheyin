import { formState, initEditor, saveCommand } from '../../app-core/editor'
import { SaveVisit } from '../../domain/journal'
import { VisitDraft } from '../../domain/visits'
import { journal } from '../../services/journal'

const blank: VisitDraft = { date: '', province: null, note: '' }

Page({
  data: {
    editor: null as ReturnType<typeof initEditor> | null,
    draft: blank, ...formState(blank, blank), busy: false, error: ''
  },
  command: undefined as SaveVisit | undefined,
  async onLoad(options) {
    try {
      const visit = options.visit ? await journal.get(Number(options.visit)) : undefined
      if (options.visit && !visit) throw Error('记录已删除')
      const editor = initEditor(visit?.siteId ?? options.site ?? '', visit)
      this.setData({ editor, draft: editor.draft, ...formState(editor.draft, editor.draft) })
      if (visit) wx.setNavigationBarTitle({ title: '编辑到访' })
    } catch {
      this.setData({ error: '找不到这次到访或无法读取本机记录，请返回后重试。' })
    }
  },
  change(patch: Partial<VisitDraft>) {
    const { editor, busy } = this.data
    if (!editor || busy) return
    const draft = { ...this.data.draft, ...patch }
    const state = formState(draft, editor.draft)
    if (state.dirty !== this.data.dirty) {
      if (state.dirty) wx.enableAlertBeforeUnload({ message: '到访尚未保存，确定放弃修改？' })
      else wx.disableAlertBeforeUnload()
    }
    this.setData({ draft, ...state, error: '' })
  },
  chooseDate(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.change({ date: event.detail.value })
  },
  chooseProvince(event: WechatMiniprogram.TouchEvent) {
    this.change({ province: event.currentTarget.dataset.province || null })
  },
  noteInput(event: WechatMiniprogram.Input) {
    this.change({ note: event.detail.value })
  },
  cancel() {
    if (this.data.busy) return
    if (!this.data.dirty) return wx.navigateBack()
    wx.showModal({
      title: '放弃本次修改？', content: '尚未保存的年月、地区和随手记将丢失。',
      confirmText: '放弃修改', cancelText: '继续填写', confirmColor: '#ae4734',
      success: result => { if (result.confirm) this.leave() }
    })
  },
  leave(message = '') {
    wx.disableAlertBeforeUnload({ complete: () => wx.navigateBack({
      success: () => { if (message) wx.showToast({ title: message }) },
      fail: () => wx.switchTab({ url: '/pages/footprints/index' })
    }) })
  },
  async save() {
    const { editor, valid, draft, busy, dirty } = this.data
    if (!editor || !valid || busy || !dirty) return
    this.setData({ busy: true, error: '' })
    this.command = saveCommand(editor, draft, this.command)
    try {
      await journal.execute(this.command)
    } catch (error) {
      const changed = error instanceof Error && error.message.includes('已变化')
      this.setData({ busy: false, error: changed ? '记录已变化，请保留随手记并重新打开。' :
        '未能确认保存，请检查年月和本机空间。输入已保留，可重试。' })
      return
    }
    this.leave(editor.id ? '已更新到访' : '已记入足迹')
  }
})
