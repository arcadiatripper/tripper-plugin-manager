'use strict'
const fs=require('node:fs')
const crypto=require('node:crypto')
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.join(__dirname,'..')
const T=require('../core.js')
const snapshot=fs.readFileSync(path.join(root,'assets/catalog.js'),'utf8').trim()
const b=JSON.parse(snapshot.replace(/^const bundled=/,'').replace(/;$/,''))
const mac={os:'mac',arch:'arm64',system:'14.5.0'},win={os:'win',arch:'x64',system:'10.0.26100.0'}
let n=0
function eq(actual,expected){assert.deepEqual(actual,expected);n++}
function rejects(fn){assert.throws(fn);n++}
const nativeCatalog=fs.readFileSync(path.join(root,'native/windows/DownloadedFile.cs'),'utf8')
eq(nativeCatalog.match(/CatalogHash="([0-9a-f]{64})"/)?.[1],crypto.createHash('sha256').update(snapshot).digest('hex'))
eq(T.cmp('1.10.0','1.9.9'),1)
eq(T.cmp('v1.1.1','1.1.1.0'),0)
eq(T.cmp('0.99.2','0.100.0'),-1)
eq(T.cmp('1.0.1.1','1.0.1'),1)
for(const bad of ['','x','undefined','v1','01.2.0-nightly','1.0-rc','1.0.0b','1.0.0-beta',null,12,'1.2.3.4.5'])eq(T.cmp(bad,'1.2.3'),null)
for(const link of ['data:text/html,hello','file:///Users/anything','javascript:alert(1)','https://name@example.com','https://127.0.0.1/','https://router.local/','http://example.com','https://example.org:8443/'])eq(T.link(link),'')
const prefix='https://github.com/example/repo/releases/download/1.2.3/'
for(const suffix of ['a/b.zip','file.zip?query','pkg.dmg#invalid','..','.danger.zip','installer.command','x%2Fy.zip','file%00.dmg','a.exe%2fb','a\\b.exe'])eq(T.githubFile(prefix+suffix),'')
eq(T.githubFile(prefix+'some%20file.zip'),'some file.zip')
const digest='a'.repeat(64)
const valid={os:'mac',size:122,cpu:['arm64'],formats:['AU'],hash:digest,url:prefix+'product.dmg'}
eq(T.downloadOK(valid,'mac','arm64'),true)
for(const replacement of [{cpu:['x64']},{os:'win'},{hash:''},{hash:'g'.repeat(64)},{size:-1},{size:0},{size:2**31},{size:1.5},{url:prefix+'win.exe'},{conflict:true},
  {url:prefix.replace('1.2.3','NightlyDevel')+'preview.zip'},{url:prefix.replace('1.2.3','v1.2.3-beta2')+'release.zip'}])eq(T.downloadOK({...valid,...replacement},mac.os,mac.arch),false)
for(const replacement of [{min:'14.6'},{min:'not known'},{max:'13.7'},{max:'n/a'},{cpu:[]},{os:'linux'}])eq(T.compatible({files:[{...valid,...replacement}]},mac),[])
eq(T.compatible({files:[valid]},mac,'VST3'),[])
eq(T.compatible({files:[{...valid,min:'14'}]},mac,'AU').length,1)
function rawRelease(v='0.9.1'){
  const base='https://github.com/arcadiatripper/flipper-sampler/releases/'
  const make=name=>({name,browser_download_url:base+'download/v'+v+'/'+name,digest:'sha256:'+digest,size:3000,state:'uploaded'})
  return {draft:false,prerelease:false,name:'flipper '+v,tag_name:'v'+v,body:'한글\nEnglish',html_url:base+'tag/v'+v,published_at:'2026-12-16T02:00:00Z',
    assets:[make('flipper-'+v+'-macOS-universal.zip'),make('flipper-'+v+'-Windows-x64.zip'),make('flipper-update.json')]}
}
const raw=rawRelease(),release=T.release('grain',raw)
eq(release.files.length,2)
for(const patch of [{draft:true},{prerelease:true},{name:'nightly'},{name:'Release Candidate'},{tag_name:'v0.9.1-rc1'},{html_url:'https://github.com/wrong/owner/releases/tag/v0.9.1'},
  {assets:raw.assets.slice(0,1)},{assets:[...raw.assets,raw.assets[0]]},{assets:raw.assets.map(f=>({...f,digest:null}))},
  {assets:raw.assets.map(f=>({...f,browser_download_url:f.browser_download_url.replace('flipper-','flipper-grain-')}))}])rejects(()=>T.release('grain',{...raw,...patch}))
