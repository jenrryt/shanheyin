const fs = require('node:fs')
const http = require('node:http')
const { buildSync } = require('esbuild')

// 内嵌所有资源，让同一个文件既能在线访问，也能在 file:// 下离线运行。
const assets = 'miniprogram/assets/'
const images = {}
for (const name of fs.readdirSync(assets).filter(n => /\.jpg$/.test(n))) {
  images[name.slice(0, -4)] = fs.readFileSync(assets + name, 'base64')
}
const icons = {}
for (const name of fs.readdirSync(assets + 'map').filter(n => n.endsWith('.png'))) {
  icons[name.slice(0,-4)] = 'data:image/png;base64,' + fs.readFileSync(assets + 'map/' + name,'base64')
}
const logo = fs.readFileSync('preview/logo.jpg', 'base64')
const local = !process.argv.includes('--demo')
const js = buildSync({
  entryPoints: ['preview/app.js'], bundle: true, write: false, target: 'es2020',
  define: { MAP_ICONS: JSON.stringify(icons), LOCAL_BUILD: String(local), SCENERY: JSON.stringify(images) }
}).outputFiles[0].text
const html = fs.readFileSync('preview/index.html', 'utf8')
  .replaceAll('LOGO_URL', 'data:image/jpeg;base64,' + logo)
  .replace('</head>', () => '<!-- 山河拾印 · 地图说明\n' + fs.readFileSync('preview/atlas-license.txt', 'utf8') + '\n' + fs.readFileSync('node_modules/fflate/LICENSE', 'utf8') + '--></head>')
  .replace('/* CSS */', () => fs.readFileSync('preview/theme.css', 'utf8'))
  .replace('/* JS */', () => js)
fs.mkdirSync('.build', { recursive: true })
fs.writeFileSync(local ? '.build/shanhe-shiyin.html' : '.build/review.html', html)
if (process.argv.includes('--serve')) {
  http.createServer((req, res) => {
    if (req.url.split('?')[0] !== '/') return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(html)
  }).listen(3000, '0.0.0.0', () => console.log('山河拾印 · 3000'))
}
