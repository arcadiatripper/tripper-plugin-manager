'use strict'
// Source artwork in physical pixels. Each output size is rendered independently.
const fs = require('node:fs'),
  path = require('node:path')
const { PNG } = require('pngjs')
const sky = PNG.sync.read(fs.readFileSync(path.join(__dirname, 'sky.png')))
const crystal = PNG.sync.read(fs.readFileSync(path.join(__dirname, 'crystal.png')))

const styles = {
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
const glyph = readGlyph(fs.readFileSync(path.join(__dirname, '../../assets/tripper.svg'), 'utf8'))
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
  const tiny = size <= 20
  const pitch =
    { 16: 2, 20: 2.5, 24: 3, 28: 3.15, 30: 3.3, 32: 3.52, 36: 4, 40: 4.36, 48: 5.1 }[size] || size * style.pitch
  return {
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
}

function render(key, size) {
  const style = styles[key]
  if (!style || !Number.isInteger(size) || size < 16 || size > 4096) throw Error('Unsupported artwork request')
  const cut = key === 'B',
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

  function sample(px, py) {
    const x = px * inv - 0.5,
      y = py * inv - 0.5,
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
      if (depth < -0.035) return 0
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

    // Follow the blank's normal to map a narrow optical edge without stretching
    // corners. The reflection asset has its outer boundary at x=53..1187, y=66..1193.
    if (edge < 1.72) {
      const r0 = R,
        g0 = G,
        b0 = B
      const nx0 = (x - nx * (corner - depth)) / (half - corner)
      const ny0 = (y - ny * (corner - depth)) / (half - corner)
      const offset = 4 + edge * 50
      const strength = texture(
        crystal,
        620 + nx0 * 286 + nx * (281 - offset),
        630 + ny0 * 284 + ny * (279 - offset)
      )
      const blend =
        (clear ? 0.79 : cut ? 0.98 : 0.59) *
        band(1.63, 0.8, edge) *
        band(0.04, 0.29, strength) *
        (0.8 + 0.2 * strength)
      glaze(r0, g0, b0, 1 - blend)
      alpha = mix(alpha, strength, 0.65 * blend)
      light(0.39 * bell((edge - 0.064) / 0.032))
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
module.exports = { render, styles, geometry, glyph }
