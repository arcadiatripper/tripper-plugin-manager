'use strict'
// Run on the signing Mac after publishing and checking the two GitHub release assets.
// --check reads only public artifacts. Only --publish writes manager-update.json.
const assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), crypto=require('node:crypto')
const {execFileSync}=require('node:child_process')
const root=path.resolve(__dirname,'..'), repo='arcadiatripper/tripper-plugin-manager'
const version=require('../core.js').version
const build=Number(/CurrentBuild = (\d+);/.exec(fs.readFileSync(path.join(root,'native/windows/ManagerUpdate.cs'),'utf8'))[1])
const record='manager-update.json', endpoint='repos/'+repo+'/contents/'+record
const archives=['macOS-universal','Windows-x64'].map(platform=>'tripper-plugin-manager-'+version+'-'+platform+'.zip')
const sums='SHA256SUMS.txt'
const read=file=>fs.readFileSync(file,'utf8')
const gh=(args,input)=>execFileSync('gh',args,{input,encoding:'utf8',timeout:120000,stdio:['pipe','pipe','inherit']})
const api=(args,input)=>JSON.parse(gh(['api','--hostname','github.com',...args],input))

// A maintenance build can reuse its versioned URL. Refuse to sign the previous
// public assets under a new build number during the transition.
function testedHashes(){
  const pins=path.join(__dirname,'releases',version)
  const file=pins+'-'+build+'.sha256'
  assert(fs.existsSync(file),'Missing tested archives for '+version+' build '+build)
  const current=read(pins+'.sha256')
  assert.equal(current.trim(),read(file).trim(),'The public release pins belong to a different build')
  return current
}

function payload(dir,expected){
  assert.equal(expected.trim().split(/\r?\n/).length,2,'Expected two tested hashes')
  const lines=expected.trim().split(/\r?\n/).sort()
  assert.deepEqual(read(path.join(dir,sums)).trim().split(/\r?\n/).sort(),lines,'Published checksums differ from the tested pair')
  const fields=['tripper-manager-v1',version,build]
  for(const name of archives){
    const file=path.join(dir,name)
    const stat=fs.lstatSync(file)
    assert(stat.isFile() && stat.size>=4 && stat.size<=33554432,'Unexpected asset size or type')
    const data=fs.readFileSync(file)
    assert.equal(data.readUInt32LE(0),0x04034b50,'ZIP header missing')
    const hash=crypto.createHash('sha256').update(data).digest('hex')
    assert(lines.includes(hash+'  '+name),'Unexpected bytes in '+name)
    fields.push(data.length,hash)
  }
  return fields.join('|')
}
function verify(text){
  assert(Buffer.byteLength(text)<=2048)
  const {release,signature}=JSON.parse(text)
  const key=Buffer.from(read(path.join(__dirname,'update-public.txt')).trim(),'base64')
  assert.equal(key.length,65)
  assert.equal(key[0],4)
  const pub=crypto.createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:key.subarray(1,33).toString('base64url'),y:key.subarray(33).toString('base64url')}})
  assert(crypto.verify('sha256',Buffer.from(release),{key:pub,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64')),'Incorrect announcement signature')
  return release
}
function validateUpdate(current,next){
  const fields=current.split('|'), target=next.split('|')
  assert.equal(fields.length,7)
  assert.equal(fields[0],'tripper-manager-v1')
  if(current===next)return false
  const a=fields[1].split('.').map(Number),b=target[1].split('.').map(Number)
  assert.equal(a.length,3)
  const index=a.findIndex((n,i)=>n!==b[i])
  assert(index===-1 || a[index]<b[index],'Refusing an older version')
  assert(Number.isInteger(+fields[2]) && +fields[2]>0 && +fields[2]<+target[2],'Build must increase')
  return true
}
function published(){
  const file=api([endpoint+'?ref=main'])
  assert(file.type==='file' && file.path===record && file.encoding==='base64' && file.size<=2048)
  return {sha:file.sha,release:verify(Buffer.from(file.content,'base64').toString('utf8'))}
}
function run(args){
  const [mode='--check',key]=args
  assert((mode==='--check' && args.length<=1) || (mode==='--publish' && args.length===2 && key),
    'Usage: node tools/announce-update.cjs --check | --publish /private/path/key.pem')
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tripper-release-'))
  try {
    const expected=testedHashes()
    // The 0.2.x manager channel uses public GitHub pre-releases with exact version tags.
    const release=JSON.parse(gh(['release','view','v'+version,'--repo','github.com/'+repo,'--json','isDraft,tagName']))
    assert(release.tagName==='v'+version && release.isDraft===false,'Publish the versioned release first')
    gh(['release','download','v'+version,'--repo','github.com/'+repo,'--dir',dir,...[...archives,sums].flatMap(name=>['--pattern',name])])
    const next=payload(dir,expected)
    console.log('Verified GitHub release archives',next)
    const before=published()
    if(!validateUpdate(before.release,next)){console.log('Already announced. No changes required.');return}
    console.log('Previous signed record',before.release)
    if(mode==='--check'){console.log('Ready for signing. Nothing published.');return}
    const output=path.join(dir,record)
    execFileSync(process.execPath,[path.join(__dirname,'sign-update.cjs'),path.resolve(key),dir,version,String(build),output],{stdio:'inherit'})
    const data=fs.readFileSync(output)
    assert.equal(verify(data.toString('utf8')),next,'Signed release does not match tested archives')
    // Compare-and-swap just this file. A concurrent announcement causes the API to reject the write.
    const result=api(['--method','PUT',endpoint,'--input','-'],JSON.stringify({
      branch:'main',sha:before.sha,message:'Announce verified tripper plugin manager '+version+' (build '+build+')',
      content:data.toString('base64')
    }))
    console.log('Published',result.commit.html_url)
    assert.equal(published().release,next,'Check the published record before retrying')
    console.log('Verified signed update on main. Public caches may take a few minutes to refresh.')
  } finally {
    for(const name of [...archives,sums,record])fs.rmSync(path.join(dir,name),{force:true})
    fs.rmdirSync(dir)
  }
}
if(require.main===module)run(process.argv.slice(2))
module.exports={payload,verify,validateUpdate,archives,testedHashes}
