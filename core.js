// tripper plugin manager · shared metadata and comparison rules. No filesystem access.
'use strict'
const TPM = (() => {
  const version='0.2.1'
  const summaries=typeof catalogKo!=='undefined'?catalogKo:typeof module!=='undefined'?require('./assets/catalog-ko.js'):{}
  // Editorial change detection only. The native download checks use SHA-256.
  function revision(p){
    const source=JSON.stringify([p.id,p.author,p.name,p.description,p.type,p.tags])
    let h=2166136261
    for(let i=0;i<source.length;i++)h=Math.imul(h^source.charCodeAt(i),16777619)
    return (h>>>0).toString(16).padStart(8,'0')
  }
  function summary(p){
    const row=summaries[p.id]
    return row&&row[0]===revision(p)?row[1]:''
  }
  const has=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key)
  const ids={grain:'arcadiatripper/flipper-sampler',dexed:'asb2m10/dexed',surge:'surge-synthesizer/surge'}
  const repos={dexed:ids.dexed,surge:'surge-synthesizer/releases-xt',grain:'arcadiatripper/flipper-sampler'}
  const oas='https://open-audio-stack.github.io/open-audio-stack-registry/'
  const formatNames={component:'AU',au:'AU',auv2:'AU',vst3:'VST3',clap:'CLAP',vst:'VST',dll:'VST',so:'VST',aax:'AAX',app:'App',exe:'App',elf:'App',lv2:'LV2',sfz:'SFZ',sf2:'SF2'}
  const categories=['instrument','sampler','effect','tool','generator']
  const aliases={
    [ids.grain]:'flippergrain 플리퍼 그레인 플리퍼그레인 플리퍼그레인09 그레뉼러 그레인샘플러 오픈소스 샘플 자르기 패드 리샘플링 드럼 머신 이펙트 live fx beatmaking sampling',
    [ids.surge]:'surgext 서지 서지XT 서지엑스티 신디사이저 신스',
    [ids.dexed]:'덱스드 덱시드 덱스디 덱세드 신디사이저 신스 FM digital suburban DX7',
    'chowdhury-dsp/chowtapemodel':'차우 테이프',
    'strangeloopsaudio/grainbow':'그레인보우', 'thewavewarden/odin2':'오딘'
  }
  // Only these first-party files may be offered as a beta. The public registry,
  // cached data and automatic stable-release checks cannot authorize another beta.
  const betaFiles=Object.freeze([
    {
      "os": "mac",
      "cpu": [
        "arm64",
        "x64"
      ],
      "formats": [
        "AU",
        "VST3",
        "App"
      ],
      "min": "11.0",
      "url": "https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.9.0-beta/flipper-0.9.0-beta-macOS-universal.zip",
      "hash": "45183a6ada8dda4168013eb6971951cea1b2187fe2ad22b74e1462622dd7a42b",
      "size": 47540704
    },
    {
      "os": "win",
      "cpu": [
        "x64"
      ],
      "formats": [
        "VST3"
      ],
      "min": "10.0",
      "url": "https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.9.0-beta/flipper-0.9.0-beta-Windows-x64.zip",
      "hash": "160ec2658cf620200409d6f6b06bedf8c6cfffb9e73739508f702af796cf82d6",
      "size": 8206853
    }
  ].map(f=>Object.freeze({...f,formats:Object.freeze(f.formats),cpu:Object.freeze(f.cpu)})))
  const betaRelease='https://github.com/'+repos.grain+'/releases/tag/v0.9.0-beta'
  const grain={id:ids.grain,name:'flipper',author:'tripper',type:'sampler',version:'0.9.0',files:betaFiles,os:['mac','win'],planned:null,beta:true,official:betaRelease,
    description:'Slice a recording across pads, play it on keys or build a drum kit. Use Repitch, Stretch or Grain with any of the five engines and resample the result.',
    license:'AGPL-3.0',tags:['Sampler','Granular','Drum machine','Sample slicing','Live FX'],url:'https://github.com/'+repos.grain,pending:false}
  function cmp(a,b){
    const parse=v=>typeof v==='string'&&/^v?\d{1,8}(\.\d{1,8}){1,3}$/.test(v.trim())?v.trim().replace(/^v/,'').split('.').map(Number):null
    const x=parse(a),y=parse(b)
    if(!x||!y)return null
    for(let i=0;i<4;i++)if((x[i]||0)!==(y[i]||0))return Math.sign((x[i]||0)-(y[i]||0))
    return 0
  }
  const str=(s,n=128)=>typeof s==='string'?s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,n):''
  const list=v=>Array.isArray(v)?v:[]
  const unique=xs=>Array.from(new Set(xs.filter(Boolean)))
  const clean=v=>str(v,4096).normalize('NFKC').toLowerCase().replace(/[ _.-]+/g,' ').trim()
  const format=v=>formatNames[v]||v
  const formatOS={dll:'win',so:'linux',vst:'mac',app:'mac',elf:'linux',exe:'win',component:'mac',au:'mac',auv2:'mac'}
  function link(url) {
    try{
      if(typeof url!=='string'||url.length>1600||/[\s\\]/.test(url))return ''
      const u=new URL(url)
      return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')&&!/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)&&!u.hostname.endsWith('.local')?u.href:''
    }catch{return ''}
  }
  function githubFile(url){
    if(typeof url!=='string'||url.length>900||/\\|\s/.test(url)||!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\/[^/?#]+\/[^/?#]+$/i.test(url))return ''
    try{
      const parts=decodeURIComponent(url).split('/')
      if(parts.length!==9||parts.some(s=>s==='.'||s==='..'))return ''
      const name=parts[parts.length-1]
      if(!name||name.startsWith('.')||name.trim()!==name||new TextEncoder().encode(name).length>216)return ''
      return /^[\p{L}\p{N} ()+._-]{1,175}\.(?:zip|dmg|pkg|exe|msi)$/iu.test(name)?name:''
    }catch{return ''}
  }
  function unstable(f){
    if(!f?.url)return true
    try{
      const path=decodeURIComponent(new URL(f.url).pathname).split('/releases/download/').pop()
      return /^(?:latest|main|master|rolling|continuous|snapshot)\/|nightly|(?:^|[._/-])(?:alpha|beta|pre[-_]?release|release[-_]?candidate|preview|unstable|dev|devel|snapshot|rc\d*)(?:[._/-]|\d|$)/i.test(path)
    }catch{return true}
  }
  function downloadOK(f,platform,arch){
    const name=githubFile(f.url)
    if(!name||!Array.isArray(f.cpu)||!f.formats?.length||/(?:^|[._ -])(?:AVX\d*|SSE[34]\d*)(?:[._ -]|$)/i.test(name))return false
    if(platform==='win'&&/^(con|prn|aux|nul|com[0-9]|lpt[0-9])\s*\./i.test(name))return false
    return !!(name&&(!unstable(f)||betaFiles.includes(f))&&!f.conflict&&f.os===platform&&f.cpu.includes(arch)&&/^[0-9a-f]{64}$/i.test(f.hash)&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<2147483648&&
      (platform==='win'?/\.(?:exe|msi|zip)$/i:platform==='mac'?/\.(?:dmg|pkg|zip)$/i:/$^/).test(name))
  }
  function historyFor(versions,current,files){
    const repos=new Set(files.filter(f=>githubFile(f.url)).map(f=>f.url.split('/releases/download/')[0]))
    const entries=[]
    for(const [version,v] of Object.entries(versions)){
      if(cmp(version,current)!==-1||!v?.verified)continue
      const urls=new Set()
      for(const file of list(v.files)){
        const url=link(file?.url)
        if(!githubFile(url)||unstable({url}))continue
        const [repo,tail]=url.split('/releases/download/')
        const tag=tail?.split('/')[0]
        if(!repos.has(repo)||!tag||cmp(tag,version)!==0)continue
        urls.add(repo+'/releases/tag/'+tag)
      }
      if(urls.size===1)entries.push({version,url:[...urls][0],date:str(v.date,10)})
    }
    return entries.sort((a,b)=>cmp(b.version,a.version)).slice(0,6)
  }
  function registry(raw){
    if(!raw||!raw.plugins||raw.version?.split('.')[0]!=='1')throw Error('schema')
    const result=[]
    for(const [id,entry] of Object.entries(raw.plugins)){
      const rev=entry?.version,p=entry?.versions?.[rev]
      if(!/^[\w.-]+\/[\w.-]+$/.test(id)||!p||!str(p.name)||!str(rev)||!categories.includes(p.type))continue
      const files=[]
      for(const f of list(p.files).slice(0,48)){
        const cpu=unique(list(f?.architectures).filter(a=>['arm64','x64','x32','arm32','arm64ec'].includes(a)))
        const kinds=list(f?.contains).filter(x=>typeof x==='string'&&has(formatNames,x))
        for(const sys of list(f?.systems).slice(0,5)){
          if(!['mac','win','linux'].includes(sys?.type))continue
          const url=link(f.url)
          const formats=unique(kinds.filter(k=>!has(formatOS,k)||formatOS[k]===sys.type).map(format))
          files.push({os:sys.type,cpu,formats,min:sys.min?str(String(sys.min),24):'',...(sys.max?{max:str(String(sys.max),24)}:{}),size:f.size,
             url,hash:p.verified===true&&cmp(rev,rev)===0&&githubFile(url)?str(f.sha256,80).toLowerCase():''})
        }
      }
      if(!files.length)continue
      const image=link(p.image),audio=link(p.audio)
      result.push({id,name:str(p.name),author:str(p.author),type:p.type,tags:list(p.tags).map(v=>str(v,64)).filter(Boolean).slice(0,24),
        previous:historyFor(entry.versions,rev,files),version:str(rev,48),license:str(p.license,48),description:str(p.description,700),url:link(p.url),
        image:image.startsWith(oas+'plugins/'+id+'/')?image:'',audio:audio.startsWith(oas+'plugins/'+id+'/')&&audio.endsWith('.flac')?audio:'',notes:str(p.changes,760),date:str(p.date,10),
        verified:p.verified===true,os:unique(files.map(f=>f.os)),files})
    }
    if(result.length<350||result.length>12000||!result.some(p=>p.id===ids.surge)||!result.some(p=>p.id===ids.dexed))throw Error('incomplete')
    return result
  }
  function release(source,r){
    const tag=str(r?.tag_name,48), v=tag.replace(/^v/,'')
    if(!has(repos,source)||r.draft!==false||r.prerelease!==false||!/^v?\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(tag)||
       /nightly|alpha|beta|preview|release candidate|\brc\d*/i.test(str(r.name)))throw Error('unstable')
    const base='https://github.com/'+repos[source]+'/releases/'
    if(link(r.html_url)!==base+'tag/'+tag)throw Error('origin')
    if(source==='grain'){
      const notice='flipper-update.json'
      if(!/^v(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/.test(tag)||
         list(r.assets).filter(a=>a?.name===notice&&a.state==='uploaded'&&Number.isSafeInteger(a.size)&&a.size>0&&a.size<=16384&&
          a.browser_download_url===base+'download/'+tag+'/'+notice&&/^sha256:[0-9a-f]{64}$/i.test(a.digest)).length!==1)throw Error('grain-notice')
    }
    const files=[]
    for(const a of list(r.assets)){
      const url=link(a?.browser_download_url)
      if(!url.startsWith(base+'download/'+tag+'/')||a.state!=='uploaded'||!githubFile(url)||!Number.isSafeInteger(a.size)||a.size<=0||a.size>=2147483648)continue
      const name=githubFile(url)
      const mac=source==='dexed'?'Dexed-'+v+'-macOS.dmg':source==='surge'?'surge-xt-macOS-'+v+'.dmg':'flipper-'+v+'-macOS-universal.zip'
      const win=source==='dexed'?'Dexed-'+v+'-win.exe':source==='surge'?'surge-xt-win64-'+v+'-setup.exe':'flipper-'+v+'-Windows-x64.zip'
      if(name!==mac&&name!==win||a.name!==name)continue
      files.push({url,os:name===mac?'mac':'win',size:a.size,hash:/^sha256:[0-9a-f]{64}$/i.test(a.digest)?a.digest.slice(7).toLowerCase():''})
    }
    if(!files.length||new Set(files.map(f=>f.os)).size!==files.length)throw Error('assets')
    if(source==='grain'&&(files.length!==2||files.some(f=>!/^([a-f0-9]{64})$/.test(f.hash)||f.size<=0||f.size>=2147483648)))throw Error('grain-assets')
    return {version:v,date:str(r.published_at,10),url:r.html_url,notes:str(r.body,1800).replace(/<\/?pre>/gi,'').trim(),files}
  }
  // The native host hashes the exact response bytes before decoding UTF-8.
  function checkedGrain(r,receipt){
    const product=release('grain',r)
    const asset=r.assets.find(a=>a?.name==='flipper-update.json')
    if(typeof receipt?.text!=='string'||receipt.bytes!==asset.size||
       new TextEncoder().encode(receipt.text).length!==asset.size||
       'sha256:'+receipt.hash!==asset.digest.toLowerCase())throw Error('notice-hash')
    const notice=JSON.parse(receipt.text)
    if(notice?.product!=='com.tripper.flipper'||notice.latest!==product.version||notice.url!==product.url||
       typeof notice.important!=='boolean'||!['ko','en'].every(k=>typeof notice.notes?.[k]==='string'&&str(notice.notes[k],1500)&&
       [...notice.notes[k]].length<=600&&!notice.notes[k].includes('\0')))throw Error('grain-identity')
    product.noticeHash=receipt.hash
    product.notice={important:notice.important,ko:str(notice.notes.ko,1500),en:str(notice.notes.en,1500)}
    return product
  }
  function resolve(p,official){
    // The 1.3.0 installer contains only OS-251.vst3 on Windows. A later archive
    // may add VST2, so restrict the catalog correction to the inspected bytes.
    if(p.id==='utokusa/os-251'){
      const hash='f60d40af58cf55b2131f4d2fdfe283f1434c01a26722fc55389d4db5f7c1b6d1'
      p={...p,files:p.files.map(f=>f.os==='win'&&f.hash===hash?{...f,formats:f.formats.filter(x=>x!=='VST')}:f)}
    }
    if(!official||(p.beta&&![0,1].includes(cmp(official.version,p.version))))return p
    const same=cmp(official.version,p.version)===0
    const files=official.files.map(f=>{
      const prior=same&&p.files.find(a=>a.os===f.os&&a.url===f.url&&a.size===f.size)
      const conflict=!!(prior?.hash&&f.hash&&prior.hash!==f.hash)
      const fm=p.id===ids.grain?['VST3']:['VST3','CLAP']
      if(f.os==='mac')fm.push('AU','App')
      return {...f,hash:conflict?'':f.hash||prior?.hash||'',conflict,
        formats:prior?.formats?.length?prior.formats:fm,cpu:prior?.cpu?.length?prior.cpu:(f.os==='mac'?['arm64','x64']:['x64']),...(prior?.max?{max:prior.max}:{}),min:prior?.min||(p.id===ids.grain?(f.os==='mac'?'11.0':'10.0'):'')}
    })
    if(same)for(const f of p.files)if(f.os==='linux')files.push(f)
    return {...p,beta:false,pending:false,planned:null,registryVersion:p.version,version:official.version,official:official.url,
      previous:(p.previous||[]).filter(h=>cmp(h.version,official.version)===-1),
      notes:official.notes,notice:official.notice,date:official.date,files,os:unique(files.map(f=>f.os))}
  }
  function compatible(p,env,format){
    return p.files.filter(f=>f.os===env.os&&f.cpu.includes(env.arch)&&(!format||f.formats.includes(format))&&
      (!f.min||!!env.system&&[0,1].includes(cmp(env.system,f.min.includes('.')?f.min:f.min+'.0')))&&
      (!f.max||!!env.system&&[-1,0].includes(cmp(env.system,f.max.includes('.')?f.max:f.max+'.0'))))
  }
  function hasFormat(p,os,format){
    return p.files.some(f=>(os==='all'||f.os===os)&&f.formats.includes(format))||
      !!(p.planned&&Object.entries(p.planned).some(([sys,kinds])=>(os==='all'||sys===os)&&kinds.includes(format)))
  }
  function compareInstallation(item,p,env){
    if(!p.version||!p.official&&!p.verified)return null
    return compatible(p,env,item.format).some(f=>!unstable(f)||p.beta&&betaFiles.includes(f))?cmp(item.version,p.version):null
  }
  function duplicateInstalls(p){
    // Suites can ship several distinct modules in each format, e.g. Surge XT + Effects.
    const seen=new Map()
    for(const item of p.installs){
      const format=item.format, name=normalized(item.name)
      const group=seen.get(format)
      // Distinct names alone are insufficient to suppress a warning for manual links.
      if(group&&(!item.matchedPackage||!group.verified||group.names.has(name)))return true
      if(group)group.names.add(name)
      else seen.set(format,{verified:item.matchedPackage,names:new Set([name])})
    }
    return false
  }
  function state(p,env){
    if(!p.installs?.length)return p.pending?'pending':'available'
    if(!p.version||cmp(p.version,p.version)===null||(!p.official&&!p.verified))return 'untracked'
    const comparisons=p.installs.map(x=>compareInstallation(x,p,env))
    // A newer install must never be selected for replacement by a combined package.
    const newer=p.installs.some(x=>cmp(x.version,p.version)===1)
    if(comparisons.includes(-1)&&(newer||comparisons.includes(null)))return 'mixed'
    if(newer)return 'ahead'
    if(comparisons.includes(-1))return p.beta?'beta':'update'
    if(comparisons.includes(null))return 'unknown'
    return 'current'
  }
  function packagesFor(p,env,os='all',format='all'){
    if(!env.os||os!=='all'&&env.os!==os||['mixed','ahead'].includes(p.state)||p.pending||p.local)return []
    const older=p.state==='update'?p.installs.filter(i=>compareInstallation(i,p,env)===-1):[]
    const files=compatible(p,env).filter(f=>downloadOK(f,env.os,env.arch)&&
      (format==='all'||f.formats.includes(format))&&(!older.length||older.some(i=>f.formats.includes(i.format))))
    return [...new Map(files.map(f=>[f.url,f])).values()]
  }
  const normalized=v=>clean(v).replaceAll(' ','')
  function identity(item){
    const name=normalized(item.name)
    const sig=String(item.bundle||'').toLowerCase()
    const allowed={flipper:[ids.grain,'com.tripper.flipper'],dexed:[ids.dexed,'com.digitalsuburban.dexed'],
       surgext:[ids.surge,'org.surge-synth-team.surge-xt']}
    const rule=has(allowed,name)?allowed[name]:null
    if(rule){
      if(sig===rule[1]||(name==='dexed'&&sig==='com.digital-suburban.dexed'))return rule[0]
      const publishers={dexed:['digitalsuburban'],flipper:['tripper','arcadiatripper'],surgext:['surgesynthteam']}
      if(!sig&&publishers[name].includes(normalized(item.author)))return rule[0]
    }
    return null
  }
  const localKey=v=>encodeURIComponent(new TextDecoder().decode(new TextEncoder().encode(v)))
  const keyOf=x=>'local:'+localKey(normalized(x.name))+'@'+localKey(String(x.bundle||x.author||'').toLowerCase())
  function grainListing(snapshot){
    return snapshot.find(p=>p.id===ids.grain&&normalized(p.name)==='flipper'&&p.type==='sampler'&&
      p.verified===true&&normalized(p.author)==='tripper'&&p.url==='https://github.com/'+repos.grain&&
      /^(\d{1,6}\.){2}\d{1,6}$/.test(p.version)&&p.files.some(f=>{
        const tag='https://github.com/'+repos.grain+'/releases/download/v'+p.version+'/'
        const name='flipper-'+p.version
        return f.url===tag+name+'-macOS-universal.zip'||f.url===tag+name+'-Windows-x64.zip'
      }))
  }
  function catalogWithLocal(snapshot,feeds,inventory,links={},env={}){
    const priority=[ids.grain,ids.surge,ids.dexed,'chowdhury-dsp/chowtapemodel','strangeloopsaudio/grainbow','thewavewarden/odin2','zl-audio/zlcompressor','michaelwillis/dragonfly-reverb']
    const releases=new Map(Object.keys(ids).map(k=>[ids[k],feeds[k]]))
    const registry=new Map()
    const listed=feeds.grain&&grainListing(snapshot)
    const primary=listed?{...grain,registered:true,image:listed.image,audio:listed.audio,url:listed.url}:grain
    for(const p of [primary,...snapshot.filter(p=>p.id!==ids.grain&&p.id!=='arcadiatripper/flipper-grain'&&p.id!=='arcadiatripper/flipper')]){
      const item=resolve(p,releases.get(p.id))
      registry.set(p.id,{...item,installs:[]})
    }
    const local=new Map(),candidates=new Map()
    for(const p of registry.values()){
      const key=normalized(p.name)
      candidates.set(key,candidates.has(key)?null:p.id)
    }
    for(const item of inventory){
      if(!item.name)continue
      const key=keyOf(item)
      const legacy=normalized(item.name)==='flippergrain'&&((item.bundle||'').toLowerCase()==='com.tripper.flippergrain'||(!item.bundle&&['tripper','arcadiatripper'].includes(normalized(item.author))))
      const forced=legacy||links[key]===ids.grain?null:links[key]
      // The Windows scanner supplies a package identity only for a known, byte-matched
      // module. Preserve explicit links and never infer a release from the filename.
      const proven=env.os==='win'&&!legacy&&!item.bundle&&['VST3','CLAP','VST'].includes(item.format)&&
        cmp(item.packageVersion,item.packageVersion)===0?registry.get(item.packageId):null
      const ref=registry.get(identity(item)||forced)||proven
      if(ref){
        const usePackage=proven===ref&&(ref.verified||ref.official)&&cmp(item.version,item.packageVersion)!==1
        ref.installs.push(usePackage?{...item,matchedPackage:true,fileVersion:item.version,version:item.packageVersion}:item)
        continue
      }
      if(!local.has(key))local.set(key,{id:key,local:true,legacy,name:item.name,author:legacy?'tripper':item.author||'',type:'local',candidate:legacy?null:candidates.get(normalized(item.name)),tags:[],os:[env.os],files:[],installs:[]})
      const p=local.get(key)
      if(!p.author&&item.author)p.author=item.author
      p.installs.push(item)
    }
    const out=[...registry.values(),...local.values()]
    for(const p of out){
      p.rank=p.legacy?7.5:priority.includes(p.id)?priority.indexOf(p.id):100
      p.state=state(p,env)
      p.descriptionKo=p.id===ids.grain?'녹음한 소리를 잘라 패드에 나누거나 건반으로 연주해 보세요. 다섯 가지 엔진 어디서든 Repitch, Stretch, Grain을 쓰고 이펙트를 걸어 다시 녹음할 수 있습니다.':summary(p)
      p.formats=unique([...p.files.flatMap(f=>f.formats),...Object.values(p.planned||{}).flat()])
      p.key=clean([p.name,p.author,...p.installs.map(x=>x.name),p.type,...p.tags,p.local?'':'open source',aliases[p.id],p.license,p.description,p.descriptionKo,...p.formats,...p.installs.map(x=>x.format)].join(' '))
    }
    return out
  }
  const korean={'샘플러':'sampler','신디사이저':'synth','신스':'synth','이펙트':'effect','악기':'instrument','도구':'tool','생성기':'generator',
      '리버브':'reverb','딜레이':'delay','에코':'echo','필터':'filter','보컬':'vocal','디스토션':'distortion','새추레이션':'saturation',
      '드럼':'drum','드럼머신':'drum machine','피아노':'piano','기타':'guitar','베이스':'bass','아날로그':'analog','가상악기':'instrument',
      '이퀄라이저':'eq','컴프레서':'compressor','컴프레셔':'compressor','리미터':'limiter','테이프':'tape','노이즈':'noise','튜너':'tuner','그레뉼러':'granular','그래뉼러':'granular'}
  function searchWords(s){
    return clean(s).replace(/오픈\s*소스/g,'open source').replace(/가상\s*악기/g,'instrument').split(' ').flatMap(w=>has(korean,w)?korean[w].split(' '):[w]).filter(Boolean)
  }
  function csv(products){
    const data=[['Product','Publisher','Format','Version','Scope','Latest','Source','Module','File version','Release match']]
    for(const p of products)for(const i of p.installs){
      data.push([p.name,p.author||i.author,i.format,i.version,i.location,p.version,p.official?'GitHub':p.local||p.pending?'':'Open Audio Stack',
        i.name,i.matchedPackage?i.fileVersion:i.version,i.matchedPackage?'SHA-256':''])
    }
    function cell(value){
      let s=String(value||'').replace(/[\r\n\t]/g,' ')
      if(/^[\s\uFEFF]*[=@+\-]/.test(s.normalize('NFKC')))s="'"+s
      return '"'+s.replaceAll('"','""')+'"'
    }
    return '\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
  }
  return {csv,revision,summary,version,ids,repos,oas,cmp,githubFile,link,unstable,downloadOK,registry,release,checkedGrain,grainListing,resolve,compatible,hasFormat,compareInstallation,duplicateInstalls,packagesFor,state,identity,keyOf,catalogWithLocal,searchWords,unique,clean}
})()
if(typeof module!=='undefined') module.exports=TPM
