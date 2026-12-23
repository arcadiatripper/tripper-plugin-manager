'use strict'
// The two Windows compilers use the same explicit list. Never package a
// directory recursively (especially a worktree with test profiles in it).
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib')
const root = path.resolve(__dirname, '..')
const sdk = process.argv[2]
if (!sdk || process.argv.length !== 3) throw Error('Expected the verified WebView2 SDK directory')
const files = new Map()
for (const file of [
  'index.html', 'style.css', 'core.js', 'app.js', 'boot.js', 'panels.js', 'report.js', 'transfers.js',
  'assets/catalog.js', 'assets/catalog-ko.js', 'assets/tripper.svg', 'assets/flipper.svg',
  'assets/LINESeedKR-Bd.woff2', 'assets/LINESeedKR-Rg.woff2', 'assets/OFL.txt'
]) files.set('ui/' + file, path.join(root, file))
files.set('notices/NOTICES.md', path.join(root, 'docs/NOTICES.md'))
for (const name of ['LICENSE.txt', 'NOTICE.txt']) files.set('notices/' + name, path.join(sdk, name))
for (const name of ['Core', 'WinForms']) {
  const dll = 'Microsoft.Web.WebView2.' + name + '.dll'
  files.set(dll, path.join(sdk, 'lib/net462', dll))
}
files.set('WebView2Loader.dll', path.join(sdk, 'runtimes/win-x64/native/WebView2Loader.dll'))
files.set('app.config', path.join(root, 'native/windows/tripper plugin manager.exe.config'))

const dir = 'build/portable-assets'
fs.mkdirSync(dir, {recursive:true})
const options = []
for (const [id, input] of files) {
  const raw = fs.readFileSync(input)
  if (!raw.length || raw.length > 8 * 1024 * 1024) throw Error('Unexpected length of ' + id)
  const filename = dir + '/' + options.length + '.gz'
  fs.writeFileSync(filename, zlib.gzipSync(raw, {level:9}))
  options.push('/resource:' + filename + ',tripper/' + id + ',private')
}
fs.writeFileSync(dir + '/assets.rsp', options.join('\n') + '\n')
console.log('Embedded resources:', files.size)
