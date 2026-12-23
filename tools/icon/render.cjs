'use strict'
// Source artwork in physical pixels. Each output size is rendered independently.
const fs = require('node:fs'),
  path = require('node:path')
const { PNG } = require('pngjs')
const sky = PNG.sync.read(fs.readFileSync(path.join(__dirname, 'sky.png')))
const crystal = PNG.sync.read(fs.readFileSync(path.join(__dirname, 'crystal.png')))

const selected = 'sky-bloom'
const styles = {
  'sky-bloom': { name: 'Sky Bloom', half: 0.472, corner: 0.222, lip: 0.055 },
  'sky-bloom-dots': { name: 'Sky Bloom (dots)', half: 0.472, corner: 0.222, lip: 0.055, pitch: 0.1005 },
  A: { name: 'Clear Sky Glass', half: 0.47, corner: 0.217, lip: 0.032, pitch: 0.104, pearl: false },
  B: { name: 'Crystal Aero', half: 0.472, corner: 0.225, lip: 0.069, pitch: 0.099, pearl: false },
  C: { name: 'Soft Frutiger Aero', half: 0.471, corner: 0.274, lip: 0.05, pitch: 0.105, pearl: true }
}

// Read the entire first 5 by 9 type cell (including its two descender rows).
// The original icon centers the seven ink rows and makes its terminal dot gold.
function readGlyph(svg) {
  const dots = new Map()
  for (const [, attributes, body] of svg.matchAll(/<g\b([^>]*)>([\s\S]*?)<\/g>/g)) {
    const active = !/\bopacity\s*=\s*["']0\.13["']/.test(attributes)
    for (const [, attributes] of body.matchAll(/<circle\b([^>]*)>/g)) {
      const number = (key) => Number(new RegExp('\\b' + key + '="([^"]+)"').exec(attributes)?.[1])
      const col = (number('cx') - 5) / 10,
        row = (number('cy') - 5) / 10
      if (col >= 5) continue
      if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || row > 8 || number('r') !== 3.8)
        throw Error('Unexpected tripper.svg geometry')
      const id = row * 5 + col
      if (dots.has(id)) throw Error('Duplicate tripper.svg dot')
      dots.set(id, active)
    }
  }
  if (dots.size !== 45 || [...dots.values()].filter(Boolean).length !== 12 || !dots.get(29))
    throw Error('Review the new tripper.svg cell')
  return (col, row) => {
    col += 2
    row += 3
    if (col < 0 || col > 4 || row < 0 || row > 8 || !dots.get(row * 5 + col)) return 0
    return col === 4 && row === 5 ? 2 : 1
  }
}
// Only the archived designs need the wordmark.
let firstCell
function glyph(col, row) {
  firstCell ??= readGlyph(fs.readFileSync(path.join(__dirname, '../../assets/tripper.svg'), 'utf8'))
  return firstCell(col, row)
}
const { max, min, abs, sqrt, exp, cos, sin, round, floor } = Math
const sat = (x) => max(0, min(1, x))
const mix = (a, b, t) => a + (b - a) * t
const square = (x) => x * x
const smooth = (x) => {
  x = sat(x)
  return x * x * (3 - 2 * x)
}
const band = (a, b, t) => smooth((t - a) / (b - a))
const bell = (x) => (abs(x) < 3.7 ? exp(-x * x) : 0)
const oval = (x, y, a, b, w, h) => bell((x - a) / w) * bell((y - b) / h)
const reflect = (x) => 1 - abs(((x + 4) % 2) - 1)

// Pixel fitting at small sizes prevents the stem and crossbar being smeared together.
function geometry(style, size) {
  const hint = band(60, 16, size)
  if (style === styles['sky-bloom']) {
    return {
      half: mix(style.half, 0.496, hint),
      corner: mix(style.corner, 0.217, hint),
      lip: mix(style.lip, 0.047, hint),
      hint
    }
  }
  const tiny = size <= 20
  const pitch =
    { 16: 2, 20: 2.5, 24: 3, 28: 3.15, 30: 3.3, 32: 3.52, 36: 4, 40: 4.36, 48: 5.1 }[size] || size * style.pitch
  const grid = {
    pitch,
    cx: size / 2 + (tiny ? 0.5 : 0),
    cy: size / 2 + (size === 16 ? -0.5 : tiny ? 0.5 : 0),
    radius: { 16: 0.354, 20: 0.373, 24: 0.375 }[size] || mix(0.38, 0.397, hint),
    pit: mix(0.252, 0.222, hint),
    half: mix(style.half, 0.496, hint),
    corner: mix(style.corner, 0.217, hint),
    lip: mix(style.lip, 0.038, hint),
    hint
  }
  if (style === styles['sky-bloom-dots']) {
    // Match the diameter to the pixel phase. At 24 and 36 px each pit spans four pixels.
    grid.lip = mix(style.lip, 0.047, hint)
    grid.radius = { 16: 0.354, 20: 0.408, 24: 0.375 }[size] || mix(0.38, 0.401, hint)
    grid.pit = { 20: 0.222, 24: 0.251, 36: 0.254 }[size] || mix(0.225, 0.211, hint)
    if (size === 32) {
      grid.cx -= 0.5
      grid.cy += 0.5
    }
  }
  return grid
}

