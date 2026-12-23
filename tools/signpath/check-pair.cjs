'use strict'
// Cross-check freshly verified records with the two staged files. This read-only
// comparison cannot authenticate JSON. First run verify-origin and verify-windows.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {payload,archives} = require('../announce-update.cjs')
const [mode,dir,originFile,reviewFile,approvedMac] = process.argv.slice(2)
const trial = mode === '--unsigned-rehearsal'
assert(process.argv.length===7 && (trial || mode==='--signed'),
  'Usage: node tools/signpath/check-pair.cjs --signed|--unsigned-rehearsal PAIR ORIGIN_JSON REVIEW_JSON APPROVED_MAC_SHA256')
const read = file=>JSON.parse(fs.readFileSync(file,'utf8'))
const origin=read(originFile), review=read(reviewFile), image=review.image
assert.equal(origin.repository,'arcadiatripper/tripper-plugin-manager')
assert.equal(origin.workflow,'.github/workflows/windows.yml')
assert.equal(origin.conclusion,'success')
assert.equal(origin.runner_group,'GitHub Actions')
assert.equal(origin.artifact_name,'manager-windows')
assert.match(origin.source_commit,/^[a-f0-9]{40}$/)
assert.equal(review.format,'tripper-windows-review-v1')
assert.equal(review.source_commit,origin.source_commit)
assert.equal(origin.exe_name,archives[1])
assert.equal(image.name,archives[1])
assert.match(image.unsigned_sha256,/^[a-f0-9]{64}$/)
assert.equal(image.unsigned_sha256,origin.exe_sha256)
assert.match(approvedMac,/^[a-f0-9]{64}$/)
if(trial){
  assert.equal(review.manager_signature,null)
  assert.equal(image.sha256,origin.exe_sha256)
  assert.equal(image.bytes,origin.exe_bytes)
}else{
  const sig=review.manager_signature
  assert(sig && sig.status==='Valid' && sig.timestamp_authority,'A fresh signed review with a timestamp is required')
  assert.match(sig.certificate_sha256,/^[a-f0-9]{64}$/)
  assert.notEqual(image.sha256,origin.exe_sha256,'Refusing the unsigned digest')
}
assert.deepEqual(fs.readdirSync(dir).sort(),[...archives,'SHA256SUMS.txt'].sort(),'Expected only the final three files')
const expected=[approvedMac+'  '+archives[0],image.sha256+'  '+archives[1]].join('\n')
const [,version,build,macBytes,macHash,winBytes,winHash]=payload(path.resolve(dir),expected).split('|')
assert.equal(image.ProductVersion,version+'.'+build)
assert.equal(image.FileVersion,image.ProductVersion)
assert.equal(Number(winBytes),image.bytes)
assert.equal(winHash,image.sha256)
assert.equal(macHash,approvedMac)
console.log(trial?'PASS unsigned rehearsal only':'PASS signed review and staged pair match')
console.log('macOS ZIP',macBytes,macHash)
console.log('Windows EXE',winBytes,winHash)
console.log('No signing, publishing or release approval performed.')
