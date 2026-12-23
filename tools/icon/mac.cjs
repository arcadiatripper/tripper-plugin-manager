'use strict'
// The Finder alias and Dock use the standard Mac grid. Icon Composer
// masks the whole layer itself, so its artwork extends just past the edge.
const fs = require('node:fs')
const path = require('node:path')
const { render } = require('./render.cjs')
const { macICNS } = require('./generate.cjs')
const root = path.resolve(__dirname, '../../native/mac')
const images = new Map([16, 32, 64, 128, 256, 512, 1024].map(n =>
  [n, render('sky-bloom', n, 824 / 1024)]))
const files = [
  ['Tripper.icns', macICNS(images)],
  ['Tripper.icon/Assets/Sky.png', render('sky-bloom', 1024, 1.005)]
]
for (const [name, bytes] of files) {
  const file = path.join(root, name)
  if (process.argv[2] === '--write') fs.writeFileSync(file, bytes)
  else if (!fs.readFileSync(file).equals(bytes)) throw Error('Stale artwork: ' + name)
  console.log('Verified ' + name)
}
