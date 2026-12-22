'use strict'
// Inputs for the previous native clients. The host ZIP and SHA256SUMS.txt must already be downloaded.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process')
const {payload,archives,testedHashes}=require('../tools/announce-update.cjs')
const version=require('../core.js').version
const windows=process.platform==='win32'
if(!windows && process.platform!=='darwin')throw Error('Run on Windows or macOS')
const staged=process.argv[2]==='--staged'
if(process.argv.length>2&&(!windows||!staged||!process.argv[3]||process.argv.length>5))throw Error('Expected --staged <release folder> [<prior release folder>] on Windows')
const macPrior=!windows&&['21','22'].includes(process.env.TRIAL_PRIOR)?Number(process.env.TRIAL_PRIOR):0
const sameVersion=staged&&!!process.argv[4]||macPrior===22
const root=path.resolve(__dirname,'..')
const sources={21:'e6fa5b6ab9effba928fd926737e328c4bc0d984c',22:'574ac8944b64d4113ecb2620f8e28e10f2f76ff4',23:'4cab6b116c1843a3d45a7e4611ddef399a61c8e3'}
const pin=number=>fs.readFileSync(path.join(root,'tools/releases/0.2.1-'+number+'.sha256'),'utf8')
const sorted=text=>text.trim().split(/\r?\n/).sort().join('\n')
const priorSums=staged&&sameVersion?sorted(fs.readFileSync(path.join(process.argv[4],'SHA256SUMS.txt'),'utf8')):''
const start=macPrior||(sameVersion?[22,23].find(n=>sorted(pin(n))===priorSums):21)
if(!start)throw Error('The prior release does not match a tested build')
const dir=path.join(root,'build',staged?'staged-'+start:'published'),old=path.join(dir,'previous')
const previous=sources[start]
const source=windows?'windows':'mac',suffix=windows?'.cs':'.swift'
const files=['ManagerUpdate','ManagerInstall','Transfer']
if(!windows)files.push('Inventory')
fs.mkdirSync(old,{recursive:true})
for(const file of ['manager-update.json',...files.map(name=>'native/'+source+'/'+name+suffix)]){
  const bytes=execFileSync('git',['show',previous+':'+file],{cwd:root})
  fs.writeFileSync(path.join(old,path.basename(file)),bytes)
}
if(windows){
  // Compiling just the updater omits the desktop CLR compatibility switches in Program.cs.
  const main=execFileSync('git',['show',previous+':native/windows/Program.cs'],{cwd:root,encoding:'utf8'})
  const attributes=main.split(/\r?\n/).filter(s=>s.startsWith('[assembly:System.Runtime.Versioning.TargetFramework('))
  if(attributes.length!==(sameVersion?1:0))throw Error('Unexpected previous target framework')
  fs.writeFileSync(path.join(old,'Framework.cs'),attributes.join('\n')+'\n')
}
// A staged trial never substitutes local bytes for the public URL in a production check.
if(!staged&&!macPrior){
  const other=archives[windows?0:1]
  const url='https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v'+version+'/'+other
  execFileSync(windows?'curl.exe':'curl',['-fsSL','--retry','3',url,'-o',path.join(dir,other)],{stdio:'inherit'})
}
const expected=testedHashes()
function macFixture(build,macBytes,winBytes){
  const pins=pin(build).trim().split(/\r?\n/)
  const [mac,win]=archives.map(name=>pins.find(line=>line.endsWith('  '+name)).slice(0,64))
  return ['tripper-manager-v1',version,build,macBytes,mac,winBytes,win].join('|')
}
// The Windows half has been checked directly in the Windows trials.
const target=macPrior?macFixture(24,2792349,1765438):payload(staged?path.resolve(process.argv[3]):dir,expected)
fs.writeFileSync(path.join(dir,'payload.txt'),target)
if(macPrior){
  if(sameVersion)fs.writeFileSync(path.join(dir,'prior.txt'),macFixture(22,2784249,1756007))
  console.log('Using a test-only notice for the checked Mac artifact, previous build',start)
}else if(sameVersion){
  const prior=payload(path.resolve(process.argv[4]),pin(start)).split('|')
  if(version!=='0.2.1'||+prior[2]<=start||prior[6]===target.split('|')[6])throw Error('Expected a new 0.2.1 build')
  prior[2]=String(start)
  fs.writeFileSync(path.join(dir,'prior.txt'),prior.join('|'))
}
if(staged)console.log('Previous build',start)
if(!macPrior)console.log('PASS both',staged?'staged':'published','ZIPs match the tested release')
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
