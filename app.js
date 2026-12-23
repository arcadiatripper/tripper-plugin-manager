'use strict'
// Shared UI for WebKit, WebView2 and a read-only catalogue in the browser.
const $=id=>document.getElementById(id)
const host=window.webkit?.messageHandlers?.plugins || window.chrome?.webview
const send=(cmd,fields={})=>host?.postMessage({cmd,...fields})
function stored(key){try{return localStorage.getItem(key)}catch{return null}}
function store(key,value){try{localStorage.setItem(key,value);return true}catch{return false}}
function parse(json,backup={}){try{return JSON.parse(json)||backup}catch{return backup}}
const defaultPrefs=()=>({language:stored('language')==='en'?'en':'ko',flat:stored('flat')==='true',
  theme:'light',compact:false,scanOnReturn:true,watchGrain:false,style:stored('wordmark-v2')||'C',frequency:'daily',expanded:true,
  stars:[],ignored:{},links:{},history:[],sort:'featured',format:'all',platform:'all'})
const savedDownloads=20
function validHistoryItem(x){
  return typeof x?.name==='string'&&x.name.length>0&&typeof x.file==='string'&&x.file.length>0&&
    typeof x.hash==='string'&&/^[a-f0-9]{64}$/i.test(x.hash)&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&
    Number.isFinite(x.date)&&x.date>=0&&x.date<=8640000000000000&&
    ['folder','version','product'].every(k=>x[k]==null||typeof x[k]==='string')&&
    (x.formats==null||Array.isArray(x.formats)&&x.formats.every(v=>typeof v==='string'))
}
function readPrefs(s){
  const o=parse(s),p=defaultPrefs()
  for(const [k,choices] of Object.entries({language:['en','ko'],style:['A','B','C','D','E','F'],theme:['light','dark','system'],
      frequency:['daily','startup','manual'],sort:['featured','name','maker','recent'],platform:['all','mac','win','linux'],
      format:['all','VST3','AU','CLAP','VST','AAX','LV2','App','SFZ','SF2']})){
    if(choices.includes(o[k]))p[k]=o[k]
    if(!choices.includes(p[k]))p[k]=choices[0]
  }
  for(const k of ['flat','compact','expanded','scanOnReturn','watchGrain'])if(typeof o[k]==='boolean')p[k]=o[k]
  if(Array.isArray(o.stars))p.stars=TPM.unique(o.stars.filter(x=>typeof x==='string').slice(0,4000))
  for(const k of ['links','ignored'])if(o[k]&&typeof o[k]==='object')
    p[k]=Object.fromEntries(Object.entries(o[k]).filter(([key,v])=>typeof v==='string'&&key.length<2500&&v.length<300))
  if(Array.isArray(o.history))p.history=o.history.filter(validHistoryItem).slice(0,savedDownloads)
  return p
}
let prefs=readPrefs(stored('tpm.v2')),tab='all',page=0,platform=prefs.platform,format=prefs.format
let env={os:'',arch:'',system:'',folders:[],standard:[],download:'',changed:false,test:false}
let installed=null,warnings=[],scanning=false,scanError=false,scanned=0,products=[],groups={},groupsByID=new Map(),currentResults=[]
let feeds={...bundled},checks={},checking=false,lastCheck=0
let manager={busy:false,available:false,applying:false}
let activePanel='',backTo=null,focusAfter=null,scope='all'
const pageSize=15
const t=(ko,en)=>prefs.language==='en'?en:ko
const types={
  all:['모든 플러그인','All plugins'],mine:['내 플러그인','My plugins'],updates:['업데이트 필요','Updates'],
  stars:['즐겨찾기','Favorites'],tripper:['tripper','tripper'],discover:['오픈소스','Open source'],
  instrument:['악기','Instruments'],sampler:['샘플러','Samplers'],effect:['이펙트','Effects'],
  tool:['도구','Tools'],generator:['생성기','Generators'],local:['설치됨','Installed']
}
const categories=['instrument','sampler','effect','tool','generator']
const systems={all:'',mac:'macOS',win:'Windows',linux:'Linux'}
const sorts={featured:['기본 순서','Default order'],name:['이름순','Name'],maker:['제작자순','Developer'],recent:['최근 출시순','Recent releases']}
const feedNames={...(bundled.grain?{grain:'flipper'}:{}),oas:'Open Audio Stack',surge:'Surge XT',dexed:'Dexed'}
const platformText=p=>Object.keys(systems).filter(os=>p.os.includes(os)).map(os=>systems[os]).join(' · ')
const typeName=id=>t(...types[id])
const isGrain=p=>p.id===TPM.ids.grain
const isIgnored=p=>p.state==='update'&&prefs.ignored[p.id]===p.version
const selectedFiles=p=>TPM.packagesFor(p,env,platform,format)
const comparable=p=>known(p)&&p.state!=='mixed'
function scopeOptions(){
  const any=t('모든 상태','All statuses')
  return tab==='mine'?{all:any,tracked:t('비교 가능','Matched'),candidates:t('연결 후보','Suggested matches'),
    untracked:t('미연결','Unmatched'),conflicts:t('중복·버전 차이','Duplicates / mixed')}:
    {all:any,downloadable:t('이 기기에서 받기 가능','Available to download'),missing:t('미설치','Not installed'),installed:t('설치됨','Installed')}
}
function inScope(p){
  if(scope==='all')return true
  if(scope==='tracked')return comparable(p)
  if(scope==='candidates')return !!p.candidate&&p.candidate!==TPM.ids.grain&&!p.legacy
  if(scope==='untracked')return !!p.local
  if(scope==='conflicts')return TPM.duplicateInstalls(p)||TPM.unique(p.installs.map(i=>i.version)).length>1
  if(scope==='downloadable')return selectedFiles(p).length>0
  return scope==='installed'?p.installs.length>0:!p.installs.length
}
const known=p=>['update','current','ahead','mixed'].includes(p.state)
const label=(n,v)=>{n.title=v;n.setAttribute('aria-label',v);return n}
const el=(tag,cls='',text)=>{const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n}
const button=(title,run,cls='action')=>{const b=el('button',cls,title);b.type='button';b.onclick=run;return b}
const hint=text=>el('p','muted',text)
function external(text,url,cls='link'){
  const safe=TPM.link(url)
  if(!safe)return document.createDocumentFragment()
  const a=el('a',cls,text+' ↗')
  a.href=safe;a.rel='noopener noreferrer';a.target='_blank'
  a.title=new URL(safe).hostname
  return a
}
const byteText=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':n>=1000?Math.ceil(n/1000)+' KB':n+' B'
const dateText=(ms,time=true)=>ms?new Date(ms).toLocaleString(t('ko-KR','en-GB'),{month:'short',day:'numeric',...(time?{hour:'2-digit',minute:'2-digit',hour12:false}:{})}):bundled.date.replaceAll('-','.')
const versionText=v=>v?(/^\d/.test(v)?'v':'')+v:t('확인 불가','Unknown')
const paths={
 report:'M5 3h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM12 7v3m0 3h.01',
 all:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 mine:'M3 4h18v13H3zM8 21h8m-4-4v4',
 updates:'M21 10a9 9 0 0 0-15-5L3 8m0-5v5h5M3 14a9 9 0 0 0 15 5l3-3m0 5v-5h-5',
 stars:'m12 2 3.1 6.6 7.1.9-5.3 5.1 1.4 7.2-6.3-3.6-6.3 3.6 1.4-7.2-5.3-5.1 7.1-.9Z',
 tripper:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
 discover:'M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
 instrument:'M3 5h18v14H3zM9 13v6m6-6v6M8 5v8h2V5m4 0v8h2V5',
 sampler:'M3 10v4m3-7v10m3-14v18m3-12v6m3-10v14m3-11v8m3-5v2',
 effect:'M2 13Q5 2 9 12T16 12T22 11M2 18Q5 7 9 17T16 17T22 16',
 tool:'M4 6h16M4 12h16M4 18h16M9 4v4m7 2v4m-9 2v4',
 generator:'M3 15V9h5v6h8V9h5v6',
 local:'m8 3 0 5m8-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v3',
 activity:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 gear:'M3 6h4m4 0h10M3 18h10m4 0h4M3 12h12m4 0h2 M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M19 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 sort:'M7 4v16m-4-4 4 4 4-4M12 5h9m-9 5h6m-5 5h3',menu:'M3 5h18M3 12h18M3 19h18',
 close:'m6 6 12 12M6 18 18 6',back:'M20 12H4m7-7-7 7 7 7',fold:'m6 9 6 6 6-6',
 folder:'M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10H2zM2 11h20',
 check:'m5 12 4 4L19 6',arrow:'M4 12h16m-6-6 6 6-6 6',search:'M16 10A6 6 0 1 1 4 10a6 6 0 1 1 12 0m-1 5 6 6'
}
function icon(kind){
  const n=document.createElementNS('http://www.w3.org/2000/svg','svg')
  n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true')
  const path=document.createElementNS(n.namespaceURI,'path')
  path.setAttribute('d',paths[kind]);n.append(path)
  return n
}
function iconButton(kind,text,run,cls='icon-button'){
  const b=button('',run,cls);b.append(icon(kind));return label(b,text)
}
// Our common category pictograms, independent of each publisher's logo.
function art(p){
  const a=el('span','art')
  a.title=t('유형 · ','Type · ')+typeName(p.type)
  a.dataset.kind=p.type;a.append(icon(p.type))
  return a
}
function options(node,entries,value,caption){
  node.replaceChildren(...Object.entries(entries).map(([key,v])=>new Option(v,key,false,value===key)))
  label(node,caption)
}
function save(){
  // A batch can exceed the on-disk history limit. Keep its actions until quit.
  const s=JSON.stringify({...prefs,history:prefs.history.slice(0,savedDownloads)})
  if(new TextEncoder().encode(s).length>520000){notify(t('저장 한도에 도달했습니다. 즐겨찾기나 연결을 줄여 주세요.','Storage limit reached. Remove a few favorites or matches.'));return}
  if(host)send('save',{prefs:s})
  else if(!store('tpm.v2',s))notify(t('브라우저에서 설정을 저장하지 못했습니다.','Could not save preferences.'))
}
let toastTimer
function notify(message){
  clearTimeout(toastTimer)
  const n=$('modal').open?$('modalStatus'):$('toast')
  $('modalStatus').hidden=$('toast').hidden=true
  n.textContent=message;n.hidden=false
  toastTimer=setTimeout(()=>{n.hidden=true},4200)
}
function applyPrefs(){
  const dark=prefs.theme==='dark'||(prefs.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.lang=t('ko','en')
  document.documentElement.dataset.theme=dark?'dark':'light'
  document.body.classList.toggle('flat',prefs.flat)
  document.body.classList.toggle('compact',prefs.compact)
  $('wordmark').dataset.variant=prefs.style
  $('lang').textContent=t('EN','한국어')
  label($('lang'),t('영어로 전환','Switch to Korean'))
  const prompt=t('플러그인 또는 제작자 검색','Search plugins or developers')
  $('q').setAttribute('aria-label',prompt);$('q').placeholder=prompt
  $('shortcut').textContent=env.os==='mac'||!env.os&&/Mac/.test(navigator.platform)?'⌘ F':'Ctrl F'
  for(const [key,text] of Object.entries({menu:t('메뉴','Menu'),gear:t('설정','Settings'),activity:t('다운로드','Downloads'),
      sort:t('정렬','Sort'),close:t('닫기','Close'),back:t('돌아가기','Back'),prev:t('이전 페이지','Previous page'),next:t('다음 페이지','Next page')})){
    label($(key),text)
    if(paths[key]&&!$(key).firstChild)$(key).append(icon(key))
  }
  $('activity').replaceChildren(icon('activity'),el('span','button-caption',t('다운로드','Downloads')))
  $('sort').replaceChildren(icon('sort'),el('span','button-caption',host&&!['updates','tripper'].includes(tab)?t('필터 · 정렬','Filter & sort'):t('정렬','Sort')))
  $('about').textContent='tripper  /  '+TPM.version
  $('report').replaceChildren(icon('report'),t('버그 제보','Report a bug'))
  $('navigation').setAttribute('aria-label',t('라이브러리 탐색','Library navigation'))
}
function rebuild(){
  products=TPM.catalogWithLocal(feeds.oas,feeds,installed||[],prefs.links,env)
  // Only a verified, older Windows installation is eligible for a beta update.
  // Other platforms keep the existing opt-in beta policy.
  for(const p of products)if(p.state==='beta'&&installRecipe(p)?.status==='update')p.state='update'
  groupsByID=new Map(products.map(p=>[p.id,p]))
  regroup()
}
function starKeys(p){
  return [p.id,...p.installs.filter(i=>i.matchedPackage).map(TPM.keyOf).filter(k=>!groupsByID.has(k))]
}
let favorites=new Set()
const starred=p=>starKeys(p).some(k=>favorites.has(k))
function regroup(){
  favorites=new Set(prefs.stars)
  const all=products.filter(p=>!p.local),mine=products.filter(p=>p.installs.length),discover=all.filter(p=>!isGrain(p)||p.registered)
  groups={all,mine,discover,stars:products.filter(starred),tripper:all.filter(isGrain),
    updates:mine.filter(p=>p.state==='update'&&!isIgnored(p)),ignored:mine.filter(isIgnored)}
  for(const k of categories)groups[k]=discover.filter(p=>p.type===k)
}
function menu(open){
  document.body.classList.toggle('show-menu',open)
  $('menu').setAttribute('aria-expanded',String(open));$('shade').hidden=!open
  if(open)$('nav-'+tab)?.focus({preventScroll:true})
}
// Scans and feed refreshes can rebuild the invoking button while a dialog is open.
function rememberFocus(node=document.activeElement){
  if(!node||node===document.body)return null
  const key=node.closest('.row')?.querySelector('.star')?.dataset.plugin
  const favorite=node.classList.contains('star')
  return ()=>{
    let target=node.isConnected?node:node.id?$(node.id):null
    if(!target&&key){
      const star=Array.from($('rows').querySelectorAll('.star')).find(b=>b.dataset.plugin===key)
      target=(favorite?star:star?.closest('.row').querySelector('.open-row'))||$('q')
    }
    if(target&&target!==document.activeElement&&!target.disabled)target.focus({preventScroll:true})
  }
}
function go(id,query=''){
  tab=id;scope='all'
  if(categories.includes(id)||id==='discover')prefs.expanded=true
  platform=query||['mine','updates','tripper'].includes(id)?'all':prefs.platform
  format=query||id==='tripper'?'all':prefs.format
  $('q').value=query;menu(false);hideSort();reset(true)
}
function reset(all=false){
  page=0
  if(all)render();else renderRows()
  $('main').scrollTop=0
}
function sidebar(){
  const side=$('side'),y=side.scrollTop
  const focus=side.contains(document.activeElement)?rememberFocus():null
  function nav(id,parent){
    const line=el('div','nav-row'+(tab===id?' chosen':''))
    const b=button('',()=>{go(id);if(!matchMedia('(max-width: 800px)').matches)$(b.id).focus({preventScroll:true})},'nav-link')
    b.id='nav-'+id
    if(!categories.includes(id))b.append(icon(id))
    const unavailable=['mine','updates'].includes(id)&&!installed
    const qty=el('span','num',unavailable?'—':groups[id].length)
    if(id==='updates'&&groups.updates.length)qty.classList.add('badge')
    b.append(el('span','',typeName(id)),qty)
    if(tab===id)b.setAttribute('aria-current','page')
    line.append(b);parent.append(line)
    if(id==='discover'){
      const toggle=iconButton('fold',t('오픈소스 하위 목록','Open source categories'),()=>{
        prefs.expanded=!prefs.expanded;save();sidebar();$('toggle').focus({preventScroll:true})
      },'fold')
      toggle.id='toggle'
      toggle.setAttribute('aria-expanded',String(prefs.expanded));toggle.setAttribute('aria-controls','categories')
      line.append(toggle)
    }
  }
  $('library').replaceChildren(el('small','',t('라이브러리','LIBRARY')))
  for(const id of ['all','mine','updates','stars'])nav(id,$('library'))
  $('sources').replaceChildren(el('small','',t('카탈로그','CATALOG')))
  for(const id of ['tripper','discover'])nav(id,$('sources'))
  const tree=el('div','branches');tree.id='categories';tree.hidden=!prefs.expanded
  for(const id of categories)nav(id,tree)
  $('sources').append(tree);side.scrollTop=y
  const failures=manager.checkError||Object.values(checks).some(c=>c.error)
  const status=button('',()=>settings('updates'),'status-link')
  const summary=checking||manager.busy?t('확인 중…','Checking…'):failures?t('일부 확인 실패','Check incomplete'):lastCheck?t('마지막 확인','Last check'):t('저장된 목록','Saved catalog')
  status.append(el('span','dot'+(failures?' warning':'')),el('span','',host?summary:t('브라우저 미리보기','Browser preview')),el('span','when',dateText(lastCheck)))
  const check=iconButton('updates',t('업데이트 확인','Check for updates'),()=>checkNow())
  check.id='refresh';check.disabled=checking;check.hidden=!host
  $('origin').replaceChildren(status,check)
  focus?.()
}
function statusOf(p){
  if(p.legacy)return t('이전 제품','Legacy')
  if(isGrain(p)&&installRecipe(p)?.status==='replace')return t('다른 빌드','Different build')
  if(p.candidate&&p.candidate!==TPM.ids.grain)return t('연결 후보','Match found')
  if(isIgnored(p))return t('건너뜀','Skipped')
  const labels={beta:'Beta '+versionText(p.version),update:'→ '+versionText(p.version),current:t('버전 일치','Up to date'),ahead:t('상위 버전','Newer'),unknown:t('확인 필요','Check version'),
    untracked:t('설치됨','Installed'),mixed:t('버전 혼재','Mixed versions'),pending:t('공개 예정','Coming soon')}
  return labels[p.state]||versionText(p.version)
}
function starButton(p){
  const on=starred(p)
  const b=iconButton('stars',p.name+' · '+(on?t('즐겨찾기 해제','Remove from favorites'):t('즐겨찾기 추가','Add to favorites')),()=>{
    const keys=starKeys(p)
    prefs.stars=on?prefs.stars.filter(k=>!keys.includes(k)):[...prefs.stars,p.id]
    save();regroup();render()
    if(activePanel==='detail')detail(p.id,true)
    const scope=activePanel==='detail'?$('content'):$('rows')
    Array.from(scope.querySelectorAll('.star')).find(btn=>btn.dataset.plugin===p.id)?.focus({preventScroll:true})
  },'icon-button star')
  b.dataset.plugin=p.id;b.setAttribute('aria-pressed',String(on))
  return b
}
function productAction(action,p){
  const saved=downloadedFor(p)
  action.classList.toggle('saved',!!saved)
  action.textContent=saved?(!canScanDownload(saved)||downloadKind(saved.file)==='exe'?t('받은 파일','Downloaded'):t('설치 계속','Continue')):
    installRecipe(p)?.status==='install'?t('설치 옵션','Install options'):
    tab==='updates'?t('검토','Review'):t('자세히','Details')
}
function refreshDownloadActions(){
  // A background download must not reset keyboard focus or scroll the list.
  if(env.os!=='win')return
  for(const action of $('rows').querySelectorAll('.action[data-product]')){
    const p=groupsByID.get(action.dataset.product)
    if(p)productAction(action,p)
  }
  if(tab==='updates')buildHint()
}
function productRow(p){
  const row=el('div','row'),open=button('',()=>detail(p.id),'open-row')
  const info=el('span','info'),name=el('b','',p.name)
  if(isGrain(p)){
    const logo=el('img','product-logo');logo.src='assets/flipper.svg';logo.alt='flipper'
    name.className='grain-mark'
    name.replaceChildren(logo,...(p.beta?[el('span','','Beta')]:[]))
  }
  const localView=['mine','updates'].includes(tab)||p.local
  const description=localView?TPM.unique(p.installs.map(x=>x.format+' '+(x.version||'—'))).join('  ·  '):p.author
  info.append(name,el('span','',description||'—'))
  info.title=p.name+'  ·  '+description
  const status=localView||!p.installs.length||!['current','untracked'].includes(p.state)?statusOf(p):
    p.pending&&p.installs[0]?.version?versionText(p.installs[0].version):p.pending?statusOf(p):versionText(p.version)
  const platformLine=localView?(p.author||p.installs[0]?.bundle||'—'):platformText(p)
  const version=el('span','ver '+p.state,status)
  version.title=status
  const kind=p.local?t('로컬','Local'):typeName(p.type)
  const aside=el('span','platform',platformLine);aside.title=platformLine
  const action=el('span','action')
  action.dataset.product=p.id
  productAction(action,p)
  open.append(art(p),info,el('span','kind',kind),aside,version,action)
  row.append(open,starButton(p))
  return row
}
function buildHint(){
  const n=$('hint');n.replaceChildren()
  if(tab==='mine'||tab==='updates'){
    if(host&&installed){
      if(scanError)n.append(el('span','warning-text',t('최근 스캔 실패 · 이전 결과 표시 중','Scan failed · Showing previous results')))
      const text=tab==='mine'?
        t('설치 파일 '+installed.length+'개 · 버전 비교 가능 '+groups.mine.filter(known).length+'개 제품',
          installed.length+' files · '+groups.mine.filter(known).length+' products with release data'):
        t(groups.mine.filter(known).length+'개 제품을 비교했습니다. 설치 후 다시 확인해 주세요.',
          'Compared '+groups.mine.filter(known).length+' products. Rescan after installing.')
      n.append(el('span','',text))
      if(warnings.length)n.append(button(t('스캔 경고 ','Scan warnings ')+warnings.length,()=>settings('paths'),'link warning-text'))
      if(tab==='mine'){
        const suggested=groups.mine.filter(p=>p.candidate&&p.candidate!==TPM.ids.grain&&!p.legacy)
        if(suggested.length&&scope!=='candidates')n.append(button(t('연결 후보 ','Matches ')+suggested.length,()=>{clearFilters();scope='candidates';reset(true)},'link'))
        if(groups.mine.length)n.append(button(t('폴더 관리','Folders'),showScanFolders,'link'),button(t('CSV 저장','Export CSV'),exportCSV,'link'))
      }else{
        if(groups.ignored.length)n.append(button(t('건너뜀 ','Skipped ')+groups.ignored.length,()=>settings('updates'),'link'))
        const automatic=currentResults.filter(p=>installRecipe(p)?.status==='update')
        for(const p of automatic)n.append(button(p.name+t(' 업데이트',' update'),()=>detail(p.id),'action primary'))
        const manual=currentResults.filter(p=>!automatic.includes(p))
        const saved=manual.map(p=>downloadedFor(p))
        if(saved.length&&saved.every(Boolean))n.append(button(t('받은 파일 보기','View downloads'),()=>activity(false,saved[0]),'action primary'))
        else if(manual.length)n.append(button(currentResults.length===groups.updates.length?t('한꺼번에 받기','Review all'):t('검색 결과 받기','Review results'),reviewUpdates,automatic.length?'action':'action primary'))
      }
    }
  }
  if(scope!=='all')n.append(el('span','tag',scopeOptions()[scope]))
  if(currentResults.length&&(scope!=='all'||platform!=='all'||format!=='all'))
    n.append(button(t('필터 초기화','Clear filters'),clearSelections,'link'))
  n.hidden=n.childElementCount===0
}
function clearSelections(){
  format='all';platform='all';scope='all';reset(true)
}
function clearFilters(){
  $('q').value='';clearSelections()
}
function emptyView(words){
  const box=el('div','empty')
  const query=$('q').value
  const matches=p=>words.every(word=>p.key.includes(word))
  const filters=scope!=='all'||format!=='all'||platform!=='all'
  let title=t('일치하는 플러그인이 없습니다.','No matching plugins.'),sub=''
  let call=button(words.length?t('검색 초기화','Clear search'):t('필터 초기화','Clear filters'),clearFilters)
  let key='search'
  if(filters&&groups[tab].some(matches)){
    sub=t('선택한 필터에 맞는 항목이 없습니다.','Nothing matches the selected filters.')
    call=button(t('필터 초기화','Clear filters'),clearSelections)
  }else if(words.length){
    const all=groups.all.filter(matches),mine=all.length?[]:groups.mine.filter(matches)
    if(all.length||mine.length){
      const next=all.length?'all':'mine'
      const text=all.length?t('전체에서 검색','Search all plugins'):t('내 플러그인에서 검색','Search my plugins')
      sub=t('다른 목록에 검색 결과가 있습니다.','There are matches in another list.')
      call=button(text+'  ·  '+(all.length||mine.length),()=>{go(next,query);$('q').focus({preventScroll:true})},'action primary')
    }else{
      sub=t('이름의 일부나 제작자 이름을 입력해 보세요.','Try part of the name or search by developer.')
    }
  }else if(!groups[tab].length&&['mine','updates','stars'].includes(tab)){
    key=tab;call=null
    if(tab==='stars'){
      title=t('아직 즐겨찾기가 없습니다.','No favorites yet.')
      sub=t('플러그인 옆의 별표를 누르면 여기에 모입니다.','Select the star next to a plugin to save it here.')
      call=button(typeName('all'),()=>go('all'))
    }else if(!host){
      title=t('앱에서 설치 정보를 확인해 주세요.','View installations in the desktop app.')
      sub=t('브라우저 미리보기에서는 이 기기의 파일을 읽지 않습니다.','The browser preview does not read your files.')
    }else if(scanError&&!scanning){
      title=t('스캔을 완료하지 못했습니다.','Could not finish scanning.')
      sub=t('검색 폴더를 확인한 뒤 다시 스캔하세요.','Check your scan folders and try again.')
      call=button(t('검색 폴더 확인','Check scan folders'),showScanFolders)
    }else if(!installed||scanning)title=t('설치 폴더를 확인하고 있습니다.','Checking plugin folders…')
    else if(tab==='mine'){
      title=t('설치된 플러그인을 찾지 못했습니다.','No plugins found.')
      sub=t('다른 폴더에 설치했다면 검색 위치를 추가해 주세요.','Add a folder if your plugins are stored elsewhere.')
      call=button(t('폴더 관리','Manage folders'),showScanFolders)
    }else if(!groups.mine.some(known)){
      title=t('비교할 수 있는 제품이 없습니다.','No releases to compare yet.')
      sub=t('내 플러그인에서 설치본을 공개 목록과 연결할 수 있습니다.','Match an installation with the catalog in My plugins.')
      call=button(typeName('mine'),()=>go('mine'))
    }else{
      title=t('표시할 업데이트가 없습니다.','No pending updates.')
      sub=t('확인한 제품과 저장된 배포 정보를 기준으로 합니다.','Based on matched products and saved releases.')
      call=button(t('배포 정보 보기','Release sources'),()=>settings('updates'))
    }
  }
  box.append(icon(key),el('h3','',title))
  if(sub)box.append(hint(sub))
  if(call)box.append(call)
  return box
}
function renderRows(){
  const focus=$('rows').contains(document.activeElement)?rememberFocus():null
  const words=TPM.searchWords($('q').value)
  const mine=tab==='mine'||tab==='updates'
  const entries=groups[tab].filter(p=>{
    if(!inScope(p))return false
    if(platform!=='all'&&!p.os.includes(platform))return false
    if(format!=='all'){
      const available=TPM.hasFormat(p,platform,format)
      const here=p.installs.some(x=>x.format===format)&&(platform==='all'||platform===env.os)
      if(mine?!here:!available&&!here)return false
      if(tab==='updates'&&!p.installs.some(i=>i.format===format&&TPM.compareInstallation(i,p,env)===-1))return false
    }
    return words.every(w=>p.key.includes(w))
  })
  const sort=prefs.sort
  entries.sort((a,b)=>(sort==='featured'?a.rank-b.rank:sort==='maker'?a.author.localeCompare(b.author):sort==='recent'?(b.date||'').localeCompare(a.date||''):0)||a.name.localeCompare(b.name))
  currentResults=entries
  $('count').textContent=mine&&!installed?'':String(entries.length)
  $('rows').setAttribute('aria-label',typeName(tab))
  page=Math.min(page,Math.max(0,Math.ceil(entries.length/pageSize)-1))
  $('rows').replaceChildren(...entries.slice(page*pageSize,(page+1)*pageSize).map(productRow))
  if(!entries.length)$('rows').append(emptyView(words))
  $('page').textContent=(page+1)+' / '+Math.ceil(entries.length/pageSize)
  $('page').parentElement.hidden=entries.length<=pageSize
  $('prev').disabled=!page;$('next').disabled=(page+1)*pageSize>=entries.length
  buildHint()
  focus?.()
}
function render(){
  applyPrefs();sidebar()
  $('heading').textContent=typeName(tab)
  $('scan').hidden=!host||!['mine','updates'].includes(tab)
  $('scan').textContent=scanning||tab==='updates'&&checking?t('확인 중…','Checking…'):tab==='mine'?t('다시 스캔','Rescan'):t('다시 확인','Check now')
  $('scan').disabled=scanning||tab==='updates'&&checking
  $('os').hidden=['mine','updates','tripper'].includes(tab)
  $('format').hidden=tab==='tripper'
  options($('os'),{...systems,all:t('모든 OS','All systems')},platform,t('운영체제','Operating system'))
  options($('format'),formatOptions(),format,t('플러그인 형식','Plugin format'))
  label($('sort'),t('필터와 정렬 · ','Filter and sort · ')+t(...sorts[prefs.sort]))
  $('sort').classList.toggle('filtered',scope!=='all'||prefs.sort!=='featured')
  $('credit').textContent='Open Audio Stack  ·  '+dateText(checks.oas?.at,false)
  renderRows();activityBadge();managerNotice()
}
function formatOptions(){
  const options={all:t('모든 형식','All formats')}
  for(const k of ['VST3','AU','CLAP','VST','AAX','LV2','App','SFZ','SF2'])options[k]=k
  return options
}
function hideSort(){
  $('sortList').hidden=true;$('sort').setAttribute('aria-expanded','false')
}
function toggleSort(){
  if(!$('sortList').hidden){hideSort();return}
  const m=$('sortList')
  m.replaceChildren()
  if(host&&!['updates','tripper'].includes(tab)){
    m.append(el('small','',t('표시할 항목','Show')))
    for(const [key,title] of Object.entries(scopeOptions())){
      const b=button(title,()=>{
        scope=key
        if(scope==='downloadable'&&platform!=='all')platform=env.os
        hideSort();reset(true);$('sort').focus()
      },'menu-item')
      if(scope===key){b.append(icon('check'));b.setAttribute('aria-current','true')}
      m.append(b)
    }
  }
  m.append(el('small','',t('정렬','Sort')))
  for(const [key,labels] of Object.entries(sorts)){
    const b=button(t(...labels),()=>{prefs.sort=key;save();hideSort();reset(true);$('sort').focus()},'menu-item')
    if(prefs.sort===key){b.append(icon('check'));b.setAttribute('aria-current','true')}
    m.append(b)
  }
  m.hidden=false;$('sort').setAttribute('aria-expanded','true')
  m.querySelector('[aria-current]')?.focus()
}
