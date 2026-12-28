const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const config = require('../project.config.json')
const root = path.resolve(__dirname, '..', config.miniprogramRoot)
const app = require(path.join(root, 'app.json'))
const { sites } = require('../.build/domain/catalog')

test('所有页面、组件、图标和名录资源已打包', () => {
  assert.ok(config.setting.useCompilerPlugins.includes('typescript'))
  assert.deepEqual(app.tabBar.list.map(item => item.pagePath), app.pages.slice(0, 3))
  assert.ok(app.pages.includes('pages/site/index'))
  const check = name => assert.ok(fs.statSync(path.join(root, name)).size > 0)
  for (const base of [...app.pages, ...Object.values(app.usingComponents)]) {
    for (const ext of ['ts', 'wxml', 'wxss', 'json']) check(base + '.' + ext)
    JSON.parse(fs.readFileSync(path.join(root, base + '.json'), 'utf8'))
  }
  for (const item of app.tabBar.list) {
    check(item.iconPath)
    check(item.selectedIconPath)
  }
  assert.equal(new Set(sites.map(site => site.id)).size, sites.length)
  for (const site of sites) check('assets/' + site.art + '.jpg')
  check('assets/cover.jpg')
  check(app.sitemapLocation)
})
