'use strict'
// npm ci --ignore-scripts --prefix tools/windows-start
// npm --prefix tools/windows-start run generate
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createCanvas,loadImage,GlobalFonts}=require('@napi-rs/canvas')
const QRCode=require('qrcode'),jsQR=require('jsqr')
const root=path.resolve(__dirname,'../..')
const {version}=require('../../core.js')
const name=require('../release-files.cjs').releaseFiles(version)[1]
const url='https://arcadiatripper.com/ko/flipper/#direct'
const target=path.join(root,'docs/00-Windows-Start-KO.png')
const w=960,h=1290
const ink='#0F2448',blue='#1254CB',body='#334D70',paper='#FFFFFF',frost='#DEEDFF'
const file=p=>path.join(root,p)

async function draw(){
  for(const face of ['Rg','Bd'])assert(GlobalFonts.registerFromPath(file('assets/LINESeedKR-'+face+'.woff2'),'Seed'+face))
  const canvas=createCanvas(2*w,2*h),c=canvas.getContext('2d')
  c.scale(2,2)
  function box(x,y,width,height,r,color){
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,width,height,r);c.fill()
  }
  function text(s,x,y,size,color=body,bold=false,width=w-x-46){
    c.font=size+'px "Seed'+(bold?'Bd':'Rg')+'"'
    c.fillStyle=color;c.textBaseline='middle'
    assert(c.measureText(s).width<=width,'Line too long: '+s)
    c.fillText(s,x,y)
  }
  function step(n,y,title){
    box(48,y-22,44,44,22,blue)
    text(String(n),n===1?64:62,y,23,paper,true)
    text(title,112,y,29,ink,true)
  }

  box(0,0,w,h,0,paper)
  const sky=c.createLinearGradient(0,0,w,225)
  sky.addColorStop(0,'#EDF7FF');sky.addColorStop(1,'#C5E5FF')
  box(0,0,w,211,0,sky)
  c.drawImage(await loadImage(file('assets/tripper.svg')),48,32,134,30)
  text('plugin manager',194,48,19,'#21156C',true)
  box(354,36,1,22,0,'#9BBCE6')
  text('Windows 10 / 11   ·   x64',376,48,18,blue,true)
  text('파일 하나로 바로 시작하세요',46,116,46,ink,true,710)
  text('설치나 압축 해제 없이 바탕 화면이나 USB에서 열 수 있습니다.',49,169,22,body,false,710)
  c.drawImage(await loadImage(file('tools/icon/Sky-Bloom-2048.png')),745,26,161,161)

  step(1,270,'공식 다운로드에서 Windows용 EXE를 받으세요')
  box(112,311,800,58,13,'#ECF4FF')
  text(name,134,340,24,blue,true,758)
  text('보관할 곳으로 옮긴 뒤 파일을 두 번 클릭하세요.',112,406,22)
  text('.NET Framework 4.8과 Microsoft Edge WebView2 런타임이 필요합니다.',112,441,21)

  step(2,511,'Windows 보안 경고가 뜨면 출처를 확인하세요')
  text('이 매니저는 디지털 서명이 없어 SmartScreen 경고가 뜰 수 있습니다.',112,562,21)
  text('‘추가 정보’에서 파일 이름을 확인하고 공식 배포본임을 확신할 때만 실행하세요.',112,598,21)
  box(112,635,800,94,14,'#FFF4DD')
  text('악성 프로그램이 감지되거나 출처가 불분명하면 실행하지 마세요.',134,666,21,'#733909',true)
  text('실행이 차단되면 보안 기능을 끄지 말고 아래에서 flipper만 받으세요.',134,701,20,'#733909')

  step(3,792,'업데이트는 설정에서 확인하세요')
  text('‘설정 → 업데이트’에서 매니저의 새 버전을 확인할 수 있습니다.',112,842,21)
  text('직접 업데이트하려면 매니저를 닫고 공식 EXE를 새로 받아 교체하세요.',112,878,21)
  text('같은 Windows 계정에서는 설정과 즐겨찾기가 유지됩니다.',112,914,21)

  box(0,966,w,h-966,0,'#102B54')
  text('매니저 없이 flipper만 받으려면',48,1022,31,paper,true)
  text('아래 주소나 QR 코드로 접속해 ‘flipper만 받기’에서',49,1075,21,frost)
  text('‘Windows용 flipper’를 선택하세요.',49,1110,21,frost)
  text(url,48,1156,24,'#89E5FF',true,658)
  box(48,1196,864,1,0,'#42618A')
  text('플러그인의 새 버전을 한곳에서 확인하고 설치할 수 있도록 매니저를 만들었습니다.',48,1229,20,frost)
  text('flipper는 자체 업데이트 기능이 없어 단독으로 쓰실 때는 새 버전을 직접 받아야 합니다.',48,1263,20,frost)
  const qr=QRCode.create(url,{errorCorrectionLevel:'M'}).modules
  const cell=Math.floor(182/(qr.size+8)),side=cell*qr.size
  box(726,993,186,186,16,paper)
  c.fillStyle='#071C39'
  for(let y=0;y<qr.size;y++)for(let x=0;x<qr.size;x++)
    if(qr.get(y,x))c.fillRect(819-side/2+x*cell,1086-side/2+y*cell,cell,cell)
  return canvas.toBuffer('image/png')
}

async function check(bytes){
  const guide=await loadImage(bytes)
  assert(guide.width===w*2&&guide.height===h*2)
  for(const scale of [2,1,0.5]){
    const canvas=createCanvas(w*scale,h*scale),c=canvas.getContext('2d')
    c.drawImage(guide,0,0,canvas.width,canvas.height)
    const pixels=c.getImageData(0,0,canvas.width,canvas.height)
    const found=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'})
    assert.equal(found?.data,url,'Check direct flipper QR at '+canvas.width+'px')
  }
}
async function main(){
  if(process.argv.includes('--check'))await check(fs.readFileSync(target))
  else {
    const bytes=await draw()
    await check(bytes)
    fs.writeFileSync(target,bytes)
  }
  console.log('PASS Windows guide and QR at 1920, 960 and 480 px:',url)
}
main().catch(error=>{console.error(error);process.exitCode=1})
