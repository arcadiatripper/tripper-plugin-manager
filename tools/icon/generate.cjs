'use strict'
// Render into the ignored preview directory only. Promotion to native/windows
// is a separate, explicit step so an experiment cannot change the shipping app.
const path = require('node:path'),
  fs = require('node:fs'),
  crypto = require('node:crypto')
const { render, styles, selected } = require('./render.cjs')
const root = path.resolve(__dirname, '../../previews/sky-glass')
// Caption, taskbar and large window icons at each scale step from 100% through 400%.
const scales = Array.from({ length: 13 }, (_, i) => 1 + i / 4)
const sizes = [...new Set([...scales.flatMap((s) => [16 * s, 24 * s, 32 * s]), 144, 160, 192, 224, 256])].sort(
  (a, b) => a - b
)
const desk = [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 128, 256, 1024]
const digest = (b) => crypto.createHash('sha256').update(b).digest('hex')

function windowsICO(images) {
  const table = Buffer.alloc(6 + 16 * sizes.length)
  table.writeUInt16LE(1, 2)
  table.writeUInt16LE(sizes.length, 4)
  const files = [table]
  let pos = table.length
  for (const [i, n] of sizes.entries()) {
    const entry = 6 + 16 * i,
      png = images.get(n)
    table[entry] = table[entry + 1] = n === 256 ? 0 : n
    table.writeUInt16LE(1, entry + 4)
    table.writeUInt16LE(32, entry + 6)
    table.writeUInt32LE(png.length, entry + 8)
    table.writeUInt32LE(pos, entry + 12)
    files.push(png)
    pos += png.length
  }
  return Buffer.concat(files)
}
function generate(key, mode) {
  if (!Object.hasOwn(styles, key)) throw Error('Select ' + Object.keys(styles).join(', '))
  const dir = path.join(root, key)
  fs.mkdirSync(dir, { recursive: true })
  const images = new Map()
  const image = (n) => {
    if (!images.has(n)) {
      const data = render(key, n)
      images.set(n, data)
      fs.writeFileSync(path.join(dir, n + '.png'), data)
    }
    return images.get(n)
  }
  for (const n of mode === 'proof' ? desk : [...sizes, 512, 1024, 2048]) image(n)
  if (mode === 'proof') {
    console.log('Rendered', styles[key].name, 'through 1024 px')
    return
  }
  const ico = windowsICO(images)
  fs.writeFileSync(path.join(dir, 'Tripper.ico'), ico)
  const iconset = path.join(dir, 'Tripper.iconset')
  fs.mkdirSync(iconset, { recursive: true })
  for (const pt of [16, 32, 128, 256, 512])
    for (const ratio of [1, 2]) {
      const name = 'icon_' + pt + 'x' + pt + (ratio === 1 ? '' : '@2x') + '.png'
      fs.writeFileSync(path.join(iconset, name), image(pt * ratio))
    }
  console.log(styles[key].name, sizes.length, 'Windows images, 10 iconset images, 2048 px master')
  console.log('Tripper.ico', digest(ico))
}
if (require.main === module) {
  const [mode, key] = process.argv.slice(2)
  if (mode === 'proof') for (const k of key ? [key] : Object.keys(styles)) generate(k, mode)
  else if (mode === 'export') generate(key || selected, mode)
  else throw Error('Usage: node generate.cjs proof|export [style]')
}
module.exports = { sizes, desk, windowsICO, root }
