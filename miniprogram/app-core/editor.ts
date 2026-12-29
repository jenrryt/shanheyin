import { catalog, provincesOf, siteLocation } from '../domain/catalog'
import { actualProvince, localMonth, noteLength, noteLimit, validMonth, Visit, VisitDraft } from '../domain/visits'
import { requestId, SaveVisit } from '../domain/journal'

export function initEditor(siteId: string, visit?: Visit) {
  const site = catalog.get(siteId)
  if ((!site && !visit) || (visit && visit.siteId !== siteId)) throw Error('找不到景区或到访记录')
  const choices = site ? provincesOf(site) : []
  const province = visit ? actualProvince(visit) : choices.length === 1 ? choices[0] : null
  const draft: VisitDraft = {
    date: visit?.date?.slice(0, 7) ?? '',
    note: visit?.note ?? '', province
  }
  return {
    siteId, name: site?.name ?? '历史景区', art: site?.art ?? 'peaks',
    location: site ? siteLocation(site) : '已从名录移除',
    choices, draft, id: visit?.id ?? 0, version: visit?.version ?? 1
  }
}

export function formState(draft: VisitDraft, original: VisitDraft, now = new Date()) {
  const remaining = noteLimit - noteLength(draft.note ?? '')
  const dirty = draft.date !== original.date || draft.province !== original.province || draft.note !== original.note
  const valid = validMonth(draft.date) && draft.date <= localMonth(now) && remaining >= 0
  return { dirty, remaining, valid, excess: Math.max(0, -remaining) }
}

// 仅内容改变才更换保存请求号。写入成功但回执丢失时，原样重试不会重复记账。
export function saveCommand(editor: ReturnType<typeof initEditor>, draft: VisitDraft, previous?: SaveVisit): SaveVisit {
  if (previous && !formState(draft, previous).dirty && previous.siteId === editor.siteId
    && previous.id === (editor.id || undefined)) return previous
  return { ...draft, siteId: editor.siteId, requestId: requestId(),
    ...(editor.id ? { id: editor.id, version: editor.version } : {}) }
}
