import { addVisit, localMonth, validStoredDate, Visit } from './visits'

export interface Journal {
  list(): Promise<Visit[]>
  record(siteId: string, date: string): Promise<void>
  remove(id: number): Promise<void>
}

interface StorageAdapter {
  read(key: string): unknown
  write(key: string, visits: Visit[]): void
}

const key = 'shanheyin:visits:v1'

function read(storage: StorageAdapter): Visit[] {
  const raw = storage.read(key)
  if (raw === '') return []
  if (!Array.isArray(raw) || !raw.every(v =>
    v && Number.isSafeInteger(v.id) && v.id > 0 && typeof v.siteId === 'string'
    && typeof v.date === 'string' && validStoredDate(v.date)
  ) || new Set(raw.map(v => v.id)).size !== raw.length) {
    throw new Error('本机记录格式异常')
  }
  return raw
}

// 本地读改写保持同步，接口允许将来注入云端实现。
export function createJournal(storage: StorageAdapter): Journal {
  return {
    async list() { return read(storage) },
    async record(siteId, date) {
      storage.write(key, addVisit(read(storage), siteId, date, localMonth(new Date())))
    },
    async remove(id) {
      storage.write(key, read(storage).filter(v => v.id !== id))
    }
  }
}
