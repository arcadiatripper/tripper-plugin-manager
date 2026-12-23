import Foundation
import CryptoKit

@main struct MacTests {
    static func main() throws{
        let fm=FileManager.default
        let root=fm.temporaryDirectory.appendingPathComponent("tripper-qa-"+UUID().uuidString)
        try fm.createDirectory(at:root,withIntermediateDirectories:true)
        defer{try? fm.removeItem(at:root)}
        var tests=0
        func expect(_ ok:Bool,_ description:String){
            guard ok else{print("FAIL: "+description);exit(1)}
            tests+=1
        }
        func fixture(_ name:String)throws->String {try String(contentsOfFile:"build/updates-test/"+name,encoding:.utf8)}
        do{try FlipperTests.run(root,expect)}catch{print("FAIL flipper",error);exit(1)}
        let publicKey=try fixture("public.txt")
        let latest=try fixture("new.json")
        let release=ManagerUpdate.verified(latest,key:publicKey)
        expect(release?.available==true && release?.bytes==1025 && release?.hash==String(repeating:"a",count:64),"manager Mac fields")
        expect(release?.source.absoluteString=="https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.2/tripper-plugin-manager-0.2.2-macOS-universal.zip","fixed manager location")
        expect(ManagerUpdate.verified(latest)==nil,"reject unrelated key")
        expect(ManagerUpdate.verified(try fixture("same-version.json"),key:publicKey)?.available==true,"build update")
        expect(ManagerUpdate.verified(try fixture("current.json"),key:publicKey)?.available==false,"no repeat")
        let previous=try fixture("previous.json")
        expect(ManagerUpdate.verified(previous,key:publicKey,checking:true)?.available==false,"prior signed announcement")
        expect(ManagerUpdate.verified(previous,key:publicKey)==nil,"no downgrade")
        expect(ManagerUpdate.verified(previous,checking:true)==nil,"check requires the correct signer")
        var report:Payload=["issue":"A&B + 한글","expected":"","repeat":"no","system":"","email":""]
        expect(Report.request(report)==nil,"no implicit consent")
        report["consent"]=true
        let req=Report.request(report)
        let encoded=String(decoding:req?.httpBody ?? Data(),as:UTF8.self)
        expect(req?.httpMethod=="POST" && req?.url==Report.endpoint && req?.url?.query==nil,"fixed endpoint")
        expect(encoded.contains("A%26B%20%2B") && encoded.contains("entry.314466843=") &&
               !encoded.contains("1883770094") && !encoded.contains("1689777247"),"form encoding and optional fields")
        report["repeat"]="unknown"
        expect(Report.request(report)==nil,"unknown choice")
        let http=HTTPURLResponse(url:Report.endpoint,statusCode:200,httpVersion:nil,headerFields:nil)
        expect(Report.received(http,data:Data(Report.receipt.utf8)),"explicit receipt")
        expect(!Report.received(http,data:Data(("<form action='retry'>"+Report.receipt).utf8)),"no false receipt")
        for bad in try fixture("reject.txt").components(separatedBy:"\n"){
            expect(ManagerUpdate.verified(bad,key:publicKey)==nil,"invalid manager manifest")
        }
        let library=root.appendingPathComponent("Library")
        let sub=library.appendingPathComponent("Vendor")
        let bundle=sub.appendingPathComponent("Dexed.vst3")
        let contents=bundle.appendingPathComponent("Contents")
        try fm.createDirectory(at:contents,withIntermediateDirectories:true)
        let meta:Payload=["CFBundleIdentifier":"com.digitalsuburban.Dexed","CFBundleShortVersionString":"1.0.1",
                          "AudioComponents":[["name":"Digital Suburban: Dexed"]]]
        try PropertyListSerialization.data(fromPropertyList:meta,format:.binary,options:0).write(to:contents.appendingPathComponent("Info.plist"))
        try fm.createDirectory(at:sub.appendingPathComponent("플리퍼.component/Contents"),withIntermediateDirectories:true)
        try fm.createSymbolicLink(at:library.appendingPathComponent("Link.vst3"),withDestinationURL:bundle)
        try fm.createSymbolicLink(at:sub.appendingPathComponent("Circular"),withDestinationURL:library)
        let missing=library.appendingPathComponent("Missing")
        var inv=Inventory()
        inv.scan([library,missing],required:Set([missing.path]))
        expect(inv.items.count==2,"nested, duplicate and symlink \(inv.items) \(inv.warnings) visited \(inv.visited)")
        inv.scan([sub])
        expect(inv.items.count==2,"overlapping roots")
        expect(inv.warnings==["Missing"],"required folder")
        expect(inv.locations.count==2,"scoped tokens")
        let dexed=inv.items.first{$0["name"] as? String=="Dexed"}
        expect(dexed?["version"] as? String=="1.0.1","plist")
        expect(dexed?["author"] as? String=="Digital Suburban","publisher")
        let origin="https://github.com/example/fixture/releases/download/1.0.0/"
        for tail in ["../escape.zip",".hidden.dmg","payload.app","bad%2Fname.dmg","evil.dmg?name=x","x.dmg#x","file.exe","a.dmg%00"]{
            expect(Sources.file(origin+tail)==nil,"bad name: "+tail)
        }
        for bad in ["http://github.com", "https://github.com.evil.example", "https://example@github.com","https://github.com:444"]{
            expect(Sources.file(origin.replacingOccurrences(of:"https://github.com",with:bad)+"file.zip")==nil,"origin")
        }
        for bad in ["0.8.1-rc1","v1.2.3","../dev","01.2.3","1234567.2.3","1.1.1\n"]{
            expect(Sources.notice(bad)==nil,"grain version")
        }
        let notice=Sources.notice("0.8.2")!
        expect(notice.absoluteString=="https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.8.2/flipper-update.json","notice endpoint")
        let source=Sources.file(origin+"Example-1.0.dmg")!
        let bytes=Data("not an installer, only fixture data".utf8)
        let expected=SHA256.hash(data:bytes).map{String(format:"%02x",$0)}.joined()
        let session=URLSession(configuration:.ephemeral)
        let task=session.dataTask(with:source)
        func mock(request:URL=source,limit:Int64=Int64(bytes.count),hash:String?=expected,code:Int=200,stop:Bool=false,headers:[String:String]=[:])->Payload{
            var result=Payload()
            let job=Transfer(source:request,limit:limit,expected:hash,directory:hash==nil ? nil:root){result=$0}
            let response=HTTPURLResponse(url:source,statusCode:code,httpVersion:"HTTP/1.1",headerFields:headers)!
            var allowed=false
            job.urlSession(session,dataTask:task,didReceive:response){allowed=$0 == .allow}
            if allowed{
                job.urlSession(session,dataTask:task,didReceive:bytes.prefix(5))
                if !stop{job.urlSession(session,dataTask:task,didReceive:bytes.suffix(bytes.count-5))}
            }
            job.urlSession(session,task:task,didCompleteWithError:stop ? URLError(.cancelled):nil)
            return result
        }
        expect(mock(hash:String(repeating:"0",count:64))["error"] as? String=="hash","checksum mismatch")
        expect(mock(limit:1)["error"] as? String=="size","size overflow")
        expect(mock(limit:100)["error"] as? String=="size","truncation")
        expect(mock(code:429)["error"] as? String=="rate","rate limit")
        let now=Int64(Date().timeIntervalSince1970*1000)
        expect(mock(code:403)["error"] as? String=="http403","ordinary access refusal")
        expect((mock(code:403,headers:["retry-after":"125"])["retryAt"] as? Int64 ?? 0)>=now+125000,"secondary retry delay")
        let reset=now/1000+300
        let limited=mock(code:403,headers:["X-RateLimit-Remaining":"0","X-RateLimit-Reset":String(reset),"Retry-After":"90"])
        expect(limited["retryAt"] as? Int64==reset*1000,"primary reset")
        let badDelay=mock(code:429,headers:["X-RateLimit-Remaining":"0","X-RateLimit-Reset":String(Int64.max),"Retry-After":"300000"])
        expect((badDelay["retryAt"] as? Int64 ?? 0)<now+120000,"oversized delay ignored")
        expect(mock(stop:true)["error"] as? String=="cancelled","cancel")
        expect(mock(hash:nil)["text"] as? String==String(decoding:bytes,as:UTF8.self),"feed bytes")
        let note=mock(request:notice,limit:16384,hash:nil)
        expect(note["bytes"] as? Int==bytes.count && note["hash"] as? String==expected,"notice hashes exact bytes")
        expect(note["text"] as? String==String(decoding:bytes,as:UTF8.self),"notice text")
        let done=mock()
        expect(done["hash"] as? String==expected,"SHA verification and quarantine \(done)")
        let file=root.appendingPathComponent(source.lastPathComponent)
        let data=try Data(contentsOf:file)
        expect(data==bytes,"saved byte content")
        let attrs=try file.resourceValues(forKeys:[.quarantinePropertiesKey])
        expect(attrs.quarantineProperties != nil,"quarantined")
        expect(mock()["name"] as? String=="Example-1.0 (1).dmg","no overwrite")
        let remainder=try fm.contentsOfDirectory(atPath:root.path).filter{$0.hasSuffix(".part")}
        expect(remainder.isEmpty,"partial cleanup")
        session.invalidateAndCancel()
        // This signed dummy bundle is never launched. All exchanges happen inside the test directory.
        let original=root.appendingPathComponent("Original.app")
        try fm.createDirectory(at:original,withIntermediateDirectories:false)
        let old=original.appendingPathComponent("keep")
        try Data("original".utf8).write(to:old)
        let buildFolder=root.appendingPathComponent(release!.folder)
        let new=buildFolder.appendingPathComponent(ManagerUpdate.appName)
        let bin=new.appendingPathComponent("Contents/MacOS/Manager")
        try fm.createDirectory(at:bin.deletingLastPathComponent(),withIntermediateDirectories:true)
        try fm.copyItem(at:URL(fileURLWithPath:CommandLine.arguments[0]),to:bin)
        let plist=["CFBundleIdentifier":ManagerUpdate.identifier,"CFBundleExecutable":"Manager","CFBundlePackageType":"APPL",
                   "CFBundleShortVersionString":"0.2.2","CFBundleVersion":"27"]
        try PropertyListSerialization.data(fromPropertyList:plist,format:.xml,options:0).write(to:new.appendingPathComponent("Contents/Info.plist"))
        func run(_ tool:String,_ arguments:[String])throws{
            let cmd=Process();cmd.executableURL=URL(fileURLWithPath:tool);cmd.arguments=arguments
            try cmd.run();cmd.waitUntilExit()
            expect(cmd.terminationStatus==0,tool)
        }
        try run("/usr/bin/codesign",["--force","--sign","-",new.path])
        let raw=root.appendingPathComponent("dummy.zip")
        try run("/usr/bin/ditto",["-c","-k","--keepParent",buildFolder.path,raw.path])
        let plan=try ManagerInstall.staging(beside:original)
        defer{plan.cleanup()}
        let archive=try Sources.publish(raw,dir:plan.work,source:release!.source)
        let zip=try Data(contentsOf:archive)
        let fixtureUpdate=ManagerUpdate(number:"0.2.2",build:27,bytes:Int64(zip.count),hash:SHA256.hash(data:zip).map{String(format:"%02x",$0)}.joined())
        do{try plan.prepare(release!);expect(false,"changed ZIP accepted")}
        catch{expect(fm.fileExists(atPath:old.path),"unverified archive leaves original intact")}
        try plan.prepare(fixtureUpdate)
        try plan.swap(fixtureUpdate)
        expect(fm.isExecutableFile(atPath:original.appendingPathComponent("Contents/MacOS/Manager").path),"replace")
        let attributes=try original.resourceValues(forKeys:[.quarantinePropertiesKey])
        expect(attributes.quarantineProperties != nil,"updated app keeps quarantine")
        try plan.swap(fixtureUpdate)
        expect(try Data(contentsOf:old)==Data("original".utf8),"atomic rollback")
        let symbolic=root.appendingPathComponent("Redirect.app")
        try fm.createSymbolicLink(at:symbolic,withDestinationURL:original)
        expect((try? ManagerInstall.staging(beside:symbolic))==nil,"do not replace symlinks")
        print("PASS \(tests) macOS inventory and download checks")
    }
}
