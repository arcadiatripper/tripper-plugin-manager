'use strict'
try{
 let passed=0
 const check=(value,message)=>{if(!value)throw Error(message);passed++}
 const click=id=>$(id).click()
 const choose=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change'))}
 const q=query=>{$('q').value=query;$('q').dispatchEvent(new Event('input'))}
 const modalText=s=>$('content').textContent.includes(s)
 const first=()=>document.querySelector('.open-row').click()
 const byText=(s,root=$('content'))=>{
  const b=Array.from(root.querySelectorAll('button')).find(node=>node.textContent===s)
  check(!!b,'missing '+s);b.click()
 }
 check($('count').textContent===String(bundled.oas.filter(p=>p.id!==TPM.ids.grain).length+1),'all')
 check(currentResults[0].id===TPM.ids.grain,'primary order')
 check(env.os===(windowsFixture?'win':'mac'),'native bridge')
 check($('shortcut').textContent===(windowsFixture?'Ctrl F':'⌘ F'),'platform shortcuts')
 check(feedIDs.includes('grain')===!!(bundled.grain||grainListed()),'public gate')
 check(!messages.some(m=>m.cmd==='feed'),'no automatic calls during QA')
 const legacyPrefs=readPrefs(JSON.stringify({style:'F',theme:'dark',stars:[TPM.ids.grain]}))
 check(!('style' in legacyPrefs)&&legacyPrefs.theme==='dark'&&legacyPrefs.stars[0]===TPM.ids.grain,'ignore old logo choices without resetting preferences')
 check($('wordmark').querySelectorAll('.descriptor span').length===2,'two-line wordmark')
 check(groups.mine.length===6,'grouped')
 click('nav-mine');check($('count').textContent==='6','mine')
 click('sort');byText('중복·버전 차이',$('sortList'));check(currentResults.length===1&&currentResults[0].name==='Dexed','cross-format differences')
 clearFilters()
 click('sort');byText('연결 후보',$('sortList'));check(currentResults.length===1&&currentResults[0].candidate==='zl-audio/zlcompressor','match suggestions')
 clearFilters()
 check($('rows').textContent.includes('<b>123</b>'),'escaped local metadata')
 click('nav-updates');check(groups.updates.length===2&&$('rows').textContent.includes('Dexed'),'updates')
 click('toggle');check($('categories').hidden,'collapse');click('toggle')
 click('nav-sampler');check(Number($('count').textContent)===groups.sampler.length&&groups.sampler.length>0,'sampler')
 q('덱스드')
 check(!currentResults.length&&$('rows').textContent.includes('전체에서 검색'),'empty category offers a wider search')
 $('rows').querySelector('.empty button').click()
 check(tab==='all'&&$('q').value==='덱스드'&&currentResults.some(p=>p.id===TPM.ids.dexed),'search all keeps the entered text')
 click('nav-discover');check($('count').textContent===String(groups.discover.length)&&groups.discover.length>300,'public')
 click('next');check(page===1,'page');click('prev');check(page===0,'prev')
 click('nav-tripper');check($('count').textContent==='1'&&groups.tripper[0].name==='flipper','tripper')
 check(groups.tripper[0].installs.length===(windowsFixture?1:2)&&groups.mine.some(p=>p.legacy&&p.installs.length===1),'both products coexist')
 click('nav-mine')
 q('플리퍼그레인');check(currentResults.length===1&&currentResults[0].id===TPM.ids.grain,'main search')
 q('flipper');check(currentResults.length===2,'legacy available')
 detail(groups.mine.find(p=>p.legacy).id)
 check(!$('content').querySelector('.matches')&&modalText('flipper 보기'),'legacy cannot be rematched')
 byText('flipper 보기');check(detailID===TPM.ids.grain,'legacy to main')
 click('close');click('nav-all')
 for(const [key,name] of [['서지','Surge XT'],['덱스드','Dexed'],['플리퍼','flipper'],['플리퍼그레인','flipper'],['오픈 소스 샘플러','flipper'],['컴프레서','ZL Compressor'],['리버브','Dragonfly Reverb']]){
  q(key);check(currentResults.some(p=>p.name===name),'search '+name)
 }
 click('nav-all')
 check(groups.all.every(p=>!!p.descriptionKo),'complete Korean snapshot')
 q('릴테이프');check(currentResults.some(p=>p.id==='chowdhury-dsp/chowtapemodel'),'Korean full-text')
 detail('chowdhury-dsp/chowtapemodel')
 check($('content').querySelector('.description').textContent.includes('릴테이프'),'native summary')
 check($('content').querySelector('.original summary').textContent==='원문 설명','original available')
 $('content').querySelector('.original summary').click()
 check($('content').querySelector('.original').open&&modalText('Sony TC-260'),'read original')
 click('close');click('lang');detail('chowdhury-dsp/chowtapemodel')
 check(!$('content').querySelector('.original')&&$('content').querySelector('.description').textContent.includes('Sony TC-260'),'English stays original')
 click('close');click('lang');clearFilters()
 click('sort');byText('이 기기에서 받기 가능',$('sortList'));check(currentResults.length>200&&currentResults.every(p=>selectedFiles(p).length),'download eligibility')
 clearFilters();choose('os','win');choose('format','VST3')
 q('플리퍼 그레인');check(currentResults.length===1,'grain windows plans')
 choose('format','AU');check(currentResults.length===0,'no grain AU for Windows')
 $('rows').querySelector('.empty button').click()
 check($('q').value==='플리퍼 그레인'&&currentResults.length===1&&format==='all','clear filters without losing query')
 clearFilters();q('ZL Compressor');first();check(!!$('content').querySelector('.history a'),'past releases');click('close')
 q('덱스드');first();check($('modal').open&&modalText(bundled.dexed.version)&&modalText('1.0.1'),'details')
 check($('content').querySelectorAll('a').length>=2,'official links')
 check([...$('content').querySelectorAll('a')].every(a=>a.href.startsWith('https://')&&a.rel.includes('noopener')),'external safety')
 check(selectedFiles(groupsByID.get(TPM.ids.dexed)).length===1,'one applicable package')
 click('close')
 choose('os',windowsFixture?'mac':'win');first();check(!modalText('다운로드')&&modalText('필터 초기화'),'other platform')
 byText('필터 초기화');check(modalText('다운로드'),'filter reset')
 check($('q').value==='덱스드','clear filters from details preserves query')
 byText('이 버전 건너뛰기');check(groups.updates.length===1,'skip');byText('다시 알림');check(groups.updates.length===2,'restore')
 $('content').querySelector('.star').click();check(groups.stars.length===1,'favorite')
 click('close');click('nav-stars');check($('count').textContent==='1','favorites')
 document.querySelector('.row .star').click();check(!groups.stars.length,'unfavorite')
 click('nav-mine');q('ZL Compressor');first();byText('연결')
 check(groups.updates.length===3,'manual match')
 byText('ZL Compressor 연결 해제');check(groups.updates.length===2,'unmatch')
 $('matchQuery').value='ZL';$('matchQuery').focus();$('matchQuery').setSelectionRange(1,2)
 receive('inventory',{items:inventoryFixture,warnings:[]})
 check($('matchQuery').value==='ZL'&&document.activeElement===$('matchQuery')&&$('matchQuery').selectionStart===1,'scan keeps the match query, selection and focus')
 click('close');byText('CSV 저장',$('hint'));check(!messages.at(-1).text.includes('Example\\')&&!messages.at(-1).text.includes('/Example/'),'CSV privacy')
 click('nav-all');q('덱스드')
 document.querySelector('.open-row').focus();first()
 receive('inventory',{items:inventoryFixture,warnings:[]})
 click('close')
 check(document.activeElement===document.querySelector('.open-row'),'closing after inventory refresh restores the plugin row')
 click('nav-all');choose('os','win');choose('format','AU')
 check(!currentResults.length,'independent filters')
 clearFilters();click('sort');byText('이름순',$('sortList'));check(prefs.sort==='name','sort')
 prefs.sort='featured';click('gear');check(activePanel==='settings','settings')
 check(!$('setting-style')&&!modalText('로고 스타일'),'no wordmark selector')
 choose('setting-theme','dark');check(document.documentElement.dataset.theme==='dark','theme')
 choose('setting-theme','light');click('setting-compact');check(document.body.classList.contains('compact'),'compact')
 click('setting-compact');click('setting-flat');check(document.body.classList.contains('flat'),'transparent');click('setting-flat')
 click('pane-paths');check(modalText('Synths'),'additional folder')
 byText('목록에서 빼기');check(messages.at(-1).cmd==='removeRoot','remove')
 click('pane-updates');choose('setting-frequency','manual')
 check($('scheduleHint').textContent.includes('직접 확인')&&!modalText('24시간'),'manual schedule explanation')
 click('checkNow')
 check(checking&&messages.filter(m=>m.cmd==='feed').length===feedIDs.length,'sources')
 check(manager.busy&&messages.filter(m=>m.cmd==='checkManager').length===1,'check also requests the manager')
 fakeEvent('manager',{error:'signature'})
 check(!manager.busy&&modalText('서명')&&!$('managerNotice')&&checking,'manager verification independent from catalog')
 click('managerAction')
 fakeEvent('manager',{version:'0.2.1',build:28,size:1234567,available:true})
 check(modalText('빌드 27 → 빌드 28'),'distinguish a same-version update')
 check(modalText('EXE의 이름과 위치')===windowsFixture,'portable advice belongs only on Windows')
 check(errorMessage('location').includes('EXE')===windowsFixture,'manual EXE recovery belongs only on Windows')
 check($('managerNotice')&&!messages.some(m=>m.cmd==='applyManager'),'manager available without auto-install')
 click('close');click('managerNotice')
 check(panelPage==='updates'&&modalText('매니저 업데이트'),'manager shortcut')
 queue.push({state:'waiting'})
 applyManager()
 check(!manager.applying,'plug-in downloads block manager restart')
 queue=[]
 click('managerAction')
 check(manager.applying&&JSON.stringify(messages.at(-1))==='{"cmd":"applyManager"}','native-only package selection')
 fakeEvent('managerProgress',{bytes:65536})
 check($('managerProgress').value===65536,'manager progress')
 click('managerAction')
 check(messages.at(-1).cmd==='cancelManager','cancel self-update only')
 fakeEvent('managerDone',{error:'cancelled'})
 check(manager.available&&!manager.applying&&$('managerNotice'),'retry after cancel')
 click('managerAction');fakeEvent('managerProgress',{installing:true})
 check(manager.installing&&$('managerAction').hidden,'do not interrupt file swap')
 fakeEvent('managerDone',{error:'install'})
 check(modalText('홈페이지에서 받기'),'manual recovery')
 if(windowsFixture){
   settings('about');byText('앱과 글꼴 라이선스 전문')
   check(messages.at(-1)?.cmd==='licenses','bundled license reader')
   settings('updates')
 }
 checkManager()
 fakeEvent('manager',{version:'0.2.1',size:1234567,available:false})
 check(!$('managerNotice')&&modalText('최신 버전입니다.'),'current version suppresses notice')
 checkManager()
 fakeEvent('manager',{version:'0.2.0',size:1234567,available:false,older:true})
 check(!$('managerNotice')&&modalText('업데이트 공지보다 최신')&&!manager.checkError,'manual installation before announcement')
 check(errorMessage('tls').includes('TLS')&&errorMessage('dns').includes('DNS'),'connection errors are distinguishable')
 for(const id of feedIDs)receive('feed',{id,text:id==='oas'?'{"version":"1.0"}':'{}'})
 check(!checking&&checks.oas.error&&feeds.oas.length===bundled.oas.length,'bad cache')
 const requestCount=messages.length
 checkNow(false,'surge')
 check(messages.length===requestCount+1&&messages.at(-1).id==='surge'&&checks.surge.busy,'single retry')
 fakeEvent('feed',{id:'surge',error:'timeout'})
 check(!checking&&checks.surge.error==='timeout'&&checks.oas.error==='schema','independent sources')
 const releasesBeforeLimit=['dexed','surge'].map(id=>feeds[id])
 const limitedFiles=()=>['dexed','surge'].map(id=>selectedFiles(groupsByID.get(TPM.ids[id]))[0])
 const priorFiles=limitedFiles()
 for(const id of ['dexed','surge']){
   checkNow(false,id)
   fakeEvent('feed',{id,error:'rate'})
 }
 check(!checking&&modalText('요청 한도')&&modalText('재시도')&&!manager.checkError,'provider limit is distinct from manager failure')
 check(feeds.dexed===releasesBeforeLimit[0]&&feeds.surge===releasesBeforeLimit[1],'rate limit preserves existing releases')
 check(limitedFiles().every((f,i)=>f?.url&&f.url===priorFiles[i].url&&f.hash===priorFiles[i].hash&&f.size===priorFiles[i].size),'verified package details survive throttling')
 const until=Date.now()+125000
 checkNow(false,'dexed')
 fakeEvent('feed',{id:'dexed',error:'rate',retryAt:until})
 check(!checking&&modalText('GitHub 요청 한도')&&modalText('이후 다시 확인'),'localized retry date')
 const atLimit=messages.length
 checkNow(false,'surge')
 check(!checking&&messages.length===atLimit&&checks.surge.retryAt===until,'shared quota respected on manual retry')
 checkNow(false)
 check(checking&&messages.slice(atLimit).filter(m=>m.cmd==='feed').length===1&&checks.oas.busy&&manager.busy,'registry and manager still available')
 fakeEvent('feed',{id:'oas',error:'http403'})
 fakeEvent('manager',{version:'0.2.1',size:1234567,available:false})
 check(!checking&&modalText('403')&&!manager.checkError,'access error differs from rate limit')
 check(!activeLimit(Date.now()-1)&&!activeLimit(Date.now()+86460000)&&!activeLimit('123'),'ignore invalid deadlines')
 githubRetryAt=Date.now()-1
 checkNow(false,'surge')
 check(checking&&messages.at(-1).id==='surge','recheck after reset')
 fakeEvent('feed',{id:'surge',error:'timeout'})
 try{localStorage.removeItem(cacheKey('github-retry'))}catch{}
 githubRetryAt=0
 review([groupsByID.get(TPM.ids.dexed),groupsByID.get(TPM.ids.surge)])
 check(!$('startDownload').disabled&&priorFiles.every(f=>modalText(TPM.githubFile(f.url)))&&!activeJob,'both downloads still available, no automatic start')
 click('close');settings('updates')
 checks={}
 if(!bundled.grain&&!TPM.grainListing(bundled.oas)){
   check(!$('setting-watchGrain').checked,'before-public disabled by default')
   click('setting-watchGrain')
   check(checking&&messages.at(-1).id==='grain'&&prefs.watchGrain,'opt-in first check')
   fakeEvent('feed',{id:'grain',error:'http404'})
   check(!checks.grain.error&&checks.grain.waiting&&modalText('첫 정식판 대기 중'),'404 before first release')
   click('setting-watchGrain')
   check(!feedIDs.includes('grain')&&!prefs.watchGrain,'opt out of pending releases')
   click('close');detail(TPM.ids.grain)
   check(!$('setting-watchGrain').checked,'shared alert preference')
   check(modalText('0.9.0 Beta')&&modalText('베타 다운로드'),'manual beta')
   check(TPM.packagesFor(groups.tripper[0],env).length===1,'verified beta for this system')
   const betaFile=TPM.packagesFor(groups.tripper[0],env)[0]
   check(!$('pluginInstall'),'no unsupported install button')
   if(!windowsFixture){
     const product=TPM.ids.grain
     const recipe={id:product,version:'0.9.0',size:betaFile.size,url:betaFile.url,hash:betaFile.hash,stamp:'test'}
     const scan=(status,items,installed)=>fakeEvent('inventory',{items,installer:{...recipe,status,installed}})
     scan('install',inventoryFixture.filter(i=>i.name!=='flipper'))
     check($('pluginInstall')?.textContent==='설치'&&$('pluginManual')?.textContent==='수동 다운로드','Mac install and manual')
     check(!$('installSection').textContent.includes('Windows')&&!modalText('관리자 승인')&&modalText('AU · VST3 · App'),'Mac only')
     click('pluginManual')
     check(activePanel==='review'&&modalText(TPM.githubFile(betaFile.url)),'Mac manual ZIP')
     click('back')
     scan('update',inventoryFixture,'0.8.1')
     check($('pluginInstall').textContent==='업데이트'&&groups.updates.some(x=>x.id===product),'Mac update')
     click('pluginInstall')
     check(messages.at(-1).cmd==='installPlugin'&&!('path' in messages.at(-1)),'Mac native recipe')
     fakeEvent('pluginDone',{id:pluginJob.id,error:'inUse'})
     check(modalText('DAW와 flipper'),'Mac DAW guard')
     click('pluginInstall')
     const current=inventoryFixture.map(i=>i.name==='flipper'?{...i,version:'0.9.0'}:i)
     scan('current',current,'0.9.0')
     fakeEvent('pluginDone',{id:pluginJob.id,mode:'update',version:'0.9.0'})
     check(modalText('AU → tripper → flipper')&&$('pluginInstall').textContent==='다시 설치','Mac rescan')
     prefs.language='en';detail(product,true)
     check($('pluginInstall').textContent==='Reinstall'&&$('pluginManual').textContent==='Manual download'&&modalText('not notarized'),'English Mac')
     click('pluginInstall')
     fakeEvent('pluginDone',{id:pluginJob.id,error:'restored'})
     check(modalText('was restored'),'Mac rollback')
     prefs.language='ko';pluginJob=null;activityBadge()
     detail(TPM.ids.dexed);check(!$('pluginInstall'),'Mac third-party download only')
     fakeEvent('inventory',{items:inventoryFixture,warnings:[]});detail(product)
   }
   if(windowsFixture){
     const product=TPM.ids.grain
     const recipe={id:product,version:'0.9.0',bundle:'flipper.vst3',size:betaFile.size,url:betaFile.url,hash:betaFile.hash}
     const others=inventoryFixture.filter(i=>i.name!=='flipper')
     const current=version=>[...others,{...inventoryFixture[0],path:env.standard[0]+'\\flipper.vst3',version}]
     const scan=(status,items,fields={})=>fakeEvent('inventory',{items,installer:{...recipe,status,stamp:status==='install'?'empty':'a'.repeat(64),...fields}})
     scan('install',others)
     check($('pluginInstall')?.textContent==='설치'&&$('pluginManual')?.textContent==='수동 다운로드','native first install')
     click('pluginManual')
     check(activePanel==='review'&&modalText(TPM.githubFile(betaFile.url)),'separate manual option')
     click('back')
     click('pluginInstall')
     const request=messages.at(-1)
     check(request.cmd==='installPlugin'&&!('url' in request)&&!('path' in request)&&request.stamp==='empty','no destination or URL from web')
     const progress=phase=>fakeEvent('pluginProgress',{id:pluginJob.id,phase,bytes:10240})
     progress('downloading')
     check($('pluginBar').value===10240&&modalText('다운로드 중')&&hasPending(),'install download')
     fakeEvent('pluginDone',{id:request.id+'0',error:'cancelled'})
     check(pluginJob.busy,'unrelated finish ignored')
     click('pluginCancel')
     check(messages.at(-1).cmd==='cancelPlugin'&&messages.at(-1).id===request.id,'job-scoped cancellation')
     fakeEvent('pluginDone',{id:request.id,error:'cancelled'})
     check(!hasPending()&&$('pluginInstall').textContent==='다시 시도','retry after cancel')
     click('pluginInstall');progress('verifying')
     check(modalText('파일 검증 중'),'verification')
     progress('approval')
     check(modalText('관리자 승인 대기 중')&&!$('pluginCancel'),'UAC belongs to Windows')
     click('close');click('activity')
     check(modalText('관리자 승인 대기 중'),'operation survives closing details')
     const saved=manager
     manager={available:true,version:'0.2.2',size:10000}
     const start=messages.length;applyManager()
     check(messages.length===start&&!manager.applying,'no manager update during installation')
     manager=saved
     byText('자세히')
     progress('installing');check(modalText('설치 중'),'installing')
     progress('rescanning');check(modalText('재스캔 중'),'rescan')
     scan('current',current('0.9.0'),{installed:'0.9.0'})
     fakeEvent('pluginDone',{id:pluginJob.id,mode:'install',version:'0.9.0'})
     check(modalText('설치 완료 · v0.9.0')&&!$('pluginInstall')&&!!$('pluginManual')&&!hasPending(),'new version confirmed')
     pluginJob=null
     scan('update',current('0.8.1'),{installed:'0.8.1'})
     check($('pluginInstall').textContent==='업데이트'&&groups.updates.some(x=>x.id===product),'update in library')
     click('pluginInstall');fakeEvent('pluginDone',{id:pluginJob.id,error:'restored'})
     check(modalText('이전 버전을 복원')&&$('pluginInstall').textContent==='다시 시도','rollback feedback')
     click('pluginInstall');scan('current',current('0.9.0'),{installed:'0.9.0'})
     fakeEvent('pluginDone',{id:pluginJob.id,mode:'update',version:'0.9.0',backup:'C:\\Example\\Backup'})
     check(modalText('업데이트 완료')&&modalText('이전 버전 백업'),'upgrade confirmed')
     pluginJob=null
     scan('replace',current('0.9.0'))
     check(modalText('공식 베타로 교체')&&modalText('다른 빌드')&&!modalText('버전 일치'),'local build switch is explicit')
     scan('install',inventoryFixture)
     check(!$('pluginInstall')&&modalText('중복 설치'),'other copy is protected')
     scan('install',others,{hash:'a'.repeat(64)})
     check(!$('pluginInstall')&&modalText('베타 다운로드'),'unrecognized hash stays manual')
     scan('install',others)
     detail(TPM.ids.dexed);check(!$('pluginInstall'),'no third-party auto install')
     fakeEvent('inventory',{items:inventoryFixture,warnings:[]});detail(product)
     activityBadge()
   }
   const betaButton=$('content').querySelector('.section button.action.primary')
   check(betaButton?.textContent==='베타 다운로드','beta before stable alert')
   {
     betaButton.click()
     check(activePanel==='review'&&modalText(TPM.githubFile(betaFile.url))&&!$('startDownload').disabled,'beta review file')
     check(!queue.length&&!activeJob,'manual confirmation')
     click('back')
     check(activePanel==='detail'&&!$('setting-watchGrain').checked,'review preserves alert preference')
   }
   click('setting-watchGrain')
   const base='https://github.com/arcadiatripper/flipper-sampler/releases/'
   function makeGrain(version){
     const tag='v'+version,html_url=base+'tag/'+tag
     const text=JSON.stringify({product:'com.tripper.flipper',latest:version,url:html_url,notes:{ko:'테스트 전용 공지',en:'Test fixture'},important:true})
     const bytes=new TextEncoder().encode(text).length
     const hash='a'.repeat(64)
     const raw={tag_name:tag,draft:false,prerelease:false,html_url,assets:[
       'flipper-'+version+'-macOS-universal.zip','flipper-'+version+'-Windows-x64.zip','flipper-update.json'
     ].map(name=>({name,size:name.endsWith('.json')?bytes:9032,digest:'sha256:'+hash,state:'uploaded',browser_download_url:base+'download/'+tag+'/'+name}))}
     return {response:{id:'grain',text:JSON.stringify(raw)},notice:{id:'grain',text,bytes,hash}}
   }
   const firstGrain=makeGrain('0.9.1')
   fakeEvent('feed',firstGrain.response)
   check(checking&&messages.at(-1).cmd==='notice'&&messages.at(-1).version==='0.9.1'&&!feeds.grain,'hold until notice')
   fakeEvent('notice',{...firstGrain.notice,hash:'b'.repeat(64)})
   check(!feeds.grain&&!checking&&checks.grain.error==='noticeHash','invalid notice')
   byText('지금 확인')
   fakeEvent('feed',firstGrain.response)
   fakeEvent('notice',firstGrain.notice)
   check(!checking&&feeds.grain?.version==='0.9.1'&&groups.updates.length===3,'first release without rebuilding')
   check(groups.tripper[0].state==='update'&&groups.mine.filter(p=>p.legacy).length===1,'identity after activation')
   check(modalText('중요 업데이트')&&modalText('테스트 전용 공지')&&!modalText('Test fixture'),'notice language')
   check($('modalStatus').textContent.includes('첫 정식판이 공개'),'first release notification')
   checkNow(false,'grain');fakeEvent('feed',{id:'grain',error:'http404'})
   check(checks.grain.error==='http404'&&feeds.grain.version==='0.9.1','public failure preserves prior')
   const next=makeGrain('0.9.2')
   checkNow(false,'grain');fakeEvent('feed',next.response);fakeEvent('notice',next.notice)
   check(feeds.grain.version==='0.9.2'&&modalText('0.9.2'),'second release')
   checkNow(false,'grain');fakeEvent('feed',firstGrain.response)
   check(!checking&&checks.grain.error==='rollback'&&feeds.grain.version==='0.9.2','downgrade blocked')
   const storedRelease=parse(stored(cacheKey('grain')))
   check(readSource('grain',storedRelease.raw).version==='0.9.2','read cache')
   localStorage.removeItem(cacheKey('grain'))
   delete feeds.grain;prefs.watchGrain=false;checks={};syncGrainSource();rebuild()
   check(!feedIDs.includes('grain')&&groups.updates.length===2,'initial state restored')
   // Simulate a verified registry entry appearing while an older manager is running.
   const listing={id:TPM.ids.grain,name:'flipper',author:'tripper',type:'sampler',version:'0.9.1',verified:true,
      url:'https://github.com/arcadiatripper/flipper-sampler',files:[{url:base+'download/v0.9.1/flipper-0.9.1-macOS-universal.zip'}]}
   feeds.oas=[...bundled.oas,listing]
   check(syncGrainSource()&&feedIDs.includes('grain')&&!prefs.watchGrain,'verified registry discovery')
   checkNow(false,'grain');fakeEvent('feed',next.response);fakeEvent('notice',next.notice)
   check(groups.all.length===bundled.oas.length+1&&groups.discover.some(p=>p.id===TPM.ids.grain)&&groups.tripper[0].version==='0.9.2','no duplicates after registration')
   localStorage.removeItem(cacheKey('grain'))
   delete feeds.grain;feeds.oas=bundled.oas;checks={};syncGrainSource();rebuild();render()
   settings('updates')
 }
 checks={};click('pane-about');check(modalText(TPM.version),'version')
 click('aboutReport');check(activePanel==='report'&&!$('back').hidden,'report from About')
 click('back');check(panelPage==='about','report returns to About')
 click('close');click('lang');check($('heading').textContent==='All plugins','English')
 check($('report').textContent==='Report a bug','English report button')
 click('report')
 check($('reportSend').disabled&&!$('reportConsent').checked,'no report by default')
 check($('reportEmailHelp').hidden,'no error shown for an empty optional email')
 check($('content').querySelector('a').href===reportPage&&!reportPage.includes('?'),'fallback without personal information')
 const fill=(id,text)=>{$(id).value=text;$(id).dispatchEvent(new Event('input',{bubbles:true}))}
 const sentReports=()=>messages.filter(m=>m.cmd==='report')
 fill('report-issue','Sample step & result + 한글')
 choose('report-repeat','sometimes')
 click('reportConsent');check(!$('reportSend').disabled,'consent with issue')
 fill('report-email','invalid-email');check(!$('reportConsent').checked,'edits reset consent')
 click('reportConsent');check($('reportSend').disabled,'invalid email')
 check(!$('reportEmailHelp').hidden&&$('report-email').getAttribute('aria-invalid')==='true','tell the user why an invalid email blocks sending')
 fill('report-email','');click('reportInclude');click('reportConsent')
 check($('reportEmailHelp').hidden,'removing an optional email also removes the warning')
 click('reportSend');click('reportSend')
 const payload=sentReports()[0]
 check(sentReports().length===1&&payload.repeat==='sometimes'&&!payload.system&&!payload.email&&payload.consent,'single post with optional data excluded')
 fakeEvent('report',{id:'unrelated',ok:true});check(!!reportSending,'ignore stale receipt')
 fakeEvent('report',{id:payload.id,ok:false})
 check($('report-issue').value===payload.issue&&$('reportSend').disabled&&sentReports().length===1,'preserve draft without auto retry')
 click('close');click('report');check($('report-issue').value===payload.issue,'draft in memory')
 click('reportInclude');click('reportConsent');click('reportSend')
 const retry=sentReports()[1]
 check(retry.system.includes(TPM.version)&&!retry.system.includes('Example')&&!retry.system.includes('Dexed'),'only visible diagnostic fields')
 fakeEvent('report',{id:retry.id,ok:true});check($('reportSent')&&!draft.issue,'receipt clears draft')
 check(!JSON.stringify(prefs).includes(payload.issue)&&!messages.filter(m=>m.cmd==='save').some(m=>m.prefs.includes(payload.issue)),'report never enters settings')
 click('close');click('lang')
 document.dispatchEvent(new KeyboardEvent('keydown',{key:'f',ctrlKey:true,bubbles:true}))
 check(document.activeElement===$('q'),'keyboard search')
 $('q').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}))
 check(document.activeElement===document.querySelector('.open-row'),'down arrow enters the first row once')
 document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}))
 check(document.activeElement===$('q'),'up from the first result returns to search')
 q('덱스드')
 $('q').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true}))
 check(!activePanel&&document.activeElement===$('q'),'IME confirmation does not open a result')
 click('nav-updates');choose('format','VST3')
 check(currentResults.length===1&&currentResults[0].id===TPM.ids.dexed,'filter old formats')
 byText('검색 결과 받기',$('hint'))
 check($('content').querySelectorAll('.include').length===1,'batch honors filters')
 $('content').querySelector('.include').click();check($('startDownload').disabled,'empty selection')
 $('content').querySelector('.include').click()
 const before=groupsByID.get(TPM.ids.dexed)
 const previousVersion=before.version
 before.version='99.9.9';click('startDownload')
 check(!activeJob&&!queue.length&&$('startDownload').disabled,'changed plan blocked')
 before.version=previousVersion
 click('close');clearFilters()
 click('nav-updates');byText('한꺼번에 받기',$('hint'));check(activePanel==='review','batch')
 click('startDownload');check(activeJob&&queue.length===2,'serialized transfers')
 check(activeJob.file.os===env.os&&activeJob.file.cpu.includes(env.arch),'same OS & arch')
 fakeEvent('progress',{id:'invalid',bytes:99})
 check(activeJob.bytes===0,'ignore stray event')
 fakeEvent('progress',{id:activeJob.id,bytes:12454})
 check($('progress-'+activeJob.id).value===12454,'progress')
 fakeEvent('progress',{id:activeJob.id,bytes:Number.MAX_SAFE_INTEGER})
 check(activeJob.bytes===12454,'progress bounds')
 const job=activeJob
 receive('download',{id:job.id,name:windowsFixture?'fixture.exe':'fixture.dmg',bytes:job.file.size,hash:job.file.hash})
 check(activeJob!==job&&prefs.history.length===1,'next')
 check(modalText('설치와 재스캔 안내'),'installation guide')
 if(windowsFixture)check(modalText('.vst3 폴더 전체')&&modalText('검색 폴더 설정')&&modalText('구형 VST2')&&modalText(env.standard[0]),'show complete bundle and real scan paths')
 const scanCount=()=>messages.filter(m=>m.cmd==='scan').length
 const earlier=scanCount()
 revealPackage(prefs.history[0])
 fakeEvent('active',{})
 check(scanCount()===earlier,'short reveal does not scan')
 revealTime=Date.now()-6000
 fakeEvent('active',{});fakeEvent('active',{})
 check(scanCount()===earlier+1,'foreground scan is one-shot')
 prefs.scanOnReturn=false;revealPackage(prefs.history[0]);fakeEvent('active',{})
 check(!revealTime&&scanCount()===earlier+1,'auto scan opt out')
 prefs.scanOnReturn=true
 byText('취소');check(queue[0].state==='cancelled','cancel')
 byText('다시 시도');check(activeJob,'retry')
 receive('download',{id:activeJob.id,error:'hash'})
 check(queue[0].state==='failed'&&prefs.history.length===1,'checksum failure')
 check($('content').querySelector('.job,.download-card').classList.contains('job'),'latest failure shown above history')
 check($('content').querySelector('.job').textContent.includes('제품 상세 보기')&&!$('content').querySelector('.job').textContent.includes('다시 시도'),'mismatch requires a fresh review')
 check(groups.updates.length===2,'download is not an install')
 queue=[]
 reviewUpdates();click('startDownload')
 const requested=()=>messages.filter(m=>m.cmd==='download').length
 const atCancel=requested()
 byText('모두 취소')
 check(requested()===atCancel&&queue.every(j=>j.state==='cancelled')&&!activeJob,'cancel all even when the host acknowledges synchronously')
 queue=[]
 const retryProduct=groupsByID.get(TPM.ids.dexed)
 review([retryProduct]);click('startDownload');detail(retryProduct.id)
 check(modalText('진행 상황 보기'),'avoid starting a queued package twice')
 settings('paths')
 check($('downloadChange').disabled,'lock download folder during a transfer')
 receive('download',{id:activeJob.id,error:'offline'})
 check(!$('downloadChange').disabled,'unlock folder on completion while settings remain open')
 activity()
 byText('다시 시도')
 check(activeJob?.product===TPM.ids.dexed,'retry after network loss')
 receive('download',{id:activeJob.id,error:'space'})
 check(modalText('저장 위치 확인'),'storage recovery action')
 const lastInventory=installed
 receive('scanning',{});receive('scanFailed',{})
 check(!scanning&&scanError&&installed===lastInventory,'scan failure preserves the last inventory')
 receive('inventory',{items:inventoryFixture,warnings:[]})
 check(!scanError,'scan error clears on successful retry')
 queue=[]
 if(windowsFixture){
   const original=installed,stars=prefs.stars
   const named={name:'RipplerX',author:'Tilr',format:'VST3',version:'1.5.18',bundle:'',token:'fixture',path:'C:\\QA\\RipplerX.vst3',
     packageId:'tiagolr/ripplerx',packageVersion:'1.5.19'}
   installed=[...installed,named];prefs.stars=[...stars,TPM.keyOf(named)]
   rebuild();detail(named.packageId)
   check(modalText('배포본 일치')&&modalText('파일 표기 v1.5.18')&&modalText('v1.5.19'),'package and module versions')
   check(groups.stars.some(p=>p.id===named.packageId)&&!groups.updates.some(p=>p.id===named.packageId),'favorite follows verified match without false update')
   click('close');installed=original;prefs.stars=stars;rebuild();activity()
 }
 check(modalText('설치 미확인'),'recheck before marking installed')
 receive('inventory',{items:inventoryFixture.map(i=>i.name==='Surge XT'?{...i,version:feeds.surge.version}:i),warnings:[]})
 check(modalText('설치 확인 · CLAP'),'installed after re-scan')
 check(modalText('Surge XT · CLAP'),'show detected module and format')
 receive('inventory',{items:inventoryFixture,warnings:[]})
 const latest=messages.filter(m=>m.cmd==='save').at(-1)
 check(readPrefs(latest.prefs).history.length===1,'prefs roundtrip')
 const entry=prefs.history[0]
 const damaged=[entry,{...entry,folder:[]},{...entry,bytes:null},{...entry,bytes:-14},{...entry,hash:''},{...entry,formats:[null]}]
 check(readPrefs(JSON.stringify({history:damaged})).history.length===1,'ignore malformed download records')
 const initialHistory=prefs.history
 prefs.history=Array.from({length:35},(_,n)=>({...entry,name:'Product '+n}))
 save()
 const limited=JSON.parse(messages.filter(m=>m.cmd==='save').at(-1).prefs).history
 check(limited.length===20&&limited.at(-1).name==='Product 19'&&prefs.history.length===35,'only the recent 20 downloads persist on disk')
 prefs.history=initialHistory
 save()
 function downloadFixtures(){
   const ids=[TPM.ids.dexed,TPM.ids.surge,'tiagolr/ripplerx','zl-audio/zlcompressor']
   prefs.history=ids.map(id=>{
     const p=groupsByID.get(id),file=TPM.packagesFor(p,env)[0]
     return {name:p.name,product:id,version:p.version,file:TPM.githubFile(file.url),bytes:file.size,hash:file.hash,
       formats:file.formats,date:Date.now(),folder:env.download}
   })
   env.downloadTickets=prefs.history.map((item,n)=>({file:item.file,hash:item.hash,bytes:item.bytes,token:String(n+1).repeat(32)}))
 }
 if(windowsFixture){
   queue=[];downloadFixtures();renderRows();activity()
   const dexedAction=()=>Array.from($('rows').querySelectorAll('.action')).find(a=>a.dataset.product===TPM.ids.dexed)
   check(dexedAction()?.textContent==='설치 계속','library indicates a saved installer')
   check($('hint').textContent.includes('받은 파일 보기'),'completed batch leads to downloads')
   reviewUpdates()
   check($('content').querySelectorAll('.include:checked').length===0&&$('startDownload').disabled&&modalText('이미 받았습니다'),'do not download saved setup files a second time')
   $('content').querySelector('.file-choice span').click()
   check($('content').querySelectorAll('.include:checked').length===1&&!$('startDownload').disabled,'optional re-download through full label')
   activity()
   for(const formats of [['App'],['LV2'],['SFZ'],['SF2']]){
     const song={...prefs.history[2],formats}
     packageResults.set(song,{error:null})
     const card=downloadCard(song)
     check(!card.querySelector('.scan-again')&&!card.textContent.includes('다시 스캔'),'no rescan prompt for '+formats)
   }
   const names=()=>Array.from($('content').querySelectorAll('.open-package'),b=>b.textContent)
   check(names().join('/')==='설치 프로그램 실행/설치 프로그램 실행/ZIP 열기/설치 프로그램 실행','per-file actions for exe zip msi '+names())
   check(!detectedModules(prefs.history[0]).length,'new CLAP does not hide previous VST3')
   const savedDexed=prefs.history[0],dexed=groupsByID.get(savedDexed.product)
   for(const version of ['9.0.0','']){
     groupsByID.set(dexed.id,{...dexed,installs:[{format:'VST3',version:'1.0.1'},{format:'CLAP',version}]})
     const held=downloadCard(savedDexed)
     check(held.textContent.includes('버전 차이')&&held.textContent.includes('제품 상세 보기')&&!held.querySelector('.open-package'),'mixed version requires review')
     openPackage(savedDexed)
   }
   groupsByID.set(dexed.id,{...dexed,installs:[{format:'VST3',version:'9.0.0'}]})
   check(!needsInstallScan(savedDexed)&&downloadCard(savedDexed).textContent.includes('상위 버전 설치됨'),'old download does not prompt for a rescan or downgrade')
   groupsByID.set(dexed.id,dexed)
   const firstButton=()=>$('content').querySelector('.download-card .open-package')
   check(!messages.some(m=>m.cmd==='openPackage'),'no automatic execution')
   firstButton().click()
   fakeEvent('packageOpened',{id:messages.at(-1).id,error:'openManually'})
   check($('content').querySelector('.download-card .primary')?.textContent==='탐색기에서 파일 보기','direct launch failure offers Explorer')
   packageResults.delete(prefs.history[0]);activity()
   firstButton().click()
   const firstOpen=messages.at(-1)
   check(firstOpen.cmd==='openPackage'&&firstOpen.id==='1'.repeat(32)&&Object.keys(firstOpen).length===2,'native launch token only')
   fakeEvent('packageOpened',{id:'wrong',error:null})
   check(packageRequest&&firstButton().disabled,'ignore unrelated response and prevent duplicate launch')
   fakeEvent('packageOpened',{id:firstOpen.id,error:'cancelled'})
   check(!packageRequest&&modalText('실행을 취소')&&!firstButton().disabled,'cancel and retry')
   firstButton().click();fakeEvent('packageOpened',{id:firstOpen.id,error:null})
   check(!!$('content').querySelector('.scan-again')&&!modalText('설치 확인 · '),'open is not installed')
   $('content').querySelector('.scan-again').click()
   check(modalText('이전 버전이 감지')&&modalText('VST3 v1.0.1')&&!!$('content').querySelector('.scan-help'),'actionable old-format scan result')
   checkInstallation(prefs.history[3])
   check(modalText('연결 후보 확인')&&!modalText('설치 확인 · '),'manual matching stays opt-in')
   checkInstallation(prefs.history[1])
   check(modalText('이전 버전이 감지')&&modalText('CLAP v1.3.3'),'check only installed formats in the selected package')
   checkInstallation(prefs.history[2])
   check(modalText('해당 버전을 찾지 못했습니다'),'guide users when a scan returns no match')
   $('content').querySelector('.scan-help').click()
   check(activePanel==='settings'&&panelPage==='paths'&&!$('back').hidden&&document.activeElement===$('scanFolders'),'scan help jumps directly to scan folders')
   click('back')
   check(activePanel==='activity','return to downloads after checking scan folders')
   $('content').querySelector('.file-info').open=true
   receive('inventory',{items:inventoryFixture,warnings:[]})
   check($('content').querySelector('.file-info').open,'scan keeps file details expanded')
   detail(TPM.ids.dexed)
   check(!!$('content').querySelector('.scan-again.primary')&&!$('content').querySelector('.open-package'),'detail offers rescan after opening a file')
   byText('받은 파일 보기')
   check(activePanel==='activity'&&firstButton().textContent==='다시 열기','detail returns to the same download')
   $('content').querySelectorAll('.open-package')[2].click()
   fakeEvent('packageOpened',{id:messages.at(-1).id,error:'fileChanged'})
   check(modalText('파일이 다운로드할 때와 달라')&&!names().includes('ZIP 열기')&&names()[0]==='다시 열기','changed file stopped, prior handoff retained')
   const folder=env.download
   receive('paths',{download:'C:\\Other'})
   check(!firstButton()&&modalText('저장 위치가 바뀌었습니다'),'old folder cannot open current names')
   check(!dexedAction()?.classList.contains('saved'),'hidden library shortcut on folder change')
   receive('paths',{download:folder.toUpperCase()})
   check(!!firstButton()&&dexedAction()?.classList.contains('saved'),'Windows folder casing is immaterial')
   receive('paths',{download:folder})
   check(!JSON.stringify(prefs).includes(firstOpen.id),'session tickets stay out of saved settings')
   byText('기록만 지우기')
   check(!prefs.history.length&&!env.downloadTickets.length&&messages.some(m=>m.cmd==='forgetPackages'),'clear history revokes actions')
   check(!dexedAction()?.classList.contains('saved'),'history clear also removes library shortcut')
   check(!!$('content').querySelector('.find-plugins'),'empty downloads offer a way to start')
   const many=groups.all.filter(p=>!isGrain(p)&&selectedFiles(p).length).slice(0,8)
   review(many,true);click('startDownload')
   check($('content').querySelector('.remaining-jobs')?.querySelectorAll('.job').length===5,'long queue keeps only the first few items above the fold')
   byText('모두 취소')
   queue=[];activity()
   revealTime=0
 }else check(!document.querySelector('.open-package')&&modalText('Finder에서 보기'),'Mac keeps Finder handoff')
 check(notesFor({id:TPM.ids.grain,notes:'## 한국어\n\n한글 공지\n\n## English\n\nTest notice'})==='한글 공지','localized grain notes')
 click('close');queue=[];prefs.history=[];prefs.frequency='daily';prefs.stars=[];checks={};regroup()
 if(windowsFixture){
   for(const language of ['ko','en']){
     prefs.language=language;go('all')
     const action=$('rows').querySelector('[data-product="'+TPM.ids.surge+'"]')
     const row=action.closest('.row')
     const positions=node=>['.kind','.platform','.ver','.action','.star'].map(s=>node.querySelector(s).getBoundingClientRect().left)
     const aligned=positions(row)
     downloadFixtures()
     prefs.history=prefs.history.filter(item=>item.product===TPM.ids.surge)
     refreshDownloadActions()
     check(action.textContent===t('설치 계속','Continue'),'Surge XT shows the completed download')
     for(const entry of $('rows').querySelectorAll('.row')){
       check(positions(entry).every((x,i)=>Math.abs(x-aligned[i])<.1),'fixed columns on saved downloads '+language)
     }
     prefs.history=[];env.downloadTickets=[];refreshDownloadActions()
     check(action.textContent===t('자세히','Details'),'saved label clears')
   }
 }
 $('main').scrollTop=0
 const view=location.search.slice(1)||'all'
 const english=view.includes('en-'),dark=view.includes('dark'),target=view.replace('en-','').replace('dark-','').replace('win-','')
 prefs.language=english?'en':'ko';prefs.theme=dark?'dark':'light'
 if(['general','paths','about'].includes(target)){go('all');settings(target)}
 else if(target==='settings'){go('all');settings('updates')}
 else if(target==='report'){go('all');openReport()}
 else if(target==='manager'){go('all');checkManager();fakeEvent('manager',{version:'0.2.2',size:2345678,available:true});settings('updates')}
 else if(target==='grain'){go('tripper');detail(TPM.ids.grain)}
 else if(target==='detail'){go('all');detail(TPM.ids.dexed)}
 else if(target==='korean'){go('all');detail('chowdhury-dsp/chowtapemodel');$('content').querySelector('.original').open=true}
 else if(target==='review'){go('updates');reviewUpdates()}
 else if(target==='downloaded'&&windowsFixture){go('all');downloadFixtures();refreshDownloadActions();activity()}
 else if(target==='activity'){go('updates');reviewUpdates();click('startDownload');fakeEvent('progress',{id:activeJob.id,bytes:Math.floor(activeJob.file.size*.46)})}
 else if(target==='offline'){for(const id of feedIDs)checks[id]={error:'offline'};go('updates');settings('updates')}
 else if(target==='empty'){receive('inventory',{items:[],warnings:[]});go('mine')}
 else if(target==='menu'){go('all');menu(true)}
 else if(target==='compact'){prefs.compact=true;go('all')}
 else go(groups[target]?target:'all')
 check(document.documentElement.scrollWidth<=innerWidth+1,'overflow')
 if($('modal').open)check($('content').scrollWidth<=$('content').clientWidth+1,'modal overflow')
 check($('rows').scrollWidth<=$('rows').clientWidth+1,'row overflow')
 const finish=()=>{document.title='PASS '+view+' '+passed}
 if(windowsFixture&&target==='actions'){
   // Opt in to the full catalog walk. Other fixtures stay fast and synchronous.
   document.fonts.ready.then(()=>{
     let eligible=0
     for(const product of groups.all){
       detail(product.id)
       const body=$('content')
       check(body.scrollWidth<=body.clientWidth+1,'horizontal overflow '+product.id)
       if(!selectedFiles(product).length)continue
       eligible++
       const primary=body.querySelector('.action.primary')
       check(primary&&!primary.disabled&&primary.offsetHeight,'missing main action '+product.id)
       const rect=primary.getBoundingClientRect(),viewport=body.getBoundingClientRect()
       check(rect.top>=viewport.top-1&&rect.bottom<=viewport.bottom+1&&rect.left>=viewport.left-1&&rect.right<=viewport.right+1,
         'scroll required for main action '+product.id)
     }
     check(eligible>0,'no compatible packages')
     closePanel();finish()
     document.title+=' · '+eligible+'/'+groups.all.length
   }).catch(e=>{document.title='FAIL '+e.message}).finally(publishResult)
 }else finish()
}catch(e){document.title='FAIL '+e.message+' '+String(e.stack).split('\n').slice(0,2).join(' ').slice(-120)}
function publishResult(){
 if(window.parent!==window)window.parent.postMessage(document.title+' at '+innerWidth,'*')
}
if(/^(PASS|FAIL) /.test(document.title))publishResult()
