'use strict'
// The draft only lives in this window. User-entered text never goes into a URL or preferences.
const reportPage='https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/viewform'
const newDraft=()=>({issue:'',expected:'',repeat:'',email:'',include:true})
let draft=newDraft(),reportSending='',reportSequence=0,reportFailure=false,reportFromAbout=false
function reportEnvironment(){
  const system=systems[env.os]||'Browser'
  const build=Number.isInteger(env.managerBuild)?' (build '+env.managerBuild+')':''
  const info=['tripper plugin manager '+TPM.version+build,[system,env.system,env.arch,prefs.language].filter(Boolean).join(' · ')]
  const codes=[manager.checkError,manager.error,...Object.values(checks).map(c=>c.error),
    ...queue.filter(j=>j.state==='failed').map(j=>j.error)]
  const known=TPM.unique(codes.filter(code=>typeof code==='string'&&/^(?:tls|dns|offline|transfer|timeout|rate|http\d{3}|hash|size|space|write|redirect|invalid|folder|gone|cache|rollback|schema|prefs|changed|signature|location|install|noticeHash)$/.test(code)))
  if(known.length)info.push(known.join(', '))
  return info.join('\n')
}
function reportResult({id,ok}){
  if(!reportSending||reportSending!==id)return
  reportSending=''
  reportFailure=ok!==true
  if(!reportFailure)draft=newDraft()
  if(activePanel!=='report'){
    notify(reportFailure?t('제보 접수를 확인하지 못했습니다. 버그 제보 창을 다시 열어 주세요.','Could not confirm receipt. Reopen Report a bug.'):
      t('버그 제보를 접수했습니다.','Bug report received.'))
    return
  }
  if(reportFailure){openReport(reportFromAbout);return}
  const body=panel('report',t('버그 제보','Report a bug'))
  const received=el('p','report-sent',t('제보를 접수했습니다. 알려 주셔서 감사합니다.','Report received. Thank you for helping us improve the app.'))
  received.id='reportSent';received.setAttribute('role','status')
  body.append(received,button(t('닫기','Close'),closePanel,'action primary'))
}
function openReport(fromAbout=false){
  reportFromAbout=fromAbout
  const title=t('버그 제보','Report a bug')
  const body=panel('report',title,fromAbout?()=>settings('about'):null)
  const form=el('form','report-form')
  form.autocomplete='off';body.append(form)
  const submitting=!!reportSending
  const environment=reportEnvironment()
  const repeatText={'':t('선택 안 함','Not sure'),yes:t('네','Yes'),no:t('아니요','No'),sometimes:t('가끔','Sometimes')}
  const fallback=external(t('Google 설문지 열기','Open Google Form'),reportPage)
  if(reportFailure){
    const warning=el('p','warning-text',t('접수 여부를 확인하지 못했습니다. 중복 제보를 막기 위해 자동으로 다시 보내지 않습니다. 작성한 내용은 앱을 닫을 때까지 남아 있습니다.','Receipt could not be confirmed. The app will not resend automatically. Your draft stays here until you quit.'))
    warning.setAttribute('role','alert');form.append(warning)
  }
  form.append(hint(t('어떤 순서로 문제가 생겼는지 알려 주세요. 개인 파일 경로나 라이선스 키는 적지 마세요.','Describe the steps that led to the problem. Leave out personal file paths and license keys.')))
  const consent=el('input','include');consent.type='checkbox';consent.id='reportConsent'
  const submit=button(submitting?t('보내는 중…','Sending…'):t('제보 보내기','Send report'),()=>{},'action primary')
  submit.type='submit';submit.id='reportSend'
  function update(){
    const invalid=!email.validity.valid
    email.setAttribute('aria-invalid',String(invalid))
    emailHelp.hidden=!invalid
    reset.hidden=!draft.issue&&!draft.expected&&!draft.repeat&&!draft.email
    submit.disabled=submitting||!host||!consent.checked||!draft.issue.trim()||invalid
  }
  function changed(){consent.checked=false;update()}
  function field(key,name,optional,limit,rows,placeholder){
    const wrap=el('label','report-field'),caption=el('span','',name)
    caption.append(el('small','',optional?t('  (선택)','  (optional)'):t('  (필수)','  (required)')))
    const input=el(rows?'textarea':'input')
    if(rows)input.rows=rows
    else{input.type='email';input.spellcheck=false}
    input.id='report-'+key;input.maxLength=limit;input.required=!optional
    input.value=draft[key];input.placeholder=placeholder;input.disabled=submitting
    input.oninput=()=>{draft[key]=input.value;changed()}
    wrap.append(caption,input);form.append(wrap)
    return input
  }
  field('issue',t('무슨 일이 있었나요?','What happened?'),false,3000,3,
    t('예) 다운로드 시작을 누르자 연결 오류가 표시됐어요.','For example, I saw a connection error after clicking Start download.'))
  field('expected',t('어떤 결과를 기대하셨나요?','What did you expect?'),true,1500,2,'')
  const repeatLabel=t('같은 문제가 다시 생기나요?','Does it happen again?')
  const repeat=selector(repeatLabel,draft.repeat,repeatText,v=>{draft.repeat=v;changed()},submitting)
  repeat.id='report-repeat';form.append(line(repeatLabel,repeat))
  const email=field('email',t('답변 받을 이메일','Email for follow-up'),true,254,0,'name@example.com')
  const emailHelp=el('span','warning-text',t('이메일 주소를 확인하거나 비워 두세요.','Check the email address or leave it blank.'))
  emailHelp.id='reportEmailHelp';emailHelp.setAttribute('role','status')
  email.setAttribute('aria-describedby',emailHelp.id)
  email.parentElement.append(emailHelp)
  const info=el('div','report-details'),include=el('input','include'),opt=el('label','report-check')
  include.type='checkbox';include.id='reportInclude';include.checked=draft.include;include.disabled=submitting
  include.onchange=()=>{draft.include=include.checked;changed()}
  opt.append(include,t('아래 환경 정보 첨부','Include the details shown below'))
  info.append(opt,hint(environment))
  const accept=el('label','report-check')
  consent.checked=submitting;consent.disabled=submitting;consent.onchange=update
  accept.append(consent,t('작성한 내용과 선택한 정보를 Google 설문지로 tripper에 보내는 데 동의합니다.','I agree to send this report and the selected details to tripper via Google Forms.'))
  const reset=button(t('내용 지우기','Clear draft'),()=>{draft=newDraft();reportFailure=false;openReport(fromAbout)},'link')
  reset.disabled=submitting
  const helpers=flex(reset,fallback)
  const buttons=flex(helpers,submit);buttons.classList.add('report-actions')
  form.append(info,accept,buttons)
  if(!host)form.append(hint(t('브라우저 미리보기에서는 Google 설문지에서 직접 제보할 수 있습니다.','In browser preview, use the Google Form to submit a report.')))
  if(reportFailure||!host){
    const copy=el('textarea');copy.readOnly=true;copy.rows=4
    label(copy,t('복사용 제보 내용','Report text to copy'))
    const refresh=()=>{copy.value=[draft.issue,draft.expected,draft.repeat&&repeatText[draft.repeat],draft.include&&environment,draft.email].filter(Boolean).join('\n\n')}
    form.addEventListener('input',refresh);form.addEventListener('change',refresh);refresh()
    const select=button(t('복사할 내용 선택','Select text to copy'),()=>{copy.focus();copy.select()},'link')
    form.append(copy,flex(select))
  }
  form.onsubmit=e=>{
    e.preventDefault();update()
    if(reportSending||submit.disabled||!form.reportValidity())return
    if(manager.applying){notify(errorMessage('busy'));return}
    reportSending=String(++reportSequence)
    reportFailure=false
    const payload={id:reportSending,consent:true,issue:draft.issue.trim(),expected:draft.expected.trim(),
      repeat:draft.repeat,system:draft.include?environment:'',email:draft.email.trim()}
    openReport(fromAbout)
    send('report',payload)
  }
  update()
}
