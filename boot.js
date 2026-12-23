'use strict'
const feedIDs=Object.keys(feedNames)
const cacheKey=id=>(env.test?'tpm-qa-source-':'tpm-source-v2-')+id
const CACHE_FLOOR=Date.parse(bundled.date+'T00:00:00+09:00')
let awaitingNotice=null,newGrain=false
// Only the GitHub releases API shares this quota. The index, manager announcement,
// release assets and file downloads use separate endpoints.
let githubRetryAt=0
const githubFeed=id=>['dexed','surge','grain'].includes(id)
function activeLimit(ms){
  const now=Date.now()
  return Number.isSafeInteger(ms)&&ms>now&&ms<=now+86400000
}
function requestable(id){
  if(!githubFeed(id)||!activeLimit(githubRetryAt))return true
  checks[id]={at:checks[id]?.at||0,error:'rate',retryAt:githubRetryAt}
  return false
}
function sourceError(c){
  if(c?.error!=='rate'||!activeLimit(c.retryAt))return errorMessage(c.error)
  const when=new Date(c.retryAt).toLocaleString(t('ko-KR','en-GB'),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
  return t('GitHub 요청 한도에 도달했습니다. '+when+' 이후 다시 확인해 주세요.','GitHub rate limit reached. Check again after '+when+'.')
}
const grainListed=()=>!!TPM.grainListing(feeds.oas)
function syncGrainSource(){
  const on=!!(feeds.grain||prefs.watchGrain||grainListed())
  const index=feedIDs.indexOf('grain')
  if(on&&index<0){
    feedIDs.push('grain');feedNames.grain='flipper'
  }else if(!on&&index>=0&&!checks.grain?.busy){
    feedIDs.splice(index,1);delete feedNames.grain;delete checks.grain
  }
  lastCheck=Math.min(...feedIDs.map(k=>checks[k]?.at||0))
  return on&&index<0
}
function watchGrain(enabled){
  if(!host||checking||feeds.grain||grainListed())return
  prefs.watchGrain=enabled;save();syncGrainSource()
  if(!enabled){
    try{localStorage.removeItem(cacheKey('grain'))}catch{}
  }
  if(activePanel==='settings')settings('updates',true)
  else if(activePanel==='detail')detail(TPM.ids.grain,true)
  if(enabled)checkNow(false,'grain')
  else render()
}
function readSource(id,raw){
  if(id==='oas'){
    const candidate=TPM.registry(raw)
    if(candidate.length<feeds.oas.length*.85)throw Error('incomplete')
    return candidate
  }
  const candidate=id==='grain'?TPM.checkedGrain(raw.release,raw.notice):TPM.release(id,raw)
  if(id==='grain'&&TPM.cmp(candidate.version,'0.9.0')===-1)throw Error('rollback')
  if(!feeds[id])return candidate
  const compared=TPM.cmp(candidate.version,feeds[id].version)
  if(compared===-1)throw Error('rollback')
  if(compared===0&&feeds[id].noticeHash&&candidate.noticeHash!==feeds[id].noticeHash)throw Error('schema')
  if(compared===0&&feeds[id].files.some(prior=>{
    const current=candidate.files.find(f=>f.url===prior.url)
    return !current||prior.size!==current.size||prior.hash&&prior.hash!==current.hash
  }))throw Error('schema')
  return candidate
}
function readCache(){
  const savedLimit=Number(stored(cacheKey('github-retry')))
  githubRetryAt=activeLimit(savedLimit)?savedLimit:0
  // Re-open a verified public feed even if this binary predates its first release.
  for(const id of ['oas','dexed','surge','grain']){
    const cached=parse(stored(cacheKey(id)))
    if(!Number.isFinite(cached.at)||cached.at<CACHE_FLOOR||cached.at>Date.now()+60000||!cached.raw)continue
    try{
      if(id==='grain'&&cached.raw.waiting===true&&!feeds.grain&&prefs.watchGrain&&!grainListed()){
        checks.grain={at:cached.at,waiting:true}
      }else{
        feeds[id]=readSource(id,cached.raw)
        checks[id]={at:cached.at}
      }
    }catch{/* retain the built-in snapshot for this source */}
  }
  syncGrainSource()
}
// No file URLs or verification material are accepted from the UI. Authorization lives in the native host.
const managerTime=()=>cacheKey('manager-'+(env.managerVersion||TPM.version)+'-'+(env.managerBuild||0))
function refreshManager(){
  managerNotice()
  sidebar()
  if(activePanel==='detail'&&$('installSection')&&!pluginJob?.busy)detail(detailID,true)
  if(activePanel==='settings'&&panelPage==='updates'&&$('managerSection')){
    const focus=document.activeElement.id
    managerControls($('managerSection'))
    if(focus&&focus.startsWith('manager'))$(focus)?.focus({preventScroll:true})
  }
}
function checkManager(){
  if(!host||manager.busy||manager.applying)return
  manager={busy:true,available:false,applying:false}
  refreshManager()
  send('checkManager')
}
function onManager(data){
  if(!manager.busy)return
  const valid=typeof data.available==='boolean'&&typeof data.version==='string'&&/^\d+\.\d+\.\d+$/.test(data.version)&&Number.isSafeInteger(data.size)&&data.size>0
  const checkError=data.error||(!valid?'signature':'')
  manager={busy:false,applying:false,checkError,available:!checkError&&data.available,version:data.version,build:data.build,size:data.size,older:data.older===true}
  if(!env.test)store(managerTime(),String(checkError||manager.available?0:Date.now()))
  refreshManager()
}
function applyManager(){
  if(!host||manager.busy||manager.applying||!manager.available||hasPending())return
  Object.assign(manager,{applying:true,bytes:0,error:'',installing:false,cancelling:false})
  refreshManager()
  send('applyManager')
}
function onManagerProgress({installing,bytes}){
  if(!manager.applying||manager.installing)return
  if(installing){manager.installing=true;refreshManager();return}
  if(!Number.isSafeInteger(bytes)||bytes<manager.bytes||bytes>manager.size)return
  manager.bytes=bytes
  const bar=$('managerProgress')
  if(bar){bar.value=bytes;$('managerBytes').textContent=byteText(bytes)+' / '+byteText(manager.size)}
}
function onManagerDone({error}){
  if(!manager.applying)return
  Object.assign(manager,{applying:false,installing:false,cancelling:false,error:error==='cancelled'?'':error})
  refreshManager()
  if(manager.error&&!(activePanel==='settings'&&panelPage==='updates'))notify(errorMessage(error))
}
function checkNow(rescan=true,target=''){
  if(!host||checking||target&&!feedIDs.includes(target))return
  const requests=(target?[target]:[...feedIDs]).filter(requestable)
  if(!target)checkManager()
  if(rescan&&!scanning)send('scan')
  checking=requests.length>0
  for(const id of requests)checks[id]={at:checks[id]?.at||0,busy:true}
  render()
  if(activePanel==='settings'&&panelPage==='updates')settings('updates',true)
  if(activePanel==='detail'&&detailID===TPM.ids.grain)detail(TPM.ids.grain,true)
  if(!checking&&target)notify(sourceError(checks[target]))
  for(const id of requests)send('feed',{id})
}
function onFeed({id,text,error,retryAt}){
  if(!feedIDs.includes(id)||!checks[id]?.busy||id==='grain'&&awaitingNotice)return
  if(error==='rate'&&githubFeed(id)&&activeLimit(retryAt)){
    githubRetryAt=Math.max(activeLimit(githubRetryAt)?githubRetryAt:0,retryAt)
    store(cacheKey('github-retry'),String(githubRetryAt))
    checks[id].retryAt=githubRetryAt
  }
  if(id==='grain'&&error==='http404'&&!feeds.grain&&prefs.watchGrain&&!grainListed()){
    finishSource(id,null,null,true)
    return
  }
  if(error){finishSource(id,null,error);return}
  let raw
  try{
    raw=JSON.parse(text)
    if(id==='grain'){
      const candidate=TPM.release('grain',raw)
      if(feeds.grain&&TPM.cmp(candidate.version,feeds.grain.version)===-1)throw Error('rollback')
      awaitingNotice=raw
      send('notice',{id,version:candidate.version})
      return
    }
  }catch(e){
    if(id==='grain')awaitingNotice=null
    finishSource(id,null,e.message==='rollback'?'rollback':'schema')
    return
  }
  finishSource(id,raw)
}
function onNotice({id,text,bytes,hash,error}){
  if(id!=='grain'||!checks.grain?.busy||!awaitingNotice)return
  const release=awaitingNotice
  awaitingNotice=null
  finishSource(id,{release,notice:{text,bytes,hash}},error)
}
function finishSource(id,raw,error,waiting=false){
  const c=checks[id];c.busy=false
  if(error)c.error=error
  else{
    try{
      if(waiting)c.waiting=true
      else{
        const next=readSource(id,raw)
        if(id==='grain'&&!feeds.grain&&prefs.watchGrain)newGrain=true
        feeds[id]=next
      }
      c.at=Date.now()
      const compact=waiting?{waiting:true}:id==='oas'?{version:raw.version,plugins:raw.plugins}:raw
      if(!store(cacheKey(id),JSON.stringify({at:c.at,raw:compact})))c.error='cache'
    }catch(e){c.error=e.message==='rollback'?'rollback':e.message==='notice-hash'?'noticeHash':'schema'}
  }
  if(id==='oas'&&syncGrainSource()&&requestable('grain')){
    checks.grain={at:0,busy:true}
    send('feed',{id:'grain'})
  }
  if(feedIDs.some(k=>checks[k]?.busy))return
  checking=false
  syncGrainSource()
  rebuild();render()
  if(activePanel==='settings'&&panelPage==='updates')settings('updates',true)
  if(activePanel==='detail')detail(detailID,true)
  const errors=feedIDs.filter(k=>checks[k]?.error).length
  if(newGrain){
    newGrain=false
    notify(t('flipper 첫 정식판이 공개됐습니다. ','The first stable flipper release is available. ')+versionText(feeds.grain.version))
  }
  else if(errors&&feedIDs.every(k=>!checks[k]?.error||checks[k].error==='rate'))
    notify(t('요청 한도로 일부 확인을 보류했습니다. 저장된 목록은 사용할 수 있습니다.','Some checks are rate limited. You can still use the saved catalog.'))
  else if(errors)notify(t('일부 배포 정보를 확인하지 못했습니다. 설정에서 다시 확인해 주세요.','Some sources failed. See Settings for details.'))
  else if(id==='grain'&&waiting)notify(t('아직 공개된 정식판이 없습니다.','No stable release yet.'))
  else if(!activePanel||activePanel==='settings')notify(t('배포 정보를 확인했습니다.','Release information checked.'))
}
function refreshPathPanel(){
  if(activePanel==='settings'&&panelPage==='paths')settings('paths',true)
  if(activePanel==='activity')activity(true)
}
function initialize(data){
  env={...env,...data};delete env.prefs
  prefs=readPrefs(data.prefs)
  platform=prefs.platform;format=prefs.format
  if(!env.test)readCache()
  else syncGrainSource()
  rebuild();render()
  if(env.os==='win'&&env.restartCheck)send('managerReady')
  if(!env.test){
    const daily=prefs.frequency==='daily'
    const previous=Number(stored(managerTime()))
    if(prefs.frequency==='startup'||daily&&Date.now()-lastCheck>=86400000)checkNow(false)
    else if(daily&&(!previous||previous>Date.now()||Date.now()-previous>=86400000))checkManager()
  }
}
function receive(type,data){
  switch(type){
    case 'ready':initialize(data);break
    case 'active':rescanIfNeeded();break
    case 'paths':Object.assign(env,data);refreshDownloadActions();refreshPathPanel();break
    case 'scanning':
      revealTime=0;scanning=true;render();refreshPathPanel();break
    case 'scanFailed':
      scanning=false;scanError=true;scanTargets=null
      render();refreshPathPanel()
      if(activePanel==='detail')detail(detailID,true)
      notify(installed?t('스캔을 마치지 못해 이전 결과를 표시합니다. 다시 스캔해 주세요.','Scan failed. Showing previous results. Please rescan.'):
        t('스캔을 마치지 못했습니다. 검색 폴더를 확인해 주세요.','Scan failed. Check your scan folders.'))
      break
    case 'inventory':
      scanning=false;scanError=false;installed=data.items;warnings=data.warnings||[];scanned=Date.now()
      env.installer=data.installer||null
      rebuild();finishInstallationCheck();render();refreshPathPanel()
      if(activePanel==='detail')detail(detailID,true)
      if(warnings.length&&!activePanel)notify(t('일부 폴더를 확인하지 못했습니다. 설정에서 확인해 주세요.','Some folders could not be scanned. See Settings.'))
      break
    case 'feed':onFeed(data);break
    case 'manager':onManager(data);break
    case 'managerProgress':onManagerProgress(data);break
    case 'managerDone':onManagerDone(data);break
    case 'pluginProgress':onPluginProgress(data);break
    case 'pluginDone':onPluginDone(data);break
    case 'notice':onNotice(data);break
    case 'progress':onProgress(data);break
    case 'download':onDownload(data);break
    case 'packageOpened':onPackageOpened(data);break
    case 'report':reportResult(data);break
    case 'error':notify(errorMessage(data.error));break
    case 'exported':notify(t('설치 목록을 저장했습니다.','Inventory saved.'));break
    case 'settings':settings();break
    case 'search':focusSearch();break
    case 'check':checkNow();break
  }
}
window.receive=receive
if(window.chrome?.webview)window.chrome.webview.addEventListener('message',e=>receive(e.data.type,e.data.data))
function focusSearch(){closePanel();menu(false);$('q').focus();$('q').select()}
$('menu').onclick=()=>menu(!document.body.classList.contains('show-menu'))
$('shade').onclick=()=>menu(false)
$('wordmark').onclick=()=>go('all')
$('q').oninput=()=>reset()
$('q').onkeydown=e=>{
  if(e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='Enter'&&currentResults.length===1){e.preventDefault();detail(currentResults[0].id)}
  if(e.key==='ArrowDown'){
    const target=$('rows').querySelector('.open-row,.empty button')
    if(target){e.preventDefault();target.focus()}
  }
}
$('os').onchange=e=>{
  platform=e.target.value
  if(scope==='downloadable'&&platform!=='all'&&platform!==env.os){scope='all';reset(true)}
  else reset()
}
$('format').onchange=e=>{format=e.target.value;reset()}
$('sort').onclick=toggleSort
$('gear').onclick=()=>settings()
$('about').onclick=()=>settings('about')
$('report').onclick=()=>openReport(false)
$('activity').onclick=()=>activity()
$('lang').onclick=()=>{prefs.language=t('en','ko');save();render()}
$('scan').onclick=()=>{if(tab==='updates')checkNow();else send('scan')}
$('close').onclick=closePanel
$('back').onclick=()=>backTo?.()
$('modal').addEventListener('cancel',e=>{e.preventDefault();closePanel()})
$('modal').addEventListener('click',e=>{
  if(e.target!==$('modal'))return
  const r=$('modal').getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel()
})
for(const key of ['prev','next'])$(key).onclick=()=>{
  page+=key==='prev'?-1:1;renderRows()
  $('main').scrollTop=0
  $('rows').querySelector('.open-row')?.focus({preventScroll:true})
}
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||e.keyCode===229)return
  const cmd=e.ctrlKey||e.metaKey
  if(cmd&&(e.key==='f'||e.key===',')){e.preventDefault();if(e.key==='f')focusSearch();else settings();return}
  if(activePanel){
    if(e.altKey&&e.key==='ArrowLeft'&&backTo){e.preventDefault();backTo()}
    return
  }
  if(!cmd&&!e.altKey&&!e.shiftKey&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
    const focus=document.activeElement
    const group=focus.closest('#sortList')?'.menu-item':focus.matches('.open-row')?'.open-row':focus.matches('.row .star')?'.row .star':''
    if(group){
      const items=Array.from(document.querySelectorAll(group)),index=items.indexOf(focus)
      const next=e.key==='Home'?0:e.key==='End'?items.length-1:index+(e.key==='ArrowUp'?-1:1)
      e.preventDefault()
      if(next<0&&group==='.open-row')$('q').focus()
      else if(items[next]){
        items[next].focus({preventScroll:true})
        items[next].scrollIntoView({block:'nearest'})
      }
    }
  }
  if(e.key==='Escape'){
    if(!$('sortList').hidden){hideSort();$('sort').focus()}
    if(document.body.classList.contains('show-menu')){menu(false);$('menu').focus()}
  }
  if(e.key==='/'&&!cmd&&document.activeElement?.tagName!=='INPUT'){e.preventDefault();focusSearch()}
})
document.addEventListener('click',e=>{
  if(!e.target.closest('#sort,#sortList'))hideSort()
  if(!e.target.closest('#menu,#side'))menu(false)
})
document.addEventListener('focusin',e=>{
  if(!e.target.closest('#sort,#sortList'))hideSort()
  if(document.body.classList.contains('show-menu')&&!e.target.closest('#menu,#side'))menu(false)
})
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyPrefs)
matchMedia('(max-width: 800px)').addEventListener('change',()=>menu(false))
if(host)send('init')
else{rebuild();render()}
