import { sites } from '../domain/catalog'
import type { PersonalData } from '../domain/journal'
import { summarize, timeline } from '../domain/visits'

export function personalView(data: PersonalData) {
  const ordered = data.wishes.slice().sort((a,b) => b.wantedAt - a.wantedAt)
  const active = ordered.flatMap(w => sites.filter(s => s.id === w.siteId))
  const inactive = ordered.filter(w => !sites.some(s => s.id === w.siteId))
  return {
    active, inactive, wanted: active.map(s => s.id),
    visited: Array.from(new Set(data.visits.map(v => v.siteId))),
    stats: summarize(data.visits)
  }
}

export function siteView(siteId: string, data: PersonalData) {
  const site = sites.find(s => s.id === siteId)
  if (!site) return null
  const records = timeline(data.visits.filter(v => v.siteId === siteId))
  return {
    ...site, records, count: records.length,
    latest: records.find(v => v.date)?.date ?? '',
    wanted: data.wishes.some(w => w.siteId === siteId)
  }
}
