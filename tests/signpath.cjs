'use strict'
// Validate either the frozen review packet or the unsigned review in this checkout.
// Historical GitHub metadata is a snapshot. Only verify-origin.ps1 re-reads GitHub.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {execFileSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const path = require('node:path')
process.chdir(path.resolve(__dirname,'..'))
const hash = data => createHash('sha256').update(data).digest('hex')
const load = file => JSON.parse(fs.readFileSync(file,'utf8'))
const git = (...args) => execFileSync('git',args,{maxBuffer:16*1024*1024})
const evidence = name => load('docs/signpath/evidence/'+name+'.json')
const review = process.argv[2] ? load(process.argv[2]) : evidence('windows-0.2.1-26')
const {image,source_commit,source_tree,review_tools,upstream_signatures,github_actions} = review
const sha = /^[a-f0-9]{64}$/
assert.equal(review.format,'tripper-windows-review-v1')
assert.equal(review.manager_signature,null)
assert.match(source_commit,/^[a-f0-9]{40}$/)
assert.equal(git('rev-parse',source_commit+'^{tree}').toString().trim(),source_tree)
const input = file => git('show',source_commit+':'+file)
const update = input('native/windows/ManagerUpdate.cs').toString()
const version = update.match(/CurrentVersion = "([\d.]+)";/)[1]
const build = update.match(/CurrentBuild = (\d+);/)[1]
assert.equal(image.name,'tripper-plugin-manager-'+version+'-Windows-x64.exe')
assert.equal(image.ProductName,'tripper plugin manager')
assert.equal(image.ProductVersion,version+'.'+build)
assert.equal(image.FileVersion,image.ProductVersion)
assert.equal(image.architecture,'x64')
assert.equal(image.sha256,image.unsigned_sha256)
assert.match(image.sha256,sha)
assert.equal(image.icon_sha256,hash(input('native/windows/Tripper.ico')))
assert.equal(image.manifest_sha256,hash(input('native/windows/app.manifest')))
assert.equal(image.packages.length,2)
const compiler = input('tools/build-windows.ps1').toString()
for(const pkg of image.packages){
  assert.match(pkg.sha256,sha)
  assert(compiler.includes(pkg.sha256))
}
assert.equal(image.build_only_references.length,12)
for(const ref of image.build_only_references)assert.match(ref.sha256,sha)
assert.equal(image.resources.length,22)
assert.equal(new Set(image.resources.map(r=>r.id)).size,22)
const counts = {}
for(const r of image.resources){
  assert.match(r.sha256,sha)
  counts[r.scope]=(counts[r.scope]||0)+1
  if(r.scope==='WebView2-SDK')assert(r.source.startsWith(image.packages[0].name+'!/'))
  else{
    const source=input(r.source)
    assert.equal(source.length,r.bytes,r.id)
    assert.equal(hash(source),r.sha256,r.id)
  }
}
assert.deepEqual(counts,{'WebView2-SDK':5,manager:9,'manager-notices':1,brand:2,
  'font-OFL-1.1':3,'registry-and-release-data':1,'localized-summaries':1})
assert.equal(upstream_signatures.length,3)
for(const sig of upstream_signatures){
  assert.equal(sig.status,'Valid')
  assert.match(sig.publisher,/^CN=Microsoft Corporation,/)
}
assert.deepEqual(upstream_signatures.map(s=>s.id).sort(),image.resources.filter(r=>r.id.endsWith('.dll')).map(r=>r.id).sort())
assert.deepEqual(Object.keys(review_tools).sort(),['Review.cs','Review.csproj','verify-windows.ps1'])
for(const [file,digest] of Object.entries(review_tools)){
  assert.match(digest,sha)
  if(process.argv[2])assert.equal(hash(fs.readFileSync('tools/signpath/'+file)),digest)
}
if(process.argv[2]){
  if(process.env.GITHUB_ACTIONS==='true'){
    assert.equal(github_actions.runner,'github-hosted')
    assert.equal(github_actions.workflow_sha,source_commit)
    assert.equal(github_actions.run_id,process.env.GITHUB_RUN_ID)
    assert.equal(github_actions.attempt,process.env.GITHUB_RUN_ATTEMPT)
    assert.equal(github_actions.repository,'arcadiatripper/tripper-plugin-manager')
    assert.equal(github_actions.event,'workflow_dispatch')
    assert.equal(github_actions.job,'windows')
    assert.equal(hash(fs.readFileSync('release/'+image.name)),image.sha256)
  }
}else{
  const origin=evidence('github-run-51244503709')
  const demand=evidence('demand-2026-12-23')
  assert.equal(origin.source_commit,source_commit)
  assert.equal(origin.conclusion,'success')
  assert.equal(origin.artifact_name,'manager-windows')
  assert.equal(origin.runner_group,'GitHub Actions')
  assert.match(origin.archive_digest,/^sha256:[a-f0-9]{64}$/)
  assert.equal(origin.exe_bytes,image.bytes)
  assert.equal(origin.exe_name,image.name)
  assert.equal(origin.exe_sha256,image.sha256)
  assert.equal(demand.repository,origin.repository)
  assert.equal(demand.visibility,'public')
  const ids=new Set()
  for(const release of demand.releases){
    for(const a of release.assets){
      assert(!ids.has(a.asset_id))
      ids.add(a.asset_id)
      assert(Number.isSafeInteger(a.downloads)&&a.downloads>=0)
      assert(Date.parse(a.created_at)<=Date.parse(demand.observed_utc))
    }
  }
  assert.equal(ids.size,6)
}
console.log('PASS source tree, product, SDK inputs, 12 compile-time references and 22 resources · '+image.sha256)
