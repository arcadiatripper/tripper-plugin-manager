'use strict'
// Local only. Never signs with the real key or writes the public update feed.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
const assert=require('node:assert/strict')
const {payload,verify,validateUpdate,archives,testedHashes}=require('../tools/announce-update.cjs')
const current=fs.readFileSync(path.join(__dirname,'..','manager-update.json'),'utf8')
assert(verify(current).startsWith('tripper-manager-v1|'))
assert.throws(()=>verify(current.replace('tripper-manager-v1','not-a-release')))
const root=path.join(__dirname,'..'),pins=path.join(root,'tools','releases')
const source=name=>fs.readFileSync(path.join(root,name),'utf8')
const version=require('../core.js').version
const build=Number(/CurrentBuild = (\d+);/.exec(source('native/windows/ManagerUpdate.cs'))[1])
assert(source('native/windows/Program.cs').includes('AssemblyFileVersion("'+version+'.'+build+'")'))
assert.equal(Number(/static let currentBuild = (\d+)\s*$/m.exec(source('native/mac/ManagerUpdate.swift'))[1]),build)
assert(source('tools/build-mac.sh').includes('<key>CFBundleVersion</key><string>'+build+'</string>'))
const currentPin=path.join(pins,version+'-'+build+'.sha256')
if(fs.existsSync(currentPin)){
  const selected=testedHashes().trim()
  assert.equal(selected,fs.readFileSync(currentPin,'utf8').trim())
  for(const previous of fs.readdirSync(pins).filter(f=>f.startsWith(version+'-')&&f.endsWith('.sha256'))){
    const prior=path.join(pins,previous)
    if(prior===currentPin)continue
    const old=fs.readFileSync(prior,'utf8').trim().split(/\r?\n/)
    for(const line of selected.split(/\r?\n/))assert(!old.includes(line),'old package used for a new build')
  }
}else assert.throws(testedHashes,/Missing tested files/)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tripper-announce-test-'))
const sums=path.join(dir,'SHA256SUMS.txt')
try {
  assert.deepEqual(archives,['tripper-plugin-manager-'+version+'-macOS-universal.zip','tripper-plugin-manager-'+version+'-Windows-x64.exe'])
  const {checkFile}=require('../tools/release-files.cjs')
  const header=Buffer.alloc(512)
  header.writeUInt16LE(0x5a4d)
  header.writeUInt32LE(128,60)
  header.writeUInt32LE(0x4550,128)
  header.writeUInt16LE(0x8664,132)
  header.writeUInt16LE(0x20b,152)
  header.writeUInt16LE(2,220)
  const ids=['ui/index.html','ui/assets/catalog.js','WebView2Loader.dll','Microsoft.Web.WebView2.Core.dll','app.config']
  const image=Buffer.concat([header,Buffer.from(ids.map(i=>'tripper/'+i).join('\0')),
    Buffer.from('tripper plugin manager\0'+version+'.'+build+'\0','utf16le')])
  const data=[Buffer.from([80,75,3,4,0]),image]
  assert.throws(()=>checkFile(archives[1],data[0],version,build))
  assert.throws(()=>checkFile(archives[0],image,version,build))
  assert.throws(()=>checkFile(archives[1],image,version,build-1))
  assert.throws(()=>checkFile(archives[1],header,version,build))
  const wrongArch=Buffer.from(image)
  wrongArch.writeUInt16LE(0x014c,132)
  assert.throws(()=>checkFile(archives[1],wrongArch,version,build))
  const hashes=data.map(d=>crypto.createHash('sha256').update(d).digest('hex'))
  const expected=archives.map((name,i)=>hashes[i]+'  '+name).reverse().join('\n')+'\n'
  fs.writeFileSync(sums,expected)
  archives.forEach((name,i)=>fs.writeFileSync(path.join(dir,name),data[i]))
  const next=payload(dir,expected)
  assert.equal(next,['tripper-manager-v1',version,build,5,hashes[0],image.length,hashes[1]].join('|'))
  assert(validateUpdate(next.replace('|'+version+'|'+build+'|','|0.2.0|21|'),next))
  assert(!validateUpdate(next,next))
  assert.throws(()=>validateUpdate(next.replace('|'+build+'|','|'+(build+1)+'|'),next))
  assert.throws(()=>validateUpdate(next.replace(version+'|'+build,'0.2.2|21'),next))
  assert.throws(()=>validateUpdate(next.replace(hashes[0],hashes[1]),next))
  fs.writeFileSync(sums,expected.replace(hashes[1],hashes[0]))
  assert.throws(()=>payload(dir,expected))
  fs.writeFileSync(sums,expected)
  fs.appendFileSync(path.join(dir,archives[0]),'changed')
  assert.throws(()=>payload(dir,expected))
  console.log('PASS update release hashes, public signature, ordering and no duplicate announcement')
} finally {
  for(const name of [...archives,'SHA256SUMS.txt'])fs.rmSync(path.join(dir,name),{force:true})
  fs.rmdirSync(dir)
}
