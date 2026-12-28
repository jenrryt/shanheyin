import { localMonth } from '../../domain/visits'

function options(yearIndex = 0) {
  const current = localMonth(new Date())
  const year = Number(current.slice(0, 4))
  const years = ['日期不详', ...Array.from({ length: year - 1899 }, (_, i) => year - i + ' 年')]
  const last = yearIndex === 1 ? Number(current.slice(5)) : 12
  const months = yearIndex === 0 ? ['—'] : ['只记年份', ...Array.from({ length: last }, (_, i) => i + 1 + ' 月')]
  return [years, months]
}

Component({
  properties: { label: String },
  data: { ranges: options(), indices: [0,0] },
  methods: {
    reset() { this.setData({ ranges: options(), indices: [0,0] }) },
    changeColumn(e: WechatMiniprogram.CustomEvent<{ column: number, value: number }>) {
      if (e.detail.column === 0) {
        this.setData({ ranges: options(e.detail.value), indices: [e.detail.value,0] })
      }
    },
    choose(e: WechatMiniprogram.CustomEvent<{ value: number[] }>) {
      const [y,m] = e.detail.value
      const year = this.data.ranges[0][y].slice(0,4)
      this.triggerEvent('chosen', { value: y ? year + (m ? '-' + String(m).padStart(2,'0') : '') : null })
      this.reset()
    }
  }
})
