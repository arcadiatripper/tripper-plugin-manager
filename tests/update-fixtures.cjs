'use strict'
// An ephemeral signing key exercises both native parsers. The key is never saved.
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path')
const dir=path.join(__dirname,'../build/updates-test')
fs.mkdirSync(dir,{recursive:true})
const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const {x,y}=publicKey.export({format:'jwk'})
const write=(name,data)=>fs.writeFileSync(path.join(dir,name),data)
write('public.txt',Buffer.concat([Buffer.of(4),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64'))
const sign=(version,build,mac='1025',win='2049',macHash='a'.repeat(64),winHash='d'.repeat(64))=>{
  const release=['tripper-manager-v1',version,build,mac,macHash,win,winHash].join('|')
  const signature=crypto.sign('sha256',Buffer.from(release),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')
  return JSON.stringify({release,signature})
}
const good=sign('0.2.2',25)
write('new.json',good)
write('previous.json',sign('0.2.0',21))
write('same-version.json',sign('0.2.1',25))
write('current.json',sign('0.2.1',24))
write('reject.txt',[
  '{}',good.replace('0.2.2','0.3.0'),good.replace('|2049','|2050'),sign('0.2.1',20),sign('0.1.9',25),
  sign('0.3.0',24),sign('0.2.1',65535),sign('0.2.1','025'),sign('0.02.1',25),sign('../1.1.1',25),
  sign('0.2.2',25,0),sign('0.2.2',25,1,33554433),sign('0.2.2',25,'010',2),sign('0.2.2',25,1,2,'f'.repeat(63)),
  sign('0.2.2',25,1,2,'a'.repeat(64),'X'.repeat(64)),sign('0.2.2-beta',25),sign('0.2.2',25,1,2,'b'.repeat(64),'d'.repeat(64)+'\n')
].join('\n'))
