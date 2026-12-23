'use strict'
// Offline. Check the checked-in Windows icon against a fresh render and against
// the actual shape of the logo, so changing a generator and its output together
// still cannot silently remove the background at small sizes.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PNG } = require('pngjs')
const { render, geometry, styles, glyph } = require('./render.cjs')
const { sizes, windowsICO } = require('./generate.cjs')

const t = ['01000', '01000', '11110', '01000', '01000', '01002', '00110']
const ico = fs.readFileSync(path.join(__dirname, '../../native/windows/Tripper.ico'))
const master = fs.readFileSync(path.join(__dirname, 'Crystal-Aero-2048.png'))
const images = new Map()

function verify(key, n, file) {
  const image = PNG.sync.read(file)
  assert.equal(image.width, n)
  assert.equal(image.height, n)
  const rgba = image.data
  const ref = PNG.sync.read(render(key, n)).data
  // Different zlib versions can encode the same pixels differently.
  assert(rgba.equals(ref), 'Stale artwork at ' + n + ' px')
  for (const k of [0, n - 1, n * n - n, n * n - 1]) assert.equal(rgba[4 * k + 3], 0, 'Transparent corners')
  const { cx, cy, pitch } = geometry(styles[key], n)
  function pixel(x, y) {
    const i = 4 * (Math.floor(cx + x * pitch) + n * Math.floor(cy + y * pitch))
    const [r, g, b, a] = rgba.subarray(i, i + 4)
    return { r, g, b, a, luma: 0.2126 * r + 0.7152 * g + 0.0722 * b }
  }
  const ink = [],
    pits = [],
    depth = []
  for (let y = -3; y <= 3; y++)
    for (let x = -2; x <= 2; x++) {
      const dot = Number(t[y + 3][x + 2])
      assert.equal(glyph(x, y), dot, 'Logo at ' + x + ', ' + y)
      const p = pixel(x, y)
      if (dot === 2) {
        assert(p.r > 230 && p.g > 165 && p.b < 95 && p.a > 235, 'Yellow terminal at ' + n)
      } else if (dot === 1) {
        ink.push(p.luma)
      } else {
        pits.push(p.luma)
        // A recessed dot must read darker than the spaces between dots, including at 16 px.
        let background = 0
        for (const dy of [-0.5, 0.5]) for (const dx of [-0.5, 0.5]) background += pixel(x + dx, y + dy).luma / 4
        depth.push(background - p.luma)
      }
    }
  assert(Math.max(...ink) + 24 < Math.min(...pits), 'Ink contrast at ' + n)
  assert(
    depth.filter((value) => value > 4).length >= 19 && depth.reduce((a, b) => a + b) / depth.length > 8,
    'Engraved grid at ' + n
  )
}

assert.equal(ico.readUInt32LE(0), 0x10000)
assert.equal(ico.readUInt16LE(4), sizes.length)
for (const n of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]) assert(sizes.includes(n))
for (const [i, n] of sizes.entries()) {
  const offset = 6 + 16 * i
  const start = ico.readUInt32LE(offset + 12)
  const file = ico.subarray(start, start + ico.readUInt32LE(offset + 8))
  verify('B', n, file)
  images.set(n, file)
}
assert(windowsICO(images).equals(ico), 'ICO directory, depth and offsets')
verify('B', 2048, master)
console.log(
  'PASS Crystal Aero · ' +
    sizes.length +
    ' Windows images and 2048 px master · lowercase t, yellow dot, engraved grid and transparency'
)
