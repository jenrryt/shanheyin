import { sites } from './catalog'

export interface Visit {
  id: number
  siteId: string
  // 新写入只接受年月。兼容读取未补录的旧版数据。
  stampSince?: number
  date: string | null
}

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

export function addVisit(current: Visit[], siteId: string, date: string, currentMonth: string, nextId?: number): Visit[] {
  if (!sites.some(site => site.id === siteId) ||
    typeof date !== 'string' || !validMonth(date) || date > currentMonth) {
    throw new Error('请检查景区和到访年月')
  }
  const id = nextId ?? current.reduce((max, item) => Math.max(max, item.id), 0) + 1
  const first = current.find(v => v.siteId === siteId)
  return [...current, { id, siteId, date, stampSince: first?.stampSince ?? first?.id ?? id }]
}

export function summarize(visits: Visit[]) {
  const ids = new Set(visits.map(v => v.siteId))
  const visited = sites.filter(site => ids.has(site.id))
  return {
    siteCount: ids.size,
    visitCount: visits.length,
    provinceCount: new Set(visited.map(site => site.province)).size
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
    const site = sites.find(s => s.id === v.siteId)
    const year = v.date.slice(0, 4)
    return {
      ...v, year, month: v.date.slice(5),
      yearLabel: year ? year + ' 年' : '旧记录',
      monthLabel: v.date.slice(5) ? v.date.slice(5) + ' 月' : '待补录',
      showYear: i === 0 || sorted[i - 1].date.slice(0, 4) !== year,
      name: site?.name ?? '历史景区', art: site?.art ?? 'peaks',
      location: site ? site.province + ' · ' + site.city : '已从名录移除'
    }
  })
}

export function deletionImpact(visits: Visit[], id: number) {
  const target = visits.find(v => v.id === id)
  if (!target || visits.some(v => v.id !== id && v.siteId === target.siteId)) return '删除后无法恢复。'
  const site = sites.find(s => s.id === target.siteId)
  const remaining = visits.filter(v => v.id !== id)
  const dark = site && summarize(remaining).provinceCount < summarize(visits).provinceCount
  return '这是该景区最后一次到访。删除后将恢复为未去，失去该景区的印章资格'
    + (dark ? '，' + site.province + '也将不再点亮' : '') + '。删除后无法恢复。'
}
