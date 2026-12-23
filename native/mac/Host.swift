import Foundation
import AppKit
import UniformTypeIdentifiers
import WebKit

final class Host {
    weak var web:WKWebView?
    private let testing:Bool
    var closing=false
    private var prefs:String
    private var roots:[String]
    private var dest:String
    private var locations=[String:URL]()
    private var tasks=[String:Transfer]()
    private var reportTask:URLSessionDataTask?
    private var managerRelease:ManagerUpdate?
    private(set) var confirming=false
    private(set) var installing=false
    private var cancellingUpdate=false
    private var fetchingUpdate=false
    private var scanning=false
    private let defaults=UserDefaults.standard
    private var receivePending=false
    private let flipper=FlipperInstall(home:FileManager.default.homeDirectoryForCurrentUser.resolvingSymlinksInPath())
    private var pluginState:FlipperInstall.State?
    private var pluginID:String?
    private var pluginBackup:URL?
    private var pluginCancelled=false
    var hasDownload:Bool {pluginID != nil || tasks["download"] != nil || installing || confirming}
    var onDownloadClosed:(()->Void)?
    private var downloads:URL {
        if !dest.isEmpty{return URL(fileURLWithPath:dest,isDirectory:true)}
        return FileManager.default.urls(for:.downloadsDirectory,in:.userDomainMask)[0].appendingPathComponent("tripper")
    }
    init(test:Bool){
        testing=test
        prefs=test ? "{}" : defaults.string(forKey:"appPrefs") ?? "{}"
        roots=test ? [] : defaults.stringArray(forKey:"folders") ?? []
        dest=test ? "" : defaults.string(forKey:"downloads") ?? ""
    }
    func emit(_ type:String,_ data:Payload){
        web?.callAsyncJavaScript("window.receive(type, data)",arguments:["type":type,"data":data],in:nil,in:.page,completionHandler:nil)
    }
    private func paths()->Payload{
        ["folders":roots,"download":downloads.path,"changed":!dest.isEmpty,"standard":Inventory.standard.map{$0.path}]
    }
    func scan(completion:(()->Void)?=nil){
        guard !scanning else{receivePending=true;return}
        scanning=true
        let folders=roots
        emit("scanning",[:])
        DispatchQueue.global(qos:.userInitiated).async{
            var result=Inventory()
            result.scan(Inventory.standard+folders.map{URL(fileURLWithPath:$0)},required:Set(folders))
            let state=self.flipper.scanned(result.items)
            DispatchQueue.main.async{
                self.pluginState=state
                self.locations=result.locations
                self.scanning=false
                self.emit("inventory",["items":result.items,"warnings":result.warnings,"installer":state.recipe])
                completion?()
                if self.receivePending{self.receivePending=false;self.scan()}
            }
        }
    }
    private func changeFolder(_ kind:String){
        if kind=="download" && hasDownload{return}
        let dialog=NSOpenPanel()
        dialog.canChooseDirectories=true;dialog.canChooseFiles=false
        dialog.canCreateDirectories=kind=="download"
        dialog.allowsMultipleSelection=false
        guard dialog.runModal() == .OK,let dir=dialog.url?.resolvingSymlinksInPath() else{return}
        if kind=="download"{
            dest=dir.path
        }else{
            guard roots.count<12, !roots.contains(dir.path), !Inventory.standard.contains(where:{$0.path==dir.path}),
                dir.pathComponents.count>2,dir.path != FileManager.default.homeDirectoryForCurrentUser.path else {
                emit("error",["error":"folder"]);return
            }
            roots.append(dir.path)
        }
        savePaths(scan:kind != "download")
    }
    private func savePaths(scan:Bool){
        if !testing{defaults.set(dest,forKey:"downloads");defaults.set(roots,forKey:"folders")}
        emit("paths",paths())
        if scan{self.scan()}
    }
    private func finished(_ slot:String,_ type:String,_ id:String,_ payload:Payload){
        DispatchQueue.main.async {
            self.tasks.removeValue(forKey:slot)
            var out=payload;out["id"]=id
            self.emit(type,out)
            if slot=="download"{self.onDownloadClosed?()}
        }
    }
    func stop(){pluginCancelled=true;cancellingUpdate=true;reportTask?.cancel();for task in tasks.values{task.cancel()}}
    func handle(_ msg:Payload){
        guard !closing && !installing && !confirming else{return}
        let cmd=msg["cmd"] as? String ?? ""
        let id=msg["id"] as? String ?? ""
        if pluginID != nil && ["scan","choose","removeRoot","cancel","init"].contains(cmd){return}
        switch cmd{
        case "installPlugin":startPlugin(msg,id)
        case "cancelPlugin":
            if pluginID==id{pluginCancelled=true;tasks["plugin"]?.cancel()}
        case "showPluginBackup":
            if let backup=pluginBackup{NSWorkspace.shared.activateFileViewerSelecting([backup])}
        case "init":
            let v=ProcessInfo.processInfo.operatingSystemVersion
            var d=paths()
            var arm:Int32=0
            var size=MemoryLayout<Int32>.size
            _=sysctlbyname("hw.optional.arm64",&arm,&size,nil,0)
            d["os"]="mac";d["arch"]=arm==1 ? "arm64":"x64"
            d["system"]="\(v.majorVersion).\(v.minorVersion).\(v.patchVersion)"
            d["prefs"]=prefs;d["test"]=testing
            d["managerVersion"]=ManagerUpdate.version
            d["managerBuild"]=ManagerUpdate.currentBuild
            emit("ready",d);scan()
        case "save":
            if !testing,let s=msg["prefs"] as? String, s.utf8.count<=524288{
                prefs=s;defaults.set(s,forKey:"appPrefs")
            }
        case "scan":scan()
        case "reveal":
            guard let path=locations[id],FileManager.default.fileExists(atPath:path.path) else {emit("error",["error":"gone"]);return}
            NSWorkspace.shared.activateFileViewerSelecting([path])
        case "choose":changeFolder(id)
        case "removeRoot":
            if let idx=Int(id),roots.indices.contains(idx){roots.remove(at:idx);savePaths(scan:true)}
        case "defaultDownload":
            if !hasDownload{dest="";savePaths(scan:false)}
        case "showDownload":
            let dir=downloads
            if !id.isEmpty, id==(id as NSString).lastPathComponent,!id.hasPrefix("."),
                FileManager.default.fileExists(atPath:dir.appendingPathComponent(id).path){
                NSWorkspace.shared.activateFileViewerSelecting([dir.appendingPathComponent(id)])
            }else if id.isEmpty {
                do{try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
                    NSWorkspace.shared.selectFile(nil,inFileViewerRootedAtPath:dir.path)
                }catch{emit("error",["error":"folder"])}
            }else{emit("error",["error":"gone"])}
        case "checkManager":checkManager()
        case "report":
            guard !testing,pluginID==nil,reportTask==nil,!fetchingUpdate,let request=Report.request(msg) else{
                emit("report",["id":id,"ok":false]);return
            }
            reportTask=Report().submit(request){ [weak self] ok in
                self?.reportTask=nil
                self?.emit("report",["id":id,"ok":ok])
            }
        case "applyManager":applyManager()
        case "cancelManager":
            if fetchingUpdate{cancellingUpdate=true;tasks["download"]?.cancel()}
        case "feed":
            guard let url=Sources.feeds[id].flatMap(URL.init(string:)), tasks[id]==nil else{return}
            let job=Transfer(source:url,limit:id=="oas" ? 12582912:1048576){ [weak self] response in self?.finished(id,"feed",id,response)}
            tasks[id]=job;job.start()
        case "notice":
            guard id=="grain",tasks[id]==nil,let version=msg["version"] as? String,let url=Sources.notice(version) else{
                emit("notice",["id":id,"error":"invalid"]);return
            }
            let job=Transfer(source:url,limit:16384){ [weak self] response in self?.finished(id,"notice",id,response)}
            tasks[id]=job;job.start()
        case "download":
            guard !hasDownload,let raw=msg["url"] as? String,let url=Sources.file(raw),
                let hash=msg["hash"] as? String,hash.range(of:"^[0-9a-f]{64}$",options:.regularExpression) != nil,
                let count=msg["size"] as? NSNumber, count.int64Value>0,count.int64Value<2147483648 else{
                emit("download",["id":id,"error":"invalid"]);return
            }
            let job=Transfer(source:url,limit:count.int64Value,expected:hash,directory:downloads,progress:{ [weak self] bytes in
                DispatchQueue.main.async{self?.emit("progress",["id":id,"bytes":bytes])}
            }){ [weak self] response in self?.finished("download","download",id,response) }
            tasks["download"]=job;job.start()
        case "cancel":if !fetchingUpdate{tasks["download"]?.cancel()}
        case "export":
            guard let text=msg["text"] as? String,text.utf8.count<10000000 else{return}
            let panel=NSSavePanel()
            panel.nameFieldStringValue="tripper-inventory.csv";panel.allowedContentTypes=[.commaSeparatedText]
            if panel.runModal() == .OK,let u=panel.url {
                do{try text.write(to:u,atomically:true,encoding:.utf8);emit("exported",[:])}
                catch{emit("error",["error":"write"])}
            }
        default:break
        }
    }
}