const g={name:'flipper',bundle:'com.tripper.flipper',format:'AU',version:'0.8.1',author:'tripper'}
const legacy={...g,name:'flipper grain',bundle:'com.tripper.flippergrain'}
const d={name:'Dexed',bundle:'com.digitalsuburban.Dexed',version:'1.0.1',format:'VST3',author:'Digital Suburban'}
const s={name:'Surge XT',bundle:'org.surge-synth-team.surge-xt',version:'1.3.4',format:'CLAP'}
eq(T.identity(g),T.ids.grain);eq(T.identity(legacy),null)
eq(T.identity({...g,bundle:legacy.bundle}),null)
eq(T.identity({...g,bundle:'',author:'tripper'}),T.ids.grain)
eq(T.identity({...g,bundle:'',author:'Unknown'}),null)
eq(T.identity(d),T.ids.dexed);eq(T.identity(s),T.ids.surge)
eq(T.identity({...d,bundle:'com.impostor.Dexed'}),null)
eq(T.identity({...d,bundle:'',author:''}),null)
const build=(installs,fx={},links={},env=mac)=>T.catalogWithLocal(b.oas,{...b,...fx},installs,links,env)
const get=(ps,id)=>ps.find(p=>p.id===id)
{
  const item={name:'RipplerX',author:'Tilr',bundle:'',format:'VST3',version:'1.5.18',packageId:'tiagolr/ripplerx',packageVersion:'1.5.19'}
  const known=get(build([item],{},{},win),item.packageId)
  eq(known.state,'current')
  eq(known.installs[0].fileVersion,'1.5.18')
  eq(known.installs[0].version,'1.5.19')
  eq(T.csv([known]).includes('"RipplerX","1.5.18","SHA-256"'),true)
  eq(item.version,'1.5.18')
  eq(get(build([{...item,packageVersion:null}],{},{},win),item.packageId).installs.length,0)
  eq(get(build([item],{},{},mac),item.packageId).installs.length,0)
  eq(get(build([{...item,version:'8.0.0'}],{},{},win),item.packageId).state,'ahead')
  const custom={[T.keyOf(item)]:'tiagolr/qdelay'}
  const linked=get(build([item],{},custom,win),'tiagolr/qdelay')
  eq(linked.installs[0].version,'1.5.18')
  eq(!!linked.installs[0].matchedPackage,false)
  const suite=['Surge XT','Surge XT Effects'].map(name=>({name,format:'CLAP',bundle:'',author:'',version:'',packageId:T.ids.surge,packageVersion:'1.3.4'}))
  const joined=get(build(suite,{},{},win),T.ids.surge)
  eq(joined.state,'current');eq(T.duplicateInstalls(joined),false)
  eq(T.duplicateInstalls({...joined,installs:[...joined.installs,joined.installs[0]]}),true)
  eq(T.duplicateInstalls({installs:suite}),true)
  eq(T.duplicateInstalls({installs:[joined.installs[0],suite[1]]}),true)
  eq(joined.key.includes('surge xt effects'),true)
  eq(T.csv([joined]).includes('"Surge XT Effects","","SHA-256"'),true)
  const legacyNames=['DragonflyHallReverb-vst','DragonflyRoomReverb-vst']
  const modules=legacyNames.map(name=>({name,format:'VST',bundle:'',author:'',version:'',packageId:'michaelwillis/dragonfly-reverb',packageVersion:'3.2.10'}))
  const dragon=get(build(modules,{},{},win),modules[0].packageId)
  eq(dragon.state,'current');eq(T.duplicateInstalls(dragon),false)
  eq(T.duplicateInstalls({...dragon,installs:dragon.installs.concat(dragon.installs[0])}),true)
  const os251=b.oas.find(p=>p.id==='utokusa/os-251')
  const fixed=T.resolve(os251)
  eq(T.hasFormat(fixed,'win','VST'),false)
  eq(T.hasFormat(fixed,'win','VST3'),true)
  const other=T.resolve({...os251,files:os251.files.map(f=>({...f,hash:'c'.repeat(64),formats:['VST']}))})
  eq(T.hasFormat(other,'win','VST'),true)
  eq(T.hasFormat(os251,'win','VST'),true)
}
const local=build([g,{...g,format:'VST3'},legacy,d,s],{grain:undefined})
const primary=get(local,T.ids.grain)
eq(primary.installs.length,2);eq(primary.pending,false);eq(primary.beta,true);eq(primary.state,'beta');eq(primary.rank,0)
eq(local.filter(p=>p.legacy).length,1)
eq(get(local,T.ids.dexed).state,T.cmp('1.0.1',b.dexed.version)<0?'update':'current')
eq(get(local,T.ids.surge).state,T.cmp('1.3.4',b.surge.version)<0?'update':'current')
const promoted=get(build([g,legacy],{grain:release},{[T.keyOf(legacy)]:T.ids.grain}),T.ids.grain)
eq(promoted.state,'update');eq(promoted.installs.length,1)
eq(T.compatible(promoted,mac,'VST3').length,1)
eq(T.compatible(promoted,win,'AU').length,0)
eq(T.compatible(promoted,win,'VST3').length,1)
eq(get(build([legacy],{grain:release}),T.ids.grain).state,'available')
for(const [versions,expected] of [[['0.8.1','0.9.1'],'update'],[['0.9.1'],'current'],[['0.8.1','0.9.2'],'mixed'],[['1.0.0'],'ahead'],[['n/a'],'unknown']])
  eq(T.state({...promoted,installs:versions.map(version=>({...g,version}))},mac),expected)
