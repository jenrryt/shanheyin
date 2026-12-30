export interface Site {
  id: string
  name: string
  province: string
  city: string
  art: string
  latitude: number
  longitude: number
  label: string
  aliases?: string[]
  otherRegions?: {province: string, city: string}[]
  inactive?: boolean
  fixture?: boolean
}

// M1 示例名录。标识符保持稳定，显示名称可随正式名录更新。
export const sites: Site[] = [
  { id: 'huangshan', name: '黄山风景区', province: '安徽', city: '黄山', art: 'peaks', latitude: 30.135, longitude: 118.168, label: '黄山' },
  { id: 'xihu', name: '西湖风景名胜区', province: '浙江', city: '杭州', art: 'lake', latitude: 30.244, longitude: 120.149, label: '西湖' },
  { id: 'gugong', name: '故宫博物院', province: '北京', city: '东城', art: 'palace', latitude: 39.917, longitude: 116.397, label: '故宫' },
  { id: 'jiuzhaigou', name: '九寨沟风景名胜区', province: '四川', city: '阿坝', art: 'valley', latitude: 33.26, longitude: 103.92, label: '九寨沟' },
  { id: 'wuyishan', name: '武夷山风景名胜区', province: '福建', city: '南平', art: 'river', latitude: 27.65, longitude: 117.96, label: '武夷山' },
  { id: 'xidi', name: '皖南古村落·西递宏村', province: '安徽', city: '黄山', art: 'river', latitude: 30.00, longitude: 117.99, label: '宏村' },
  { id: 'putuo', name: '普陀山风景区', province: '浙江', city: '舟山', art: 'river', latitude: 30.01, longitude: 122.39, label: '普陀山' },
  { id: 'emei', name: '峨眉山风景区', province: '四川', city: '乐山', art: 'peaks', latitude: 29.52, longitude: 103.34, label: '峨眉山' },
  { id: 'tianshan', name: '天山天池风景区', province: '新疆', city: '昌吉', art: 'valley', latitude: 43.89, longitude: 88.13, label: '天山天池' },
  { id: 'potala', name: '布达拉宫景区', province: '西藏', city: '拉萨', art: 'palace', latitude: 29.66, longitude: 91.117, label: '布达拉宫' },
  { id: 'mingsha', name: '鸣沙山月牙泉景区', province: '甘肃', city: '敦煌', art: 'river', latitude: 40.09, longitude: 94.67, label: '月牙泉' },
  { id: 'wudalianchi', name: '五大连池风景区', province: '黑龙江', city: '黑河', art: 'lake', latitude: 48.72, longitude: 126.17, label: '五大连池' },
  { id: 'nanshan', name: '南山文化旅游区', province: '海南', city: '三亚', art: 'lake', latitude: 18.3, longitude: 109.21, label: '南山' },
  // PRD §08。坐标仅供联调，不代表真实景区。联合景区只分配一个 ID。
  { id: 'x', name: '联合景区 X', province: 'A省', otherRegions: [{province:'B省',city:'跨省样例'}], city: '跨省样例', aliases: ['甲', '乙'], fixture: true, art: 'valley', latitude: 33.7, longitude: 109.3, label: '样例 X' },
  { id: 'y', name: '单省景区 Y', province: 'A省', city: '单省样例', fixture: true, art: 'river', latitude: 34.5, longitude: 108.2, label: '样例 Y' },
  { id:'hukou', name:'黄河壶口瀑布旅游区', province:'山西', city:'临汾', otherRegions:[{province:'陕西',city:'延安'}],
    aliases:['壶口','黄河壶口瀑布'], art:'river', latitude:36.147, longitude:110.447, label:'壶口瀑布' }
]

export const catalog = {
  version: 'm1.2-demo',
  get(id: string) { return sites.find(site => site.id === id) }
}

export function regionsOf(site: Site) {
  return [{province:site.province,city:site.city}, ...(site.otherRegions ?? [])]
}

export function provincesOf(site: Site) {
  return Array.from(new Set(regionsOf(site).map(r=>r.province)))
}

export function siteLocation(site: Site) {
  return provincesOf(site).join(' / ') + (site.otherRegions?.length ? '' : ' · ' + site.city)
    + (site.inactive ? ' · 历史景区' : '')
}

export type Status = '全部' | '想去' | '去过' | '未去'
export const statuses: Status[] = ['全部', '去过', '想去', '未去']
export interface Area { province?: string; city?: string }

export function areaOptions(province = '') {
  const rows = sites.filter(s=>!s.inactive).flatMap(regionsOf)
  return {
    provinces: ['',...new Set(rows.map(r=>r.province))],
    cities: ['',...new Set(rows.filter(r=>r.province===province).map(r=>r.city))]
  }
}

const normalize = (text:string) => text.toLowerCase().replace(/\s/g,'')
export function filterSites(keyword: string, visited: string[], wanted: string[] = [], status: Status = '全部', area: Area = {}) {
  const key = normalize(keyword)
  const rank = (value:string) => {
    const v = normalize(value)
    return v === key ? 0 : v.startsWith(key) ? 1 : v.includes(key) ? 2 : 3
  }
  const results = sites.flatMap(s => {
    if (s.inactive) return []
    const seen = visited.includes(s.id), wish = !seen && wanted.includes(s.id)
    if (status !== '全部' && status !== (seen ? '去过' : wish ? '想去' : '未去')) return []
    const regions = regionsOf(s).filter(r => (!area.province || r.province===area.province) && (!area.city || r.city===area.city))
    if (!regions.length) return []
    const score = Math.min(...[s.name,s.label,...(s.aliases ?? [])].map(rank))
    const matches = regions.filter(r=>score<3 || rank(r.province)<3 || rank(r.city)<3)
    if (!matches.length) return []
    const groups = Array.from(new Set(matches.map(r=>r.province)))
    return [{...s, location:siteLocation(s), groups, score, visited:seen, wanted:wish}]
  })
  return key ? results.sort((a,b)=>a.score-b.score || a.id.localeCompare(b.id)) : results
}

// 地图使用唯一候选集。仅列表按关联省展开，不能以行数计算全国总数。
export function byProvince<T extends {groups:string[]}>(results:T[]) {
  const groups = new Map<string,T[]>()
  for (const site of results) for (const province of site.groups) {
    if (!groups.has(province)) groups.set(province, [])
    groups.get(province)!.push(site)
  }
  return Array.from(groups, ([province, items]) => ({ province, items }))
}
