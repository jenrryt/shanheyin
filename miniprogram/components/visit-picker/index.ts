import { localMonth, validMonth } from '../../domain/visits'

Component({
  properties: { label: String, value: String },
  data: { current: localMonth(new Date()) },
  pageLifetimes: {
    show() { this.setData({ current: localMonth(new Date()) }) }
  },
  methods: {
    choose(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
      const value = e.detail.value
      if (validMonth(value) && value <= this.data.current) this.triggerEvent('chosen', { value })
    }
  }
})
