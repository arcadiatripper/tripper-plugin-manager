'use strict'
// Completed downloads never change an installation. Only a new inventory scan can do that.
let queue=[],nextSerial=1,activeJob=null,revealTime=0
let packageRequest=null,unseenDownload=false
const packageResults=new WeakMap()
const checkedDownloads=new WeakSet()
let scanTargets=null
const blockedResult=item=>['fileChanged','missingMark','gone'].includes(packageResults.get(item)?.error)
function canScanDownload(item){
  if(!Array.isArray(item.formats)||!item.formats.length)return true
  return item.formats.some(f=>['VST3','VST','CLAP'].includes(f)||env.os==='mac'&&f==='AU')
}
function manualFormatGuide(item){
  if(item.formats.some(f=>f==='SFZ'||f==='SF2'))
    return t('압축을 푼 음원을 지원하는 샘플러에서 여세요. 음원은 스캔 목록에 표시되지 않습니다.','Load the extracted sounds in a compatible sampler. Sound libraries do not appear in scans.')
  if(item.formats.length===1&&item.formats[0]==='App')
    return t('단독 앱은 직접 실행하세요. 매니저의 플러그인 목록에는 표시되지 않습니다.','Open the standalone app directly. It will not appear in the plug-in scan.')
  return t('이 형식은 매니저가 스캔하지 않습니다. 제작자의 안내에 따라 확인하세요.','This format is outside the manager’s scan. Follow the publisher’s instructions.')
}
// History can outlive a catalog refresh. Compare against the saved installer,
// including other formats it could replace, before offering to run it again.
function versionHold(item){
  const plugin=groupsByID.get(item.product)
  if(!plugin?.installs?.length)return ''
  const versions=plugin.installs.map(i=>TPM.cmp(i.version,item.version))
  if(versions.includes(-1)&&(versions.includes(1)||versions.includes(null)))return 'mixed'
  return versions.includes(1)?'newer':''
}
function needsInstallScan(item){
  return canScanDownload(item)&&sameDownloadFolder(item)&&!blockedResult(item)&&!versionHold(item)&&!detectedModules(item).length
}
function checkInstallation(item){
  if(scanning||scanTargets||pluginJob?.busy||!host)return
  scanTargets=item?[item]:prefs.history.filter(needsInstallScan)
  send('scan')
}
function finishInstallationCheck(){
  if(!scanTargets)return
  for(const item of scanTargets)checkedDownloads.add(item)
  scanTargets=null
}
function unresolvedDownload(item){
  if(!checkedDownloads.has(item)||!canScanDownload(item)||blockedResult(item)||!sameDownloadFolder(item))return null
  const installs=matchingInstalls(item)
  const older=installs.filter(i=>TPM.cmp(i.version,item.version)===-1)
  if(older.length){
    const old=TPM.unique(older.map(i=>i.format+' '+versionText(i.version))).join(' · ')
    return {message:t('이전 버전이 감지됐습니다. 설치할 때 해당 형식도 선택했는지 확인하세요.','An older version was found. Check that you selected this format during setup.')+'  '+old}
  }
  if(installs.some(i=>[0,1].includes(TPM.cmp(i.version,item.version))))return null
  const candidate=groups.mine.find(p=>p.candidate===item.product&&!p.legacy&&p.candidate!==TPM.ids.grain)
  if(candidate)return {candidate,message:t('같은 이름의 설치본이 있습니다. 제작자를 확인한 뒤 연결하세요.','Found an installation with the same name. Check the publisher before matching it.')}
  if(installs.length)
    return {message:t('설치 파일을 찾았지만 버전을 확인할 수 없습니다.','An installation was found, but its version is unknown.')}
  return {message:warnings.length?
    t('일부 폴더를 읽지 못했습니다. 검색 폴더와 스캔 경고를 확인하세요.','Some folders could not be read. Check the scan folders and warnings.'):
    t('해당 버전을 찾지 못했습니다. 다른 위치에 설치했다면 검색 폴더를 추가하세요.','No matching version found. If you installed elsewhere, add that folder to the scan.')}
}
function checkHelp(result){
  return result.candidate?button(t('연결 후보 확인','Review match'),()=>detail(result.candidate.id),'link scan-help'):
    button(t('검색 폴더 확인','Check scan folders'),showScanFolders,'link scan-help')
}
function downloadKind(name){
  if(/\.zip$/i.test(name))return 'zip'
  if(/\.msi$/i.test(name)||/\.exe$/i.test(name)&&!(/un[ _-]*install/i.test(name))&&(/setup|install/i.test(name)||/^Dexed-[\d.]+-win(?: \(\d+\))?\.exe$/i.test(name)))return 'setup'
  return /\.exe$/i.test(name)?'exe':'manual'
}
function downloadLabel(kind){
  if(kind==='setup')return t('설치 프로그램 실행','Run installer')
  if(kind==='exe')return t('EXE 실행','Run EXE')
  return t('ZIP 열기','Open ZIP')
}
function nextStep(kind){
  if(kind==='zip')return t('ZIP을 열고 ‘모두 압축 풀기’를 선택한 뒤, 안에 있는 설치 프로그램이나 설명서를 확인하세요.','Open the ZIP, choose Extract All, then follow the installer or instructions inside.')
  if(kind==='exe')return t('제작사의 실행 파일입니다. 별도 설치 없이 실행되는 앱일 수도 있습니다.','This file may be a standalone app. Follow the publisher’s instructions.')
  return t('프로젝트를 저장하고 DAW를 닫은 뒤 설치 프로그램을 실행하세요.','Save your project, close your DAW, then run the installer.')
}
const sameDownloadFolder=item=>!item.folder||item.folder===env.download||
  env.os==='win'&&typeof item.folder==='string'&&item.folder.toLowerCase()===env.download?.toLowerCase()