const official={version:'1.0.0',files:[{url:valid.url,size:valid.size,hash:'',os:'mac'}]}
const prior={version:'1.0.0',id:T.ids.surge,files:[valid]}
eq(T.resolve(prior,official).files[0].hash,digest)
eq(T.resolve({...prior,version:'0.1.0'},official).files[0].hash,'')
eq(T.resolve({...prior,files:[{...valid,size:123}]},official).files[0].hash,'')
eq(T.resolve(prior,{...official,files:[{...official.files[0],hash:'b'.repeat(64)}]}).files[0].conflict,true)
eq(T.registry instanceof Function,true)
for(const obj of [{},null,{version:'2.0',plugins:{}},{version:'1.0',plugins:{}}])rejects(()=>T.registry(obj))
eq(new Set(b.oas.map(p=>p.id)).size,b.oas.length)
eq(b.oas.every(p=>p.files.every(f=>f.os==='mac'||!f.formats.includes('AU'))),true)
eq(local.every(p=>p.local||p.files.every(f=>!T.downloadOK(f,'linux','x64'))),true)
for(const q of ['그레인','플리퍼 그레인','플리퍼그레인','오픈소스 샘플러','오픈 소스 샘플러','드럼머신','그레뉼러','flippergrain','granular sampler'])eq(T.searchWords(q).every(w=>primary.key.includes(w)),true)
const csv=T.csv([{local:true,name:' =HYPERLINK("hi")',author:'+bad',installs:[{...g,path:'/private/do-not-export'}]}])
eq(csv.includes('private'),false);eq(csv.includes("' =HYPERLINK"),true);eq(csv.includes("'+bad"),true);eq(csv.charCodeAt(0),0xfeff)
eq(T.csv([{name:'Fixture',installs:[{name:'@module',version:'=formula'}]}]).includes('"\'@module","\'=formula",""'),true)
const foreign={...d,name:'Another',bundle:'org.example.ordinary'}
eq(get(build([foreign],{},{[T.keyOf(foreign)]:T.ids.grain}),T.ids.grain).installs.length,0)
eq(get(build([foreign],{},{[T.keyOf(foreign)]:T.ids.dexed}),T.ids.dexed).installs.length,1)
eq(T.hasFormat(primary,'all','AU'),true)
eq(T.hasFormat(primary,'win','AU'),false)
eq(T.hasFormat(primary,'mac','VST3'),true)
eq(T.hasFormat(primary,'win','VST3'),true)
eq(T.hasFormat(primary,'linux','App'),false)
eq(T.packagesFor(primary,mac).length,1)
eq(T.packagesFor(promoted,mac).length,1)
eq(T.packagesFor(promoted,mac,'win','VST3').length,0)
eq(T.packagesFor(promoted,mac,'mac','CLAP').length,0)
eq(T.packagesFor({...promoted,state:'mixed'},mac).length,0)
eq(T.packagesFor({...promoted,state:'ahead'},mac).length,0)
eq(T.state({...promoted,installs:[g,{...g,version:'n/a'}]},mac),'mixed')
eq(T.state({...promoted,installs:[g,{...g,format:'VST',version:'0.9.2'}]},mac),'mixed')
const split={...promoted,files:[{...valid,formats:['VST3'],url:prefix+'VST3.zip'},valid,valid]}
eq(T.packagesFor(split,mac).map(f=>f.url),[valid.url])
eq(T.packagesFor({...split,state:'available',installs:[]},mac).length,2)
eq(T.packagesFor({...split,state:'available',installs:[]},mac,'mac','VST3').map(f=>f.url),[prefix+'VST3.zip'])
for(const key of ['name','digest','state','size','browser_download_url']){
  rejects(()=>T.release('grain',{...raw,assets:raw.assets.map(a=>a.name.endsWith('.json')?{...a,[key]:null}:a)}))
}
for(const bad of ['latest','snapshot','main','rolling','continuous','dev','beta-2','master'])eq(T.unstable({url:prefix.replace('1.2.3',bad)+'Plugin.zip'}),true)
for(const url of [prefix+'ZL-AVX2.zip',prefix+'%20file.zip',prefix+'plugin-AVX512.pkg'])
  eq(T.downloadOK({...valid,url},'mac','arm64'),false)
