import { catalog, provincesOf, siteLocation } from './catalog'

export interface Visit {
  id: number
  siteId: string
  stampSince?: number
  // 旧快照可能缺少年月、地区或版本，不改写原始记录。
  date: string | null
  province?: string | null
  note?: string
  version?: number
  createdAt?: number
}

export interface VisitDraft {
  date: string
  note?: string
}

export const noteLimit = 500
export const noteLength = (note: string) => Array.from(note).length

export function localMonth(now: Date): string {
  const beijing = new Date(now.getTime() + 8 * 3600000)
  return beijing.getUTCFullYear() + '-' + String(beijing.getUTCMonth() + 1).padStart(2, '0')
}

export function validMonth(value: string): boolean {
  return typeof value === 'string' && /^(19|[2-9]\d)\d{2}-(0[1-9]|1[0-2])$/.test(value)
}

export function validStoredDate(value: string): boolean {
  if (/^(19|[2-9]\d)\d{2}$/.test(value) || validMonth(value)) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !validMonth(value.slice(0, 7))) return false
  const [year, month, day] = value.split('-').map(Number)
  return day > 0 && day <= new Date(year, month, 0).getDate()
}

export function visitProvinces(visit: Visit) {
  const site = catalog.get(visit.siteId)
  return site ? provincesOf(site) : []
}

export function validateDraft(draft: VisitDraft, currentMonth: string) {
  if (!validMonth(draft.date) || draft.date > currentMonth) throw Error('请选择有效的到访年月，不能晚于本月')
  const note = draft.note ?? ''
  if (typeof note !== 'string' || noteLength(note) > noteLimit) throw Error('随手记最多 500 字，请缩短后保存')
  return { date: draft.date, note }
}

export function addVisit(current: Visit[], siteId: string, date: string, currentMonth: string, nextId?: number, extra: Omit<VisitDraft,'date'> = {}): Visit[] {
  const site = catalog.get(siteId)
  if (!site || site.inactive) throw Error('景区不可用')
  const input = validateDraft({ ...extra, date }, currentMonth)
  const id = nextId ?? current.reduce((max, item) => Math.max(max, item.id), 0) + 1
  const first = current.find(v => v.siteId === siteId)
  return [...current, { id, siteId, ...input, version: 1, stampSince: first?.stampSince ?? first?.id ?? id }]
}

export function summarize(visits: Visit[]) {
  return {
    siteCount: new Set(visits.map(v => v.siteId)).size,
    visitCount: visits.length,
    provinceCount: new Set(visits.flatMap(visitProvinces)).size
  }
}

export const sampleVisits: Visit[] = [
  { id: 1, siteId: 'xihu', date: '2024-04' },
  { id: 2, siteId: 'gugong', date: '2024-11' },
  { id: 3, siteId: 'xihu', date: '2025-03' },
  { id: 4, siteId: 'jiuzhaigou', date: '2025-09' },
  { id: 5, siteId: 'huangshan', date: '2025-10' }
]

export function timeline(visits: Visit[]) {
  const sorted = visits.map(v => ({ ...v, date: v.date?.slice(0, 7) ?? '' }))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? b.id) - (a.createdAt ?? a.id) || b.id - a.id)
  return sorted.map((v, i) => {
    const site = catalog.get(v.siteId)
    const year = v.date.slice(0, 4)
    const location = site ? siteLocation(site) : '历史景区'
    return {
      ...v, year, month: v.date.slice(5),
      yearLabel: year ? year + ' 年' : '旧记录',
      monthLabel: v.date.slice(5) ? v.date.slice(5) + ' 月' : '待补录',
      dateLabel: validMonth(v.date) ? v.date : (year ? year + ' 年 · 月份待补录' : '年月待补录'),
      showYear: i === 0 || sorted[i - 1].date.slice(0, 4) !== year,
      name: site?.name ?? '历史景区', art: site?.art ?? 'peaks', location
    }
  })
}

export function deletionImpact(visits: Visit[], id: number) {
  const target = visits.find(v => v.id === id)
  if (!target) return '记录已不存在。'
  const remaining = visits.filter(v => v.id !== id)
  const last = !remaining.some(v => v.siteId === target.siteId)
  const lit = new Set(remaining.flatMap(visitProvinces))
  const dark = visitProvinces(target).filter(p=>!lit.has(p))
  return (last ? '这是该景区最后一次到访。删除后将恢复为未去，失去该景区的印章资格。' : '')
    + (dark.length ? dark.join('、') + '将不再点亮。' : '') + '删除后无法恢复。'
}

// 先算当期全国统计，再按省、景区缩小明细，避免把跨省景区重复相加。
export function footprintView(visits: Visit[], year = '', province = '', siteId = '') {
  const all = timeline(visits)
  const years = Array.from(new Set(all.map(v=>v.year).filter(Boolean)))
  // 跨年编辑或删掉该年最后一条记录后，仍显示当前筛选和空态。
  if (year && !years.includes(year)) years.push(year)
  const period = all.filter(v=>!year || v.year===year)
  const provinces = Array.from(new Set(period.flatMap(visitProvinces)))
  const region = provinces.includes(province) ? province : ''
  const rows = region ? period.filter(v=>visitProvinces(v).includes(region)) : period
  const counts = new Map<string,number>()
  for (const v of rows) counts.set(v.siteId,(counts.get(v.siteId) ?? 0)+1)
  const places = Array.from(counts,([id,count])=>{
    const site = catalog.get(id)
    return { id, count, name:site?.name ?? '历史景区', art:site?.art ?? 'peaks' }
  })
  const current = region && places.find(p=>p.id===siteId)
  const entries = rows.filter(v=>!current || v.siteId===current.id).map((v,i,list)=>({
    ...v, showYear: !i || list[i-1].year!==v.year, repeated: (counts.get(v.siteId) ?? 0)>1
  }))
  return { yearIndex:year ? years.indexOf(year)+1 : 0, years:['全部年份',...years], year, province:region, provinces, places,
    provinceVisits:region ? rows.length : 0, siteId:current ? current.id : '', placeName:current ? current.name : '',
    entries, stats:summarize(period) }
}