function packageTicket(item){
  if(env.os!=='win'||!sameDownloadFolder(item)||!Array.isArray(env.downloadTickets))return null
  return env.downloadTickets.find(x=>x.file===item.file&&x.hash===item.hash&&x.bytes===item.bytes&&/^[a-f0-9]{32}$/.test(x.token))||null
}
function matchingInstalls(item){
  const plugin=groupsByID.get(item.product)
  return plugin?.installs?.filter(i=>!Array.isArray(item.formats)||!item.formats.length||item.formats.includes(i.format))||[]
}
function detectedModules(item){
  const applicable=matchingInstalls(item)
  // A matching CLAP is not evidence that an older VST3 in the same package was updated.
  if(applicable.some(i=>TPM.cmp(i.version,item.version)===-1))return []
  return applicable.filter(i=>TPM.cmp(i.version,item.version)===0)
}
function downloadedFor(p,files){
  if(env.os!=='win'||isGrain(p)||p.local||['current','mixed','ahead'].includes(p.state))return null
  return prefs.history.find(h=>h.product===p.id&&h.version===p.version&&packageTicket(h)&&!blockedResult(h)&&!versionHold(h)&&
    (files||selectedFiles(p)).some(f=>f.hash===h.hash&&f.size===h.bytes)&&!detectedModules(h).length)
}
function openPackage(item){
  const ticket=packageTicket(item)
  if(!ticket||packageRequest||manager.applying||pluginJob?.busy||blockedResult(item)||versionHold(item))return
  packageRequest={id:ticket.token,item}
  packageResults.delete(item)
  checkedDownloads.delete(item)
  if(activePanel!=='activity')activity(false,item)
  else updateActivity()
  send('openPackage',{id:ticket.token})
}
function onPackageOpened({id,error,guide}){
  if(!packageRequest||packageRequest.id!==id)return
  const item=packageRequest.item
  packageRequest=null
  packageResults.set(item,{error,guide})
  refreshDownloadActions()
  if(!error)revealTime=prefs.scanOnReturn&&canScanDownload(item)?Date.now():0
  updateActivity()
  if(activePanel!=='activity'){
    if(activePanel==='detail'&&detailID===item.product)detail(detailID,true)
    notify(item.name+' · '+handoffMessage(item,error))
  }
}
function handoffMessage(item,error){
  if(!error&&!canScanDownload(item))return manualFormatGuide(item)
  if(!error)return downloadKind(item.file)==='zip'?nextStep('zip'):
    t('파일을 열었습니다. 설치를 마친 뒤 다시 스캔해 주세요.','File opened. Finish installation, then rescan.')
  const messages={
    cancelled:['실행을 취소했습니다. 다운로드한 파일은 그대로 있습니다.','Opening cancelled. The downloaded file was kept.'],
    folderChanged:['저장 위치가 바뀌었습니다. 파일 정보에서 원래 경로를 확인하세요.','The download folder changed. See File info for the original location.'],
    gone:['받은 파일을 찾을 수 없습니다. 제품 상세에서 다시 받아 주세요.','File missing. Download it again from the plug-in details.'],
    fileChanged:['파일이 다운로드할 때와 달라 실행을 차단했습니다. 다시 받아 주세요.','The file has changed. Opening was blocked. Please download it again.'],
    missingMark:['Windows 출처 정보를 확인할 수 없어 열지 않았습니다. 파일을 다시 받아 주세요.','Windows download information is missing. The file was not opened. Download it again.'],
    openManually:['매니저에서 파일을 열지 못했습니다. 탐색기에서 파일과 출처를 확인하세요.','The manager could not open this file. Check the file and its source in Explorer.']
  }
  return Object.hasOwn(messages,error)?t(...messages[error]):errorMessage(error)
}
function revealPackage(item){
  revealTime=prefs.scanOnReturn&&canScanDownload(item)?Date.now():0
  send('showDownload',{id:item.file})
}
function rescanIfNeeded(){
  if(!revealTime||!prefs.scanOnReturn||scanning)return
  const elapsed=Date.now()-revealTime
  if(elapsed<2500)return
  revealTime=0
  if(elapsed<3600000)send('scan')
}
function progressText(item){
  if(!item.bytes)return t('연결 중…','Connecting…')
  if(item.bytes===item.file.size)return t('파일 확인 중…','Checking file…')
  const percent=Math.floor(100*item.bytes/item.file.size)
  const speed=item.speed>0?'   ·   '+byteText(Math.round(item.speed))+'/s':''
  return percent+'%   ·   '+byteText(item.bytes)+' / '+byteText(item.file.size)+speed
}
let pluginJob=null
// A native scan advertises the one reviewed package. Do not infer install
// support from a filename, a catalog entry, or a manual product association.
function installRecipe(p){
  const r=env.installer
  if(!host||!r||!p||!isGrain(p)||p.id!==r.id||p.version!==r.version)return null
  if(!TPM.packagesFor(p,env).some(f=>f.url===r.url&&f.hash===r.hash&&f.size===r.size&&f.formats.includes('VST3')))return null
  if(env.os==='mac')return p.beta?r:null
  if(env.os!=='win'||env.arch!=='x64')return null
  if(p.installs.some(i=>i.format==='VST3'&&i.path?.toLowerCase()!==(env.standard[0]+'\\'+r.bundle).toLowerCase()))
    return {...r,status:'anotherCopy'}
  return r
}
const pluginAction=kind=>({
  current:env.os==='mac'&&t('다시 설치','Reinstall'),
  install:t('설치','Install'),update:t('업데이트','Update'),replace:t('공식 베타로 교체','Switch to official beta')
})[kind]
const canStopPlugin=()=>pluginJob?.busy&&['checking','downloading','verifying'].includes(pluginJob.phase)
function pluginMessage(job){
  const text={
    checking:['최신 버전 확인 중','Checking for updates'],
    downloading:['다운로드 중','Downloading'],verifying:['파일 검증 중','Verifying files'],
    approval:['관리자 승인 대기 중','Waiting for administrator approval'],
    installing:['설치 중','Installing'],rescanning:['설치 확인 및 재스캔 중','Verifying and rescanning'],
    stopping:['취소 중','Cancelling'],
    done:job.mode==='update'?['업데이트 완료','Update complete']:['설치 완료','Installation complete'],
    cancelled:['설치를 취소했습니다. 기존 설치 상태를 유지합니다.','Installation cancelled. Your existing installation is unchanged.'],
    inUse:['플러그인이 사용 중입니다. 프로젝트를 저장하고 DAW를 종료한 뒤 다시 시도하세요.','The plug-in is in use. Save your project and close your DAW, then retry.'],
    conflict:['기존 폴더에 다른 파일이 있어 교체를 중단했습니다. 기존 파일을 확인해 주세요.','The destination contains unrecognized files. Check the current installation before replacing it.'],
    newer:['더 높은 버전이 설치되어 있습니다. 기존 버전을 유지합니다.','A newer version is already installed. It will be kept.'],
    anotherCopy:['다른 위치에도 flipper가 있습니다. 중복 설치를 막기 위해 먼저 설치본을 확인해 주세요.','A copy of flipper was found elsewhere. Review it first to avoid creating a duplicate.'],
    changed:['설치 상태가 변경되었습니다. 다시 스캔한 뒤 확인해 주세요.','The installation changed. Rescan and check it again.'],
    denied:['설치 권한을 확인할 수 없습니다. Windows 권한 요청을 확인한 뒤 다시 시도하세요.','Installation needs permission. Review the Windows approval request and retry.'],
    restored:['교체에 실패해 이전 버전을 복원했습니다. DAW를 종료한 뒤 다시 시도하세요.','The update failed. The previous version was restored. Close your DAW and retry.'],
    failed:['설치를 완료하지 못했습니다. 사용 중인 DAW를 닫고 다시 시도하세요.','Installation failed. Close your DAW and retry.'],
    recovery:['자동 복구를 완료하지 못했습니다. 백업을 보존했습니다. 다시 설치하기 전에 백업을 확인하세요.','Automatic recovery failed. Your backup was retained. Check it before reinstalling.'],
    invalidPackage:['공식 배포 파일과 일치하지 않아 설치를 중단했습니다.','The package does not match the verified release. Installation stopped.'],
    newRelease:['공식 배포 정보가 바뀌었습니다. 업데이트를 확인해 주세요.','The published release changed. Check for updates before installing.'],
    rescan:['설치 후 버전을 확인할 수 없습니다. 다시 스캔하세요.','The installed version could not be confirmed. Rescan your plug-ins.']
  }
  if(env.os==='mac'){
    text.inUse=['곡을 저장하고 DAW와 flipper를 종료한 뒤 다시 시도해 주세요.','Save your project and quit your DAW and flipper, then try again.']
    text.restored=['번들 교체 또는 확인에 실패해 설치 전 상태로 복원했습니다.','Bundle replacement or verification failed. The previous installation state was restored.']
    text.write=['설치 파일을 준비하거나 저장하지 못했습니다. 디스크 공간과 폴더 권한을 확인해 주세요.','Could not prepare or save the installation. Check disk space and folder permissions.']
    if(job.mode==='current')text.done=['다시 설치 완료','Reinstallation complete']
  }
  const code=job.error||job.phase
  return Object.hasOwn(text,code)?t(...text[code]):errorMessage(code)
}
function refreshInstall(){
  updateActivity()
  if(activePanel==='detail'&&detailID===pluginJob?.product&&(pluginJob.busy||!$('installSection')))detail(detailID,true)
}
function startPlugin(p){
  const r=installRecipe(groupsByID.get(p.id))
  if(!r||!pluginAction(r.status)||manager.applying||hasPending()||scanning){
    notify(errorMessage('busy'));return
  }
  const request={id:String(nextSerial++),product:p.id,version:r.version,mode:r.status,hash:r.hash,stamp:r.stamp}
  pluginJob={...request,name:p.name,busy:true,phase:'checking',bytes:0,size:r.size}
  refreshInstall()
  send('installPlugin',request)
}
function cancelPlugin(){
  if(!canStopPlugin())return
  pluginJob.phase='stopping';refreshInstall();send('cancelPlugin',{id:pluginJob.id})
}
function onPluginProgress({id,phase,bytes}){
  const job=pluginJob
  if(!job?.busy||job.id!==id||!['checking','downloading','verifying','approval','installing','rescanning'].includes(phase))return
  if(job.phase==='stopping'&&!['approval','installing','rescanning'].includes(phase))return
  if(Number.isSafeInteger(bytes)&&bytes>=job.bytes&&bytes<=job.size)job.bytes=bytes
  if(job.phase!==phase){job.phase=phase;refreshInstall()}
  if(phase==='downloading'&&$('pluginBytes')){
    $('pluginBar').value=job.bytes
    $('pluginBytes').textContent=byteText(job.bytes)+' / '+byteText(job.size)
  }
}
function onPluginDone({id,error,version,mode,backup}){
  const job=pluginJob
  if(!job?.busy||job.id!==id)return
  if(!error&&(version!==job.version||mode!==job.mode||env.installer?.status!=='current'))error='rescan'
  Object.assign(job,{busy:false,error,backup,phase:'done',finished:Date.now()})
  refreshInstall()
  if(activePanel!=='activity'&&!(activePanel==='detail'&&detailID===job.product))
    notify(job.name+' · '+pluginMessage(job))
}
function pluginStatus(parent,job){
  const block=el('div','plugin-status')
  block.dataset.tone=job.busy?'active':job.error?'warning':'success'
  const title=el('strong','',pluginMessage(job)+(job.busy||job.error?'':' · '+versionText(job.version)))
  title.id='pluginStatus';title.setAttribute('role','status')
  const top=flex(title)
  block.append(top)
  if(job.phase==='downloading'){
    const bar=el('progress');bar.id='pluginBar';bar.max=job.size;bar.value=job.bytes;label(bar,job.name)
    const bytes=hint(byteText(job.bytes)+' / '+byteText(job.size));bytes.id='pluginBytes'
    block.append(bar,bytes)
  }else if(job.phase==='approval')block.append(hint(t('Windows 권한 요청 창에서 승인하거나 취소하세요.','Approve or cancel the Windows permission request.')))
  else if(!job.busy&&!job.error&&env.os==='mac')block.append(hint(t(
    'Apple 공증 전인 베타입니다. 보안 알림이 뜨면 출처를 확인하고 macOS의 안내를 따르세요. Logic Pro를 다시 열고 악기 목록에서 AU → tripper → flipper를 확인하세요.',
    'This beta is not notarized by Apple. If prompted, verify the source and follow macOS security instructions. Reopen Logic Pro and check AU → tripper → flipper in the instrument list.')))
  else if(!job.busy&&!job.error)block.append(hint(t('DAW를 열고 악기 목록에서 flipper를 찾아보세요.','Open your DAW and look for flipper in your instruments.')))
  if(canStopPlugin()){
    const cancel=button(t('취소','Cancel'),cancelPlugin,'link')
    cancel.id='pluginCancel';top.append(cancel)
  }
  if(job.backup){
    const details=el('details','notes')
    details.append(el('summary','',t('이전 버전 백업','Previous version backup')),el('p','path',job.backup),
      button(t('백업 위치 열기','Show backup'),()=>send('showPluginBackup'),'link'))
    details.open=job.error==='recovery';block.append(details)
  }
  parent.append(block)
}
function installActivity(parent){
  const job=pluginJob
  const section=box(job.name+(env.os==='mac'?'  ·  macOS AU · VST3 · App':'  ·  Windows VST3'),parent)
  pluginStatus(section,job)
  const controls=flex(button(t('자세히','Details'),()=>detail(job.product),'link'))
  if(!job.busy)controls.append(button(t('목록에서 빼기','Dismiss'),()=>{pluginJob=null;updateActivity()},'link'))
  section.append(controls)
}
function installControls(section,options,p,r){
  const job=pluginJob?.product===p.id?pluginJob:null
  const show=job&&(job.busy||job.error||r.status==='current')
  const blocked=job?.error==='recovery'||job?.error==='rescan'
  const action=pluginAction(r.status)
  if(show)pluginStatus(section,job)
  if(!job?.busy){
    if(!show&&r.status==='current'){
      const ok=el('strong','positive',t('설치됨 · ','Installed · ')+versionText(r.installed)+(env.os==='mac'?' · AU · VST3 · App':' · VST3'))
      ok.id='pluginStatus';section.append(ok)
    }else if(!action&&r.status!=='current'&&!show)
      section.append(el('p','warning-text',pluginMessage({error:r.status})))
    if(action&&!blocked){
      const note=r.status==='replace'?
        t('같은 버전의 다른 빌드입니다. 교체하면 현재 번들 전체를 백업합니다.','This build differs from the official beta. Switching will back up the entire current bundle.'):
        r.status==='update'?t('현재 버전 '+versionText(r.installed)+'을 백업하고 업데이트합니다.','The current version '+versionText(r.installed)+' will be backed up before updating.'):
        t('VST3를 자동으로 설치하고 다시 스캔합니다.','Installs VST3 and rescans automatically.')
      const closeDAW=job?.error==='inUse'||job?.error==='restored'?'':t('곡을 저장하고 DAW를 종료하세요. ','Save your project and close your DAW. ')
      if(env.os==='mac')section.append(hint(t(
        'AU, VST3와 앱을 함께 설치하고 자동으로 다시 스캔합니다. 기존 버전은 먼저 백업합니다.',
        'Installs AU, VST3 and the app together, then rescans. Existing versions are backed up first.')))
      else section.append(hint(note+' '+closeDAW+t('Windows에서 관리자 승인을 요청할 수 있습니다.','Windows may ask for administrator approval.')))
      const install=button(job?.error?t('다시 시도','Retry'):action,()=>startPlugin(p),'action primary')
      install.id='pluginInstall';install.disabled=manager.applying||hasPending()||scanning
      options.append(install)
      if(install.disabled)section.append(hint(t('진행 중인 작업이 끝나면 설치할 수 있습니다.','Installation is available after the current task finishes.')))
    }
    if(job?.error==='rescan'||job?.error==='changed'||!action&&r.status!=='current'){
      const retry=button(t('다시 스캔','Rescan'),()=>{pluginJob=null;activityBadge();send('scan')})
      retry.disabled=scanning;options.append(retry)
    }
    const manual=button(t('수동 다운로드','Manual download'),()=>review([p]),'action')
    manual.id='pluginManual';manual.disabled=hasPending()||manager.applying;options.append(manual)
  }
}
const hasPending=()=>!!packageRequest||!!pluginJob?.busy||queue.some(item=>['waiting','running','stopping'].includes(item.state))
function errorMessage(code){
  const errors={
    offline:['네트워크 연결을 확인해 주세요.','Check your internet connection.'],timeout:['응답 시간이 초과되었습니다.','Request timed out.'],
    tls:['서버와 보안 연결(TLS)을 맺지 못했습니다. 기기의 날짜와 시간, 시스템 업데이트를 확인해 주세요.','Could not establish a secure connection (TLS). Check your clock and system updates.'],
    dns:['서버 주소를 찾을 수 없습니다. 네트워크와 DNS 설정을 확인해 주세요.','Could not resolve the server address. Check your connection and DNS settings.'],
    transfer:['전송을 마치지 못했습니다. 앱을 다시 열고 재시도해 주세요.','Transfer failed. Reopen the app and try again.'],
    rate:['요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.','Rate limit reached. Try again later.'],
    http403:['서버가 요청을 거부했습니다(403). 배포처에서 파일의 공개 상태를 확인해 주세요.','Access denied (403). Check whether the publisher still provides public access.'],
    http404:['요청한 파일을 찾지 못했습니다(404). 배포처에서 최신 정보를 확인하세요.','File not found (404). Check the publisher’s latest release.'],
    http410:['파일 배포가 종료되었습니다(410). 배포처에서 최신 정보를 확인하세요.','This file is no longer available (410). Check the publisher’s latest release.'],
    noticeHash:['정식판 공지의 크기 또는 SHA-256이 일치하지 않습니다.','Release notice size or SHA-256 mismatch.'],
    hash:['SHA-256이 일치하지 않아 파일을 폐기했습니다.','SHA-256 mismatch. File discarded.'],
    size:['파일 크기가 예상과 다릅니다.','File size differs from the expected size.'],
    space:['저장 공간이 부족합니다.','Insufficient disk space.'],
    write:['저장할 수 없습니다. 폴더와 권한을 확인해 주세요.','Cannot save. Check the folder and permissions.'],
    redirect:['허용되지 않은 경로로 연결되어 중단했습니다.','Redirect blocked.'],
    invalid:['지원하지 않는 파일입니다.','Unsupported package.'],
    folder:['다른 플러그인 폴더를 선택해 주세요.','Select a different plugin folder.'],
    gone:['파일을 찾지 못했습니다. 경로를 다시 확인해 주세요.','File not found. Check the folder again.'],
    cancelled:['취소됨','Cancelled'],cache:['이번 확인 결과를 저장하지 못했습니다.','Could not save this result.'],
    rollback:['이전 버전이 반환되어 기존 정보를 유지했습니다.','An older release was ignored.'],
    schema:['배포 정보를 검증할 수 없습니다.','Could not validate release information.'],
    prefs:['설정을 저장하지 못했습니다.','Could not save preferences.'],
    changed:['배포 정보가 바뀌었습니다. 제품 상세에서 다시 확인해 주세요.','Release data changed. Review the plugin again.'],
    signature:['매니저 업데이트 정보의 서명이나 버전을 확인할 수 없습니다.','Could not verify the manager release signature or version.'],
    location:env.os==='win'&&env.portable?
      ['이 위치에서는 업데이트할 수 없습니다. EXE를 다운로드 폴더로 옮겨 다시 열거나 공식 사이트에서 최신 EXE를 받으세요.','Move the EXE to Downloads and reopen it, or get the new EXE from the official site.']:
      ['이 위치에서는 앱을 교체할 수 없습니다. 쓰기 가능한 폴더로 옮겨 다시 열어 주세요.','Move the manager to a writable folder and reopen it.'],
    install:['매니저를 업데이트하지 못했습니다. 현재 앱은 그대로 사용할 수 있습니다.','The update failed. You can keep using this version.'],
    recovery:['기존 앱을 복원하지 못했습니다. 열린 폴더에 보관한 사본을 확인해 주세요.','Could not restore the previous app. Check the copy in the folder that opened.'],
    busy:['다른 작업이 진행 중입니다.','Another task is running.']
  }
  if(!errors[code]&&/^http\d+$/.test(code))return t('서버 응답 오류 · ','Server response · ')+code.slice(4)
  return t(...(errors[code]||errors.schema))
}
function reviewUpdates(){review(currentResults.filter(p=>p.state==='update'&&!isIgnored(p)&&installRecipe(p)?.status!=='update'),true)}
function stillAvailable(product,version,file){
  const p=groupsByID.get(product)
  return !!p&&p.version===version&&TPM.packagesFor(p,env).some(f=>f.url===file.url&&f.hash===file.hash&&f.size===file.size)
}
function review(items,batch=false){
  const body=panel('review',batch?t('업데이트 검토','Review updates'):t('다운로드 확인','Review download'),batch?null:()=>detail(items[0].id))
  const selected=new Map(),versions=new Map(items.map(p=>[p.id,p.version]))
  const total=el('strong','total')
  const start=button(t('다운로드 시작','Start download'),()=>{
    if(manager.applying||pluginJob?.busy){notify(errorMessage('busy'));return}
    if(!selected.size)return
    if([...selected].some(([key,file])=>!stillAvailable(key,versions.get(key),file))){
      start.disabled=true;notify(errorMessage('changed'));return
    }
    for(const [key,file] of selected){
      const p=groupsByID.get(key)
      if(p&&!isInQueue(file))queue.push({id:String(nextSerial++),product:key,name:p.name,version:p.version,file,bytes:0,state:'waiting'})
    }
    activity();pump()
  },'action primary')
  start.id='startDownload'
  function sum(){
    const files=Array.from(selected.values()),unique=new Map(files.map(f=>[f.url,f]))
    total.textContent=unique.size+t('개 파일',unique.size===1?' file':' files')+'  ·  '+byteText(Array.from(unique.values()).reduce((s,x)=>s+x.size,0))
    start.disabled=!selected.size
  }
  if(batch)body.append(hint(t('받을 파일을 선택하세요. 설치는 파일마다 따로 진행합니다.','Choose files to download. Install each package separately.')))
  else if(env.os==='mac')body.append(hint(t('다운로드 후 Finder에서 파일을 열어 설치하세요.','After downloading, open the file in Finder to install it.')))
  for(const p of items){
    const area=box(p.name+'   '+versionText(p.version)+(p.beta?' Beta':''),body)
    const files=selectedFiles(p)
      .filter(f=>!isInQueue(f)).sort((a,b)=>fileScore(b,p)-fileScore(a,p))
    if(!files.length){
      if(selectedFiles(p).length)area.append(hint(t('이미 대기열에 있습니다.','Already in queue.')),button(t('진행 상황 보기','Show progress'),()=>activity()))
      else area.append(hint(t('검증 가능한 파일이 없습니다.','No verified package.')))
      if(p.official||p.url)area.append(external(t('배포처에서 보기','View release'),p.official||p.url))
      continue
    }
    const include=el('input','include')
    const received=batch&&downloadedFor(p,[files[0]])
    include.type='checkbox';label(include,p.name);include.checked=!received
    if(batch){
      const title=area.firstChild,choice=el('label','file-choice')
      choice.append(include,el('span','',title.textContent))
      title.replaceChildren(choice)
    }
    const picked=el('div','picked')
    function choose(value){
      const file=files[Number(value)]
      const fileName=TPM.githubFile(file.url)
      const repo=new URL(file.url).pathname.split('/').slice(1,3).join('/')
      const details=el('details','notes')
      details.append(el('summary','',t('출처 및 SHA-256','Source and SHA-256')),el('p','path',file.url),el('p','hash',file.hash))
      picked.replaceChildren(el('div','path',fileName),hint('GitHub  ·  '+repo),hint([systems[file.os],env.arch,file.formats.join(' · '),byteText(file.size)].filter(Boolean).join('  /  ')),details)
      const saved=batch&&downloadedFor(p,[file])
      if(saved&&!include.checked){
        picked.insertBefore(flex(el('strong','positive',t('이미 받았습니다','Already downloaded')),
          button(t('받은 파일 보기','View download'),()=>activity(false,saved),'link')),details)
      }else if(env.os==='win'){
        const kind=downloadKind(fileName)
        picked.insertBefore(el('p','next-step',kind==='zip'?t('다운로드 후 ZIP을 열어 압축을 풀어 주세요.','After downloading, open and extract the ZIP.'):
          kind==='setup'?t('다운로드 후 설치 프로그램을 실행해 주세요.','Run the installer after downloading.'):
          t('다운로드 후 제작사의 EXE 파일을 실행할 수 있습니다.','You can open the publisher’s EXE after downloading.')),details)
      }
      const leftover=TPM.unique(p.installs.filter(i=>TPM.compareInstallation(i,p,env)===-1&&!file.formats.includes(i.format)).map(i=>i.format))
      if(leftover.length)picked.append(el('p','warning-text',t('별도로 받아야 하는 형식 · ','Requires a separate file · ')+leftover.join(', ')))
      if(include.checked)selected.set(p.id,file);else selected.delete(p.id)
      sum()
    }
    const picker=selector(t('파일 선택','Choose file'),'0',Object.fromEntries(files.map((f,i)=>[i,TPM.githubFile(f.url)])),choose)
    picker.disabled=!include.checked
    if(files.length>1)area.append(picker)
    include.onchange=()=>{picker.disabled=!include.checked;choose(picker.value)}
    area.append(picked);choose(0)
  }
  const dest=box(t('저장 위치','Save to'),body)
  dest.append(el('div','path',env.download),hint(t('크기와 SHA-256을 대조합니다. 해시 일치만으로 제작자 신원이나 안전성이 보장되지는 않습니다.','Size and SHA-256 are checked. A matching hash alone does not verify the publisher or safety.')))
  const actions=flex(total,start);actions.classList.add('review-footer');body.append(actions);sum()
}
function fileScore(f,p){
  const current=p.installs.filter(i=>TPM.cmp(i.version,p.version)===-1)
  const score=current.filter(x=>f.formats.includes(x.format)).length*10 + (format!=='all'&&f.formats.includes(format)?5:0)
  return score+(f.formats.includes(prefs.format)?4:0)+(f.url.endsWith('.zip')?0:1)
}
function isInQueue(file){
  return queue.some(x=>x.file.url===file.url&&['waiting','running','stopping'].includes(x.state))
}
function pump(){
  if(activeJob||pluginJob?.busy||manager.applying)return
  let changed=false
  for(const item of queue){
    if(item.state==='waiting'&&!stillAvailable(item.product,item.version,item.file)){
      item.state='failed';item.error='changed';item.finished=Date.now();changed=true
    }
  }
  if(changed)updateActivity()
  const next=queue.find(x=>x.state==='waiting')
  if(!next){activityBadge();return}
  next.state='running';next.tick=performance.now();next.speed=0;next.sample=0;activeJob=next
  updateActivity()
  send('download',{url:next.file.url,size:next.file.size,hash:next.file.hash,id:next.id})
}
function cancelJob(item){
  if(item.state==='waiting'){item.state='cancelled';item.finished=Date.now()}
  else if(item===activeJob&&item.state==='running'){item.state='stopping';send('cancel')}
  updateActivity()
}
function cancelAllDownloads(){
  // Mark waiting jobs before the native cancellation can complete and pump the queue.
  for(const item of queue)if(item.state==='waiting'){item.state='cancelled';item.finished=Date.now()}
  if(activeJob?.state==='running')cancelJob(activeJob)
  else updateActivity()
}
function onDownload(data){
  if(!activeJob||activeJob.id!==data.id)return
  const item=activeJob
  if(!data.error&&(!data.name||data.hash!==item.file.hash||data.bytes!==item.file.size))data.error='hash'
  if(data.error){
    item.state=data.error==='cancelled'?'cancelled':'failed'
    item.error=data.error;item.finished=Date.now()
  }else{
    prefs.history=prefs.history.filter(h=>h.file!==data.name||!sameDownloadFolder(h))
    prefs.history.unshift({name:item.name,product:item.product,version:item.version,file:data.name,bytes:data.bytes,hash:data.hash,date:Date.now(),folder:env.download,formats:item.file.formats})
    if(env.os==='win'){
      env.downloadTickets=(env.downloadTickets||[]).filter(ticket=>ticket.file!==data.name)
      if(data.ticket)env.downloadTickets.unshift(data.ticket)
    }
    queue=queue.filter(x=>x!==item&&!(x.file.url===item.file.url&&['cancelled','failed'].includes(x.state)))
    refreshDownloadActions()
    save()
  }
  activeJob=null
  if(activePanel==='detail'&&detailID===item.product)detail(detailID,true)
  if(activePanel!=='activity'){
    if(data.error)notify(item.name+' · '+errorMessage(data.error))
    else{
      unseenDownload=true
      const saved=prefs.history[0]
      notify(item.name+' · '+t('다운로드 완료','Downloaded'))
      const target=$('modal').open?$('modalStatus'):$('toast')
      const title=canScanDownload(saved)&&downloadKind(saved.file)!=='exe'?t('설치 계속하기','Continue installation'):t('받은 파일 보기','View download')
      target.append(button(title,()=>activity(false,saved),'toast-action'))
    }
  }
  updateActivity();pump()
}
function activityBadge(){
  const count=queue.filter(j=>['waiting','running','stopping'].includes(j.state)).length
  const busy=count>0||!!pluginJob?.busy
  const issues=!busy&&(queue.some(j=>j.state==='failed')||!!pluginJob?.error&&pluginJob.error!=='cancelled')
  const ready=unseenDownload&&!busy&&!issues
  const control=$('activity')
  control.classList.toggle('busy',busy)
  control.classList.toggle('ready',ready)
  control.classList.toggle('issues',issues)
  const state=busy?t('진행 중','In progress'):issues?t('실패한 작업 있음','A task failed'):ready?t('새 파일 있음','New download'):''
  label(control,[t('다운로드','Downloads'),state].filter(Boolean).join(' · '))
}
function updateActivity(){
  activityBadge()
  if($('managerSection')&&manager.available&&!manager.applying)managerControls($('managerSection'))
  if(activePanel==='activity')activity(true)
  if(activePanel==='settings'&&panelPage==='paths'&&$('downloadChange')&&$('downloadChange').disabled!==hasPending())settings('paths',true)
  if(activePanel==='detail'&&$('installSection')&&!pluginJob?.busy)detail(detailID,true)
}
function onProgress(data){
  if(activeJob?.id!==data.id)return
  if(!Number.isSafeInteger(data.bytes)||data.bytes<activeJob.bytes||data.bytes>activeJob.file.size)return
  activeJob.bytes=data.bytes
  const now=performance.now(),span=now-activeJob.tick
  if(span>650){
    const rate=(data.bytes-activeJob.sample)*1000/span
    activeJob.speed=activeJob.speed ? .65*activeJob.speed+.35*rate : rate
    activeJob.tick=now;activeJob.sample=data.bytes
  }
  if(activePanel!=='activity')return
  const progress=$('progress-'+data.id),text=$('bytes-'+data.id)
  if(progress)progress.value=data.bytes
  if(text)text.textContent=progressText(activeJob)
}
function archiveInstructions(guide){
  if(!guide||typeof guide.name!=='string')return null
  if(guide.kind==='setup')return t('‘모두 압축 풀기’를 선택한 뒤 압축을 푼 폴더에서 '+guide.name+' 파일의 출처를 확인하고 실행하세요.',
    'Choose Extract All, then check the source of '+guide.name+' before running it in the extracted folder.')
  if(guide.kind==='vst3'&&env.standard[0])return t('VST3를 사용하려면 압축을 풀고 '+guide.name+' 폴더 전체를 아래 위치에 복사하세요.',
    'For VST3, extract the ZIP and copy the entire '+guide.name+' folder to the location below.')
  if(guide.kind==='clap'&&env.standard[2])return t('CLAP을 사용하려면 압축을 풀고 '+guide.name+' 파일을 아래 위치에 복사하세요.',
    'For CLAP, extract the ZIP and copy '+guide.name+' to the location below.')
  return null
}
function downloadCard(item){
  const card=el('article','download-card')
  card.dataset.file=item.file
  const seen=detectedModules(item),kind=downloadKind(item.file)
  const blocked=!sameDownloadFolder(item)
  const active=packageRequest?.item===item
  const result=packageResults.get(item)
  const opened=result&&!result.error
  const verified=result?.error!=='openManually'&&packageTicket(item)
  const plugin=groupsByID.get(item.product)
  const hold=versionHold(item)
  const unusable=blockedResult(item)
  const done=seen.length>0
  const scannable=canScanDownload(item)
  const checked=!done&&!hold&&!active&&!result?.error&&unresolvedDownload(item)
  const state=blocked?t('이전 저장 위치','Previous location'):
    unusable?t('파일 확인 필요','Check file'):
    hold==='mixed'?t('버전 차이','Mixed versions'):
    done?t('설치 확인 · ','Installed · ')+TPM.unique(seen.map(i=>i.format)).join(' / '):
    hold?t('상위 버전 설치됨','Newer version installed'):
    active?t('파일 검증 중','Checking file'):
    scanTargets?.includes(item)?t('스캔 중…','Scanning…'):
    checked?t('설치 미확인','Not confirmed'):
    opened&&!scannable?t('파일 열림','File opened'):
    opened?t('설치 확인 대기','Awaiting scan'):
    kind==='zip'?t('압축 해제 필요','Extract first'):kind==='exe'?t('실행 준비됨','Ready to open'):t('설치 필요','Ready to install')
  card.dataset.state=blocked||unusable||hold==='mixed'?'attention':done||hold?'installed':opened&&!checked?'opened':'ready'
  const top=flex(el('strong','download-name',item.name+'  '+versionText(item.version)),el('span','file-state',state))
  top.classList.add('download-header')
  const path=el('p','path',item.file)
  card.append(top,path)
  const actions=flex()
  actions.classList.add('file-actions')
  function addAction(title,run,cls,pictogram){
    const b=button(title,run,cls)
    if(pictogram)b.prepend(icon(pictogram))
    label(b,title+' · '+item.name)
    actions.append(b)
    return b
  }
  if(blocked){
    card.append(hint(handoffMessage(item,'folderChanged')),el('p','path',item.folder))
  }else{
    if(hold==='mixed'&&!unusable){
      card.append(hint(t('더 높거나 버전을 알 수 없는 설치본도 있습니다. 먼저 제품 상세에서 형식별 버전을 확인하세요.',
        'A newer or unconfirmed copy is also installed. Review the versions by format in Details.')))
    }else if(result?.error||!done&&!hold){
      const guide=opened&&kind==='zip'&&archiveInstructions(result.guide)
      const guidance=checked?.message||(opened&&!scannable?manualFormatGuide(item):guide)||(result?handoffMessage(item,result.error):active?t('파일의 크기와 SHA-256을 대조하고 있습니다.','Checking the file size and SHA-256.'):
        verified?nextStep(kind):env.os==='mac'?t('Finder에서 선택된 파일을 열고 제작사의 설치 안내를 따르세요.','Open the selected file in Finder and follow the publisher’s instructions.'):
        kind==='zip'?t('탐색기에서 선택된 ZIP의 압축을 풀고 설치 안내를 확인하세요.','Extract the selected ZIP in File Explorer and follow the instructions.'):
        t('탐색기에서 선택된 파일의 출처를 확인한 뒤 두 번 클릭해 여세요.','Check the selected file in File Explorer, then double-click to open it.'))
      const message=hint(guidance)
      message.classList.add('file-guide')
      if(result?.error&&result.error!=='cancelled')message.classList.add('warning-text')
      if(result||active||checked)message.setAttribute('role','status')
      card.append(message)
      if(checked)card.append(checkHelp(checked))
      if(guide&&result.guide.kind!=='setup'){
        if(checked)card.append(hint(guide))
        const dest=el('p','path copy-path',env.standard[result.guide.kind==='vst3'?0:2])
        card.append(dest,hint(t('같은 이름의 파일이나 폴더가 있다면 먼저 백업하세요.','Back up any existing file or folder with the same name first.')))
      }
    }
    if(opened&&scannable&&!done&&!hold){
      const check=addAction(scanning?t('스캔 중…','Scanning…'):checked?t('다시 스캔','Rescan'):t('설치 후 다시 스캔','Rescan after installation'),()=>checkInstallation(item),'action primary scan-again','updates')
      check.disabled=scanning||!!pluginJob?.busy
    }
    if(verified&&!unusable&&!hold){
      const title=active?t('검증 중…','Checking…'):opened?t('다시 열기','Open again'):downloadLabel(kind)
      const open=addAction(title,()=>openPackage(item),'action open-package'+(!done&&!opened?' primary':''),active?null:'arrow')
      open.disabled=!!packageRequest||manager.applying||!!pluginJob?.busy
    }
    if(!unusable){
      const title=env.os==='mac'?t('Finder에서 보기','Show in Finder'):verified?t('폴더에서 보기','Show in folder'):t('탐색기에서 파일 보기','Show in Explorer')
      addAction(title,()=>revealPackage(item),!verified&&!done&&!hold?'action primary':'link show-file','folder')
    }
  }
  if((unusable||blocked||hold==='mixed')&&plugin)addAction(t('제품 상세 보기','View details'),()=>detail(plugin.id),'action')
  if(actions.childElementCount)card.append(actions)
  const details=el('details','notes file-info')
  details.dataset.file=item.file
  details.append(el('summary','',t('파일 정보 · SHA-256','File info · SHA-256')),
    hint(dateText(item.date)+'  ·  '+byteText(item.bytes)),el('p','path',item.folder||env.download),el('p','hash',item.hash))
  if(done)details.append(hint(t('같은 버전으로 감지한 모듈','Modules detected at this version')),...TPM.unique(seen.map(i=>i.name+' · '+i.format)).map(name=>el('p','path',name)))
  else if(!hold&&!blocked&&!unusable)details.append(hint(scannable?t('설치 미확인 · 설치를 마친 뒤 다시 스캔하세요.','Not detected yet. Rescan when installation is complete.'):manualFormatGuide(item)))
  card.append(details)
  return card
}
let featuredDownload=null
function activity(same=false,featured=null){
  if(!same)featuredDownload=featured
  const earlierOpen=same&&!!$('content').querySelector('.earlier-files[open]')
  unseenDownload=false;activityBadge()
  const restoreState=keepPanelState(same)
  const body=panel('activity',t('다운로드','Downloads'),null,same)
  if(!host){nativeHint(body);return}
  const controls=flex(button(t('저장 폴더 열기','Open download folder'),()=>send('showDownload'),'link'),button(t('저장 위치 변경','Change folder'),()=>settings('paths'),'link'))
  controls.classList.add('download-tools')
  const older=el('div','older-jobs')
  // Keep the latest result or the file the user chose above older transfers.
  const latest=prefs.history[0]?.date||0
  const recent=job=>!featuredDownload&&job.finished>=latest
  if(pluginJob)installActivity(pluginJob.busy||recent(pluginJob)?body:older)
  if(!pluginJob&&!queue.length&&!prefs.history.length){
    body.append(hint(t('아직 받은 파일이 없습니다. 플러그인을 선택하면 이 기기에서 받을 수 있는 파일을 확인할 수 있습니다.','No downloads yet. Select a plug-in to see files for this device.')),
      button(t('플러그인 찾기','Find plug-ins'),()=>{closePanel();go('all');$('q').focus()},'action primary find-plugins'))
  }
  if(queue.length){
    const live=queue.filter(j=>['running','stopping','waiting'].includes(j.state))
    const failed=queue.filter(j=>j.state==='failed')
    const cancelled=queue.filter(j=>j.state==='cancelled')
    const heading=live.length?t('다운로드 중','Downloading'):failed.length?t('다운로드 실패','Download failed'):t('취소한 다운로드','Cancelled downloads')
    const pending=box(heading,live.length||queue.some(recent)?body:older)
    pending.classList.add('transfer-list')
    if(live.length>1)pending.firstChild.append(button(t('모두 취소','Cancel all'),cancelAllDownloads,'link'))
    const jobs=live.concat(failed,cancelled)
    const limit=live.length&&prefs.history.length?1:3
    const more=el('details','remaining-jobs')
    if(jobs.length>limit){
      const rest=jobs.slice(limit)
      const counts=[['waiting',t('대기','Waiting')],['failed',t('실패','Failed')],['cancelled',t('취소','Cancelled')]]
        .map(([state,text])=>{const count=rest.filter(j=>j.state===state).length;return count?text+' '+count:''})
      more.append(el('summary','',counts.filter(Boolean).join('  ·  ')))
    }
    for(const [i,job] of jobs.entries()){
      const row=el('div','job')
      row.dataset.state=job.state
      const title=job.name+'  '+versionText(job.version)
      if(job.state==='failed'||job.state==='cancelled'){
        const again=button(t('다시 시도','Retry'),()=>{
          job.state='waiting';job.error='';job.bytes=0
          updateActivity();pump()
        })
        again.disabled=!!pluginJob?.busy||manager.applying||isInQueue(job.file)
        const review=groupsByID.has(job.product)&&['hash','size','changed','http404','http410'].includes(job.error)
        const action=review?button(t('제품 상세 보기','View details'),()=>detail(job.product)):again
        const dismiss=iconButton('close',t('목록에서 빼기','Dismiss')+' · '+job.name,()=>{queue=queue.filter(j=>j!==job);updateActivity()})
        label(action,action.textContent+' · '+job.name)
        row.append(line(title,flex(action,dismiss),errorMessage(job.error||'cancelled')))
        if(job.error==='write'||job.error==='space')row.append(button(t('저장 위치 확인','Check download folder'),()=>settings('paths'),'link'))
      }else{
        const cancel=button(t('취소','Cancel'),()=>cancelJob(job))
        label(cancel,t('취소','Cancel')+' · '+job.name)
        cancel.disabled=job.state==='stopping'
        const text=job.state==='waiting'?t('대기 중','Waiting'):job.state==='stopping'?t('취소 중…','Stopping…'):progressText(job)
        const item=line(title,cancel,text)
        item.querySelector('p').id='bytes-'+job.id
        row.append(item)
        if(job===activeJob){
          const progress=el('progress');progress.max=job.file.size;progress.value=job.bytes
          progress.id='progress-'+job.id;label(progress,job.name);row.append(progress)
        }
      }
      row.append(el('p','path',TPM.githubFile(job.file.url)))
      if(i<limit)pending.append(row)
      else more.append(row)
    }
    if(jobs.length>limit)pending.append(more)
  }
  if(prefs.history.length){
    const done=box(t('다운로드 완료','Downloaded'),body)
    done.classList.add('completed-files')
    const scan=button(scanning?t('스캔 중…','Scanning…'):t('설치 후 다시 스캔','Rescan after installation'),()=>checkInstallation(),'link scan-downloads')
    scan.prepend(icon('updates'))
    scan.disabled=scanning||!!pluginJob?.busy
    const eligible=prefs.history.filter(needsInstallScan)
    if(eligible.length&&!eligible.some(h=>packageResults.has(h)&&!packageResults.get(h).error))done.firstChild.append(scan)
    const files=prefs.history.slice()
    if(featuredDownload&&files.includes(featuredDownload))files.unshift(...files.splice(files.indexOf(featuredDownload),1))
    for(const item of files.slice(0,4))done.append(downloadCard(item))
    if(files.length>4){
      const earlier=el('details','earlier-files')
      earlier.append(el('summary','',t('이전에 받은 파일','Earlier downloads')+'  ·  '+(files.length-4)))
      const expand=()=>{
        if(earlier.open&&earlier.childElementCount===1)
          for(const item of files.slice(4))earlier.append(downloadCard(item))
      }
      earlier.ontoggle=expand
      if(earlierOpen){earlier.open=true;expand()}
      done.append(earlier)
    }
    if(files.length>savedDownloads)done.append(hint(t('앱을 종료하면 최근 20개 기록만 남습니다. 받은 파일은 그대로 유지됩니다.','Only the last 20 entries are kept after you quit. Your files stay on disk.')))
    body.append(older,controls)
    const help=el('details','notes')
    help.append(el('summary','',t('설치와 재스캔 안내','Installation and scanning')),
      hint(t('DAW에서 프로젝트를 저장하고 종료한 뒤 제작자의 설치 설명을 따라 주세요. 운영체제가 신뢰할 수 없는 파일이라고 경고하면 실행을 멈추고 배포처를 확인하세요.','Save your session and close your DAW. Follow the publisher’s instructions. If the OS warns that a file is untrusted, stop and check its source.')),
      hint(env.os==='mac'?t('DMG는 마운트 후 내부 설명을 확인하고, ZIP은 먼저 압축을 풀어 주세요. AU와 VST3는 서로 다른 폴더를 사용합니다.','Open DMG images to see their contents or extract ZIP archives. AU and VST3 use separate folders.'):
        t('ZIP은 먼저 압축을 풀고 설치 프로그램이나 설명서가 있는지 확인하세요. 직접 복사하는 방식이면 .vst3 폴더 전체 또는 .clap 파일을 형식에 맞는 폴더에 넣어 주세요.','Extract the ZIP and look for a setup program or instructions. For manual installs, copy the complete .vst3 bundle or .clap file into the matching folder.')),
      hint(t('앱에서 버전을 다시 확인한 뒤 DAW의 플러그인 목록도 갱신해 주세요.','Check the version here, then refresh the plugin list in your DAW.')))
    if(env.os==='win'){
      help.append(hint(t('구형 VST2는 제작자가 지정한 플러그인 DLL과 필요한 파일을 함께 설치하세요.','For VST2, follow the publisher’s instructions for the plug-in DLL and any required files.')))
      if(env.standard.length)help.append(hint(t('이 기기의 VST3 · CLAP · VST2 기본 검색 경로','Standard VST3, CLAP and VST2 folders on this PC')),...env.standard.map(path=>el('p','path',path)))
      help.append(button(t('검색 폴더 설정','Configure scan folders'),showScanFolders,'link'))
    }
    help.classList.add('download-help')
    const clear=button(t('기록만 지우기','Clear history only'),()=>{
      prefs.history=[];env.downloadTickets=[];featuredDownload=null
      if(env.os==='win')send('forgetPackages')
      refreshDownloadActions()
      save();activity(true);notify(t('파일은 삭제하지 않았습니다.','Files kept on disk.'))
    },'link')
    clear.disabled=!!packageRequest
    body.append(help,clear)
  }else body.append(older,controls)
  restoreState()
}
