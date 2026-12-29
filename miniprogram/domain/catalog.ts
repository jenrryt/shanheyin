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
  otherProvinces?: string[]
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
  { id: 'x', name: '联合景区 X', province: 'A省', otherProvinces: ['B省'], city: '跨省样例', aliases: ['甲', '乙'], fixture: true, art: 'valley', latitude: 33.7, longitude: 109.3, label: '样例 X' },
  { id: 'y', name: '单省景区 Y', province: 'A省', city: '单省样例', fixture: true, art: 'river', latitude: 34.5, longitude: 108.2, label: '样例 Y' }
]

export const catalog = {
  version: 'm1.1-demo',
  get(id: string) { return sites.find(site => site.id === id) }
}

export function provincesOf(site: Site) {
  return [site.province, ...(site.otherProvinces ?? [])]
}

export function siteLocation(site: Site) {
  return provincesOf(site).join(' / ') + ' · ' + site.city
}

export type Status = '全部' | '想去' | '去过' | '未去'
export const statuses: Status[] = ['全部', '去过', '想去', '未去']

export function filterSites(keyword: string, visited: string[], wanted: string[] = [], status: Status = '全部') {
  const key = keyword.trim().toLowerCase().replace(/\s/g, '')
  const matches = (value: string) => value.toLowerCase().replace(/\s/g, '').includes(key)
  return sites.filter(s => [s.name, s.label, s.city, ...provincesOf(s), ...(s.aliases ?? [])].some(matches))
    .map(s => ({ ...s, location: siteLocation(s), group: provincesOf(s).find(matches) || s.province,
      visited: visited.includes(s.id), wanted: wanted.includes(s.id) }))
    .filter(s => status === '全部' || status === (s.visited ? '去过' : s.wanted ? '想去' : '未去'))
}

export function byProvince(results: ReturnType<typeof filterSites>) {
  const groups = new Map<string, typeof results>()
  for (const site of results) {
    if (!groups.has(site.group)) groups.set(site.group, [])
    groups.get(site.group)!.push(site)
  }
  return Array.from(groups, ([province, items]) => ({ province, items }))
}
