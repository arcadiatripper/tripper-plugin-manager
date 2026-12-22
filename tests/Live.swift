import Foundation
// Optional live integration check. The test writes only in its own temporary directory.
// No installer is mounted or opened.
@main struct LiveTest {
    static func main() throws{
        let fm=FileManager.default
        let root=fm.temporaryDirectory.appendingPathComponent("tripper-network-qa-"+UUID().uuidString)
        try fm.createDirectory(at:root,withIntermediateDirectories:true)
        defer{try? fm.removeItem(at:root)}
        let source=URL(fileURLWithPath:"build/beta-files.json")
        let response=try JSONSerialization.jsonObject(with:Data(contentsOf:source)) as! Payload
        guard let asset=response["mac"] as? Payload else{throw CocoaError(.fileReadCorruptFile)}
        try download(asset,"https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.9.0-beta/flipper-0.9.0-beta-macOS-universal.zip",150000000,root)
        if CommandLine.arguments.contains("--published"){
            let data=try Data(contentsOf:URL(fileURLWithPath:"build/published/fallback.json"))
            guard let files=try JSONSerialization.jsonObject(with:data) as? [Payload],files.count==2 else{throw CocoaError(.fileReadCorruptFile)}
            try download(files[0],"https://github.com/asb2m10/dexed/releases/download/v1.1.1/Dexed-1.1.1-macOS.dmg",50000000,root)
            try download(files[1],"https://github.com/surge-synthesizer/releases-xt/releases/download/1.3.4/surge-xt-macOS-1.3.4.dmg",500000000,root)
        }
    }
    static func download(_ asset:Payload,_ target:String,_ maximum:Int64,_ root:URL) throws{
        guard let link=asset["url"] as? String,link==target,
              let url=Sources.file(link),let expected=asset["hash"] as? String,expected.count==64,
              let size=asset["size"] as? NSNumber,size.int64Value>0,size.int64Value<maximum else{throw CocoaError(.fileReadCorruptFile)}
        let group=DispatchSemaphore(value:0)
        var result=Payload()
        var progressEvents=0
        let job=Transfer(source:url,limit:size.int64Value,expected:expected,directory:root,progress:{_ in progressEvents+=1}){
            result=$0;group.signal()
        }
        job.start()
        guard group.wait(timeout:.now()+240) == .success else{
            job.cancel();throw CocoaError(.fileReadUnknown)
        }
        guard result["hash"] as? String==expected,(result["bytes"] as? Int64)==size.int64Value,progressEvents>0 else{
            print("FAIL",url.lastPathComponent,result["error"] ?? "metadata")
            throw CocoaError(.fileReadUnknown)
        }
        let file=root.appendingPathComponent(url.lastPathComponent)
        let attrs=try file.resourceValues(forKeys:[.quarantinePropertiesKey])
        guard attrs.quarantineProperties != nil else{throw CocoaError(.fileReadUnknown)}
        print("PASS",url.lastPathComponent,"verified",size,"bytes",progressEvents,"progress events, quarantine present")
    }
}