private extension Host {
    func checkManager(){
        guard tasks["manager"]==nil, !fetchingUpdate else{return}
        managerRelease=nil
        let job=Transfer(source:ManagerUpdate.feed,limit:2048){ [weak self] result in
            let release=(result["text"] as? String).flatMap{ManagerUpdate.verified($0,checking:true)}
            DispatchQueue.main.async{
                guard let host=self else{return}
                host.tasks.removeValue(forKey:"manager")
                guard let r=release else{
                    host.emit("manager",["error":result["error"] as? String ?? "signature"]);return
                }
                host.managerRelease=r.available ? r:nil
                host.emit("manager",["available":r.available,"version":r.number,"build":r.build,"size":r.bytes,"older":r.build<ManagerUpdate.currentBuild])
            }
        }
        tasks["manager"]=job;job.start()
    }
    func applyManager(){
        guard !testing,!hasDownload,reportTask==nil,tasks["manager"]==nil,
              let release=managerRelease,release.available,Bundle.main.bundleIdentifier==ManagerUpdate.identifier
        else{emit("managerDone",["error":"busy"]);return}
        let ko = !prefs.contains("\"language\":\"en\"")
        let alert=NSAlert()
        alert.messageText=ko ? "매니저를 업데이트하고 다시 열까요?":"Update and reopen the manager?"
        alert.informativeText=ko ? "tripper plugin manager \(release.number) 빌드 \(release.build)로 업데이트합니다. 플러그인과 설정은 그대로 유지됩니다." :
            "Download tripper plugin manager \(release.number) (build \(release.build)) and replace this app. Your plug-ins and settings stay in place."
        alert.addButton(withTitle:ko ? "업데이트":"Update")
        alert.addButton(withTitle:ko ? "취소":"Cancel")
        confirming=true
        let accepted=alert.runModal() == .alertFirstButtonReturn
        confirming=false
        guard accepted,!closing else{emit("managerDone",["error":"cancelled"]);return}
        guard let install=try? ManagerInstall.staging(beside:Bundle.main.bundleURL) else{
            emit("managerDone",["error":"location"]);return
        }
        cancellingUpdate=false
        fetchingUpdate=true
        let job=Transfer(source:release.source,limit:release.bytes,expected:release.hash,directory:install.work,
            progress:{ [weak self] bytes in DispatchQueue.main.async{
                if self?.fetchingUpdate==true{self?.emit("managerProgress",["bytes":bytes])}
            }}){ [weak self] response in DispatchQueue.main.async{
                guard let owner=self else{install.cleanup();return}
                owner.fetchingUpdate=false
                owner.tasks.removeValue(forKey:"download")
                if owner.closing || owner.cancellingUpdate || response["error"] != nil {
                    install.cleanup()
                    owner.emit("managerDone",["error":owner.cancellingUpdate ? "cancelled":response["error"] as? String ?? "offline"])
                    owner.onDownloadClosed?()
                    return
                }
                owner.installing=true
                owner.emit("managerProgress",["installing":true])
                owner.replaceManager(install,release)
            }}
        tasks["download"]=job;job.start()
    }
    func replaceManager(_ install:ManagerInstall,_ release:ManagerUpdate){
        DispatchQueue.global(qos:.userInitiated).async{
            do{try install.prepare(release);try install.swap(release)}
            catch{
                install.cleanup()
                DispatchQueue.main.async{self.installing=false;self.emit("managerDone",["error":"install"])}
                return
            }
            DispatchQueue.main.async{
                let config=NSWorkspace.OpenConfiguration()
                config.createsNewApplicationInstance=true
                NSWorkspace.shared.openApplication(at:install.installed,configuration:config){ app,error in
                    DispatchQueue.main.async{
                        self.installing=false
                        if error==nil,let opened=app,opened.processIdentifier != ProcessInfo.processInfo.processIdentifier,
                           opened.bundleIdentifier==ManagerUpdate.identifier {
                            install.cleanup()
                            NSApp.terminate(nil)
                        }else{
                            do{
                                try install.swap(release)
                                install.cleanup()
                                self.emit("managerDone",["error":"install"])
                            }catch{
                                // Never discard the old bundle when recovery needs user intervention.
                                NSWorkspace.shared.activateFileViewerSelecting([install.work])
                                self.emit("managerDone",["error":"recovery"])
                            }
                        }
                    }
                }
            }
        }
    }
}

