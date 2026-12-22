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
assert.equal(Number(/currentBuild = (\d+)\s*$/.exec(source('native/mac/ManagerUpdate.swift').split('static let feed')[0])[1]),build)
assert(source('tools/build-mac.sh').includes('<key>CFBundleVersion</key><string>'+build+'</string>'))
const currentPin=path.join(pins,version+'-'+build+'.sha256')
if(fs.existsSync(currentPin)){
  const selected=testedHashes().trim()
  assert.equal(selected,fs.readFileSync(currentPin,'utf8').trim())
  for(const previous of fs.readdirSync(pins).filter(f=>f.startsWith(version+'-')&&f.endsWith('.sha256'))){
    const prior=path.join(pins,previous)
    if(prior===currentPin)continue
    const old=fs.readFileSync(prior,'utf8').trim().split(/\r?\n/)
    for(const line of selected.split(/\r?\n/))assert(!old.includes(line),'old ZIP used for a new build')
  }
}else assert.throws(testedHashes,/Missing tested archives/)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tripper-announce-test-'))
const sums=path.join(dir,'SHA256SUMS.txt')
try {
  const data=archives.map((_,i)=>Buffer.from([80,75,3,4,i]))
  const hashes=data.map(d=>crypto.createHash('sha256').update(d).digest('hex'))
  const expected=archives.map((name,i)=>hashes[i]+'  '+name).reverse().join('\n')+'\n'
  fs.writeFileSync(sums,expected)
  archives.forEach((name,i)=>fs.writeFileSync(path.join(dir,name),data[i]))
  const next=payload(dir,expected)
  assert.equal(next,['tripper-manager-v1',version,build,5,hashes[0],5,hashes[1]].join('|'))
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
