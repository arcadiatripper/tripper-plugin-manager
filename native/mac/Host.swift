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
    private var scanning=false
    private let defaults=UserDefaults.standard
    private var receivePending=false
    var hasDownload:Bool {tasks["download"] != nil}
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
    func scan(){
        guard !scanning else{receivePending=true;return}
        scanning=true
        let folders=roots
        emit("scanning",[:])
        DispatchQueue.global(qos:.userInitiated).async{
            var result=Inventory()
            result.scan(Inventory.standard+folders.map{URL(fileURLWithPath:$0)},required:Set(folders))
            DispatchQueue.main.async{
                self.locations=result.locations
                self.scanning=false
                self.emit("inventory",["items":result.items,"warnings":result.warnings])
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
    func stop(){for task in tasks.values{task.cancel()}}
    func handle(_ msg:Payload){
        guard !closing else{return}
        let cmd=msg["cmd"] as? String ?? ""
        let id=msg["id"] as? String ?? ""
        switch cmd{
        case "init":
            let v=ProcessInfo.processInfo.operatingSystemVersion
            var d=paths()
            var arm:Int32=0
            var size=MemoryLayout<Int32>.size
            _=sysctlbyname("hw.optional.arm64",&arm,&size,nil,0)
            d["os"]="mac";d["arch"]=arm==1 ? "arm64":"x64"
            d["system"]="\(v.majorVersion).\(v.minorVersion).\(v.patchVersion)"
            d["prefs"]=prefs;d["test"]=testing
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
        case "cancel":tasks["download"]?.cancel()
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