private extension Host {
    func dawRunning()->Bool {
        NSWorkspace.shared.runningApplications.contains{
            FlipperInstall.busy($0.localizedName ?? "",$0.bundleIdentifier ?? "") ||
            FlipperInstall.busy($0.bundleURL?.deletingPathExtension().lastPathComponent ?? "","")
        }
    }
    func confirmPlugin(_ mode:String)->Bool {
        let ko = !prefs.contains("\"language\":\"en\"")
        let action=mode=="current" ? (ko ? "다시 설치":"Reinstall") :
            mode=="update" ? (ko ? "업데이트":"Update") : (ko ? "설치":"Install")
        let alert=NSAlert()
        alert.messageText=ko ? "flipper 0.9.0 Beta \(action)" : "\(action) flipper 0.9.0 Beta"
        let paths=zip(["AU","VST3",ko ? "앱":"App"],FlipperInstall.destinations).map{"\($0)  ~/\($1)"}.joined(separator:"\n")
        alert.informativeText="GitHub Releases · \(FlipperInstall.product)\n" +
            (ko ? "압축을 풀기 전에 크기(47,540,704바이트)와 SHA-256을 검증합니다." :
                  "File size (47,540,704 bytes) and SHA-256 are verified before extraction.") +
            "\n\n"+paths+"\n\n"+(ko ? "기존 버전 백업":"Previous version backup")+"\n~/"+FlipperInstall.backups +
            "\n\n"+(ko ? "Apple 공증 전인 베타입니다. 곡을 저장하고 DAW와 flipper를 종료해 주세요." :
                        "This beta is not notarized by Apple. Save your work and quit your DAW and flipper.")
        alert.addButton(withTitle:ko ? "취소":"Cancel")
        alert.addButton(withTitle:action)
        confirming=true
        defer{confirming=false}
        return alert.runModal() == .alertSecondButtonReturn
    }
    func startPlugin(_ msg:Payload,_ id:String){
        typealias F=FlipperInstall
        func reject(_ error:String){emit("pluginDone",["id":id,"error":error])}
        guard !testing,!hasDownload,!scanning,reportTask==nil else{return reject("busy")}
        guard id.range(of:#"\A[0-9]{1,24}\z"#,options:.regularExpression) != nil,
              let expected=pluginState,["install","update","current"].contains(expected.status),
              msg["product"] as? String==F.product,msg["version"] as? String==F.version,
              msg["hash"] as? String==F.hash,msg["mode"] as? String==expected.status,
              msg["stamp"] as? String==expected.stamp else{return reject("changed")}
        guard !dawRunning() else{return reject("inUse")}
        guard confirmPlugin(expected.status),!closing else{return reject("cancelled")}
        guard !dawRunning() else{return reject("inUse")}
        let fm=FileManager.default
        let work=fm.temporaryDirectory.appendingPathComponent("tripper-"+UUID().uuidString)
        do{try fm.createDirectory(at:work,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])}
        catch{return reject("write")}
        pluginID=id;pluginCancelled=false;pluginBackup=nil
        func phase(_ name:String,_ bytes:Int64=0){emit("pluginProgress",["id":id,"phase":name,"bytes":bytes])}
        func finish(_ error:String?,_ backup:URL?=nil){
            try? fm.removeItem(at:work)
            tasks["plugin"]=nil;pluginID=nil;installing=false;pluginBackup=backup
            var out:Payload=["id":id,"version":F.version,"mode":expected.status]
            if let error=error{out["error"]=error}
            if let backup=backup{out["backup"]=backup.path}
            emit("pluginDone",out)
            onDownloadClosed?()
        }
        phase("downloading")
        let task=Transfer(source:F.source,limit:F.bytes,expected:F.hash,directory:work,progress:{ bytes in
            DispatchQueue.main.async{if !self.pluginCancelled{phase("downloading",bytes)}}
        }){ response in
            DispatchQueue.main.async{
                if self.pluginCancelled{return finish("cancelled")}
                guard let name=response["name"] as? String else{return finish(response["error"] as? String ?? "invalidPackage")}
                phase("verifying")
                DispatchQueue.global(qos:.userInitiated).async{
                    let stage=work.appendingPathComponent("stage")
                    var backup:URL?
                    do{
                        try self.flipper.extract(work.appendingPathComponent(name),into:stage)
                        let proceed=DispatchQueue.main.sync{()->Bool in
                            if self.pluginCancelled || self.closing{return false}
                            self.installing=true;phase("installing");return true
                        }
                        guard proceed else{DispatchQueue.main.async{finish("cancelled")};return}
                        try self.flipper.commit(stage,expected:expected,backup:&backup,busy:{
                            DispatchQueue.main.sync{self.dawRunning()}
                        })
                    }catch{
                        let code=(error as? F.Failure)?.rawValue ?? "write"
                        DispatchQueue.main.async{[backup] in
                            if self.pluginCancelled{return finish("cancelled")}
                            if ["restored","recovery","changed"].contains(code){
                                self.installing=true
                                self.scan{finish(code,backup)}
                            }else{finish(code,backup)}
                        }
                        return
                    }
                    DispatchQueue.main.async{[backup] in
                        phase("rescanning")
                        self.scan{finish(nil,backup)}
                    }
                }
            }
        }
        tasks["plugin"]=task;task.start()
    }
}
