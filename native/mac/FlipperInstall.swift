import Foundation
import CryptoKit
import Darwin

struct FlipperInstall {
    static let product="arcadiatripper/flipper-sampler"
    static let version="0.9.0"
    static let root="flipper-0.9.0-beta-macOS-universal"
    static let source=URL(string:"https://github.com/\(product)/releases/download/v\(version)-beta/\(root).zip")!
    static let bytes:Int64=47540704
    static let hash="45183a6ada8dda4168013eb6971951cea1b2187fe2ad22b74e1462622dd7a42b"
    static let destinations=["Library/Audio/Plug-Ins/Components/flipper.component",
                             "Library/Audio/Plug-Ins/VST3/flipper.vst3","Applications/flipper.app"]
    static let backups="Library/Application Support/tripper/Flipper Backups"
    let home:URL
    private let fm=FileManager.default
    var targets:[URL]{Self.destinations.map{home.appendingPathComponent($0)}}

    enum Failure:String,Error {case invalidPackage, conflict, changed, inUse, write, restored, recovery}
    struct State {
        let status:String, installed:String, stamp:String
        var recipe:Payload {
            ["id":product,"version":version,"size":bytes,"url":source.absoluteString,"hash":hash,
             "status":status,"installed":installed,"stamp":stamp]
        }
    }
    static func busy(_ name:String,_ identifier:String)->Bool {
        let id=identifier.lowercased(), app=name.lowercased()
        return ["com.tripper.flipper","com.apple.logic10","com.apple.garageband10","com.ableton.live",
                "com.image-line.flstudio","com.steinberg.cubase","com.cockos.reaper","com.presonus.studioone",
                "com.bitwig.studio","com.avid.protools","com.apple.mainstage"].contains{ id.hasPrefix($0) }
            || ["flipper","logic pro","garageband","ableton live","live","fl studio","cubase","reaper",
                "studio one","bitwig studio","pro tools","mainstage","로직 프로"].contains{app==$0 || app.hasPrefix($0+" ")}
    }

    // Reject links, including dangling links, at each level below the trusted home.
    private func info(_ url:URL)throws->stat? {
        var s=stat()
        if lstat(url.path,&s) != 0 {
            if errno==ENOENT{return nil}
            throw Failure.conflict
        }
        guard s.st_mode & S_IFMT != S_IFLNK else{throw Failure.conflict}
        return s
    }
    private func directory(_ path:String,create:Bool)throws->URL {
        var dir=home
        for part in path.split(separator:"/"){
            dir.appendPathComponent(String(part),isDirectory:true)
            if let s=try info(dir){
                guard s.st_mode & S_IFMT == S_IFDIR else{throw Failure.conflict}
            }else if create{try fm.createDirectory(at:dir,withIntermediateDirectories:false)}
        }
        return dir
    }
    private func bundleVersion(_ url:URL)throws->String {
        let contents=url.appendingPathComponent("Contents")
        let plist=contents.appendingPathComponent("Info.plist")
        let mac=contents.appendingPathComponent("MacOS")
        let exe=mac.appendingPathComponent("flipper")
        guard try info(contents) != nil,try info(mac) != nil,
              let file=try info(plist),file.st_size<1048576,file.st_mode & S_IFMT == S_IFREG,
              let binary=try info(exe),binary.st_mode & S_IFMT == S_IFREG,fm.isExecutableFile(atPath:exe.path),
              let meta=try PropertyListSerialization.propertyList(from:Data(contentsOf:plist),format:nil) as? Payload,
              meta["CFBundleIdentifier"] as? String=="com.tripper.flipper",
              meta["CFBundleExecutable"] as? String=="flipper",
              let v=meta["CFBundleShortVersionString"] as? String,Sources.notice(v) != nil else{throw Failure.conflict}
        return v
    }
    func state()->State {
        var versions=[String](), stamps=[String]()
        do{
            for (path,url) in zip(Self.destinations,targets){
                _=try directory((path as NSString).deletingLastPathComponent,create:false)
                guard let s=try info(url) else{stamps.append("-");continue}
                guard s.st_mode & S_IFMT == S_IFDIR else{throw Failure.conflict}
                let v=try bundleVersion(url)
                versions.append(v)
                stamps.append("\(s.st_dev):\(s.st_ino):\(s.st_ctimespec.tv_sec):\(s.st_ctimespec.tv_nsec):\(v)")
            }
        }catch{return State(status:"conflict",installed:"",stamp:"")}
        let ordered=versions.sorted{$0.compare($1,options:.numeric) == .orderedAscending}
        let status=versions.isEmpty ? "install" :
            ordered.last!.compare(Self.version,options:.numeric) == .orderedDescending ? "newer" :
            versions.count==3 && ordered.first==Self.version ? "current":"update"
        return State(status:status,installed:ordered.first ?? "",stamp:stamps.joined(separator:"/"))
    }
    func scanned(_ items:[Payload])->State {
        let result=state()
        if result.status=="conflict"{return result}
        func canonical(_ url:URL)->String{url.resolvingSymlinksInPath().path.lowercased()}
        let paths=Set(targets.prefix(2).map(canonical))
        let matches=items.filter{($0["bundle"] as? String=="com.tripper.flipper" ||
            ($0["name"] as? String)?.lowercased()=="flipper") && ["AU","VST3"].contains($0["format"] as? String ?? "")}
        if matches.contains(where:{!paths.contains(canonical(URL(fileURLWithPath:$0["path"] as? String ?? "")))}){
            return State(status:"anotherCopy",installed:"",stamp:"")
        }
        if result.status=="current" && matches.filter({$0["version"] as? String==Self.version}).count != 2 {
            return State(status:"rescan",installed:"",stamp:"")
        }
        return result
    }

