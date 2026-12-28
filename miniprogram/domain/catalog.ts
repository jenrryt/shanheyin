export interface Site {
  id: string
  name: string
  province: string
  city: string
  art: string
}

// M1 示例名录。标识符保持稳定，显示名称可随正式名录更新。
export const sites: Site[] = [
  { id: 'huangshan', name: '黄山风景区', province: '安徽', city: '黄山', art: 'peaks' },
  { id: 'xihu', name: '西湖风景名胜区', province: '浙江', city: '杭州', art: 'lake' },
  { id: 'gugong', name: '故宫博物院', province: '北京', city: '东城', art: 'palace' },
  { id: 'jiuzhaigou', name: '九寨沟风景名胜区', province: '四川', city: '阿坝', art: 'valley' },
  { id: 'wuyishan', name: '武夷山风景名胜区', province: '福建', city: '南平', art: 'river' }
]

export function filterSites(keyword: string, visited: string[]) {
  return sites.filter(s => [s.name, s.city, s.province].some(v => v.includes(keyword.trim())))
    .map(s => ({ ...s, visited: visited.includes(s.id) }))
}
