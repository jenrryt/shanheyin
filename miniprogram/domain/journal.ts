import { catalog } from './catalog'
import { addVisit, localMonth, validStoredDate, Visit, VisitDraft, validateDraft } from './visits'

export interface Wish {
  siteId: string
  name: string
  wantedAt: number
}

export interface PersonalData {
  visits: Visit[]
  wishes: Wish[]
}

export interface SaveVisit extends VisitDraft {
  requestId: string
  siteId: string
  id?: number
  version?: number
}

interface Receipt {
  requestId: string
  id: number
  siteId: string
  version: number
}

interface Snapshot extends PersonalData {
  receipts?: Receipt[]
  schemaVersion: 2
  revision: number
  nextId: number
}

export interface Journal {
  pull(): Promise<PersonalData>
  get(id: number): Promise<Visit | undefined>
  execute(command: SaveVisit): Promise<number>
  list(): Promise<Visit[]>
  setWanted(siteId: string, wanted: boolean): Promise<void>
  record(siteId: string, date: string): Promise<void>
  remove(id: number, version?: number): Promise<void>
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
    && (v.note === undefined || typeof v.note === 'string')
    && (v.province == null || (typeof v.province === 'string' && v.province.length > 0))
    && (v.version === undefined || (Number.isSafeInteger(v.version) && v.version > 0))
    && (v.date === null || (typeof v.date === 'string' && validStoredDate(v.date)))
  ) && new Set(raw.map(v => v.id)).size === raw.length
}

function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object') return false
  const s = value as Snapshot
  return s.schemaVersion === 2 && Number.isSafeInteger(s.revision) && s.revision >= 0
    && (s.receipts === undefined || (Array.isArray(s.receipts) && s.receipts.every(r =>
      r && typeof r.requestId === 'string' && Number.isSafeInteger(r.id) && typeof r.siteId === 'string'
      && Number.isSafeInteger(r.version))))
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
    if (slot === '' || slot === 'legacy') {
      if (slot === '' && (storage.read(prefix + 'a') !== '' || storage.read(prefix + 'b') !== '')) throw Error(invalid)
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
  function submit<T>(change: (s: Snapshot, replay: () => void) => T) {
    const result = pending.then(() => {
      const { slot, state } = read()
      const next = { ...state, revision: state.revision + 1 }
      let replayed = false
      const value = change(next, () => { replayed = true })
      if (replayed) return value
      if (!isSnapshot(next)) throw Error(invalid)
      const target = slot === 'a' ? 'b' : 'a'
      // 首次写入前标明有效来源，未切换指针的备用槽不可恢复为已提交记录。
      if (slot === '') storage.write(pointer, 'legacy')
      storage.write(prefix + target, next)
      const check = storage.read(prefix + target)
      if (!isSnapshot(check) || JSON.stringify(check) !== JSON.stringify(next)) throw Error(invalid)
      storage.write(pointer, target)
      if (storage.read(pointer) !== target) throw Error(invalid)
      return value
    })
    pending = result.then(() => {}, () => {})
    return result
  }

  async function pull() {
    await pending
    const { visits, wishes } = read().state
    return { visits, wishes }
  }
  function execute(command: SaveVisit) {
    const input = { ...command }
    return submit((s, replay) => {
      const { requestId, siteId, id } = input
      if (!requestId || typeof requestId !== 'string' || requestId.length > 128) throw Error('请求标识无效')
      const previous = s.receipts?.find(r => r.requestId === requestId)
      const site = catalog.get(siteId)
      const month = localMonth(now())
      const fields = validateDraft(site, input, month)
      if (previous) {
        const saved = s.visits.find(v => v.id === previous.id)
        if (previous.siteId !== siteId || (id ?? previous.id) !== previous.id ||
          (id === undefined ? previous.version !== 1 : previous.version !== (input.version ?? 0) + 1) ||
          !saved || saved.version !== previous.version || saved.note !== fields.note ||
          saved.date !== fields.date || saved.province !== fields.province) throw Error('请求已处理，记录已变化，请重新打开')
        // 已确认的重试只返回原 ID，不写入新快照。
        replay()
        return previous.id
      }
      let saved: Visit
      if (id === undefined) {
        s.visits = addVisit(s.visits, siteId, fields.date, month, s.nextId++, fields)
        saved = s.visits[s.visits.length - 1]
        saved.createdAt = now().getTime()
        s.wishes = s.wishes.filter(w => w.siteId !== siteId)
      } else {
        const old = s.visits.find(v => v.id === id)
        if (!old || old.siteId !== siteId || (old.version ?? 1) !== input.version) throw Error('记录已变化，请重新打开')
        saved = { ...old, ...fields, province: site ? fields.province : old.province ?? null, version: (old.version ?? 1) + 1 }
        s.visits = s.visits.map(v => v.id === id ? saved : v)
      }
      s.receipts = [...(s.receipts ?? []), { requestId, siteId, id: saved.id, version: saved.version! }]
      return saved.id
    })
  }
  return {
    pull, execute,
    async get(id) { return (await pull()).visits.find(v => v.id === id) },
    async list() { return (await pull()).visits },
    setWanted(siteId, wanted) {
      return submit(s => {
        if (!wanted) {
          s.wishes = s.wishes.filter(w => w.siteId !== siteId)
          return
        }
        const site = catalog.get(siteId)
        if (!site || s.visits.some(v => v.siteId === siteId)) throw Error('无法收藏此景区')
        if (!s.wishes.some(w => w.siteId === siteId)) {
          s.wishes = [{ siteId, name: site.name, wantedAt: now().getTime() }, ...s.wishes]
        }
      })
    },
    async record(siteId, date) {
      await execute({ requestId: requestId(), siteId, date })
    },
    remove(id, version) {
      return submit(s => {
        const current = s.visits.find(v => v.id === id)
        if (!current || (version !== undefined && (current.version ?? 1) !== version)) throw Error('记录已变化，请重新打开')
        s.visits = s.visits.filter(v => v.id !== id)
      })
    }
  }
}

// 仅用于本机保存操作去重，不能用作认证凭据。
let sequence = 0
export function requestId() {
  return [Date.now(), ++sequence, Math.random().toString(36).slice(2)].join('-')
}
