import { catalog, provincesOf, Site, siteLocation } from './catalog'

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
  province?: string | null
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

export function actualProvince(visit: Visit) {
  if (visit.province !== undefined) return visit.province
  const site = catalog.get(visit.siteId)
  return site && !site.otherProvinces?.length ? site.province : null
}

export function validateDraft(site: Site | undefined, draft: VisitDraft, currentMonth: string) {
  if (!validMonth(draft.date) || draft.date > currentMonth) throw Error('请选择有效的到访年月，不能晚于本月')
  const note = draft.note ?? ''
  if (typeof note !== 'string' || noteLength(note) > noteLimit) throw Error('随手记最多 500 字，请缩短后保存')
  const choices = site ? provincesOf(site) : []
  if (site && draft.province != null && !choices.includes(draft.province)) throw Error('请选择该景区的实际到访省份')
  const province = choices.length === 1 ? choices[0] : draft.province ?? null
  return { date: draft.date, note, province }
}

export function addVisit(current: Visit[], siteId: string, date: string, currentMonth: string, nextId?: number, extra: Omit<VisitDraft,'date'> = {}): Visit[] {
  const site = catalog.get(siteId)
  if (!site) throw Error('景区不可用')
  const input = validateDraft(site, { ...extra, date }, currentMonth)
  const id = nextId ?? current.reduce((max, item) => Math.max(max, item.id), 0) + 1
  const first = current.find(v => v.siteId === siteId)
  return [...current, { id, siteId, ...input, version: 1, stampSince: first?.stampSince ?? first?.id ?? id }]
}

export function summarize(visits: Visit[]) {
  return {
    siteCount: new Set(visits.map(v => v.siteId)).size,
    visitCount: visits.length,
    provinceCount: new Set(visits.map(actualProvince).filter(Boolean)).size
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
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  return sorted.map((v, i) => {
    const site = catalog.get(v.siteId)
    const year = v.date.slice(0, 4)
    const province = actualProvince(v)
    const location = !site ? '历史景区' : site.otherProvinces?.length ? province || '实访省份待补充' : siteLocation(site)
    return {
      ...v, year, month: v.date.slice(5), province,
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
  const province = actualProvince(target)
  const dark = province && !remaining.some(v => actualProvince(v) === province)
  return (last ? '这是该景区最后一次到访。删除后将恢复为未去，失去该景区的印章资格。' : '')
    + (dark ? province + '将不再点亮。' : '') + '删除后无法恢复。'
}