    static func verify(_ file:URL,size:Int64=bytes,digest:String=hash)throws {
        guard try file.resourceValues(forKeys:[.fileSizeKey]).fileSize==Int(size) else{throw Failure.invalidPackage}
        let actual=SHA256.hash(data:try Data(contentsOf:file,options:.mappedIfSafe)).map{String(format:"%02x",$0)}.joined()
        guard actual==digest else{throw Failure.invalidPackage}
    }
    private func run(_ program:String,_ arguments:[String])throws->Data {
        let task=Process(), pipe=Pipe()
        task.executableURL=URL(fileURLWithPath:program)
        task.arguments=arguments
        task.environment=["LC_ALL":"C"]
        task.standardOutput=pipe
        try task.run()
        let data=pipe.fileHandleForReading.readDataToEndOfFile()
        task.waitUntilExit()
        guard task.terminationStatus==0 else{throw Failure.invalidPackage}
        return data
    }
    // Only accept the release's plain Unix files. unzip never receives an output
    // path. Even a misleading local header cannot write a path or create a link.
    static func entries(_ listing:String)throws->[String] {
        var names=[String](),seen=Set<String>()
        for line in listing.split(separator:"\n"){
            let fields=line.split(whereSeparator:{$0.isWhitespace})
            guard fields.count==10,fields[0].first=="-",fields[2]=="unx",
                  fields[9].hasPrefix(root+"/") else{throw Failure.invalidPackage}
            let name=String(fields[9].dropFirst(root.count+1))
            guard name.components(separatedBy:"/").allSatisfy({$0.range(of:#"\A[A-Za-z0-9_][A-Za-z0-9._-]*\z"#,options:.regularExpression) != nil}),
                  seen.insert(name.lowercased()).inserted else{throw Failure.invalidPackage}
            if destinations.contains(where:{name.hasPrefix(($0 as NSString).lastPathComponent+"/Contents/")}){names.append(name)}
        }
        guard !names.isEmpty else{throw Failure.invalidPackage}
        return names
    }
    func extract(_ file:URL,into stage:URL)throws {
        try Self.verify(file)
        let data=try run("/usr/bin/zipinfo",["-l-h-t",file.path])
        guard let listing=String(data:data,encoding:.utf8) else{throw Failure.invalidPackage}
        let names=try Self.entries(listing)
        try fm.createDirectory(at:stage,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        for name in names {
            let out=stage.appendingPathComponent(name)
            let bytes=try run("/usr/bin/unzip",["-p",file.path,Self.root+"/"+name])
            try fm.createDirectory(at:out.deletingLastPathComponent(),withIntermediateDirectories:true)
            try bytes.write(to:out,options:.withoutOverwriting)
            if name.hasSuffix("/Contents/MacOS/flipper"){try fm.setAttributes([.posixPermissions:0o755],ofItemAtPath:out.path)}
        }
        for target in targets {
            let bundle=stage.appendingPathComponent(target.lastPathComponent)
            guard (try? bundleVersion(bundle))==Self.version else{throw Failure.invalidPackage}
            try Sources.quarantine(bundle,source:Self.source)
        }
    }

    // Stage on each destination volume. Swapping leaves the original inode
    // available for rollback independently of the persistent user backup.
    func commit(_ stage:URL,expected:State,backup:inout URL?,busy:()->Bool,
                beforeSwap:(Int)throws->Void={_ in})throws {
        func check()throws {
            let now=state()
            guard ["install","update","current"].contains(expected.status),
                  now.status==expected.status,now.stamp==expected.stamp else{throw Failure.changed}
            if busy(){throw Failure.inUse}
        }
        backup=nil
        try check()
        // Serialize simultaneous manager copies without creating a lock file.
        let lockFD=open(home.path,O_RDONLY|O_DIRECTORY|O_NOFOLLOW)
        guard lockFD>=0 else{throw Failure.write}
        defer{close(lockFD)}
        guard flock(lockFD,LOCK_EX|LOCK_NB)==0 else{throw Failure.changed}
        var pending=[(url:URL,old:Bool)](), changed=0, preserve=false
        defer{
            if !preserve{for item in pending{try? fm.removeItem(at:item.url)}}
        }
        for (path,target) in zip(Self.destinations,targets){
            let parent=try directory((path as NSString).deletingLastPathComponent,create:true)
            let source=stage.appendingPathComponent(target.lastPathComponent)
            guard try info(source) != nil,try bundleVersion(source)==Self.version else{throw Failure.invalidPackage}
            let temp=parent.appendingPathComponent(".tripper-"+UUID().uuidString)
            let old=try info(target) != nil
            pending.append((temp,old))
            try fm.copyItem(at:source,to:temp)
            guard try bundleVersion(temp)==Self.version else{throw Failure.invalidPackage}
            if old {
                if backup==nil {
                    let base=try directory(Self.backups,create:true)
                    let date=DateFormatter()
                    date.locale=Locale(identifier:"en_US_POSIX")
                    date.dateFormat="yyyyMMdd-HHmmss"
                    let folder=base.appendingPathComponent(date.string(from:Date())+"-"+UUID().uuidString.prefix(8))
                    try fm.createDirectory(at:folder,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
                    backup=folder
                }
                try fm.copyItem(at:target,to:backup!.appendingPathComponent(target.lastPathComponent))
            }
        }
        try check()
        do{
            for (i,target) in targets.enumerated(){
                try beforeSwap(i)
                let item=pending[i]
                guard renamex_np(item.url.path,target.path,UInt32(item.old ? RENAME_SWAP:RENAME_EXCL))==0 else{throw Failure.write}
                changed+=1
            }
            guard state().status=="current" else{throw Failure.changed}
        }catch{
            guard changed>0 else{throw error}
            for i in (0..<changed).reversed(){
                let item=pending[i]
                if renamex_np(targets[i].path,item.url.path,UInt32(item.old ? RENAME_SWAP:RENAME_EXCL)) != 0{preserve=true}
            }
            let restored=state()
            if restored.status != expected.status || restored.installed != expected.installed{preserve=true}
            throw preserve ? Failure.recovery:Failure.restored
        }
    }
}
