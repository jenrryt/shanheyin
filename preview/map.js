import shapes from './geography.json'

// Natural Earth 1:50m，等距圆柱投影，范围为东经 90–135°、北纬 18–50°。
const project = (lng, lat) => [(lng - 90) * 84, (50 - lat) * 100]
const cities = [
  ['西安',108.94,34.34], ['重庆',106.55,29.56],
  ['济南',117.12,36.65], ['郑州',113.62,34.75], ['长沙',112.94,28.23],
  ['成都',104.07,30.67], ['昆明',102.71,25.05],
  ['太原',112.55,37.87], ['广州',113.27,23.13]
]
const base = `<svg viewBox="0 0 3780 3200" xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd">
  <path fill="#f4f0dd" stroke="#8ebcae" stroke-width="3" d="${shapes.land}"/>
  <path stroke="#a4cfc4" fill="none" stroke-width="4" d="${shapes.rivers}"/>
  <path fill="#a4cfc4" d="${shapes.lakes}"/>
</svg>`

export function showMap(parent, results, selectedId, onSelect) {
  const frame = document.createElement('div')
  frame.className = 'map'
  frame.innerHTML = `<div class="viewport">
    <div class="world">${base}</div>
    <div class="controls">
      <button aria-label="放大">＋</button><button aria-label="缩小">−</button><button aria-label="复位">⌖</button>
    </div>
    <small>景区示意 · Natural Earth</small>
  </div><div class="selection"></div>`
  parent.append(frame)
  const viewport = frame.querySelector('.viewport')
  const world = frame.querySelector('.world')
  const selected = frame.querySelector('.selection')
  const pins = []
  function place(element, lng, lat) {
    const [x,y] = project(lng,lat)
    element.style.left = x / 3780 * 100 + '%'
    element.style.top = y / 3200 * 100 + '%'
    world.append(element)
  }
  for (const [name,lng,lat] of cities) {
    const label = document.createElement('span')
    label.textContent = name
    place(label,lng,lat)
  }
  function select(site) {
    pins.forEach(pin => pin.setAttribute('aria-pressed', String(pin.dataset.site === site.id)))
    selected.replaceChildren(onSelect(site))
  }
  for (const site of results) {
    const pin = document.createElement('button')
    pin.className = 'pin' + (site.visited ? ' seen' : '')
    pin.dataset.site = site.id
    pin.setAttribute('aria-label',site.name)
    const tag = document.createElement('b')
    tag.textContent = site.label
    pin.append(tag)
    pin.onclick = () => select(site)
    pins.push(pin)
    place(pin,site.longitude,site.latitude)
  }
  const initial = results.find(s => s.id === selectedId) || results[0]
  select(initial)
  let zoom, center, drag
  function reset() {
    zoom = results.length === 1 ? 2 : 1
    center = results.length === 1 ? project(initial.longitude,initial.latitude) : project(112,33.8)
    position()
  }
  function scale() {
    return Math.min(viewport.clientWidth / 2110, viewport.clientHeight / 1670) * zoom
  }
  function position() {
    const ratio = scale()
    const w = viewport.clientWidth, h = viewport.clientHeight
    const width = 3780 * ratio, height = 3200 * ratio
    const limit = (v,min,max) => Math.max(min, Math.min(max,v))
    world.style.width = width + 'px'
    world.style.height = height + 'px'
    world.style.left = limit(w/2 - center[0]*ratio,w-width,0) + 'px'
    world.style.top = limit(h/2 - center[1]*ratio,h-height,0) + 'px'
    center = [(w/2 - parseFloat(world.style.left))/ratio,(h/2 - parseFloat(world.style.top))/ratio]
    plus.disabled = zoom >= 4
    minus.disabled = zoom <= 1
  }
  const [plus,minus,home] = frame.querySelectorAll('.controls button')
  plus.onclick = () => {
    const pin = results.find((s,i) => pins[i].getAttribute('aria-pressed') === 'true')
    if (zoom === 1 && pin) center = project(pin.longitude,pin.latitude)
    zoom = Math.min(4, zoom * 1.5)
    position()
  }
  minus.onclick = () => { zoom = Math.max(1,zoom/1.5); position() }
  home.onclick = reset
  viewport.onpointerdown = e => {
    if (e.target.closest('button')) return
    viewport.setPointerCapture(e.pointerId)
    drag = { x:e.clientX, y:e.clientY, center }
  }
  viewport.onpointermove = e => {
    if (!drag || !viewport.hasPointerCapture(e.pointerId)) return
    center = [drag.center[0] + (drag.x-e.clientX)/scale(), drag.center[1] + (drag.y-e.clientY)/scale()]
    position()
  }
  viewport.onlostpointercapture = () => { drag = null }
  reset()
  const observer = new ResizeObserver(position)
  observer.observe(viewport)
  return () => observer.disconnect()
}
