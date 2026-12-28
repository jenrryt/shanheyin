export interface Site {
  id: string
  name: string
  province: string
  city: string
  art: string
  latitude: number
  longitude: number
  label: string
}

// M1 示例名录。标识符保持稳定，显示名称可随正式名录更新。
export const sites: Site[] = [
  { id: 'huangshan', name: '黄山风景区', province: '安徽', city: '黄山', art: 'peaks', latitude: 30.135, longitude: 118.168, label: '黄山' },
  { id: 'xihu', name: '西湖风景名胜区', province: '浙江', city: '杭州', art: 'lake', latitude: 30.244, longitude: 120.149, label: '西湖' },
  { id: 'gugong', name: '故宫博物院', province: '北京', city: '东城', art: 'palace', latitude: 39.917, longitude: 116.397, label: '故宫' },
  { id: 'jiuzhaigou', name: '九寨沟风景名胜区', province: '四川', city: '阿坝', art: 'valley', latitude: 33.26, longitude: 103.92, label: '九寨沟' },
  { id: 'wuyishan', name: '武夷山风景名胜区', province: '福建', city: '南平', art: 'river', latitude: 27.65, longitude: 117.96, label: '武夷山' }
]

export type Status = '全部' | '想去' | '去过' | '未去'
export const statuses: Status[] = ['全部', '去过', '想去', '未去']

export function filterSites(keyword: string, visited: string[], wanted: string[] = [], status: Status = '全部') {
  return sites.filter(s => [s.name, s.label, s.city, s.province].some(v => v.includes(keyword.trim())))
    .map(s => ({ ...s, visited: visited.includes(s.id), wanted: wanted.includes(s.id) }))
    .filter(s => status === '全部' || status === (s.visited ? '去过' : s.wanted ? '想去' : '未去'))
}
