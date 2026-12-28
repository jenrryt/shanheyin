import { sites } from './catalog'

export interface Visit {
  id: number
  siteId: string
  // 新记录只保存 YYYY-MM。旧版本带日的原值在读写时保留。
  date: string
}

export function localMonth(now: Date): string {
  return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0')
}

function validMonth(value: string): boolean {
  return /^(19|[2-9]\d)\d{2}-(0[1-9]|1[0-2])$/.test(value)
}

export function validStoredDate(value: string): boolean {
  if (validMonth(value)) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !validMonth(value.slice(0, 7))) return false
  const [year, month, day] = value.split('-').map(Number)
  return day > 0 && day <= new Date(year, month, 0).getDate()
}

export function addVisit(current: Visit[], siteId: string, date: string, currentMonth: string): Visit[] {
  if (!sites.some(site => site.id === siteId) || !validMonth(date) || date > currentMonth) {
    throw new Error('请检查景区和到访年月')
  }
  const id = current.reduce((max, item) => Math.max(max, item.id), 0) + 1
  return [...current, { id, siteId, date }]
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
  const sorted = visits.map(v => ({ ...v, date: v.date.slice(0, 7) }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  return sorted.map((v, i) => {
    const site = sites.find(s => s.id === v.siteId)
    const year = v.date.slice(0, 4)
    return {
      ...v, year, month: v.date.slice(5),
      showYear: i === 0 || !sorted[i - 1].date.startsWith(year),
      name: site?.name ?? '历史景区', art: site?.art ?? 'peaks',
      location: site ? site.province + ' · ' + site.city : '已从名录移除'
    }
  })
}
