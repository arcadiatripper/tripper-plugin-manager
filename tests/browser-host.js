'use strict'
// Dev-only, deterministic data. This mock is excluded from all desktop app bundles.
const windowsFixture=location.search.slice(1).split('-').includes('win')
const fixture=(name,version,bundle,format='VST3',author='')=>({
  name,version,bundle:windowsFixture?'':bundle,format,author,location:'System',token:name+format,
  path:(windowsFixture?'C:\\Example\\Plug-Ins\\':'/Example/Plug-Ins/')+name+'.'+(format==='AU'?'component':format.toLowerCase())
})
const inventoryFixture=[
 ...(!windowsFixture?[fixture('flipper','0.8.1','com.tripper.flipper','AU','tripper')]:[]),
 fixture('flipper','0.8.1','com.tripper.flipper','VST3','tripper'),
 fixture('flipper grain','0.8.1','com.tripper.flippergrain',windowsFixture?'VST3':'AU','tripper'),
 fixture('Dexed','1.0.1','com.digitalsuburban.Dexed','VST3','Digital Suburban'),
 fixture('Dexed',bundled.dexed.version,'com.digitalsuburban.Dexed',windowsFixture?'CLAP':'AU','Digital Suburban'),
 fixture('Surge XT','1.3.3','org.surge-synth-team.surge-xt','CLAP','Surge Synth Team'),
 fixture('ZL Compressor','0.5.1','test.ZL',windowsFixture?'VST3':'AU','ZL Audio'),
 fixture('Test <b>123</b> & 친구','1.2.1','org.custom','VST3','Example')
]
const messages=[]
let fakeHandler
const fakeEvent=(type,data)=>windowsFixture?fakeHandler({data:{type,data}}):window.receive(type,data)
function postMock(message){
  messages.push(message)
  switch(message.cmd){
  case 'init':{
    const settings=windowsFixture?
      {os:'win',arch:'x64',system:'10.0.26100.0',standard:['C:\\Program Files\\Common Files\\VST3','C:\\Program Files\\Common Files\\CLAP'],
       folders:['C:\\Example\\Synths'],download:'C:\\Example\\Downloads\\tripper'}:
      {os:'mac',arch:'arm64',system:'15.6.0',standard:['/Library/Audio/Plug-Ins/VST3','/Library/Audio/Plug-Ins/Components'],
       folders:['/Example/Synths'],download:'~/Downloads/tripper'}
    fakeEvent('ready',{...settings,managerVersion:TPM.version,managerBuild:27,portable:windowsFixture,changed:false,prefs:'{}',test:true})
    fakeEvent('scanning',{})
    fakeEvent('inventory',{items:inventoryFixture,warnings:[]})
    break
  }
  case 'cancel':fakeEvent('download',{id:activeJob.id,error:'cancelled'});break
  case 'scan':fakeEvent('scanning',{});fakeEvent('inventory',{items:inventoryFixture,warnings:[]});break
  }
}
if(windowsFixture){
  window.chrome=window.chrome||{}
  window.chrome.webview={addEventListener:(name,fn)=>{if(name==='message')fakeHandler=fn},postMessage:postMock}
}else window.webkit={messageHandlers:{plugins:{postMessage:postMock}}}
