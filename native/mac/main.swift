import Cocoa
import WebKit

let args=Set(CommandLine.arguments)
if args.contains("--scan") {
    var inventory=Inventory()
    inventory.scan(Inventory.standard)
    let counts=Dictionary(grouping:inventory.items){$0["format"] as? String ?? "unknown"}.mapValues{$0.count}
    let stats:Payload=["files":inventory.items.count,"formats":counts,"warnings":inventory.warnings.count]
    print(String(decoding:try JSONSerialization.data(withJSONObject:stats,options:.sortedKeys),as:UTF8.self))
    exit(0)
}

final class Manager: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    let test=args.contains("--test")
    let live=args.contains("--live")
    let host=Host(test:args.contains("--test"))
    var window:NSWindow!
    var web:WKWebView!
    let home=Bundle.main.resourceURL!.appendingPathComponent("index.html")
    var awaitingQuit=false
    var launched=false
    var korean:Bool{
        let lang=UserDefaults.standard.string(forKey:"appPrefs") ?? ""
        return !lang.contains("\"language\":\"en\"")
    }
    func tr(_ a:String,_ b:String)->String{korean ? a:b}
    func applicationDidFinishLaunching(_ notification:Notification){
        if #available(macOS 26, *) { GlassDockTile.install(on: NSApp.dockTile) }
        let config=WKWebViewConfiguration()
        if test{config.websiteDataStore = .nonPersistent()}
        config.userContentController.add(self,name:"plugins")
        config.preferences.javaScriptCanOpenWindowsAutomatically=false
        web=WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate=self
        web.allowsBackForwardNavigationGestures=false
        host.web=web
        host.onDownloadClosed={ [weak self] in
            if self?.awaitingQuit==true{NSApp.reply(toApplicationShouldTerminate:true)}
        }
        window=NSWindow(contentRect:NSRect(x:0,y:0,width:1110,height:790),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.title="tripper plugin manager"
        window.minSize=NSSize(width:720,height:500)
        window.contentView=web
        window.isReleasedWhenClosed=false
        window.delegate=self
        window.center()
        if !test{window.setFrameAutosaveName("ManagerMain")}
        window.makeKeyAndOrderFront(nil)
        configureMenus()
        if !test{NSApp.activate(ignoringOtherApps:true)}
        web.loadFileURL(home,allowingReadAccessTo:home.deletingLastPathComponent())
        if test{
            DispatchQueue.main.asyncAfter(deadline:.now()+(live || args.contains("--dock-preview") ? 60:20)){print("UI TIMEOUT");exit(2)}
        }
    }
    private func configureMenus(){
        let menu=NSMenu()
        NSApp.mainMenu=menu
        let app=NSMenu(),edit=NSMenu(),view=NSMenu()
        menu.addItem(withTitle:"tripper",action:nil,keyEquivalent:"").submenu=app
        menu.addItem(withTitle:tr("편집","Edit"),action:nil,keyEquivalent:"").submenu=edit
        menu.addItem(withTitle:tr("보기","View"),action:nil,keyEquivalent:"").submenu=view
        app.addItem(withTitle:tr("설정…","Settings…"),action:#selector(settings),keyEquivalent:",").target=self
        app.addItem(withTitle:tr("업데이트 확인","Check for Updates"),action:#selector(refresh),keyEquivalent:"r").target=self
        app.addItem(.separator())
        app.addItem(withTitle:tr("가리기","Hide"),action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:tr("종료","Quit"),action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        for (ko,en,selector,key) in [("실행 취소","Undo","undo:","z"),("다시 실행","Redo","redo:","Z"),
            ("오려두기","Cut","cut:","x"),("복사","Copy","copy:","c"),("붙여넣기","Paste","paste:","v"),("모두 선택","Select All","selectAll:","a")]{
            edit.addItem(withTitle:tr(ko,en),action:NSSelectorFromString(selector),keyEquivalent:key)
        }
        edit.addItem(.separator())
        edit.addItem(withTitle:tr("검색","Search"),action:#selector(search),keyEquivalent:"f").target=self
        view.addItem(withTitle:tr("최소화","Minimize"),action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        view.addItem(withTitle:tr("창 닫기","Close Window"),action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
    }
    func applicationDidBecomeActive(_ notification:Notification){
        if launched && !test{host.emit("active",[:])}
    }
    @objc func search(){host.emit("search",[:])}
    @objc func settings(){host.emit("settings",[:])}
    @objc func refresh(){host.emit("check",[:])}
    func windowShouldClose(_ sender:NSWindow)->Bool{
        if host.hasDownload{NSApp.terminate(nil);return false}
        return true
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{true}
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply{
        if host.installing || host.confirming{return .terminateCancel}
        if awaitingQuit{return .terminateLater}
        if host.hasDownload{
            let alert=NSAlert()
            alert.messageText=tr("진행 중인 다운로드를 취소하고 종료할까요?","Cancel downloads and quit?")
            alert.informativeText=tr("완료한 파일은 유지됩니다.","Completed files will be kept.")
            alert.addButton(withTitle:tr("계속 받기","Keep downloading"))
            alert.addButton(withTitle:tr("취소하고 종료","Cancel and quit"))
            if alert.runModal() != .alertSecondButtonReturn{return .terminateCancel}
        }
        host.closing=true;awaitingQuit=host.hasDownload
        host.stop()
        return awaitingQuit ? .terminateLater : .terminateNow
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame,message.name=="plugins",isHome(message.frameInfo.request.url),
              let msg=message.body as? Payload else{return}
        if msg["cmd"] as? String=="init"{launched=true}
        let language=korean
        host.handle(msg)
        if language != korean{configureMenus()}
    }
    func isHome(_ url:URL?)->Bool{
        guard let u=url,u.isFileURL else{return false}
        return u.standardizedFileURL.path==home.standardizedFileURL.path && u.query==nil && u.fragment==nil
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        if isHome(action.request.url),action.targetFrame?.isMainFrame==true,(!launched || action.navigationType == .reload && !host.hasDownload){
            decisionHandler(.allow);return
        }
        if action.navigationType == .linkActivated,action.sourceFrame.isMainFrame,isHome(action.sourceFrame.request.url),
           let url=action.request.url,Sources.https(url),!test{
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }
    func webViewWebContentProcessDidTerminate(_ view:WKWebView){
        launched=false
        host.stop()
        view.reload()
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
        guard test else{return}
        runSmoke()
    }
    private func runSmoke(){
        let check="""
        (async () => {
          const pause = ms => new Promise(resolve=>setTimeout(resolve,ms))
          for(let i=0;i<100&&(!installed||scanning);i++)await pause(100)
          if(!installed||tab!=='all'||groups.all.length!==bundled.oas.filter(p=>p.id!==TPM.ids.grain).length+1||!env.test)throw Error('initial')
          const primary=groups.tripper[0]
          if(groups.tripper.length!==1||primary?.id!==TPM.ids.grain||primary.installs.some(x=>TPM.identity(x)!==TPM.ids.grain))throw Error('grain isolation')
          if(!bundled.grain&&!grainListed()&&feedIDs.includes('grain'))throw Error('private feed')
          if(!groupsByID.get(TPM.ids.surge)?.descriptionKo)throw Error('localization')
          await document.fonts.ready
          const logo=document.querySelector('.grain-mark .product-logo')
          if(!logo)throw Error('flipper logo')
          await logo.decode()
          if(logo.naturalWidth!==322||logo.naturalHeight!==112||logo.clientWidth<1)throw Error('flipper resolution')
          const surge=$('rows').querySelector('[data-product="'+TPM.ids.surge+'"]')
          const columns=()=>['.kind','.platform','.ver','.action'].map(s=>surge.closest('.row').querySelector(s).getBoundingClientRect().left)
          const before=columns(),label=surge.textContent
          surge.textContent=t('설치 계속','Continue')
          if(columns().some((x,i)=>Math.abs(x-before[i])>.1))throw Error('catalog alignment')
          surge.textContent=label
          settings('general')
          if(!$('setting-language')||$('setting-style'))throw Error('appearance settings')
          closePanel()
          const count=installed.length
          go('mine')
          if(groups.mine.reduce((s,p)=>s+p.installs.length,0)!==count)throw Error('inventory')
          go('updates')
          if(groups.updates.some(p=>!p.installs.length))throw Error('update')
          go('sampler')
          if(!groups.sampler.length)throw Error('categories')
          $('report').click()
          if(!$('reportSend')?.disabled||$('reportConsent').checked)throw Error('report controls')
          closePanel();settings('about');$('aboutReport').click()
          if(!$('report-issue')?.required||$('reportConsent').checked)throw Error('report from settings')
          closePanel()
          settings('updates')
          if(!$('managerSection')||!$('managerAction')||env.managerVersion!==TPM.version)throw Error('manager update controls')
          settings('paths')
          if(!$('modal').open||env.standard.length!==8)throw Error('paths')
          closePanel();go('all')
          if(primary.beta){
            const recipe=installRecipe(primary)
            if(!recipe)throw Error('Mac flipper recipe')
            detail(primary.id)
            const action=pluginAction(recipe.status)
            if(action&&($('pluginInstall')?.textContent!==action||!$('pluginManual')))throw Error('Mac flipper actions')
            if($('installSection')?.textContent.includes('Windows'))throw Error('Windows install text')
            closePanel()
          }
          detail(TPM.ids.dexed)
          if($('pluginInstall'))throw Error('third-party install')
          if(!$('modal').open||!selectedFiles(groupsByID.get(TPM.ids.dexed)).length)throw Error('dexed')
          closePanel()
          if(\(live ? "true":"false")){
            checkNow(false)
            for(let i=0;i<450&&checking;i++)await pause(100)
            if(checking||!lastCheck||Object.values(checks).some(c=>c.error))throw Error(JSON.stringify(checks))
            for(let i=0;i<380&&manager.busy;i++)await pause(100)
            if(manager.busy||manager.checkError||!manager.version||(!manager.available&&!manager.older&&manager.version!==TPM.version))throw Error('manager feed '+JSON.stringify(manager))
            const savedTime=lastCheck
            checks={};feeds={...bundled};lastCheck=0;readCache()
            if(lastCheck!==savedTime||!feedIDs.every(id=>checks[id]?.at))throw Error('cache restore')
          }
          if($('rows').scrollWidth>$('rows').clientWidth+1)throw Error('layout')
          document.activeElement.blur()
          return 'PASS macOS '+env.system+' plugins='+count+' groups='+groups.mine.length+' grain='+primary.installs.length+' legacy='+groups.mine.filter(p=>p.legacy).length+' candidates='+groups.mine.filter(p=>p.candidate&&!p.legacy).length+' updates='+groups.updates.length+' oas='+feeds.oas.length+' surge='+feeds.surge.version+' dexed='+feeds.dexed.version+' online='+!!lastCheck
        })()
        """
        web.callAsyncJavaScript("return await "+check,arguments:[:],in:nil,in:.page){result in
            switch result{
            case .success(let value):
                print(value as? String ?? "no result")
                if args.contains("--dock-preview") {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 15) { exit(0) }
                    return
                }
                guard args.contains("--snapshot") else{exit(0)}
                DispatchQueue.main.asyncAfter(deadline:.now()+0.35){
                    self.web.takeSnapshot(with:nil){ image, _ in
                        guard let data=image?.tiffRepresentation,let png=NSBitmapImageRep(data:data)?.representation(using:.png,properties:[:]) else{exit(3)}
                        do{
                            try png.write(to:URL(fileURLWithPath:"previews/mac-manager.png"),options:.atomic)
                            exit(0)
                        }catch{print(error);exit(4)}
                    }
                }
            case .failure(let error):print("UI FAIL",error as NSError);exit(1)
            }
        }
    }
}
let app=NSApplication.shared
let delegate=Manager()
app.delegate=delegate
app.setActivationPolicy(.regular)
app.run()
