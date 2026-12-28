import { sites } from './catalog'
import { addVisit, localMonth, validStoredDate, Visit } from './visits'

export interface Wish {
  siteId: string
  name: string
  wantedAt: number
}

export interface PersonalData {
  visits: Visit[]
  wishes: Wish[]
}

interface Snapshot extends PersonalData {
  schemaVersion: 2
  revision: number
  nextId: number
}

export interface Journal {
  pull(): Promise<PersonalData>
  list(): Promise<Visit[]>
  setWanted(siteId: string, wanted: boolean): Promise<void>
  record(siteId: string, date: string | null): Promise<void>
  remove(id: number): Promise<void>
}

interface StorageAdapter {
  read(key: string): unknown
  write(key: string, value: unknown): void
}

const legacyKey = 'shanheyin:visits:v1'
const prefix = 'shanheyin:demo:v2:'
const pointer = prefix + 'current'
const invalid = '本机记录异常，请检查存储或恢复备份'

function validVisits(raw: unknown): raw is Visit[] {
  return Array.isArray(raw) && raw.every(v =>
    v && Number.isSafeInteger(v.id) && v.id > 0 && typeof v.siteId === 'string'
    && (v.date === null || (typeof v.date === 'string' && validStoredDate(v.date)))
  ) && new Set(raw.map(v => v.id)).size === raw.length
}

function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object') return false
  const s = value as Snapshot
  return s.schemaVersion === 2 && Number.isSafeInteger(s.revision) && s.revision >= 0
    && validVisits(s.visits) && Number.isSafeInteger(s.nextId) && s.nextId > 0
    && s.visits.every(v => v.id < s.nextId)
    && Array.isArray(s.wishes) && s.wishes.every(w => w && typeof w.siteId === 'string'
      && typeof w.name === 'string' && Number.isSafeInteger(w.wantedAt)
      && !s.visits.some(v => v.siteId === w.siteId))
    && new Set(s.wishes.map(w => w.siteId)).size === s.wishes.length
}

export function createJournal(storage: StorageAdapter, now = () => new Date()): Journal {
  function read() {
    const slot = storage.read(pointer)
    if (slot === '') {
      const raw = storage.read(legacyKey)
      const visits = raw === '' ? [] : raw
      if (!validVisits(visits)) throw Error(invalid)
      const nextId = visits.reduce((n,v) => Math.max(n, v.id + 1), 1)
      const state: Snapshot = { schemaVersion: 2, revision: 0, nextId, visits, wishes: [] }
      return { slot, state }
    }
    if (slot !== 'a' && slot !== 'b') throw Error(invalid)
    const state = storage.read(prefix + slot)
    if (!isSnapshot(state)) throw Error(invalid)
    return { slot, state }
  }

  // M1 所有提交串行执行。读回备用槽后才切换指针，首次迁移也保留旧数据。
  let pending = Promise.resolve()
  function submit(change: (s: Snapshot) => void) {
    const result = pending.then(() => {
      const { slot, state } = read()
      const next = { ...state, revision: state.revision + 1 }
      change(next)
      if (!isSnapshot(next)) throw Error(invalid)
      const target = slot === 'a' ? 'b' : 'a'
      storage.write(prefix + target, next)
      const check = storage.read(prefix + target)
      if (!isSnapshot(check) || JSON.stringify(check) !== JSON.stringify(next)) throw Error(invalid)
      storage.write(pointer, target)
    })
    pending = result.catch(() => {})
    return result
  }

  async function pull() {
    await pending
    const { visits, wishes } = read().state
    return { visits, wishes }
  }
  return {
    pull,
    async list() { return (await pull()).visits },
    setWanted(siteId, wanted) {
      return submit(s => {
        if (!wanted) {
          s.wishes = s.wishes.filter(w => w.siteId !== siteId)
          return
        }
        const site = sites.find(item => item.id === siteId)
        if (!site || s.visits.some(v => v.siteId === siteId)) throw Error('无法收藏此景区')
        if (!s.wishes.some(w => w.siteId === siteId)) {
          s.wishes = [{ siteId, name: site.name, wantedAt: now().getTime() }, ...s.wishes]
        }
      })
    },
    record(siteId, date) {
      return submit(s => {
        s.visits = addVisit(s.visits, siteId, date, localMonth(now()), s.nextId++)
        s.wishes = s.wishes.filter(w => w.siteId !== siteId)
      })
    },
    remove(id) {
      return submit(s => { s.visits = s.visits.filter(v => v.id !== id) })
    }
  }
}
