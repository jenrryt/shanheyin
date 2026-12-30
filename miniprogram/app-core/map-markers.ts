import { sites, filterSites } from '../domain/catalog'
import { MapView, visibleGroups } from '../domain/map'

const markerIds = new Map(sites.map((site,i) => [site.id, i + 1]))

export function mapMarkers(results: ReturnType<typeof filterSites>, selectedId: string, view: MapView) {
  const members: Record<number, string[]> = {}
  const markers = visibleGroups(results, view).map(group => {
    const ids = group.sites.map(s => s.id)
    const active = ids.includes(selectedId)
    if (ids.length > 1) {
      // 数字和图钉使用不同 ID 段，过期的点击不会错误选中单个景区。
      const id = sites.length + Math.min(...ids.map(key => markerIds.get(key)!))
      members[id] = ids
      return {
        id, latitude: group.latitude, longitude: group.longitude,
        iconPath: '/assets/map/cluster-' + (active ? 'seen' : 'default') + '-' + ids.length + '.png',
        width: 40, height: 40, anchor: { x: 0.5, y: 0.5 }
      }
    }
    const site = group.sites[0]
    const id = markerIds.get(site.id)!
    members[id] = ids
    const tone = site.visited ? 'seen' : site.wanted ? 'wanted' : 'default'
    return {
      id, latitude: site.latitude, longitude: site.longitude,
      iconPath: '/assets/map/pin-' + tone + '.png',
      width: 28, height: 34, anchor: { x: 0.5, y: 0.92 },
      zIndex: active ? 2 : 1
    }
  })
  return { markers, members }
}
