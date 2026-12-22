'use strict'
// Completed downloads never change an installation. Only a new inventory scan can do that.
let queue=[],nextSerial=1,activeJob=null,revealTime=0
function revealPackage(item){
  revealTime=prefs.scanOnReturn?Date.now():0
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
  const percent=Math.floor(100*item.bytes/item.file.size)
  const speed=item.speed>0?'   ·   '+byteText(Math.round(item.speed))+'/s':''
  return percent+'%   ·   '+byteText(item.bytes)+' / '+byteText(item.file.size)+speed
}
const hasPending=()=>queue.some(item=>['waiting','running','stopping'].includes(item.state))
function errorMessage(code){
  const errors={
    offline:['네트워크 연결을 확인해 주세요.','Check your internet connection.'],timeout:['응답 시간이 초과되었습니다.','Request timed out.'],
    tls:['서버와 보안 연결(TLS)을 맺지 못했습니다. 기기의 날짜와 시간, 시스템 업데이트를 확인해 주세요.','Could not establish a secure connection (TLS). Check your clock and system updates.'],
    dns:['서버 주소를 찾을 수 없습니다. 네트워크와 DNS 설정을 확인해 주세요.','Could not resolve the server address. Check your connection and DNS settings.'],
    transfer:['전송을 마치지 못했습니다. 앱을 다시 열고 재시도해 주세요.','Transfer failed. Reopen the app and try again.'],
    rate:['요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.','Rate limit reached. Try again later.'],
    http403:['서버가 요청을 거부했습니다(403). 배포처에서 파일의 공개 상태를 확인해 주세요.','Access denied (403). Check whether the publisher still provides public access.'],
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
    location:['이 위치에서는 앱을 교체할 수 없습니다. 쓰기 가능한 폴더로 옮겨 다시 열어 주세요.','Move the manager to a writable folder and reopen it.'],
    install:['매니저를 업데이트하지 못했습니다. 현재 앱은 그대로 사용할 수 있습니다.','The update failed. You can keep using this version.'],
    recovery:['기존 앱을 복원하지 못했습니다. 열린 폴더에 보관한 사본을 확인해 주세요.','Could not restore the previous app. Check the copy in the folder that opened.'],
    busy:['다른 작업이 진행 중입니다.','Another task is running.']
  }
  if(!errors[code]&&/^http\d+$/.test(code))return t('서버 응답 오류 · ','Server response · ')+code.slice(4)
  return t(...(errors[code]||errors.schema))
}
function reviewUpdates(){review(currentResults.filter(p=>p.state==='update'&&!isIgnored(p)),true)}
function stillAvailable(product,version,file){
  const p=groupsByID.get(product)
  return !!p&&p.version===version&&TPM.packagesFor(p,env).some(f=>f.url===file.url&&f.hash===file.hash&&f.size===file.size)
}
function review(items,batch=false){
  const body=panel('review',batch?t('업데이트 검토','Review updates'):t('다운로드 확인','Review download'),batch?null:()=>detail(items[0].id))
  const selected=new Map(),versions=new Map(items.map(p=>[p.id,p.version]))
  const total=el('strong','total')
  const start=button(t('다운로드 시작','Start download'),()=>{
    if(manager.applying){notify(errorMessage('busy'));return}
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
    total.textContent=unique.size+t('개 파일',' files')+'  ·  '+byteText(Array.from(unique.values()).reduce((s,x)=>s+x.size,0))
    start.disabled=!selected.size
  }
  body.append(hint(t('설치 전에 프로젝트를 저장하고 DAW를 종료해 주세요. 파일을 받은 뒤 직접 설치하고 다시 스캔해 주세요.','Save your session and quit your DAW before installation. Run the downloaded installer yourself, then rescan.')))
  for(const p of items){
    const area=box(p.name+'   '+versionText(p.version)+(p.beta?' Beta':''),body)
    const files=selectedFiles(p)
      .filter(f=>!isInQueue(f)).sort((a,b)=>fileScore(b,p)-fileScore(a,p))
    if(!files.length){
      area.append(hint(selectedFiles(p).length?t('이미 대기열에 있습니다.','Already in queue.'):t('검증 가능한 파일이 없습니다.','No verified package.')))
      if(p.official||p.url)area.append(external(t('배포처에서 보기','View release'),p.official||p.url))
      continue
    }
    const include=el('input','include')
    include.type='checkbox';label(include,p.name);include.checked=true
    if(batch)area.firstChild.prepend(include)
    const picked=el('div','picked')
    function choose(value){
      const file=files[Number(value)]
      const fileName=TPM.githubFile(file.url)
      const repo=new URL(file.url).pathname.split('/').slice(1,3).join('/')
      const details=el('details','notes')
      details.append(el('summary','',t('출처 및 SHA-256','Source and SHA-256')),el('p','path',file.url),el('p','hash',file.hash))
      picked.replaceChildren(el('div','path',fileName),hint('GitHub  ·  '+repo),hint([systems[file.os],env.arch,file.formats.join(' · '),byteText(file.size)].filter(Boolean).join('  /  ')),details)
      const leftover=TPM.unique(p.installs.filter(i=>TPM.compareInstallation(i,p,env)===-1&&!file.formats.includes(i.format)).map(i=>i.format))
      if(leftover.length)picked.append(el('p','warning-text',t('별도로 받아야 하는 형식 · ','Requires a separate file · ')+leftover.join(', ')))
      if(include.checked)selected.set(p.id,file);else selected.delete(p.id)
      sum()
    }
    const picker=selector(t('파일 선택','Choose file'),'0',Object.fromEntries(files.map((f,i)=>[i,TPM.githubFile(f.url)])),choose)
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
  if(activeJob)return
  let changed=false
  for(const item of queue){
    if(item.state==='waiting'&&!stillAvailable(item.product,item.version,item.file)){
      item.state='failed';item.error='changed';changed=true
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
  if(item.state==='waiting')item.state='cancelled'
  else if(item===activeJob&&item.state==='running'){item.state='stopping';send('cancel')}
  updateActivity()
}
function onDownload(data){
  if(!activeJob||activeJob.id!==data.id)return
  const item=activeJob
  if(!data.error&&(!data.name||data.hash!==item.file.hash||data.bytes!==item.file.size))data.error='hash'
  if(data.error){
    item.state=data.error==='cancelled'?'cancelled':'failed'
    item.error=data.error
  }else{
    prefs.history.unshift({name:item.name,product:item.product,version:item.version,file:data.name,bytes:data.bytes,hash:data.hash,date:Date.now(),folder:env.download})
    prefs.history=prefs.history.slice(0,20)
    queue=queue.filter(x=>x!==item)
    save()
  }
  activeJob=null
  if(activePanel!=='activity')notify(item.name+' · '+(data.error?errorMessage(data.error):t('다운로드 완료','Downloaded')))
  updateActivity();pump()
}
function activityBadge(){
  const count=queue.filter(j=>['waiting','running','stopping'].includes(j.state)).length
  $('activity').classList.toggle('busy',count>0)
  $('activity').classList.toggle('issues',!count&&queue.some(j=>j.state==='failed'))
}
function updateActivity(){
  activityBadge()
  if($('managerSection')&&manager.available&&!manager.applying)managerControls($('managerSection'))
  if(activePanel==='activity')activity(true)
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
function activity(same=false){
  const y=$('content').scrollTop
  const body=panel('activity',t('다운로드','Downloads'),null,same)
  if(!host){nativeHint(body);return}
  const controls=flex(button(t('폴더 열기','Open folder'),()=>send('showDownload')),button(t('저장 위치 변경','Change folder'),()=>settings('paths'),'link'))
  body.append(controls)
  if(!queue.length&&!prefs.history.length)body.append(hint(t('아직 받은 파일이 없습니다. 플러그인 상세 화면에서 다운로드할 수 있습니다.','No downloads yet. Open a plugin to see available packages.')))
  if(queue.length){
    const pending=box(t('대기열','Queue'),body)
    for(const job of queue){
      const row=el('div','job')
      const title=job.name+'  '+versionText(job.version)
      if(job.state==='failed'||job.state==='cancelled'){
        const again=button(t('다시 시도','Retry'),()=>{
          job.state='waiting';job.error='';job.bytes=0
          updateActivity();pump()
        })
        again.disabled=isInQueue(job.file)||['hash','changed'].includes(job.error)
        const dismiss=iconButton('close',t('목록에서 빼기','Dismiss'),()=>{queue=queue.filter(j=>j!==job);updateActivity()})
        row.append(line(title,flex(again,dismiss),errorMessage(job.error||'cancelled')))
      }else{
        const cancel=button(t('취소','Cancel'),()=>cancelJob(job))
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
      row.append(el('p','path',TPM.githubFile(job.file.url)));pending.append(row)
    }
    if(queue.filter(j=>['waiting','running'].includes(j.state)).length>1)
      pending.append(button(t('모두 취소','Cancel all'),()=>{for(const item of queue)cancelJob(item)},'link'))
  }
  if(prefs.history.length){
    const done=box(t('다운로드 완료','Downloaded'),body)
    done.append(hint(t('폴더 아이콘으로 파일을 찾아 설치해 주세요. 최근 20개까지 기록합니다.','Use the folder icon to locate the installer. The last 20 downloads are shown.')))
    const help=el('details','notes')
    help.append(el('summary','',t('설치와 재스캔 안내','Installation and scanning')),
      hint(t('DAW에서 프로젝트를 저장하고 종료한 뒤 제작자의 설치 설명을 따라 주세요. 운영체제가 신뢰할 수 없는 파일이라고 경고하면 실행을 멈추고 배포처를 확인하세요.','Save your session and close your DAW. Follow the publisher’s instructions. If the OS warns that a file is untrusted, stop and check its source.')),
      hint(env.os==='mac'?t('DMG는 마운트 후 내부 설명을 확인하고, ZIP은 먼저 압축을 풀어 주세요. AU와 VST3는 서로 다른 폴더를 사용합니다.','Open DMG images to see their contents or extract ZIP archives. AU and VST3 use separate folders.'):
        t('ZIP은 먼저 압축을 풀고 설치 프로그램이나 설명서가 있는지 확인하세요. 직접 복사하는 방식이면 .vst3 폴더 전체 또는 .clap 파일을 형식에 맞는 폴더에 넣어 주세요.','Extract the ZIP and look for a setup program or instructions. For manual installs, copy the complete .vst3 bundle or .clap file into the matching folder.')),
      hint(t('앱에서 버전을 다시 확인한 뒤 DAW의 플러그인 목록도 갱신해 주세요.','Check the version here, then refresh the plugin list in your DAW.')))
    if(env.os==='win'){
      help.append(hint(t('구형 VST2는 제작자가 지정한 플러그인 DLL과 필요한 파일을 함께 설치하세요.','For VST2, follow the publisher’s instructions for the plug-in DLL and any required files.')))
      if(env.standard.length)help.append(hint(t('이 기기의 VST3 · CLAP · VST2 기본 검색 경로','Standard VST3, CLAP and VST2 folders on this PC')),...env.standard.map(path=>el('p','path',path)))
      help.append(button(t('검색 폴더 설정','Configure scan folders'),()=>settings('paths'),'link'))
    }
    done.append(help)
    const scan=button(scanning?t('스캔 중…','Scanning…'):t('설치 후 다시 스캔','Rescan after installation'),()=>{
      closePanel();go('mine');send('scan')
    },'action primary')
    scan.disabled=scanning;done.append(scan)
    for(const item of prefs.history){
      const card=el('div','job')
      const show=iconButton('folder',t('현재 폴더에서 보기','Reveal in current folder'),()=>revealPackage(item))
      const details=el('details','notes')
      show.disabled=!!item.folder&&item.folder!==env.download
      if(show.disabled)label(show,t('저장 위치가 변경되었습니다.','Download folder changed.'))
      details.append(el('summary','',t('파일 정보 · SHA-256','File info · SHA-256')),el('p','path',item.folder||env.download),el('p','hash',item.hash))
      const plugin=groupsByID.get(item.product)
      const seen=plugin?.installs?.filter(i=>TPM.cmp(i.version,item.version)===0)||[]
      const labelText=seen.length?t('설치 확인 · ','Installed · ')+TPM.unique(seen.map(i=>i.format)).join(' / '):t('설치 미확인','Not detected')
      if(seen.length)details.append(hint(t('같은 버전으로 감지한 모듈','Modules detected at this version')),...TPM.unique(seen.map(i=>i.name+' · '+i.format)).map(name=>el('p','path',name)))
      const status=el('p','muted'+(seen.length?' positive':''),labelText)
      card.append(line(item.name+'  '+versionText(item.version),show,dateText(item.date)+'  ·  '+byteText(item.bytes)),status,el('p','path',item.file),details)
      done.append(card)
    }
    done.append(button(t('기록만 지우기','Clear history only'),()=>{
      prefs.history=[];save();activity(true);notify(t('파일은 삭제하지 않았습니다.','Files kept on disk.'))
    },'link'))
  }
  if(same)$('content').scrollTop=y
}
