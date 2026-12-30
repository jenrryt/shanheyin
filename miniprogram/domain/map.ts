// 输入统一为逻辑像素。微信使用实际视野的墨卡托投影，离线示意图使用自身投影。
export interface Point { latitude: number; longitude: number }
export interface Region { northeast: Point; southwest: Point }
export interface MapView { pixelsPerDegree: number; region?: Region }
export const nationalView: MapView = { pixelsPerDegree: 256 * 2 ** 3 / 360 }
export const spacing = 42

export interface Group<T> { x: number; y: number; sites: T[] }

// 以相邻格查找最近的标记。合并后重算重心，再检查一次，避免跨格重叠。
export function clusterPoints<T extends {id: string}>(sites: T[], project: (site: T) => number[]) {
  const groups = new Set<Group<T>>()
  const grid = new Map<string, Group<T>>()
  const seen = new Set<string>()
  const cell = (value: number) => Math.floor(value / spacing)
  const key = (x: number, y: number) => x + ':' + y
  for (const site of sites) {
    if (seen.has(site.id)) continue
    seen.add(site.id)
    const [x, y] = project(site)
    const next: Group<T> = { x, y, sites: [site] }
    while (true) {
      const col = cell(next.x), row = cell(next.y)
      let closest: Group<T> | undefined
      let distance = spacing
      for (let i = col - 1; i <= col + 1; i++) {
        for (let j = row - 1; j <= row + 1; j++) {
          const other = grid.get(key(i,j))
          if (!other) continue
          const d = Math.max(Math.abs(next.x - other.x), Math.abs(next.y - other.y))
          if (d < distance) { distance = d; closest = other }
        }
      }
      if (!closest) {
        grid.set(key(col,row), next)
        groups.add(next)
        break
      }
      groups.delete(closest)
      grid.delete(key(cell(closest.x),cell(closest.y)))
      const weight = closest.sites.length / (closest.sites.length + next.sites.length)
      next.x += (closest.x - next.x) * weight
      next.y += (closest.y - next.y) * weight
      next.sites.push(...closest.sites)
    }
  }
  return Array.from(groups)
}

export function mapView(region: Region, width: number): MapView | undefined {
  const span = (region.northeast.longitude - region.southwest.longitude + 360) % 360
  if (!(span > 0 && width > 0 && region.northeast.latitude > region.southwest.latitude)) return
  return { region, pixelsPerDegree: width / span }
}

const degree = Math.PI / 180
export function visibleGroups<T extends Point & { id: string }>(sites: T[], view: MapView) {
  const { region, pixelsPerDegree: ratio } = view
  const visible = !region ? sites : sites.filter(({latitude, longitude}) => {
    const { northeast: ne, southwest: sw } = region
    return latitude >= sw.latitude && latitude <= ne.latitude && (sw.longitude <= ne.longitude
      ? longitude >= sw.longitude && longitude <= ne.longitude
      : longitude >= sw.longitude || longitude <= ne.longitude)
  })
  const groups = clusterPoints(visible, p => [
    p.longitude * ratio, -Math.asinh(Math.tan(p.latitude * degree)) * ratio / degree
  ])
  return groups.map(g => ({
    sites: g.sites,
    longitude: g.x / ratio,
    latitude: Math.atan(Math.sinh(-g.y * degree / ratio)) / degree
  }))
}
