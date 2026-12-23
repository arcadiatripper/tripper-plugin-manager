'use strict'
const panelNames={general:['일반','General'],paths:['폴더','Folders'],updates:['업데이트','Updates'],about:['정보','About']}
let panelPage='general',detailID=''
function panel(id,title,back=null,same=false){
  const dialog=$('modal')
  if(!dialog.open)focusAfter=rememberFocus()
  if(!back&&activePanel===id&&(same||id==='settings'||id==='detail'))back=backTo
  if(!back&&activePanel==='activity'&&(id==='settings'||id==='detail')){
    const file=featuredDownload,y=$('content').scrollTop
    back=()=>{activity(false,file);$('content').scrollTop=y}
  }else if(!back&&activePanel==='detail'&&id==='settings'){
    const plugin=detailID
    back=()=>detail(plugin)
  }
  $('toast').hidden=true;$('modalStatus').hidden=true
  $('modalTitle').textContent=title
  $('content').replaceChildren()
  $('back').hidden=!back;backTo=back
  if(!same)$('content').scrollTop=0
  activePanel=id;dialog.dataset.panel=id
  if(!dialog.open)dialog.showModal()
  if(!same)$('close').focus({preventScroll:true})
  return $('content')
}
function closePanel(){
  if(!$('modal').open)return
  $('modal').close()
  activePanel='';backTo=null
  focusAfter?.();focusAfter=null
}
function keepPanelState(same){
  const body=$('content')
  if(!same)return ()=>{}
  const y=body.scrollTop
  const active=body.contains(document.activeElement)?document.activeElement:null
  const open=new Set(Array.from(body.querySelectorAll('details[open]'),d=>d.dataset.file||d.className))
  const file=active?.closest('.download-card')?.dataset.file
  const control=file&&['scan-again','open-package','show-file','scan-help'].find(c=>active.classList.contains(c))
  return ()=>{
    for(const d of body.querySelectorAll('details'))if(open.has(d.dataset.file||d.className))d.open=true
    let target=active?.id?$(active.id):null
    if(control){
      const card=Array.from(body.querySelectorAll('.download-card')).find(d=>d.dataset.file===file)
      target=card?.querySelector('.'+control)
    }
    if(target&&!target.disabled)target.focus({preventScroll:true})
    body.scrollTop=y
  }
}
function box(title,parent){
  const section=el('section','section')
  section.append(el('h3','',title));parent.append(section)
  return section
}
function flex(...items){
  const row=el('div','flex');row.append(...items.filter(Boolean));return row
}
function line(title,control,note=''){
  const row=el('div','setting')
  const desc=el('div','setting-text');desc.append(el('strong','',title))
  if(note)desc.append(hint(note))
  row.append(desc,control)
  return row
}
function selector(name,value,choices,change,disabled=false){
  const control=el('select','picker')
  options(control,choices,value,name)
  control.disabled=disabled;control.onchange=()=>change(control.value)
  return control
}
function prefSelect(key,name,choices,disabled=false){
  const control=selector(name,prefs[key],choices,value=>{
    prefs[key]=value
    if(key==='platform'&&!$('os').hidden)platform=value
    if(key==='format'&&!$('format').hidden)format=value
    save();render()
    if(key==='language'){settings(panelPage,true);$('setting-language').focus()}
    if(key==='frequency')$('scheduleHint').textContent=scheduleHint()
  },disabled)
  control.id='setting-'+key
  return control
}
function switcher(key,name,note){
  const input=el('input','switch')
  input.type='checkbox';input.checked=prefs[key];input.id='setting-'+key
  input.setAttribute('role','switch')
  input.onchange=()=>{prefs[key]=input.checked;save();applyPrefs()}
  label(input,name)
  return line(name,input,note)
}
function settings(which='general',same=false){
  const restoreState=keepPanelState(same)
  panelPage=which
  const body=panel('settings',t('설정','Settings'),null,same)
  const tabs=el('div','settings-tabs')
  for(const [key,text] of Object.entries(panelNames)){
    const b=button(t(...text),()=>{settings(key);$('pane-'+key).focus({preventScroll:true})},'sub-tab')
    b.id='pane-'+key;b.setAttribute('aria-pressed',String(which===key))
    tabs.append(b)
  }
  body.append(tabs)
  if(which==='general'){
    const view=box(t('화면','Appearance'),body)
    view.append(line(t('언어','Language'),prefSelect('language',t('언어','Language'),{ko:'한국어',en:'English'})),
      line(t('테마','Theme'),prefSelect('theme',t('테마','Theme'),{light:t('라이트','Light'),dark:t('다크','Dark'),system:t('시스템 설정','System')})),
      switcher('compact',t('목록 간격 좁게','Compact rows')),
      switcher('flat',t('상단 투명 효과 줄이기','Reduce transparency')))
    const library=box(t('시작할 때 적용할 필터','Default filters'),body)
    library.append(line(t('운영체제','Operating system'),prefSelect('platform',t('운영체제','Operating system'),{...systems,all:t('모든 OS','All systems')})),
      line(t('플러그인 형식','Plugin format'),prefSelect('format',t('플러그인 형식','Plugin format'),formatOptions())))
    const restore=button(t('화면 및 필터 초기화','Reset appearance and filters'),()=>{
      Object.assign(prefs,{theme:'light',flat:false,compact:false,sort:'featured',expanded:true,platform:'all',format:'all'})
      save();clearFilters();settings(which,true)
      notify(t('화면 및 필터를 초기화했습니다.','Appearance and filters reset.'))
    },'link')
    body.append(restore)
  }else if(which==='paths')pathSettings(body)
  else if(which==='updates')releaseSettings(body)
  else about(body)
  restoreState()
}
function nativeHint(body){
  body.append(hint(t('이 기능은 Mac과 Windows 앱에서 사용할 수 있습니다.','Available in the Mac and Windows desktop apps.')))
}
function showScanFolders(){
  settings('paths')
  const target=$('scanFolders')
  if(target){
    target.tabIndex=-1
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'start'})
  }
}
function pathSettings(body){
  const download=box(t('다운로드 위치','Download folder'),body)
  if(!host){nativeHint(download);return}
  const change=button(t('변경','Change'),()=>send('choose',{id:'download'}))
  change.id='downloadChange'
  const reset=button(t('기본 위치로','Restore default'),()=>send('defaultDownload'),'link')
  reset.hidden=!env.changed
  change.disabled=reset.disabled=hasPending()
  download.append(el('div','path',env.download),flex(change,button(t('폴더 열기','Open folder'),()=>send('showDownload')),reset))
  download.append(hint(hasPending()?t('진행 중인 다운로드가 끝나면 변경할 수 있습니다.','Wait for the download queue to finish before changing this folder.'):
    t('설치 파일을 저장하는 위치입니다. 플러그인 설치 경로는 제작사의 설치 프로그램에서 지정합니다.','This folder stores downloads. The publisher’s installer controls the installation path.')))
  download.append(switcher('scanOnReturn',t('설치 후 자동 스캔','Rescan after installation'),
    t('다운로드한 파일이나 폴더를 열고 앱으로 돌아오면 설치 여부를 확인합니다.','Check for installed plug-ins when you return after opening a download or its folder.')))
  const custom=box(t('추가 검색 폴더','Additional plugin folders'),body)
  custom.id='scanFolders'
  for(const [i,path] of env.folders.entries()){
    const row=el('div','setting')
    row.append(el('span','path',path),button(t('목록에서 빼기','Remove'),()=>send('removeRoot',{id:String(i)}),'link'))
    custom.append(row)
  }
  const add=button(t('+ 폴더 추가','+ Add folder'),()=>send('choose',{id:'scan'}))
  add.disabled=env.folders.length>=12
  const scan=button(scanning?t('스캔 중…','Scanning…'):t('다시 스캔','Rescan'),()=>send('scan'),'link')
  scan.disabled=scanning
  custom.append(flex(add,scan),hint(t('플러그인이 있는 폴더만 추가해 주세요. 목록에서 빼도 파일은 그대로 남습니다.','Choose only plugin folders. Removing a folder from this list leaves all files intact.')))
  const standard=box(t('기본 검색 폴더','Standard folders'),body)
  const fold=el('details','paths')
  fold.append(el('summary','',t('기본 경로 ','Default paths · ')+env.standard.length+t('곳','')))
  for(const path of env.standard)fold.append(el('p','path',path))
  standard.append(fold,hint(env.os==='mac'?'AU · VST3 · CLAP · VST':'VST3 · CLAP · VST (.dll)'))
  if(warnings.length||scanError){
    const note=box(t('스캔 경고','Scan warnings'),body)
    if(scanError)note.append(hint(t('마지막 스캔을 완료하지 못했습니다. 위에서 다시 스캔해 주세요.','The last scan failed. Choose Rescan above to try again.')))
    for(const w of TPM.unique(warnings))
      note.append(hint(w==='limit'?t('검색 한도에 도달했습니다. 더 작은 폴더를 선택해 주세요.','Scan limit reached. Choose a smaller folder.'):t('읽을 수 없는 위치 · ','Could not read · ')+w))
  }
  const exportBox=box(t('설치 목록','Installation inventory'),body)
  exportBox.append(hint(t('제품과 모듈 이름, 제작자, 형식, 설치 범위와 버전을 저장합니다. 배포본과 일치하면 파일에 적힌 버전도 따로 표시합니다. 개인 폴더 경로는 제외합니다.','Includes product and module names, publisher, format, scope and versions. Release matches also show the original file version. Personal paths are excluded.')))
  const csv=button(t('CSV로 저장','Save CSV'),exportCSV);csv.disabled=!installed?.length
  exportBox.append(csv)
}
function firstReleaseControl(parent){
  if(!host||feeds.grain||grainListed())return
  const input=el('input','switch')
  input.id='setting-watchGrain';input.type='checkbox'
  input.setAttribute('role','switch')
  input.checked=prefs.watchGrain;input.disabled=checking
  input.onchange=()=>watchGrain(input.checked)
  const title=t('flipper 첫 정식판 알림','Watch for the first stable flipper release')
  label(input,title)
  parent.append(line(title,input,t('켜면 지금 GitHub에서 공개 여부를 확인합니다. 이후에는 설정한 확인 주기를 따릅니다.','Check the public GitHub release now, then follow your update schedule.')))
}
function managerNotice(){
  let notice=$('managerNotice')
  if(!host||!manager.available){notice?.remove();return}
  if(!notice){
    notice=button('',()=>settings('updates'),'manager-notice')
    notice.id='managerNotice'
    notice.setAttribute('aria-live','polite')
    $('rows').before(notice)
  }
  const title=manager.applying?t('매니저 업데이트 중…','Updating manager…'):t('매니저 업데이트가 있습니다','Manager update available')
  notice.replaceChildren(el('strong','',title),el('span','',t('자세히 보기','View details')+'  →'))
}
function managerControls(section){
  section.replaceChildren(el('h3','',t('매니저 업데이트','Manager update')))
  const current=env.managerVersion||TPM.version
  const build=n=>Number.isInteger(n)?t('빌드 ','Build ')+n:''
  const here=build(env.managerBuild)
  const next=manager.available?(manager.version===current?build(manager.build):manager.version):''
  const title='tripper plugin manager  '+current+(here?' · '+here:'')+(next?' → '+next:'')
  const pending=hasPending()
  const status=manager.busy?t('새 버전을 확인하고 있습니다.','Checking for updates…'):
    manager.installing?t('파일을 확인한 뒤 매니저를 다시 엽니다.','Verifying files before reopening the manager…'):
    manager.applying?manager.cancelling?t('취소 중…','Cancelling…'):t('업데이트를 받는 중입니다.','Downloading the update…'):
    manager.available?pending?pluginJob?.busy?t('플러그인 설치가 끝나면 매니저를 업데이트할 수 있습니다.','Wait for plug-in installation to finish.'):
    t('플러그인 다운로드가 끝나면 업데이트할 수 있습니다.','Wait for your plug-in downloads to finish.'):
    byteText(manager.size)+t(' · 확인 후 매니저만 다시 엽니다.',' · Only the manager restarts after confirmation.'):
    manager.older&&!manager.checkError?t('설치된 버전이 업데이트 공지보다 최신입니다.','Your installed version is newer than the update notice.'):
    manager.version&&!manager.checkError?t('최신 버전입니다.','Up to date.'):t('이 앱의 새 버전을 확인합니다.','Check for a new version of this app.')
  let action
  if(manager.applying){
    action=button(t('취소','Cancel'),()=>{
      if(manager.installing||manager.cancelling)return
      manager.cancelling=true;send('cancelManager');managerControls(section)
    })
    action.disabled=!!manager.cancelling
    action.hidden=!!manager.installing
  }else if(manager.available){
    action=button(t('업데이트','Update'),applyManager,'action primary')
    action.disabled=pending
  }else{
    action=button(manager.busy?t('확인 중…','Checking…'):t('업데이트 확인','Check for updates'),checkManager)
    action.disabled=!!manager.busy
  }
  action.id='managerAction'
  section.append(line(title,action,status))
  if(env.portable&&env.os==='win'&&manager.available&&!manager.applying)
    section.append(hint(t('현재 EXE의 이름과 위치를 유지합니다. 직접 업데이트하려면 매니저를 닫고 새 EXE로 교체하세요.',
      'The EXE keeps its name and location. To update manually, quit the manager and replace the EXE.')))
  if(manager.applying&&!manager.installing){
    const bar=el('progress'),count=el('span','value',byteText(manager.bytes)+' / '+byteText(manager.size))
    bar.id='managerProgress';count.id='managerBytes'
    bar.max=manager.size;bar.value=manager.bytes
    label(bar,t('매니저 다운로드','Manager download'))
    section.append(flex(bar,count))
  }
  if(manager.error||manager.checkError){
    const error=el('p','warning-text',errorMessage(manager.error||manager.checkError))
    error.setAttribute('role','alert')
    section.append(error,flex(manager.available&&button(t('다시 확인','Check again'),checkManager,'link'),
      external(t('홈페이지에서 받기','Download from website'),'https://arcadiatripper.com/'+t('ko','en')+'/updater/')))
  }
}
function scheduleHint(){
  if(prefs.frequency==='manual')return t('직접 확인할 때만 매니저와 플러그인의 새 버전을 조회합니다.','Check for new releases only when you request it.')
  if(prefs.frequency==='startup')return t('앱을 열 때마다 매니저와 플러그인의 새 버전을 확인합니다.','Check for manager and plug-in updates each time the app opens.')
  return t('마지막 확인 후 24시간이 지나 앱을 열면 새 버전을 확인합니다.','Check for updates when you open the app at least 24 hours after the last check.')
}
function releaseSettings(body){
  if(host){
    const managerBox=el('section','section')
    managerBox.id='managerSection'
    managerControls(managerBox)
    body.append(managerBox)
  }
  const source=box(t('배포 정보','Releases'),body)
  if(!host)nativeHint(source)
  source.append(line(t('자동 확인','Check automatically'),prefSelect('frequency',t('자동 확인','Check automatically'),{
    daily:t('하루 한 번','Once a day'),startup:t('앱을 열 때마다','At startup'),manual:t('수동','Manually')},!host)))
  const timing=hint(scheduleHint());timing.id='scheduleHint';source.append(timing)
  for(const [id,name] of Object.entries(feedNames)){
    const c=checks[id]||{}
    const text=c.at?dateText(c.at):t('기본 목록 · ','Bundled · ')+dateText()
    const status=el('span','value'+(c.error?' warning-text':''),c.busy?t('확인 중…','Checking…'):text)
    const extra=c.error?sourceError(c):id==='oas'?feeds.oas.length+t('개 항목',' entries'):
      id==='grain'&&!feeds.grain?t('첫 정식판 대기 중','Awaiting the first stable release'):versionText(feeds[id].version)
    const retry=button(t('재시도','Retry'),()=>checkNow(false,id),'link')
    retry.disabled=checking
    source.append(line(name,c.error?flex(status,retry):status,extra))
  }
  firstReleaseControl(source)
  const check=button(checking?t('확인 중…','Checking…'):t('모두 확인','Check all'),()=>checkNow(),'action primary')
  check.id='checkNow';check.disabled=!host||checking
  source.append(check)
  const pairs=Object.entries(prefs.ignored)
  if(!pairs.length)return
  const skipped=box(t('건너뛴 버전','Skipped versions'),body)
  for(const [id,v] of pairs){
    const p=groupsByID.get(id)
    skipped.append(line(p?.name||id,button(t('다시 알림','Restore'),()=>{
      delete prefs.ignored[id];save();regroup();render();settings('updates',true)
    }),versionText(v)))
  }
}
function about(body){
  const about=box('tripper plugin manager',body)
  const build=Number.isInteger(env.managerBuild)?' · '+t('빌드 ','Build ')+env.managerBuild:''
  about.append(el('p','value','v'+TPM.version+build+'  ·  '+(host?[systems[env.os],env.system,env.arch].join(' '):t('브라우저 미리보기','Browser preview'))))
  const report=button(t('버그 제보','Report a bug'),()=>openReport(true),'link')
  report.id='aboutReport'
  about.append(flex(host&&button(t('매니저 업데이트','Manager update'),()=>settings('updates'),'link'),report))
  about.append(hint(env.os==='mac'&&env.installer?
    t('flipper 베타는 여기서 설치하거나 업데이트할 수 있습니다. 수동 다운로드와 다른 제품은 직접 설치하세요.','Install or update the flipper beta here. Manual downloads and other products require separate installation.'):
    env.os==='win'&&env.installer?
    t('flipper의 Windows VST3는 설치 또는 업데이트를 선택하면 자동으로 설치됩니다. 수동 다운로드와 다른 제품은 직접 설치하세요.','Choose Install or Update for flipper VST3 on Windows. Manual downloads and other products require separate installation.'):
    t('오픈소스 악기와 이펙트를 찾고 설치한 버전을 관리합니다. 받은 파일은 직접 설치하세요.','Discover open-source instruments and effects and track installed versions. Install downloaded files manually.')))
  const privacy=box(t('개인정보와 네트워크','Privacy and network'),body)
  privacy.append(hint(t('폴더 경로, 설치 정보, 즐겨찾기와 기록은 기기에서만 처리합니다. 업데이트를 확인할 때는 Open Audio Stack과 GitHub에 공개 자료만 요청합니다. 별도의 계정이나 이용 추적이 없습니다.','Paths, inventory, favorites and history stay on this device. Checks request only public data from Open Audio Stack and GitHub. No account or analytics.')))
  privacy.append(hint(t('버그 제보는 동의 후 전송을 누를 때만 Google 설문지로 보냅니다. 이메일과 표시된 환경 정보는 선택 사항입니다.','Reports go to Google Forms after you agree and press Send report. Email and the displayed system details are optional.')))
  const credits=box(t('출처 및 라이선스','Sources and licenses'),body)
  credits.append(flex(external('Open Audio Stack','https://github.com/open-audio-stack/open-audio-stack-registry'),external('LINE Seed','https://seed.line.me/')))
  if(env.os==='win'&&env.portable)credits.append(button(t('앱과 글꼴 라이선스 전문','App and font license texts'),()=>send('licenses'),'link'))
  credits.append(hint(t('목록 데이터는 CC0, LINE Seed KR 글꼴은 SIL OFL 1.1로 제공됩니다. 개별 플러그인의 배포 조건은 제작자 페이지에서 확인해 주세요. 목록의 아이콘은 제품 유형을 나타냅니다.','Registry data is CC0. LINE Seed KR is licensed under SIL OFL 1.1. Each plugin has its own terms. List icons represent categories.')))
  const keys=box(t('단축키','Keyboard shortcuts'),body)
  const mod=env.os==='mac'||!env.os&&/Mac/.test(navigator.platform)?'⌘':'Ctrl'
  keys.append(line(t('검색','Search'),el('kbd','',mod+' F')),
    line(t('목록 이동','Browse results'),el('kbd','','↑  ↓')),
    line(t('선택한 항목 열기','Open selection'),el('kbd','','Enter')),
    line(t('설정','Settings'),el('kbd','',mod+' ,')),line(t('닫기','Close'),el('kbd','','Esc')))
}
function exportCSV(){
  if(!host||!installed?.length){notify(t('저장할 설치 정보가 없습니다.','No inventory to export.'));return}
  send('export',{text:TPM.csv(groups.mine)})
}
function pluginDescription(p){
  if(p.legacy)return t('이전 flipper grain 테스트판입니다. 현재 flipper의 업데이트 대상에서 제외됩니다.','This earlier flipper grain test build is excluded from flipper updates.')
  return t(p.descriptionKo||p.description,p.description)||''
}
function notesFor(p){
  if(!isGrain(p))return p.notes
  if(p.notice)return p.notice[prefs.language]
  const text=(p.notes||'').replaceAll('\r','')
  const match=text.match(/^## 한국어\s+([\s\S]+?)\n## English\s+([\s\S]+?)(?:\n## |$)/)
  return match?t(match[1].trim(),match[2].trim()):text
}
function detail(id,same=false){
  const p=groupsByID.get(id)
  if(!p){closePanel();return}
  const restoreState=keepPanelState(same)
  const prior=same&&detailID===id?$('matchQuery'):null
  const recipe=selectedFiles(p).length||pluginJob?.busy&&pluginJob.product===p.id?installRecipe(p):null
  detailID=id
  const body=panel('detail',p.name,null,same)
  const meta=el('div','summary')
  meta.append(el('b','',p.author||typeName(p.type)),hint([typeName(p.type),p.license?.toUpperCase(),platformText(p)].filter(Boolean).join('  /  ')))
  body.append(flex(art(p),meta,starButton(p)))
  // Keep the action, available version and important notices above long
  // descriptions and lists of previously installed formats.
  const description=document.createDocumentFragment()
  const desc=pluginDescription(p)
  if(desc)description.append(el('p','description',desc))
  if(!isGrain(p)&&!p.local&&prefs.language==='ko'&&p.description){
    if(p.descriptionKo){
      const original=el('details','notes original')
      original.append(el('summary','','원문 설명'),el('p','',p.description))
      description.append(original)
    }else description.append(hint('공개 목록의 원문입니다. 한국어 요약은 아직 준비 중입니다.'))
  }
  if(p.beta&&!recipe)body.append(el('div','callout',env.os==='win'?
    t('0.9.0 Beta는 서명되지 않은 Windows 패키지입니다.','0.9.0 Beta for Windows is unsigned.'):
    t('0.9.0 Beta는 Apple 공증 전입니다.','0.9.0 Beta for Mac is not notarized.')))
  if(!p.local&&!p.pending){
    const source=p.beta?t('공개 베타','Public beta'):p.official?t('제작사 정식판','Official release'):t('공개 목록 버전','Registry version')
    const release=box(source+'   '+versionText(p.version),body)
    const extra=document.createDocumentFragment()
    if(recipe){
      release.id='installSection'
      release.firstChild.append(el('span','tag',(env.os==='mac'?'macOS · AU · VST3 · App · ':'Windows x64 · VST3 · ')+byteText(recipe.size)))
    }
    const releaseID=isGrain(p)?'grain':p.id===TPM.ids.surge?'surge':p.id===TPM.ids.dexed?'dexed':'oas'
    if(!p.beta)extra.append(hint([p.official?'GitHub Releases':'Open Audio Stack',p.date,t('확인 ','Checked ')+dateText(checks[releaseID]?.at)].filter(Boolean).join('  ·  ')))
    if(!p.official&&!p.verified)release.append(el('p','warning-text',t('공개 목록의 검증이 끝나지 않아 버전 비교와 파일 받기를 보류했습니다.','Pending registry verification. Version checks and downloads are unavailable.')))
    const note=checks[releaseID]?.error
    if(note)release.append(el('p','warning-text',(note==='rate'?sourceError(checks[releaseID])+' ':'')+t('최근 확인에 실패해 저장된 정보를 표시합니다.','The last check failed. Showing saved data.')))
    if(p.notes||p.notice){
      const details=el('details','notes')
      const important=p.notice?.important&&p.state==='update'
      details.open=!!important
      details.append(el('summary','',important?t('중요 업데이트','Important update'):t('변경 사항','Release notes')),el('p','',notesFor(p)))
      if(important)release.append(details)
      else extra.append(details)
    }
    const options=flex()
    const files=selectedFiles(p)
    const match=TPM.compatible(p,env)
    const mixed=p.state==='mixed'||p.state==='ahead'
    const wrongOS=platform!=='all'&&platform!==env.os
    const wrongFormat=format!=='all'&&!files.length&&TPM.packagesFor(p,env).length
    if(p.state==='update'&&!recipe){
      const older=p.installs.filter(i=>TPM.compareInstallation(i,p,env)===-1)
      if(older.length)release.append(hint(t('업데이트 대상 · ','Updating · ')+TPM.unique(older.map(i=>i.format+' '+versionText(i.version))).join('  ·  ')))
    }
    if(recipe&&!mixed){
      installControls(release,options,p,recipe)
    }else if(host&&files.some(isInQueue)){
      release.append(hint(t('이 파일은 이미 대기열에 있습니다.','This download is already in the queue.')))
      options.append(button(t('진행 상황 보기','Show progress'),()=>activity(),'action primary'))
      if(files.some(f=>!isInQueue(f)))options.append(button(t('다른 파일 받기','Download another file'),()=>review([p])))
    }else if(host&&files.length&&!mixed){
      const current=p.state==='current'
      const saved=downloadedFor(p,files)
      if(saved){
        const kind=downloadKind(saved.file)
        const result=packageResults.get(saved)
        release.append(hint(t('다운로드 완료 · ','Downloaded · ')+saved.file))
        if(result?.error==='openManually'){
          release.append(hint(handoffMessage(saved,result.error)))
          options.append(button(t('탐색기에서 파일 보기','Show in Explorer'),()=>revealPackage(saved),'action primary'))
        }else if(result&&!result.error&&canScanDownload(saved)){
          const checked=unresolvedDownload(saved)
          release.append(hint(checked?.message||handoffMessage(saved,null)))
          if(checked)release.append(checkHelp(checked))
          const scan=button(scanning?t('스캔 중…','Scanning…'):checked?t('다시 스캔','Rescan'):t('설치 후 다시 스캔','Rescan after installation'),()=>checkInstallation(saved),'action primary scan-again')
          scan.disabled=scanning||!!pluginJob?.busy
          options.append(scan,button(t('받은 파일 보기','View download'),()=>activity(false,saved)))
        }else{
          release.append(hint(!canScanDownload(saved)?manualFormatGuide(saved):nextStep(kind)))
          const run=button(downloadLabel(kind),()=>openPackage(saved),'action primary open-package')
          run.disabled=!!packageRequest||manager.applying||!!pluginJob?.busy
          options.append(run)
        }
        options.append(button(t('다시 받기','Download again'),()=>review([p])))
      }else{
        if(!p.beta&&!current)release.append(el('p','next-step',t('다운로드 후 받은 파일을 열어 설치하세요.','After downloading, open the file to install it.')))
        if(current)release.firstChild.append(el('span','tag positive',t('설치됨','Installed')))
        const title=current?t('다시 받기','Download again'):p.beta?t('베타 다운로드','Download beta'):
          p.state==='update'?t('업데이트 파일 받기','Download update'):t('다운로드','Download')
        options.append(button(title,()=>review([p]),current?'action':'action primary'))
      }
    }
    const isInstalling=pluginJob?.busy&&pluginJob.product===id
    if(!isInstalling&&p.state==='update'){
      options.append(button(isIgnored(p)?t('다시 알림','Restore update'):t('이 버전 건너뛰기','Skip this version'),()=>{
        if(isIgnored(p))delete prefs.ignored[p.id]
        else prefs.ignored[p.id]=p.version
        save();regroup();render();detail(id,true)
      }))
    }
    const url=p.official||p.url
    if(url&&!isInstalling)options.append(external(p.official?t('공식 릴리스','Official release'):t('제작자 페이지','Developer page'),url,options.childElementCount?'link':'action primary'))
    if(options.childElementCount){options.classList.add('package-options');release.append(options)}
    if(p.state==='mixed')release.append(el('p','warning-text',t('더 높거나 확인할 수 없는 버전이 함께 있습니다. 설치본을 확인해 주세요.','A newer or unconfirmed build is also installed. Review all copies.')))
    else if(mixed)release.append(el('p','warning-text',t('더 높은 버전이 설치되어 있습니다. 각 형식의 버전을 확인해 주세요.','A newer build is installed. Check the versions of each format.')))
    else if(!host)nativeHint(release)
    else if(wrongOS||wrongFormat){
      release.append(hint(wrongOS?t('선택한 운영체제가 이 기기와 다릅니다.','Your system differs from the selected platform.'):t('선택한 형식으로 받을 수 있는 파일이 없습니다.','No matching download for this format.')))
      release.append(button(t('필터 초기화','Clear filters'),()=>{clearSelections();detail(p.id,true)},'link'))
    }
    else if(!match.length)release.append(hint(t('이 기기의 OS와 CPU에 맞는 파일을 확인할 수 없습니다.','No confirmed file for this OS and CPU.')))
    else if(!files.length){
      const text=match.some(f=>f.conflict)?t('두 출처의 해시가 일치하지 않아 다운로드를 차단했습니다.','Conflicting checksums. Download blocked.'):
        match.every(TPM.unstable)?t('개발판은 앱에서 받지 않습니다.','Development builds are excluded from in-app downloads.'):
        t('검증 가능한 다운로드가 없습니다. 제작자 페이지를 확인해 주세요.','No verified package available. Check the publisher’s page.')
      release.append(hint(text))
    }else if(!recipe)release.append(hint([systems[env.os],env.arch,TPM.unique(files.flatMap(f=>f.formats)).join(' · '),files.length===1?byteText(files[0].size):''].filter(Boolean).join('  /  ')))
    release.append(extra)
    if(recipe){
      const info=el('details','notes package-source')
      info.append(el('summary','',env.os==='mac'?t('Apple 공증 전 베타 · 출처 및 SHA-256','Unnotarized beta · Source and SHA-256'):t('서명되지 않은 베타 · 출처 및 SHA-256','Unsigned beta · Source and SHA-256')),
        el('p','path',recipe.url),el('p','hash',recipe.hash))
      release.append(info)
    }
    if(p.previous?.length){
      const older=el('details','notes history')
      older.append(el('summary','',t('이전 릴리스','Earlier releases')),hint(t('이전 프로젝트 호환성을 확인할 때 참고하세요. 설치본을 바꾸기 전에 프로젝트 사본을 저장해 주세요.','For session compatibility. Back up your project before changing versions.')))
      for(const entry of p.previous)older.append(external([versionText(entry.version),entry.date].filter(Boolean).join(' · '),entry.url))
      release.append(older)
    }
    if(p.image||p.audio)release.append(flex(
      p.image&&external(t('화면 이미지','Screenshot'),p.image),
      p.audio&&external(t('데모 음원 · FLAC','Audio demo · FLAC'),p.audio)))
  }
  body.append(description)
  if(p.installs.length)installations(body,p)
  if(p.beta){
    if(host){
      const status=box(t('정식판 확인','Release checks'),body)
      firstReleaseControl(status)
      const c=checks.grain||{}
      if(c.busy)status.append(hint(t('공개 여부를 확인하고 있습니다.','Checking for a public release…')))
      else if(c.error)status.append(el('p','warning-text',sourceError(c)))
      else if(c.waiting)status.append(hint(t('아직 공개된 정식판이 없습니다.','No stable release yet.')+'  ·  '+dateText(c.at)))
      else if(grainListed())status.append(hint(t('공개 목록에 등록됐습니다. GitHub에서 정식판을 확인해 주세요.','Listed in the catalog. Check GitHub for the official release.')))
      if(feedIDs.includes('grain')){
        const check=button(t('지금 확인','Check now'),()=>checkNow(false,'grain'),'link');check.disabled=checking;status.append(check)
      }
    }
  }
  if(p.legacy)body.append(button(t('flipper 보기','View flipper'),()=>detail(TPM.ids.grain),'link'))
  else if(p.local)matchPicker(body,p,prior)
  restoreState()
}
function installations(body,p){
  const section=box(t('이 기기에 설치됨','Installed on this device'),body)
  const otherBuild=installRecipe(p)?.status==='replace'
  const versions=TPM.unique(p.installs.map(i=>i.version))
  const dup=TPM.duplicateInstalls(p)
  if(dup||versions.length>1)section.append(el('p','warning-text',dup?t('같은 형식의 설치본이 여러 위치에 있습니다.','Duplicate installations in the same format.'):t('형식별로 설치 버전이 다릅니다.','Versions differ between formats.')))
  if(!otherBuild&&p.installs.some(i=>i.matchedPackage))section.append(hint(t('파일 크기와 SHA-256이 배포본과 일치하면 배포 버전으로 비교합니다.','Modules matching a release by size and SHA-256 are compared using its release version.')))
  const suite=TPM.unique(p.installs.map(i=>TPM.clean(i.name))).length>1
  for(const entry of p.installs){
    const entryLine=el('div','install')
    if(suite)entryLine.append(el('b','',entry.name))
    const row=flex(el('span','tag',entry.format),el('b','',versionText(entry.version)))
    const comparison=TPM.compareInstallation(entry,p,env)
    const different=otherBuild&&entry.format==='VST3'
    if(different)row.append(el('span','warning-text',t('다른 빌드','Different build')))
    else if(p.version&&comparison!==null)row.append(el('span',comparison===0?'muted positive':comparison===-1?'muted':'warning-text',
      comparison===0?t('버전 일치','Up to date'):comparison===1?t('상위 버전','Newer'):'→ '+versionText(p.version)))
    else if(p.version)row.append(hint(t('비교 불가','Not comparable')))
    const control=iconButton('folder',t('폴더에서 보기','Reveal in folder'),()=>send('reveal',{id:entry.token}))
    row.append(control)
    entryLine.append(row)
    if(entry.matchedPackage&&!different){
      const file=entry.fileVersion&&TPM.cmp(entry.fileVersion,entry.version)!==0?
        t(' · 파일 표기 ',' · File version ')+versionText(entry.fileVersion):''
      entryLine.append(hint(t('배포본 일치','Release match')+file))
    }
    entryLine.append(el('p','path',entry.path));section.append(entryLine)
  }
  const linked=TPM.unique(p.installs.filter(i=>!i.matchedPackage).map(TPM.keyOf)).filter(key=>prefs.links[key]===p.id)
  for(const key of linked){
    const item=p.installs.find(i=>TPM.keyOf(i)===key)
    section.append(button(item.name+t(' 연결 해제',' · Unlink'),()=>{
      delete prefs.links[key]
      if(prefs.stars.includes(p.id)&&!prefs.stars.includes(key))prefs.stars.push(key)
      save();rebuild();render();detail(key)
    },'link'))
  }
}
function matchPicker(body,p,prior){
  const area=box(t('공개 목록과 연결','Match to the catalog'),body)
  area.append(hint(t('같은 제품인지 제작자와 이름을 확인해 주세요. 연결하면 호환되는 형식의 배포 버전을 비교합니다.','Verify both name and publisher before matching. Only compatible formats are compared.')))
  const input=el('input','plain-field')
  input.id='matchQuery';input.type='search';input.placeholder=t('목록에서 검색','Search the catalog')
  label(input,input.placeholder);input.value=prior?prior.value:p.candidate?groupsByID.get(p.candidate).name:p.name
  if(prior)input.setSelectionRange(prior.selectionStart,prior.selectionEnd,prior.selectionDirection)
  const list=el('div','matches')
  function matches(){
    list.replaceChildren()
    const terms=TPM.searchWords(input.value)
    if(!terms.length)return
    const found=groups.discover.filter(entry=>!isGrain(entry)&&terms.every(w=>entry.key.includes(w)))
      .sort((a,b)=>Number(b.id===p.candidate)-Number(a.id===p.candidate))
    if(!found.length)list.append(hint(t('일치하는 항목이 없습니다.','No match found.')))
    const cutoff=60
    for(const candidate of found.slice(0,cutoff)){
      const pick=button(t('연결','Match'),()=>{
        prefs.links[p.id]=candidate.id
        if(prefs.stars.includes(p.id))prefs.stars=TPM.unique([...prefs.stars.filter(x=>x!==p.id),candidate.id])
        save();rebuild();render();detail(candidate.id)
      })
      list.append(line(candidate.name,pick,candidate.author+'  ·  '+versionText(candidate.version)))
    }
    if(found.length>cutoff)list.append(hint(t('검색어를 더 입력하면 범위를 좁힐 수 있습니다.','Type more letters to narrow the results.')))
  }
  area.append(input,list);input.oninput=matches;matches()
}