function render(key, size, macWidth = 0) {
  const style = styles[key]
  if (!Object.hasOwn(styles, key) || !Number.isInteger(size) || size < 16 || size > 4096) throw Error('Unsupported artwork request')
  const transparent = key === 'sky-bloom',
    bloom = key === 'sky-bloom-dots',
    cut = key === 'B',
    soft = key === 'C',
    clear = key === 'A'
  const { pitch, cx, cy, radius, pit, half, corner, lip, hint } = geometry(style, size)
  const aa = size <= 48 ? 12 : size <= 96 ? 6 : size <= 256 ? 4 : size <= 512 ? 3 : size <= 1024 ? 2 : 1
  const png = new PNG({ width: size, height: size })
  const inv = 1 / size
  let R = 0,
    G = 0,
    B = 0,
    alpha
  function glaze(r, g, b, t) {
    const k = sat(t)
    R = mix(R, r, k)
    G = mix(G, g, k)
    B = mix(B, b, k)
  }
  function light(t) {
    const k = sat(t)
    R += k * (255 - R)
    G += k * (255 - G)
    B += k * (255 - B)
  }
  function texture(image, a, b) {
    const ix = floor(a),
      iy = floor(b),
      idx = (iy * image.width + ix) * 4
    const rx = a - ix,
      ry = b - iy,
      w = image.width * 4,
      p = image.data
    R = mix(mix(p[idx], p[idx + 4], rx), mix(p[idx + w], p[idx + w + 4], rx), ry)
    G = mix(mix(p[idx + 1], p[idx + 5], rx), mix(p[idx + w + 1], p[idx + w + 5], rx), ry)
    B = mix(mix(p[idx + 2], p[idx + 6], rx), mix(p[idx + w + 2], p[idx + w + 6], rx), ry)
    return mix(mix(p[idx + 3], p[idx + 7], rx), mix(p[idx + w + 3], p[idx + w + 7], rx), ry) / 255
  }

  // Map the reflection asset along the normal so the corners do not stretch.
  // Its outer boundary is x=53..1187, y=66..1193 in crystal.png.
  function crystalReflection(x, y, nx, ny, depth, edge) {
    const nx0 = (x - nx * (corner - depth)) / (half - corner)
    const ny0 = (y - ny * (corner - depth)) / (half - corner)
    const offset = 4 + edge * 50
    return texture(crystal, 620 + nx0 * 286 + nx * (281 - offset), 630 + ny0 * 284 + ny * (279 - offset))
  }

  // Sky Bloom. Both finishes share the same reflected cloud bank and bevel.
  function skyBloomGlass(x, y, nx, ny, depth, edge, sun, bend) {
    const detail = 1 - hint
    const side = sat(0.48 + sun * 0.64)
    const zoom = 1.02 + 0.44 * (x * x + y * y)
    texture(
      sky,
      reflect(0.495 + x * zoom - nx * bend * 0.54) * (sky.width - 1.001),
      reflect(0.52 + y * zoom - ny * bend * 0.63 + 0.095 * x * x + 0.055) * (sky.height - 1.001)
    )
    const cloud = band(102, 238, R)
    const white = band(172, 255, R)
    const whiteCloud = transparent ? band(113, 241, R) : 0
    const faceLight = band(0.03, 0.19, depth)
    const inner = band(0.33, 1.26, edge)
    const middle = oval(x, y, -0.055, 0.025, 0.31, 0.44)
    const ice = 0.3 + 0.7 * band(-0.39, 0.4, y)
    const deep = 0.5 + 0.5 * sin(7 * x - 6 * y - 0.9)
    glaze(0, 178 + 58 * ice, 255, (0.29 + 0.15 * hint) * (1 - cloud))
    glaze(0, 142, 255, 0.43 * oval(x, y, 0.31, -0.24, 0.36, 0.23) * (1 - cloud))
    light(0.81 * white + 0.41 * oval(x, y, -0.19, -0.265, 0.18, 0.34))
    light((0.18 + 0.14 * hint) * faceLight + 0.18 * ice)
    light((0.47 + 0.08 * hint) * middle)

    // The upper face catches the sun. The lower edge reflects the bright clouds.
    const curve = y - (-0.235 - 0.392 * x - 0.231 * x * x)
    light(inner * (0.32 + 0.27 * band(-0.26, 0.02, y)) * band(0.006, -0.009, curve))
    light(inner * 0.36 * bell(curve / 0.0039) * detail)
    glaze(0, 154, 255, 0.71 * oval(x, y, 0.27, 0.177, 0.24, 0.168))
    glaze(0, 198, 255, 0.52 * oval(x, y, -0.363, 0.006, 0.12, 0.235))
    light(0.56 * oval(x, y, -0.25, 0.348, 0.29, 0.16))
    light((0.89 - 0.13 * hint) * band(-0.013, 0.152, y + 0.037) * band(0.22, -0.32, x) * (0.68 + 0.32 * cloud))
    light(0.39 * band(0.14, 0.356, y))
    light(0.43 * oval(x, y, 0.182, -0.113, 0.142, 0.172))
    light(0.37 * oval(x, y, 0.011, 0.24, 0.17, 0.136))
    light(0.34 * oval(x, y, 0.32, 0.361, 0.108, 0.083))
    alpha = 0.868 + 0.111 * cloud + 0.048 * faceLight
    const wavelet = y - 0.341 + 0.046 * cos(6.7 * x - 0.7) + 0.095 * x
    const twin = y - 0.378 - 0.04 * cos(6 * x + 1.2) - 0.036 * x
    light(inner * (0.2 + 0.21 * deep) * bell(wavelet / 0.022) * detail)
    light(inner * (0.22 + 0.45 * deep) * bell(twin / 0.008) * detail)

    // Broad white rim, with narrow blue and cyan reflections at the inner edge.
    if (edge < 2.6) {
      const stripe = sin(x * 9.2 - y * 6.7 + 1.7 * nx + 3.8 * ny + sat(edge) * 1.4)
      const ripple = sin(15 * x + 16 * y + nx * 2 - ny * 2)
      const lit = sat(0.42 + 0.43 * sun + 0.29 * stripe)
      const face = 1 - band(0.78, 1.12, edge)
      const hard = 1 - 0.83 * hint
      glaze(0, 112, 254, (0.66 - 0.22 * lit) * bell((edge - 1.075) / 0.38))
      glaze(0, 221, 255, (0.44 + 0.25 * deep) * bell((edge - 1.37 - 0.15 * stripe) / 0.39))
      light(hard * (0.49 + 0.34 * lit) * bell((edge - 1.18 - 0.096 * stripe) / 0.103))
      glaze(0, 155 + 72 * lit, 254, (0.75 - 0.15 * lit) * face)
      light((0.31 + 0.42 * lit) * face)
      light((0.89 + 0.11 * side) * band(0.78, 0.16, edge))
      light(hard * (0.93 + 0.08 * stripe) * bell((edge - 0.411 - 0.119 * stripe) / 0.139))
      glaze(0, 98, 217, hard * (0.71 - 0.17 * lit) * bell((edge - 0.637 - 0.107 * ripple) / 0.087))
      glaze(0, 211, 255, hard * (0.53 - 0.26 * stripe) * bell((edge - 0.78 - 0.081 * stripe) / 0.111))
      light(hard * (0.84 + 0.15 * side) * bell((edge - 0.815 - 0.107 * stripe) / 0.064))
      light(hard * 0.77 * bell((edge - 0.982 + 0.064 * ripple) / 0.04))
      light(hard * 0.63 * bell((edge - 0.343 + 0.105 * ripple) / 0.041))
      alpha = mix(alpha, 0.994, face)
    }
    if (edge < 1.72) {
      const r0 = R, g0 = G, b0 = B
      const strength = crystalReflection(x, y, nx, ny, depth, edge)
      const blend = 0.83 * band(1.47, 0.85, edge) * band(0.04, 0.36, strength) *
        (0.86 + 0.14 * strength) * (1 - 0.81 * hint)
      // Tint neutral reflections but leave the spectral glints intact.
      const value = (R * 0.28 + G * 0.57 + B * 0.15) / 255
      const chroma = band(20, 64, max(R, G, B) - min(R, G, B))
      const dye = (1 - chroma * 0.81) * 0.83
      R = mix(R, 255 * band(0.43, 0.93, value), dye)
      G = mix(G, 84 + 171 * band(0.33, 0.95, value), dye)
      B = mix(B, 222 + 33 * value, dye)
      glaze(r0, g0, b0, 1 - blend)
      glaze(10, 119, 211, (0.64 - 0.33 * side) * detail * band(0.104, 0.016, edge))
      light((0.88 + 0.1 * side) * bell((edge - 0.108) / 0.044))
      light(0.47 * bell((edge - 0.251) / 0.224))
      alpha = mix(alpha, 0.81 + 0.187 * strength, 0.65 * blend)
      light(hint * 0.58 * band(1.24, 0.45, edge))
    }
    light((0.9 - 0.13 * hint) * oval(x, y, -0.316, -0.36, 0.133, 0.112))
    light((0.83 - 0.23 * hint) * oval(x, y, 0.351, 0.359, 0.134, 0.082))
    alpha = mix(alpha, 0.996, 0.87 * hint)
    if (transparent) return whiteCloud
    if (size < 96) {
      // Keep the glyph distinct from the blue caustics on a dark taskbar.
      const floorLight = band(194, 111, 0.2 * R + 0.72 * G + 0.08 * B)
      light((0.35 + 0.23 * hint) * band(94, 32, size) * floorLight * band(0.052, 0.172, depth))
    }
    if (hint) {
      light(hint * 0.26 * oval(x, y, 0.054, (cy + 3 * pitch) * inv - 0.5, 0.153, 0.083))
      light(0.26 * band(25, 20, size) * oval(x, y, 0.238, 0.045, 0.149, 0.323))
    }
  }

  // The centre transmits the actual desktop. Keep the reflected clouds, the
  // sky at the upper left and the specular highlights on the glass itself.
  function transmitSky(x, y, edge, depth, sun, whiteCloud) {
    const inner = band(0.62, 1.32, edge)
    const rim = 1 - band(0.89 + hint * 0.21, 1.34 + hint * 0.51, edge)
    const glint = oval(x, y, -0.32, -0.363, 0.126, 0.09) + 0.82 * oval(x, y, 0.362, 0.392, 0.122, 0.072)
    const edgeLight = 0.2 * band(2.7, 1.01, edge) + 0.21 * bell((edge - 1.055) / 0.18)
    const curve = y + 0.235 + 0.392 * x + 0.231 * x * x
    const crown = band(0.003, -0.012, curve) * (0.17 + 0.29 * bell((curve + 0.04) / 0.145))
    const cloud = (0.105 + 0.78 * whiteCloud) * band(0.067, 0.309, Math.hypot(x, y))
    const base = 0.34 * band(0.14, 0.412, y)
    let reflection = crown + cloud + base + 0.47 * bell(curve / 0.0055) + 0.17 * band(0.23, 0.399, abs(x))
    if (depth > 0.43 && reflection < 0.007) reflection = 0
    light(inner * 0.22 * whiteCloud)
    glaze(0, 178, 248, inner * 0.36 * (1 - whiteCloud) * band(0.17, 0.312, x))
    const film = sat(reflection + glint + edgeLight)
    const thickness = 0.88 + 0.1 * sat(0.61 + 0.41 * sun)
    alpha = sat(mix(film, max(alpha, thickness), rim))
    if (alpha < 0.001) alpha = 0
    if (edge < 2.14) {
      glaze(3, 118, 181, 0.33 * bell((edge - 1.043) / 0.098))
      light(0.81 * bell((edge - 1.155) / 0.043))
    }
  }

  // A narrow blue facet just inside the white rim, with no change to alpha.
  // At 16 and 20 px it straddles two pixels. At 24 px it falls mostly in one.
  const balance = 1 + 0.43 * band(24, 16, size) - 0.17 * bell((size - 25) / 3.6)
  const edgeGain = 0.55 * balance * band(48, 23, size)
  const edgeOffset = max(0.94, size * lip + 0.062)
  function softRefraction(x, y, nx, ny, depth, sun) {
    const flare = oval(x, y, -0.31, -0.408, 0.138, 0.092) + 0.8 * oval(x, y, 0.36, 0.381, 0.095, 0.081)
    const glow = sat(0.5 + 0.28 * sun + 0.25 * sin(8 * x - 7 * y + 1.6 * nx + 2.6 * ny))
    const facet = bell((depth * size - edgeOffset) / 0.5) * (1 - 0.46 * flare) * (1 - 0.22 * glow)
    glaze(0, 90 + 44 * glow, 177 + 46 * glow, edgeGain * facet)
  }

  function skyBloomDot(active, u, v, dist, depth) {
    const detail = 1 - hint
    if (!active) {
      // Recessed dots remain visible even where the white reflection crosses the grid.
      if (dist >= 1.34) return
      const strength = band(0.52 * lip, 0.068 + 0.55 * lip, depth)
      const dir = 0.39 * u + 0.91 * v
      const core = band(1, 0.77, dist)
      const ring = bell((dist - 0.956) / 0.12)
      glaze(0, 93, 190, strength * core * (0.173 + (size === 24 ? 0.258 : 0.159) * hint - 0.056 * dir))
      light(strength * core * detail * (0.047 + 0.076 * dir))
      glaze(0, 90, 171, strength * detail * (0.136 - 0.158 * dir) * ring)
      light(strength * detail * (0.26 + 0.43 * dir) * bell((dist - 1.004) / 0.112))
      light(strength * detail * (0.19 + 0.16 * dir) * bell((dist - 0.77) / 0.067))
      alpha += strength * core * 0.074
      return
    }
    // Fade the contact shadow before it reaches the next cell.
    const contact = bell((dist - 0.981) / 0.144)
    const cast = bell((u - 0.043) / 0.92) * bell((v - 0.213) / 1.101) * band(1.24, 1.005, dist)
    glaze(0, 76, 177, (0.7 * cast + 0.23 * contact) * detail)
    light(0.63 * detail * bell((dist - 1.067) / 0.059) * sat(-0.44 * u - 0.93 * v))
    if (dist >= 1) return
    alpha = 1
    const gold = active === 2
    const z = sqrt(1 - dist * dist)
    const diffuse = sat(0.51 + 0.42 * z - 0.27 * u - 0.49 * v)
    const rim = band(0.772, 0.995, dist)
    if (gold) {
      R = 255
      G = mix(132, 217, diffuse)
      B = mix(0, 34, diffuse)
      glaze(255, 231, 32, 0.67 * bell((v - 0.32) / 0.47))
      glaze(255, 251, 139, oval(u, v, 0.161, 0.649, 0.74, 0.328))
      glaze(217, 104, 0, 0.91 * rim)
    } else {
      R = 0
      G = 94 + 74 * diffuse
      B = 231 + 24 * diffuse
      glaze(0, 79, 240, 0.46 * bell((v - 0.079) / 0.43))
      glaze(0, 218, 255, 0.93 * oval(u, v, 0.096, 0.589, 0.891, 0.403))
      glaze(110, 251, 255, 0.87 * oval(u, v, 0.133, 0.687, 0.47, 0.175))
      glaze(0, 70, 192, 0.93 * rim)
    }
    const cap = band(0.045, -0.044, v + 0.166 + 0.264 * u * u + 0.126 * u) * band(1, 0.732, dist)
    light(cap * (0.265 + 0.27 * band(-0.22, -0.71, v)))
    light(0.994 * oval(u, v, -0.314, -0.553, 0.285, 0.139))
    light(0.51 * bell((dist - 0.783) / 0.041) * sat(-0.447 * u - 0.97 * v - 0.154))
    light(0.45 * bell((dist - 0.74) / 0.05) * sat(0.68 * u + 0.74 * v))
    light(0.98 * oval(u, v, -0.556, -0.348, 0.093, 0.085))
    light(0.34 * oval(u, v, 0.33, 0.625, 0.28, 0.107))
    light((0.35 - 0.11 * u - 0.106 * v) * bell((dist - 0.92) / 0.036))
    if (!gold && size < 104) glaze(0, 96, 247, 0.39 * band(104, 42, size))
    if (hint) {
      if (gold) glaze(255, 179, 0, 0.92 * hint)
      else glaze(0, 106, 236, 0.974 * hint)
    }
  }

  function bloomHighlight(x, y) {
    const gx = x + 0.333, gy = y + 0.425
    const flare = oval(x, y, -0.312, -0.43, 0.059, 0.034) + 0.89 * oval(x, y, 0.362, 0.397, 0.064, 0.029)
    const glint = bell(gx / 0.0022) * bell(gy / 0.052) + bell((gy + 0.27 * gx) / 0.0028) * bell(gx / 0.065)
    light((1 - hint) * (flare + 0.94 * glint))
  }

  function sample(px, py) {
    const scale = macWidth ? (2 * half) / macWidth : 1,
      x = (px * inv - 0.5) * scale,
      y = (py * inv - 0.5) * scale,
      ax = abs(x),
      ay = abs(y)
    // Rounded optical blank. The local outward normal follows the curved corners.
    const qx = ax - half + corner,
      qy = ay - half + corner,
      dx = max(0, qx),
      dy = max(0, qy)
    const rho = sqrt(dx * dx + dy * dy)
    const depth = corner - rho - min(0, max(qx, qy))
    if (depth < 0) {
      if (macWidth || depth < -0.035) return 0
      R = 13
      G = 72
      B = 116
      return (
        (0.065 + 0.16 * sat(y * 2)) *
        bell((depth - 0.004) / (0.009 + 0.017 * sat(y * 2))) *
        (1 - hint) *
        band(-0.035, -0.02, depth)
      )
    }
    const nx = (x < 0 ? -1 : 1) * (rho ? dx / rho : +(qx > qy))
    const ny = (y < 0 ? -1 : 1) * (rho ? dy / rho : +(qy >= qx))
    const edge = depth / lip
    const sun = -nx * 0.56 - ny * 0.83
    const bend = square(sat(1 - edge))
    if (transparent) {
      const whiteCloud = skyBloomGlass(x, y, nx, ny, depth, edge, sun, bend)
      if (ax > 0.25 || ay > 0.31) bloomHighlight(x, y)
      transmitSky(x, y, edge, depth, sun, whiteCloud)
      if (edgeGain && edge < 2.42) softRefraction(x, y, nx, ny, depth, sun)
      if (macWidth && edge < 0.52) return 1
      return alpha
    }
    const col = round((px - cx) / pitch),
      row = round((py - cy) / pitch)
    const active = glyph(col, row),
      gold = active === 2
    const a = (px - cx) / pitch - col,
      b = (py - cy) / pitch - row
    const r = active ? radius : pit
    const u = a / r,
      v = b / r,
      dist = sqrt(u * u + v * v)
    if (bloom) {
      skyBloomGlass(x, y, nx, ny, depth, edge, sun, bend)
      skyBloomDot(active, u, v, dist, depth)
      if (ax > 0.26 || ay > 0.32) bloomHighlight(x, y)
      return sat(alpha)
    }

    const zoom = (soft ? 0.86 : 0.98) + (soft ? 0.44 : 0.18) * (x * x + y * y)
    const lx = x * zoom,
      ly = y * zoom
    texture(
      sky,
      reflect(0.5 + lx - nx * bend * (cut ? 0.74 : 0.39)) * (sky.width - 1.001),
      reflect(0.51 + ly - ny * bend * (cut ? 0.72 : 0.52) + 0.065 * x * x) * (sky.height - 1.001)
    )
    const cloud = band(88, 237, R)
    const contrast = 1 - 0.7 * hint
    // Airy transmission, with sky colour on the upper surface and a cyan bounce below.
    if (clear) {
      glaze(222, 246, 255, 0.53 + 0.26 * band(-0.36, 0.04, y) - 0.26 * cloud)
      light(0.21 + 0.24 * oval(x, y, -0.22, -0.22, 0.26, 0.25))
      glaze(76, 202, 248, 0.2 * oval(x, y, 0.2, 0.2, 0.54, 0.27))
      alpha = 0.73 + 0.23 * cloud + 0.04 * sat(-y * 3)
    } else if (cut) {
      glaze(208, 245, 249, 0.57 - 0.15 * cloud)
      light(0.19 + 0.15 * sat(0.5 - x))
      glaze(60, 220, 230, 0.28 * oval(x, y, 0.28, 0.09, 0.44, 0.33))
      alpha = 0.79 + 0.11 * cloud
    } else {
      glaze(47, 206, 246, 0.32 * (1 - cloud))
      glaze(9, 157, 211, 0.59 * oval(x, y, 0.1, 0.3, 0.56, 0.28))
      light(0.045 + 0.08 * cloud)
      alpha = 0.91 + 0.05 * cloud
    }

    const inner = band(0, 1.25, edge)
    const curve = soft
      ? -0.034 - 0.085 * x - 0.54 * x * x
      : cut
        ? -0.27 - 0.34 * x - 0.1 * x * x
        : -0.235 - 0.235 * x - 0.35 * x * x
    const f = y - curve
    // Two reflected layers, intentionally different on the crown and the underside.
    light(
      contrast *
        inner *
        (soft ? 0.57 : cut ? 0.28 : 0.23) *
        band(soft ? 0.005 : 0.019, -0.013, f) *
        (0.62 + 0.38 * band(-0.4, 0, y))
    )
    light(contrast * inner * (soft ? 0.3 : 0.16) * bell(f / (soft ? 0.004 : 0.007)) * (0.35 + 0.65 * sat(-x * 3)))
    const wave = y - 0.335 - 0.065 * sin(x * 5.4 + 0.32) - 0.08 * x
    const under = y - 0.389 - 0.057 * cos(x * 5.7) - 0.07 * x
    glaze(41, 192, 225, inner * (0.08 + (soft ? 0.16 : 0.035)) * band(-0.02, 0.02, wave))
    light(contrast * inner * (soft ? 0.34 : 0.23) * bell(wave / (soft ? 0.01 : 0.027)) * (0.74 - 0.5 * x))
    light(contrast * inner * (soft ? 0.28 : 0.44) * bell(under / 0.012) * sat(0.5 + x * 1.5))
    if (soft) {
      const swoop = y - 0.3 + 0.08 * cos(4.8 * x + 1.7) + 0.06 * x
      glaze(87, 245, 245, inner * 0.49 * band(-0.01, 0.08, swoop))
      light(contrast * inner * (0.2 + 0.25 * sat(2 * x)) * bell(swoop / 0.012))
      light(contrast * inner * 0.57 * bell((swoop + 0.016) / 0.0028) * sat(-x * 3))
      light(contrast * inner * 0.68 * oval(x, y, 0.31, 0.365, 0.21, 0.101))
    }
    light((0.64 - 0.24 * hint) * oval(x, y, -0.342, -0.36, 0.104, 0.108))
    // Offset the bright and dark reflections along the curved bevel.
    if (edge < 2.6) {
      const t = sat(edge)
      const power = 1 - 0.55 * hint
      const stripe = sin(9.2 * x - 6.7 * y + 1.7 * nx + 3.8 * ny + 1.5 * t)
      const ripple = sin(x * 16 + y * 15 + nx * 2 - ny * 2)
      const lit = sat(0.49 + 0.57 * sun + 0.24 * stripe)
      const ring = 1 - band(0.79, 1.08, edge)
      alpha = mix(alpha, 0.985, ring)
      glaze(24, 128, 186, power * (0.27 - 0.12 * sun) * bell((edge - 1.06) / 0.43))
      light(power * (0.36 + 0.24 * lit) * bell((edge - 1.25 - 0.14 * stripe) / 0.235))
      glaze(6, 106, 161, power * ring * (0.48 - 0.13 * sun + 0.18 * stripe))
      light(power * ring * (0.18 + lit * 0.48))
      glaze(44, 212, 253, ring * band(0.27, 0.54, edge) * 0.31)
      const split = 0.42 + 0.15 * stripe
      light((0.78 + 0.2 * ripple) * power * bell((edge - split) / (0.124 + 0.04 * lit)))
      glaze(7, 106, 162, power * (0.4 + 0.27 * (1 - lit)) * bell((edge - 0.7 - 0.1 * stripe) / 0.14))
      light(power * (0.69 + 0.28 * lit) * bell((edge - 0.89 + 0.05 * stripe) / 0.083))
      if (cut) {
        glaze(0, 113, 163, power * 0.44 * bell((edge - 0.535 - 0.105 * ripple) / 0.095))
        light(power * (0.75 + 0.19 * stripe) * bell((edge - 0.602 - 0.092 * ripple) / 0.043))
        light(power * 0.9 * bell((edge - 1.046 - 0.072 * stripe) / 0.034))
        glaze(120, 246, 251, power * 0.48 * bell((edge - 0.77) / 0.07))
        light(power * 0.46 * bell((edge - 0.82 - 0.057 * ripple) / 0.026))
      }
      light((0.69 + 0.3 * lit) * bell((edge - 0.179) / 0.092))
      glaze(18, 95, 148, (0.65 - 0.22 * lit + 0.21 * hint) * band(0.118, 0.008, edge))
      light((0.7 + 0.26 * lit) * bell((edge - 0.072) / 0.034))
    }

    if (edge < 1.72) {
      const r0 = R,
        g0 = G,
        b0 = B
      const strength = crystalReflection(x, y, nx, ny, depth, edge)
      const blend =
        (clear ? 0.79 : cut ? 0.98 : 0.59) *
        band(1.63, 0.8, edge) *
        band(0.04, 0.29, strength) *
        (0.8 + 0.2 * strength)
      glaze(r0, g0, b0, 1 - blend)
      alpha = mix(alpha, strength, 0.65 * blend)
      light(0.39 * bell((edge - 0.064) / 0.032))
    }
    if (!active) {
      // The pits remain at every size. On a narrow rim they dissolve into the glass.
      if (dist < 1.36) {
        const strength = band(0.005 + lip * 0.68, 0.065 + lip * 0.75, depth) * mix(0.87, 1, hint)
        const ring = bell((dist - 0.97) / 0.11)
        const inner = band(1, 0.8, dist)
        const dir = 0.44 * u + 0.9 * v
        const tint = soft ? 0.18 : 0.19
        glaze(9, 103, 155, strength * inner * (tint + 0.19 * hint - 0.055 * dir))
        light(strength * inner * (0.055 + 0.075 * dir + (soft ? 0.22 * hint : 0)))
        glaze(5, 101, 162, strength * (1 - hint) * (0.16 - 0.17 * dir) * ring)
        light(strength * (1 - hint) * (0.21 + 0.46 * dir) * bell((dist - 1.015) / 0.1))
        light(strength * (1 - hint) * (0.22 + 0.18 * dir) * bell((dist - 0.8) / 0.07))
        alpha += strength * inner * 0.085
      }
    } else {
      const pearl = style.pearl && !gold
      const detail = 1 - hint
      const shadow = bell((u - 0.07) / 0.96) * bell((v - 0.2) / 1.02) * band(1.3, 1.01, dist)
      const contact = bell((dist - 1.005) / 0.13)
      glaze(0, 74, 127, (0.6 * shadow + 0.24 * contact) * detail)
      light(0.38 * detail * bell((dist - 1.06) / 0.05) * sat(-0.5 * u - 0.8 * v))
      if (dist < 1) {
        alpha = 0.995
        // Round glass inlays, a dark contact rim, an overhead softbox and a lower caustic.
        const z = sqrt(1 - dist * dist)
        const diffuse = sat(0.5 + 0.38 * z - 0.24 * u - 0.51 * v)
        if (gold) {
          R = 255
          G = mix(146, 216, diffuse)
          B = mix(1, 43, diffuse)
          glaze(255, 228, 36, 0.58 * bell((v - 0.33) / 0.44))
        } else if (pearl) {
          R = 96 + 154 * diffuse
          G = 194 + 58 * diffuse
          B = 234 + 21 * diffuse
          glaze(250, 255, 255, 0.38)
        } else if (cut) {
          R = 5 + 10 * diffuse
          G = 88 + 63 * diffuse
          B = 154 + 49 * diffuse
        } else {
          R = 3 + 4 * diffuse
          G = 96 + 62 * diffuse
          B = 183 + 40 * diffuse
        }
        const bottomGlow = oval(u, v, 0.18, 0.68, 0.74, 0.33)
        if (gold) glaze(255, 243, 110, bottomGlow)
        else if (pearl) glaze(68, 198, 244, 0.69 * bottomGlow)
        else glaze(45, 231, 253, 0.92 * bottomGlow)
        const outline = band(pearl ? mix(0.67, 0.33, hint) : 0.79, pearl ? mix(0.96, 0.69, hint) : 1, dist)
        if (gold) glaze(202, 108, 3, outline * 0.76)
        else glaze(3, 76, 132, outline * (pearl ? 0.95 : 0.77))
        const cap = band(0.044, -0.05, v + 0.18 + 0.31 * u * u + 0.135 * u) * band(1, 0.7, dist)
        light(cap * (pearl ? 0.97 : cut ? 0.3 : 0.39))
        light(0.91 * oval(u, v, -0.29, -0.54, 0.31, 0.115))
        light(0.37 * bell((dist - 0.79) / 0.047) * sat(-0.48 * u - 0.94 * v - 0.11))
        light(0.33 * bell((dist - 0.74) / 0.054) * sat(0.68 * u + 0.7 * v))
        light(0.8 * oval(u, v, -0.56, -0.36, 0.088, 0.081))
        light(0.32 * oval(u, v, 0.32, 0.63, 0.26, 0.1))
        light((0.3 - 0.11 * u - 0.11 * v) * bell((dist - 0.91) / 0.036))
        if (hint) {
          if (gold) glaze(255, 185, 0, hint * 0.87)
          else if (pearl) glaze(0, 64, 120, band(44, 22, size) * 0.78)
          else glaze(0, 64, 137, hint * 0.97)
        }
      }
    }
    // Small-scale glare from the polished shoulder, kept off the glyph.
    if (abs(x) > 0.25 || abs(y) > 0.31) {
      const gx = x + (cut ? 0.342 : 0.321),
        gy = y + 0.431
      const flare = oval(x, y, -0.316, -0.44, 0.057, 0.031) + 0.84 * oval(x, y, 0.38, 0.395, 0.064, 0.032)
      const glint = bell(gx / 0.0023) * bell(gy / 0.045) + bell((gy + 0.23 * gx) / 0.0027) * bell(gx / 0.056)
      light((1 - hint) * (flare + glint * 0.87))
    }
    return sat(alpha + 0.07 * hint)
  }
  for (let iy = 0; iy < size; iy++)
    for (let ix = 0; ix < size; ix++) {
      let red = 0,
        green = 0,
        blue = 0,
        opacity = 0
      for (let j = 0; j < aa; j++)
        for (let i = 0; i < aa; i++) {
          const coverage = sample(ix + (i + 0.5) / aa, iy + (j + 0.5) / aa)
          red += R * coverage
          green += G * coverage
          blue += B * coverage
          opacity += coverage
        }
      const pos = (iy * size + ix) * 4
      if (opacity > 0) {
        png.data[pos + 3] = round((opacity * 255) / (aa * aa))
        if (png.data[pos + 3]) {
          png.data[pos] = round(red / opacity)
          png.data[pos + 1] = round(green / opacity)
          png.data[pos + 2] = round(blue / opacity)
        }
      }
    }
  return PNG.sync.write(png, { deflateLevel: 9, colorType: 6 })
}
module.exports = { render, styles, geometry, glyph, selected }
