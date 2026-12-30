import { createJournal } from '../miniprogram/domain/journal'
import { sites } from '../miniprogram/domain/catalog'
import { sampleVisits, visitProvinces } from '../miniprogram/domain/visits'
import { zipSync, strToU8 } from 'fflate'

// 浏览器本机版、模拟账号和已冻结的 V4 分开存储，不读微信身份或远程服务。
export const root = LOCAL_BUILD ? 'shanhe:m11:' : 'shanhe:dev-demo:'
const volatile = new Map()
let store
try {
  store = window.localStorage
  void store.length
} catch {
  store = { getItem: k => volatile.get(k) ?? null, setItem: (k,v) => volatile.set(k,v) }
}
export const temporary = volatile.size > 0 || typeof store.length !== 'number'
export const accounts = { A:'旅行者甲', B:'旅行者乙' }
export const token = id => store.getItem(root + id + ':generation') || '1'
const key = id => root + id + ':' + token(id)
export const activeId = () => {
  if (LOCAL_BUILD) return 'local'
  const session = store.getItem(root + 'session')
  return Object.keys(accounts).find(id => key(id) === session)
}
function seed() {
  return {
    schemaVersion:2, revision:1, nextId:6,
    visits:sampleVisits.map(v=>({...v,stampSince:v.siteId==='xihu'?1:v.id})),
    wishes:['tianshan','putuo','old'].map((siteId,i)=>({
      siteId, name:sites.find(s=>s.id===siteId)?.name || '历史景区（示例）', wantedAt:3-i
    }))
  }
}
export function login(id) {
  const scope = key(id)
  if (!store.getItem(scope)) {
    const data = id==='A' && token(id)==='1' ?
      { current:'a', a:seed() } : {}
    store.setItem(scope, JSON.stringify(data))
  }
  store.setItem(root + 'session',scope)
}
export function logout() { store.setItem(root + 'session','') }
export function closeAccount(owner) {
  if (!owner || owner !== activeId()) throw Error('账号已变更')
  const scope = key(owner)
  store.setItem(root + owner + ':generation',String(Number(token(owner))+1))
  store.setItem(scope,'{}')
  logout()
}
export function session(id) {
  const scope = key(id)
  function state() {
    if (!id || activeId() !== id || scope !== key(id)) throw Error('请重新登录')
    return JSON.parse(store.getItem(scope) ?? '{}')
  }
  const field = k => k.split(':').pop()
  const journal = createJournal({
    read(k) { return state()[field(k)] ?? '' },
    write(k,value) {
      const snapshot = state()
      snapshot[field(k)] = value
      store.setItem(scope,JSON.stringify(snapshot))
    }
  })
  return { ...journal, revision() {
    const data = state()
    return data[data.current]?.revision || 0
  } }
}

// 只有演示账号第一条样例使用内置的独立“私人照片”占位，未请求设备相册。
export function attachment(id,visit) {
  if (id !== 'A' || token(id) !== '1' || visit.id !== 1) return null
  return {
    note:'四月，和朋友沿着苏堤走了很久。',
    file:'photos/visit-1.svg',
    svg:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="480" height="320" fill="#d9ede8"/><circle cx="320" cy="86" r="40" fill="#d88963"/><path fill="#69918a" d="M0 230L105 75 220 190 295 134 480 228Z"/><path fill="#317264" d="M0 204Q200 266 480 201V320H0Z"/><text x="30" y="288" font-size="22" fill="white">西湖 · 私人照片示例</text></svg>'
  }
}
export function archive(owner,visits,wishes) {
  const files = {}
  const records = visits.map(v=>{
    const site = sites.find(s=>s.id===v.siteId)
    const media = attachment(owner,v)
    if (media) files[media.file]=strToU8(media.svg)
    return { id:v.id, siteId:v.siteId, name:site?.name, provinces:visitProvinces(v),
      date:v.date, precision:'month', note:v.note ?? media?.note ?? '', photos:media?[media.file]:[] }
  })
  files['journal.json'] = strToU8(JSON.stringify({ product:'山河拾印 · 演示数据', wishes, visits:records },null,2))
  return new Blob([zipSync(files)], { type:'application/zip' })
}
