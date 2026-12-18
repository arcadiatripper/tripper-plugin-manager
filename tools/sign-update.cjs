'use strict'
// Sign an explicit pair of finished release archives. This command never publishes.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto')
const assert=require('node:assert/strict')
const [keyfile,dir,version,build,out]=process.argv.slice(2)
assert(out && process.argv.length===7,'Usage: node tools/sign-update.cjs KEY DIRECTORY VERSION BUILD OUTPUT')
assert(/^(0|[1-9]\d{0,3})(\.(0|[1-9]\d{0,3})){2}$/.test(version))
assert(/^[1-9]\d{0,4}$/.test(build) && Number(build)<=65534)
const repo=path.resolve(__dirname,'..')
assert(!fs.realpathSync(keyfile).startsWith(repo+path.sep),'Keep signing keys outside this checkout')
if(process.platform!=='win32')assert.equal(fs.statSync(keyfile).mode&0o077,0,'Use owner-only key permissions')
const privateKey=crypto.createPrivateKey(fs.readFileSync(keyfile))
const pub=crypto.createPublicKey(privateKey)
const {x,y,crv}=pub.export({format:'jwk'})
assert.equal(crv,'P-256')
const encoded=Buffer.concat([Buffer.of(4),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64')
assert.equal(encoded,fs.readFileSync(path.join(__dirname,'update-public.txt'),'utf8').trim())
for(const file of ['native/mac/ManagerUpdate.swift','native/windows/ManagerUpdate.cs']){
  const text=fs.readFileSync(path.join(repo,file),'utf8')
  assert(text.includes(encoded) && text.includes('"'+version+'"') && text.includes('Build = '+build),'Check public key, version and build in '+file)
}
const fields=['tripper-manager-v1',version,build]
for(const platform of ['macOS-universal','Windows-x64']){
  const name=`tripper-plugin-manager-${version}-${platform}.zip`
  const file=path.join(dir,name)
  assert(fs.lstatSync(file).isFile())
  const zip=fs.readFileSync(file)
  assert(zip.length>0 && zip.length<=33554432 && zip.readUInt32LE(0)===0x04034b50)
  fields.push(zip.length,crypto.createHash('sha256').update(zip).digest('hex'))
}
const release=fields.join('|')
const data=Buffer.from(release,'ascii')
const signature=crypto.sign('sha256',data,{key:privateKey,dsaEncoding:'ieee-p1363'})
assert(signature.length===64 && crypto.verify('sha256',data,{key:pub,dsaEncoding:'ieee-p1363'},signature))
fs.writeFileSync(out,JSON.stringify({release,signature:signature.toString('base64')},null,2)+'\n',{flag:'wx'})
console.log('Signed',version,'build',build,'for both platforms')
