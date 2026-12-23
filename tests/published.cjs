'use strict'
// The host file and SHA256SUMS.txt are already in build/published.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process')
const {payload,archives,testedHashes}=require('../tools/announce-update.cjs')
const version=require('../core.js').version
const windows=process.platform==='win32'
if(!windows && process.platform!=='darwin')throw Error('Run on Windows or macOS')
const staged=process.argv[2]==='--staged'
if(process.argv.length>2&&(!windows||!staged||!process.argv[3]||process.argv.length!==4))throw Error('Expected --staged <release folder> on Windows')
const root=path.resolve(__dirname,'..')
const dir=path.join(root,'build',staged?'staged-portable':'published')
fs.mkdirSync(dir,{recursive:true})
if(!windows){
  // The Mac installer and signed payload format remain compatible with 0.2.0.
  const previous='e6fa5b6ab9effba928fd926737e328c4bc0d984c'
  const old=path.join(dir,'previous')
  fs.mkdirSync(old,{recursive:true})
  for(const file of ['manager-update.json',...['ManagerUpdate','ManagerInstall','Transfer','Inventory'].map(name=>'native/mac/'+name+'.swift')]){
    const bytes=execFileSync('git',['show',previous+':'+file],{cwd:root})
    fs.writeFileSync(path.join(old,path.basename(file)),bytes)
  }
}
// A staged trial never substitutes local bytes for the public URL in a production check.
if(!staged){
  const other=archives[windows?0:1]
  const url='https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v'+version+'/'+other
  execFileSync(windows?'curl.exe':'curl',['-fsSL','--retry','3',url,'-o',path.join(dir,other)],{stdio:'inherit'})
}
const inputs=staged?path.resolve(process.argv[3]):dir
// Local, non-publishing rehearsal can precede release pins. The public path
// always requires the two independently checked-in, build-specific hashes.
const expected=staged?fs.readFileSync(path.join(inputs,'SHA256SUMS.txt'),'utf8'):testedHashes()
const target=payload(inputs,expected)
fs.writeFileSync(path.join(dir,'payload.txt'),target)
console.log('PASS macOS ZIP and Windows EXE match',staged?'local test checksums only':'checked-in release pins')
if(!windows){
  // Exercise the same fallback paths as the UI when GitHub release metadata is throttled.
  const T=require('../core.js'),assert=require('node:assert/strict')
  const resources=path.join(dir,archives[0].slice(0,-4),'tripper plugin manager.app','Contents','Resources')
  assert.deepEqual(fs.readFileSync(path.join(resources,'core.js')),fs.readFileSync(path.join(root,'core.js')))
  const catalog=fs.readFileSync(path.join(resources,'assets','catalog.js'),'utf8')
  const b=JSON.parse(catalog.trim().replace(/^const bundled=/,'').replace(/;$/,''))
  const env={os:'mac',arch:process.arch,system:'15.0'}
  const products=T.catalogWithLocal(b.oas,b,[],{},env)
  const fallback=['dexed','surge'].map(id=>{
    const file=T.packagesFor(products.find(p=>p.id===T.ids[id]),env)[0]
    assert(T.downloadOK(file,env.os,env.arch))
    assert(file.size>0&&file.size<500000000)
    return file
  })
  fs.writeFileSync(path.join(dir,'fallback.json'),JSON.stringify(fallback))
}