const example=T.catalogWithLocal([...b.oas.filter(p=>p.id!==T.ids.grain),{...primary,author:'someone',version:'99.1.1',
   files:[valid],name:'flipper'}],{...b,grain:release},[g],{},mac)
eq(example.filter(p=>p.id===T.ids.grain).length,1)
eq(get(example,T.ids.grain).version,'0.9.1')
eq(get(example,T.ids.grain).author,'tripper')
eq(!!get(example,T.ids.grain).registered,false)
const validListing={...primary,type:'sampler',name:'flipper',version:'0.9.1',files:release.files,verified:true,url:'https://github.com/'+T.repos.grain}
const joined=T.catalogWithLocal([validListing],{grain:release},[g],{},mac)
eq(joined.length,1)
eq(joined[0].registered,true)
eq(get(example,T.ids.grain).files.some(f=>f.url===valid.url),false)
const synthetic=(id,os)=>({version:'1.0.0',versions:{'1.0.0':{type:'instrument',name:id,verified:true,files:[{
 url:prefix+'plugin.zip',size:123,sha256:digest,architectures:['x64'],systems:[{type:os}],contains:['dll','so','app','exe','elf','auv2']}],
 image:T.oas+'plugins/other/repo/image.jpg',audio:T.oas+'plugins/'+id+'/audio.flac'}}})
const syntheticPlugins=Object.fromEntries(Array.from({length:350},(_,idx)=>{
 const id=idx===0?T.ids.surge:idx===1?T.ids.dexed:'example/fixture-'+idx
 return [id,synthetic(id,['mac','win','linux'][idx%3])]
}))
const sample=T.registry({version:'1.0.0',plugins:syntheticPlugins})
eq(sample[0].files[0].formats,['App','AU'])
eq(sample[1].files[0].formats,['VST','App'])
eq(sample[2].files[0].formats,['VST','App'])
eq(sample[0].image,'')
eq(sample[0].audio,T.oas+'plugins/'+T.ids.surge+'/audio.flac')
eq(T.searchWords('컴프레서 리버브 신디사이저'),['compressor','reverb','synth'])
eq(T.searchWords('필터 이펙트 가상 악기'),['filter','effect','instrument'])
eq(T.searchWords('오픈 소스 기타 베이스'),['open','source','guitar','bass'])
eq(b.oas.filter(p=>!T.summary(p)).map(p=>p.id),[])
eq(b.oas.every(p=>/[가-힣]/.test(T.summary(p))&&T.summary(p).length<300),true)
const sourceItem=b.oas.find(p=>p.id===T.ids.dexed)
eq(T.summary(sourceItem).includes('DX7'),true)
for(const change of [{name:'Different'},{author:'Other'},{description:'new description'},{tags:['unrelated']},{id:'other/dexed'},{type:'tool'}]){
  eq(T.summary({...sourceItem,...change}),'')
}
eq(T.summary({...sourceItem,version:'9.3.6'}),T.summary(sourceItem))
eq(get(local,T.ids.surge).key.includes('미세 조율'),true)
eq(get(local,T.ids.grain).descriptionKo.includes('다섯 가지'),true)
eq(T.grainListing([validListing]).id,T.ids.grain)
for(const diff of [{author:'other'},{version:'0.9.2'},{type:'effect'},{name:'flipper grain'},{verified:false},{url:'https://github.com/other/flipper'},{files:[{url:'https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.9.1/flipper-wrong.zip'}]}]){
  eq(T.grainListing([{...validListing,...diff}]),undefined)
}
eq(primary.version,'0.9.0')
eq(primary.name,'flipper')
eq(T.packagesFor(primary,mac).length,1)
eq(T.packagesFor(primary,win).length,1)
eq(T.packagesFor(primary,win,'win','AU').length,0)
eq(T.packagesFor(primary,{...mac,arch:'x64'}).length,1)
eq(T.packagesFor(primary,{...mac,system:'10.15'}).length,0)
eq(T.packagesFor(primary,{...win,arch:'arm64'}).length,0)
eq(T.resolve(primary,{...release,version:'0.8.2'}).beta,true)
eq(T.resolve(primary,release).beta,false)
for(const f of primary.files){
  eq(T.unstable(f),true)
  eq(T.downloadOK(f,f.os,f.cpu[0]),true)
  eq(T.downloadOK({...f},f.os,f.cpu[0]),false)
  eq(T.downloadOK({...f,hash:'a'.repeat(64)},f.os,f.cpu[0]),false)
}
for(const [version,state] of [['0.8.1','beta'],['0.9.0','current'],['1.0.0','ahead']]){
  const p=get(build([{...g,version}],{grain:undefined}),T.ids.grain)
  eq(p.state,state)
  eq(T.packagesFor(p,mac).length,state==='ahead'?0:1)
}
console.log('PASS',n,'core checks ·',b.oas.length,'records · primary',T.ids.grain)
