import shapes from './geography.json'

// 评审示意图。与 geography.json 同一 Albers 投影，保留全国范围和境界线。
const radians = d => d * Math.PI / 180
const n = (Math.sin(radians(25)) + Math.sin(radians(47))) / 2
const c = Math.cos(radians(25)) ** 2 + 2 * n * Math.sin(radians(25))
function project({ longitude, latitude }) {
  const radius = Math.sqrt(c - 2 * n * Math.sin(radians(latitude))) / n * 5730
  const angle = n * radians(longitude - 105)
  return [radius * Math.sin(angle) + 2630, radius * Math.cos(angle) - 5740]
}
const W = 4900, H = 5500
export function china(provinces = null) {
  const paths = Object.entries(shapes).map(([name, path]) => {
    const border = name === '境界线'
    const lit = provinces?.some(p => name.startsWith(p))
    const color = border ? 'none' : lit ? '#188575' : provinces ? '#d5ded8' : '#f8f6e7'
    return `<path fill="${color}" fill-rule="evenodd" stroke="${border ? '#648b86' : provinces ? '#fffef9' : '#abc5ad'}" stroke-width="${border ? 12 : 7}" d="${path}"/>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2630 5740 ${W} ${H}" aria-label="全国省级示意图">${paths.join('')}</svg>`
}

export function showMap(parent, results, selectedId, onSelect, state) {
  const frame = document.createElement('div')
  frame.className = 'map'
  frame.innerHTML = `<div class="viewport">
    <div class="world">${china()}</div>
    <div class="controls">
      <button aria-label="放大">＋</button><button aria-label="缩小">−</button><button aria-label="全国视野">全国</button>
    </div>
    <small>交互示意 · 天地图数据</small>
  </div><div class="selection"></div>`
  parent.append(frame)
  const viewport = frame.querySelector('.viewport')
  const world = frame.querySelector('.world')
  const selected = frame.querySelector('.selection')
  const [plus,minus,home] = frame.querySelectorAll('.controls button')
  let active = results.find(s => s.id === selectedId) || results[0]
  let zoom = state.view?.zoom ?? 1, center = state.view?.center ?? [W/2,H/2], drag
  const scale = () => Math.min(viewport.clientWidth / W, viewport.clientHeight / H) * zoom
  const points = results.map(site => ({ site, xy: project(site) }))
  function select(site) {
    frame.classList.remove('collapsed')
    selected.hidden = false
    active = site
    selected.replaceChildren(onSelect(site))
  }
  function markers(ratio) {
    world.querySelectorAll('button').forEach(b => b.remove())
    const groups = []
    for (const {site,xy} of points) {
      const [x,y] = xy
      const group = groups.find(g => Math.hypot(g.x-x,g.y-y)*ratio < 33)
      if (group) group.sites.push(site)
      else groups.push({ x, y, sites:[site] })
    }
    for (const {x,y,sites} of groups) {
      const pin = document.createElement('button')
      const first = sites[0]
      pin.style.left = x / W * 100 + '%'
      pin.style.top = y / H * 100 + '%'
      pin.setAttribute('aria-label',sites.map(s=>s.name).join('、'))
      pin.setAttribute('aria-pressed',String(sites.includes(active)))
      if (sites.length > 1) {
        pin.className = 'cluster'
        pin.textContent = sites.length
        pin.onclick = () => {
          if (zoom < 16) {
            center = [x,y]
            zoom = Math.min(16,zoom*2.4)
            position()
          } else {
            frame.classList.remove('collapsed')
            selected.hidden = false
            selected.replaceChildren(...sites.map(s => {
              const option = document.createElement('button')
              option.textContent = s.name
              option.onclick = () => select(s)
              return option
            }))
          }
        }
      } else {
        pin.className = 'pin' + (first.visited ? ' seen' : first.wanted ? ' wanted' : '')
        pin.dataset.site = first.id
        if (active === first || zoom >= 5) {
          const tag = document.createElement('b')
          tag.textContent = first.label
          pin.append(tag)
        }
        pin.onclick = () => { select(first); markers(ratio) }
      }
      world.append(pin)
    }
  }
  function position(repaint = true) {
    const ratio = scale()
    const w = viewport.clientWidth, h = viewport.clientHeight
    const width = W * ratio, height = H * ratio
    const offset = (size,span,focus) => size >= span ? (size-span)/2 :
      Math.max(size-span, Math.min(0,size/2 - focus*ratio))
    world.style.width = width + 'px'
    world.style.height = height + 'px'
    world.style.left = offset(w,width,center[0]) + 'px'
    world.style.top = offset(h,height,center[1]) + 'px'
    if (ratio) center = [(w/2 - parseFloat(world.style.left))/ratio,(h/2 - parseFloat(world.style.top))/ratio]
    state.view = { zoom, center }
    plus.disabled = zoom >= 16
    minus.disabled = zoom <= 1
    if (repaint) markers(ratio)
  }
  plus.onclick = () => { if (zoom === 1) center = project(active); zoom = Math.min(16, zoom*1.6); position() }
  minus.onclick = () => { zoom = Math.max(1,zoom/1.6); position() }
  home.onclick = () => { zoom = 1; position() }
  viewport.onpointerdown = e => {
    if (e.target.closest('button')) return
    viewport.setPointerCapture(e.pointerId)
    drag = { x:e.clientX, y:e.clientY, center }
  }
  viewport.onpointermove = e => {
    if (!drag || !viewport.hasPointerCapture(e.pointerId)) return
    center = [drag.center[0] + (drag.x-e.clientX)/scale(), drag.center[1] + (drag.y-e.clientY)/scale()]
    position(false)
  }
  viewport.onpointerup = e => {
    if (drag && Math.hypot(e.clientX-drag.x,e.clientY-drag.y) < 4) {
      selected.hidden = true
      frame.classList.add('collapsed')
    }
  }
  viewport.onlostpointercapture = () => { drag = null }
  select(active)
  position()
  const observer = new ResizeObserver(() => position())
  observer.observe(viewport)
  return () => observer.disconnect()
}
