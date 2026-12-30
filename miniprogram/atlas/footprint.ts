import shapes from './shapes'

export const width = 4900, height = 5500
type Ring = number[][]
// 轮廓只含 M、坐标对和 Z。两端沿用同一投影，触控也使用绘图坐标。
const paths = Object.entries(shapes).map(([name,path])=>({
  name, border:name==='境界线',
  rings:path.split('M').filter(Boolean).map(part=>part.replace('Z','').trim().split(/\s+/).map(pair=>{
    const [x,y]=pair.split(',').map(Number)
    return [x+2630,y-5740]
  }))
}))

function contains(ring:Ring, x:number, y:number) {
  let inside = false
  for (let i=0,j=ring.length-1; i<ring.length; j=i++) {
    const [ax,ay] = ring[i], [bx,by] = ring[j]
    if ((ay>y)!==(by>y) && x < ax+(bx-ax)*(y-ay)/(by-ay)) inside=!inside
  }
  return inside
}

export function provinceAt(x:number,y:number,lit:string[]) {
  for (const path of paths) {
    const name=lit.find(p=>path.name.startsWith(p))
    if (name && path.rings.reduce((inside,ring)=>inside!==contains(ring,x,y),false)) return name
  }
  return ''
}

export function drawAtlas(canvas:WechatMiniprogram.Canvas,w:number,h:number,dpr:number,lit:string[],active:string) {
  const ctx=canvas.getContext('2d')
  canvas.width=w*dpr
  canvas.height=h*dpr
  const scale=Math.min(w/width,h/height)
  const left=(w-width*scale)/2, top=(h-height*scale)/2
  ctx.scale(dpr,dpr)
  ctx.translate(left,top)
  ctx.scale(scale,scale)
  ctx.lineJoin='round'
  for (const path of [...paths.filter(p=>!p.border),...paths.filter(p=>p.border)]) {
    const name=lit.find(p=>path.name.startsWith(p))
    ctx.beginPath()
    for (const ring of path.rings) {
      ctx.moveTo(ring[0][0],ring[0][1])
      for (let i=1;i<ring.length;i++) ctx.lineTo(ring[i][0],ring[i][1])
      if (!path.border) ctx.closePath()
    }
    if (!path.border) {
      ctx.fillStyle=name ? '#188575' : '#d5ded8'
      ctx.fill('evenodd')
    }
    ctx.lineWidth=(name && name===active ? 1.6 : 0.8)/scale
    ctx.strokeStyle=path.border ? '#648b86' : name && name===active ? '#12493e' : '#fffef9'
    ctx.stroke()
  }
  return {scale,left,top}
}
