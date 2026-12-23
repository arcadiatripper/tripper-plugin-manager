'use strict'
// Public GitHub GETs only. Never reads credentials, writes to GitHub, or
// downloads a release file. Refuse partial or accidentally private snapshots.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const repo='arcadiatripper/tripper-plugin-manager'
const base='https://api.github.com/repos/'+repo
async function get(url){
  const r=await fetch(url,{headers:{'User-Agent':'tripper-release-evidence',Accept:'application/vnd.github+json'},
    redirect:'error',signal:AbortSignal.timeout(25000)})
  if(!r.ok)throw Error('GitHub returned '+r.status+' for '+url)
  return r.json()
}
async function pages(path){
  const items=[]
  for(let page=1;page<=100;page++){
    const list=await get(base+path+(path.includes('?')?'&':'?')+'per_page=100&page='+page)
    assert(Array.isArray(list))
    items.push(...list)
    if(list.length<100)return items
  }
  throw Error('Review pagination before counting')
}
async function main(){
  const info=await get(base)
  assert(info.full_name===repo&&info.private===false)
  const releases=await pages('/releases')
  const issues=await pages('/issues?state=all')
  const contributors=await pages('/contributors')
  const pulls=issues.filter(x=>x.pull_request)
  const publicReleases=[]
  for(const r of releases.filter(r=>!r.draft&&r.published_at)){
    const files=await pages('/releases/'+r.id+'/assets')
    publicReleases.push({tag:r.tag_name,release_id:r.id,prerelease:r.prerelease,published_at:r.published_at,url:r.html_url,
      assets:files.map(a=>{
        assert(a.state==='uploaded'&&Number.isSafeInteger(a.download_count)&&a.download_count>=0)
        return {name:a.name,asset_id:a.id,bytes:a.size,created_at:a.created_at,downloads:a.download_count}
      })})
  }
  const result={observed_utc:new Date().toISOString(),repository:repo,
    source:base,visibility:info.visibility,default_branch:info.default_branch,detected_license:info.license?.spdx_id??null,
    stars:info.stargazers_count,forks:info.forks_count,
    issues_total:issues.length-pulls.length,pull_requests_total:pulls.length,
    contributor_accounts:contributors.filter(x=>x.type==='User').length,
    bot_accounts:contributors.filter(x=>x.type==='Bot').length,
    notes:'Public API snapshot. Asset downloads may include repeat transfers, automation and QA. Counts are not users, installs, independent contributions or reviews.',
    releases:publicReleases}
  const data=JSON.stringify(result,null,2)+'\n'
  if(process.argv[2])fs.writeFileSync(process.argv[2],data,{flag:'wx'})
  else process.stdout.write(data)
}
main().catch(err=>{console.error(err.message);process.exitCode=1})
