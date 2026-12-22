'use strict'
// Use only pinned packages selected by the shipping Windows catalog logic.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const app=require('../../core.js'),pins=require('./pins.json')
const env={os:'win',arch:'x64',system:'10.0.20348'}
const snapshot=fs.readFileSync(path.join(__dirname,'../../assets/catalog.js'),'utf8')
const b=JSON.parse(snapshot.trim().replace(/^const bundled=/,'').replace(/;$/,''))
const catalog=app.catalogWithLocal(b.oas,b,[],{},env)
const entries=pins.map(([key,id,name,hash])=>{
  assert(/^[a-z0-9-]+$/.test(key))
  const p=catalog.find(x=>x.id===id)
  assert(p,'Missing product '+id)
  const file=app.packagesFor(p,env).find(f=>app.githubFile(f.url)===name)
  assert(file&&file.hash===hash&&file.size>0&&file.size<200000000,'Review package change for '+id)
  return {key,id,name,product:p.name,version:p.version,url:file.url,hash,size:file.size,formats:file.formats}
})
assert.equal(new Set(entries.map(x=>x.key)).size,entries.length)
const dir='build/audio'
fs.mkdirSync(dir,{recursive:true})
fs.writeFileSync(path.join(dir,'packages.json'),JSON.stringify(entries,null,2))
const offered=catalog.flatMap(p=>app.packagesFor(p,env).map(f=>[f.url,app.githubFile(f.url)]))
fs.writeFileSync(path.join(dir,'names.json'),JSON.stringify(offered))
console.log('PASS selected',entries.length,'Windows packages,',entries.reduce((n,f)=>n+f.size,0),'bytes')
