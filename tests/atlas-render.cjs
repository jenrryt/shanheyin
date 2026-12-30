// 在 Chromium 的 2D 上下文直接运行微信画布函数，核对着色和触控坐标。
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { buildSync } = require('esbuild')

async function check() {
  const code = buildSync({entryPoints:['miniprogram/atlas/footprint.ts'],bundle:true,
    format:'iife',globalName:'atlas',write:false}).outputFiles[0].text
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  try {
    const p=await browser.newPage()
    await p.setContent('<canvas></canvas>')
    await p.addScriptTag({content:code})
    const checks=await p.evaluate(()=>{
      const canvas=document.querySelector('canvas')
      return [1,2,3].map(dpr=>{
        const lit=['山西','陕西']
        const {left,top,scale}=atlas.drawAtlas(canvas,344,275,dpr,lit,'')
        const ctx=canvas.getContext('2d')
        function read(x,y) {
          const [r,g,b]=ctx.getImageData((left+x*scale)*dpr,(top+y*scale)*dpr,1,1).data
          return [atlas.provinceAt(x,y,lit),r,g,b]
        }
        return [read(3120,1870),read(2770,2270),read(3820,2770)]
      })
    })
    for (const pixels of checks) assert.deepEqual(pixels,[
      ['山西',24,133,117],['陕西',24,133,117],['',213,222,216]
    ])
    console.log('足迹 Canvas 2D 通过，1、2、3 倍像素密度下晋陕着色、浙江未点亮与触控匹配')
  } finally {await browser.close()}
}
check().catch(err=>{console.error(err);process.exitCode=1})
