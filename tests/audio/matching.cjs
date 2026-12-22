'use strict'
// Compare the real inventory emitted by the Windows desktop scanner with the bundled product list.
const fs=require('node:fs'),T=require('../../core.js'),assert=require('node:assert/strict')
const b=JSON.parse(fs.readFileSync('assets/catalog.js','utf8').trim().replace(/^const bundled=/,'').replace(/;$/,''))
const rows=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
const env={os:'win',arch:'x64',system:'10.0.20348'}
const inventory=rows.flatMap(row=>row.modules.map(m=>{
  assert.equal(m.packageId,row.id,m.name+' '+m.format+' identity')
  assert.equal(m.packageVersion,row.version,m.name+' '+m.format+' version')
  const {name,format,author,version,packageId,packageVersion}=m
  return {name,format,author,version,packageId,packageVersion,bundle:''}
}))
const all=T.catalogWithLocal(b.oas,b,inventory,{},env)
const mine=all.filter(p=>p.installs.length)
assert.equal(mine.length,rows.length)
for(const p of mine){
  const row=rows.find(r=>r.id===p.id)
  assert(row && !p.local && p.installs.length===row.modules.length,p.id)
  assert.equal(p.state,'current',p.id)
  assert.equal(T.duplicateInstalls(p),false,'false duplicate in '+p.id)
  for(const item of p.installs){
    assert(item.matchedPackage)
    assert.equal(T.compareInstallation(item,p,env),0)
  }
}
assert(inventory.some(m=>!m.version),'include missing file versions')
assert(inventory.some(m=>m.format==='VST'&&!m.version),'include VST2 without file versions')
assert(inventory.filter(m=>m.packageId==='michaelwillis/dragonfly-reverb').length===12,'four effects, three formats')
assert(inventory.some(m=>T.cmp(m.version,m.packageVersion)===-1),'include stale metadata')
console.log('PASS',inventory.length,'modules in',mine.length,'releases without spurious updates or duplicates')
