'use strict'
// Offline. Compare each installed image with its renderer, and independently
// check the clear centre and the rim on both light and dark taskbars.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PNG } = require('pngjs')
const { render, geometry, styles, glyph, selected } = require('./render.cjs')
const { sizes, windowsICO, macICNS } = require('./generate.cjs')

const t = ['01000', '01000', '11110', '01000', '01000', '01002', '00110']
const ico = fs.readFileSync(path.join(__dirname, '../../native/windows/Tripper.ico'))
const master = fs.readFileSync(path.join(__dirname, 'Sky-Bloom-2048.png'))
const images = new Map()

// Check the visible colour after compositing, since bright RGB alone can still
// produce a grey, washed-out icon when the taskbar shows through the glass.
function checkTaskbar(rgba, n) {
  let white = 0, sky = 0, centreAlpha = 0, centreCount = 0
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255
    const r = rgba[i] * a + 19 * (1 - a)
    const g = rgba[i + 1] * a + 37 * (1 - a)
    const b = rgba[i + 2] * a + 64 * (1 - a)
    if (r > 210 && g > 222 && b > 235) white++
    if (b > 185 && g > 110 && b - r > 74) sky++
    const x = (i / 4) % n, y = Math.floor(i / (4 * n))
    if (x >= n * 0.25 && x < n * 0.75 && y >= n * 0.25 && y < n * 0.75) {
      centreAlpha += a
      centreCount++
    }
    assert(!(a > 0.85 && r > 220 && g > 145 && b < 95), 'Unexpected gold dot at ' + n)
  }
  const area = n * n
  assert(white > area * 0.04 && sky > area * 0.08, 'Cloud and sky reflections at ' + n)
  assert(centreAlpha / centreCount < 0.16, 'Transparent face at ' + n)

  // Average the strongest visible luma drop over white along each straight
  // edge. Bound both ends so an opaque outline cannot replace the soft facet.
  if (n <= 24) {
    let total = 0
    for (let j = n / 4; j < (3 * n) / 4; j++) {
      const peaks = [0, 0, 0, 0]
      for (let d = 0; d < n * 0.12; d++) {
        const opposite = n - 1 - d
        const sides = [d + j * n, opposite + j * n, j + d * n, j + opposite * n]
        for (const [side, pixel] of sides.entries()) {
          const i = 4 * pixel
          const luma = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
          peaks[side] = Math.max(peaks[side], (255 - luma) * rgba[i + 3] / 255)
        }
      }
      total += peaks.reduce((a, b) => a + b, 0)
    }
    const contrast = total / (2 * n)
    const target = { 16: 64, 20: 77, 24: 83 }[n]
    assert(Math.abs(contrast - target) < 8, 'Soft inner edge on white at ' + n + ': ' + contrast)
  }
}

function verify(key, n, file) {
  const image = PNG.sync.read(file)
  assert.equal(image.width, n)
  assert.equal(image.height, n)
  const rgba = image.data
  const ref = PNG.sync.read(render(key, n)).data
  // Different zlib versions can encode the same pixels differently.
  assert(rgba.equals(ref), 'Stale artwork at ' + n + ' px')
  for (const k of [0, n - 1, n * n - n, n * n - 1]) assert.equal(rgba[4 * k + 3], 0, 'Transparent corners')
  for (const y of [n / 2 - 1, n / 2]) for (const x of [n / 2 - 1, n / 2])
    assert.equal(rgba[4 * (y * n + x) + 3], 0, 'Transparent centre at ' + n)
  if ([16, 20, 24, 32, 48].includes(n)) checkTaskbar(rgba, n)
}

// Keep the earlier dot treatment reproducible under its own style key.
function verifyArchivedDots(n) {
  const key = 'sky-bloom-dots'
  const rgba = PNG.sync.read(render(key, n)).data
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
        if (n <= 24) assert(p.b > 220 && p.luma > 86, 'Bright blue letter at ' + n)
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
  verify(selected, n, file)
  images.set(n, file)
}
assert(windowsICO(images).equals(ico), 'ICO directory, depth and offsets')
verify(selected, 2048, master)
for (const n of [16, 20, 24, 32, 48]) verifyArchivedDots(n)
for (const n of [512, 1024]) images.set(n, render(selected, n))
const icns = macICNS(images)
assert.equal(icns.toString('ascii', 0, 4), 'icns')
assert.equal(icns.readUInt32BE(4), icns.length)
const expected = new Map(Object.entries({
  icp4: 16, icp5: 32, ic07: 128, ic08: 256, ic09: 512,
  ic11: 32, ic12: 64, ic13: 256, ic14: 512, ic10: 1024
}))
for (let offset = 8; offset < icns.length;) {
  const type = icns.toString('ascii', offset, offset + 4)
  const end = offset + icns.readUInt32BE(offset + 4)
  assert(end > offset + 8 && end <= icns.length && expected.has(type), 'Unexpected ICNS block ' + type)
  assert(icns.subarray(offset + 8, end).equals(images.get(expected.get(type))), 'ICNS pixels for ' + type)
  expected.delete(type)
  offset = end
}
assert.equal(expected.size, 0, 'Missing ICNS representations')
console.log(
  'PASS ' + styles[selected].name + ' · ' +
    sizes.length +
    ' Windows images, 10 ICNS entries and 2048 px master · transparent centre, soft refraction and archived dots'
)
