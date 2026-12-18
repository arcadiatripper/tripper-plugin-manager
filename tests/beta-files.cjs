'use strict'
// Get exactly the packages offered by the app for this beta. No requests are made here.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const crypto=require('node:crypto')
const T=require('../core.js')
const data={}
for(const [os,arch,system,suffix] of [['win','x64','10.0.26100','Windows-x64'],['mac','arm64','14.5','macOS-universal'],['mac','x64','11.0','macOS-universal']]){
  const env={os,arch,system}
  const p=T.catalogWithLocal([],{},[],{},env).find(x=>x.id===T.ids.grain)
  const packages=T.packagesFor(p,env)
  assert.equal(packages.length,1)
  const file=packages[0]
  const name='flipper-0.9.0-beta-'+suffix+'.zip'
  assert.equal(file.url,'https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.9.0-beta/'+name)
  assert.equal(T.downloadOK(file,os,arch),true)
  assert(file.size>1000000&&file.size<150000000)
  if(data[os])assert.deepEqual(data[os],file)
  if(process.argv[2]){
    const buffer=fs.readFileSync(path.resolve(process.argv[2],name))
    assert.equal(buffer.length,file.size)
    assert.equal(crypto.createHash('sha256').update(buffer).digest('hex'),file.hash)
  }
  data[os]=file
}
fs.mkdirSync('build',{recursive:true})
fs.writeFileSync('build/beta-files.json',JSON.stringify(data,null,2)+'\n')
console.log('PASS flipper beta · Windows x64, Apple Silicon, Intel'+(process.argv[2]?' · local ZIP sizes and SHA-256':''))
