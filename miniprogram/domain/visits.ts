import { sites } from './catalog'

export interface Visit {
  id: number
  siteId: string
  date: string
}

export function localDay(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-')
}

export function validDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const [y, m, d] = day.split('-').map(Number)
  return localDay(new Date(y, m - 1, d)) === day
}

export function addVisit(current: Visit[], siteId: string, date: string, today: string): Visit[] {
  if (!sites.some(site => site.id === siteId) || !validDay(date) || date > today) {
    throw new Error('请检查景区和到访日期')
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
