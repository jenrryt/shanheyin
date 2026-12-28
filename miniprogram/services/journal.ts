import { addVisit, localDay, validDay, Visit } from '../domain/visits'

export interface Journal {
  list(): Promise<Visit[]>
  record(siteId: string, date: string): Promise<void>
  remove(id: number): Promise<void>
}

const key = 'shanheyin:visits:v1'

function read(): Visit[] {
  const raw = wx.getStorageSync(key)
  if (raw === '') return []
  if (!Array.isArray(raw) || !raw.every(v =>
    v && Number.isSafeInteger(v.id) && v.id > 0 && typeof v.siteId === 'string'
    && typeof v.date === 'string' && validDay(v.date)
  ) || new Set(raw.map(v => v.id)).size !== raw.length) {
    throw new Error('本机记录格式异常')
  }
  return raw
}

// 本地读改写保持同步，接口允许将来注入云端实现。
export const journal: Journal = {
  async list() { return read() },
  async record(siteId, date) {
    wx.setStorageSync(key, addVisit(read(), siteId, date, localDay(new Date())))
  },
  async remove(id) {
    wx.setStorageSync(key, read().filter(v => v.id !== id))
  }
}

export function reportError(error: unknown) {
  console.error('到访记录操作失败', error)
  wx.showToast({ title: '操作失败，请检查本机存储或日期', icon: 'none' })
}
