// npm run build 后运行；将文字绘入透明 PNG，避免原生地图在不同设备上错位。
const { chromium } = require('playwright')
const { sites } = require('../.build/domain/catalog')
const fs = require('node:fs')
const dir = 'miniprogram/assets/map'
async function writeIcons() {
  const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH })
  try {
    const page = await browser.newPage()
    const icons = await page.evaluate(limit => {
      const result = {}
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      function start(w,h) {
        canvas.width = 3*w
        canvas.height = 3*h
        ctx.scale(3,3)
      }
      function circle(x,y,r,fill) {
        ctx.beginPath()
        ctx.arc(x,y,r,0,Math.PI*2)
        ctx.fillStyle = fill
        ctx.fill()
      }
      const save = name => { result[name] = canvas.toDataURL().split(',')[1] }
      for (const [name,color] of [['default','#146656'],['seen','#ae422c'],['wanted','#ae6a1c']]) {
        start(28,34)
        const shape = new Path2D('M14 31 C11 27 3 20 3 13 A11 11 0 1 1 25 13 C25 20 17 27 14 31Z')
        ctx.lineJoin = 'round'
        ctx.lineWidth = 4
        ctx.strokeStyle = '#ffffff'
        ctx.shadowColor = '#103e374d'
        ctx.shadowBlur = 5
        ctx.shadowOffsetY = 3
        ctx.stroke(shape)
        ctx.shadowColor = 'transparent'
        ctx.fillStyle = color
        ctx.fill(shape)
        circle(14,13,4.5,'white')
        save('pin-'+name)
        if (name !== 'default') continue
        for (let count=2; count<=limit; count++) {
          start(40,40)
          circle(20,20,20,color+'40')
          circle(20,20,16,'white')
          circle(20,20,14,color)
          ctx.font = 'bold '+(count < 10 ? 15 : count < 100 ? 13 : 11)+'px "DejaVu Sans", sans-serif'
          ctx.textAlign = 'center'
          ctx.fillStyle = 'white'
          const metrics = ctx.measureText(String(count))
          ctx.fillText(String(count),20,20+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2,24)
          save('cluster-'+name+'-'+count)
        }
      }
      return result
    }, sites.length)
    fs.mkdirSync(dir, {recursive:true})
    for (const [name, png] of Object.entries(icons)) fs.writeFileSync(dir+'/'+name+'.png',Buffer.from(png,'base64'))
    console.log('地图图标',Object.keys(icons).length)
  } finally { await browser.close() }
}
writeIcons()
