'use strict'
// Inputs for the previous native clients. The host ZIP and SHA256SUMS.txt must already be downloaded.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process')
const {payload,archives}=require('../tools/announce-update.cjs')
const version=require('../core.js').version
const root=path.resolve(__dirname,'..'),dir=path.join(root,'build','published'),old=path.join(dir,'previous')
const windows=process.platform==='win32'
if(!windows && process.platform!=='darwin')throw Error('Run on Windows or macOS')
// Use the commit which published the signed 0.2.0 record and its corresponding client.
const previous='e6fa5b6ab9effba928fd926737e328c4bc0d984c'
const source=windows?'windows':'mac',suffix=windows?'.cs':'.swift'
const files=['ManagerUpdate','ManagerInstall','Transfer']
if(!windows)files.push('Inventory')
fs.mkdirSync(old,{recursive:true})
for(const file of ['manager-update.json',...files.map(name=>'native/'+source+'/'+name+suffix)]){
  const bytes=execFileSync('git',['show',previous+':'+file],{cwd:root})
  fs.writeFileSync(path.join(old,path.basename(file)),bytes)
}
// Compare both published packages against their pinned digests, just as on the signing Mac.
const other=archives[windows?0:1]
const url='https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v'+version+'/'+other
execFileSync(windows?'curl.exe':'curl',['-fsSL','--retry','3',url,'-o',path.join(dir,other)],{stdio:'inherit'})
const expected=fs.readFileSync(path.join(root,'tools','releases',version+'.sha256'),'utf8')
fs.writeFileSync(path.join(dir,'payload.txt'),payload(dir,expected))
console.log('PASS both published ZIPs match the tested release')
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
