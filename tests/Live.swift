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
        guard let asset=response["mac"] as? Payload,
              let link=asset["url"] as? String,
              link=="https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.9.0-beta/flipper-0.9.0-beta-macOS-universal.zip",
              let url=Sources.file(link),let expected=asset["hash"] as? String,expected.count==64,
              let size=asset["size"] as? NSNumber,size.int64Value<150000000 else{throw CocoaError(.fileReadCorruptFile)}
        let group=DispatchSemaphore(value:0)
        var result=Payload()
        var progressEvents=0
        let job=Transfer(source:url,limit:size.int64Value,expected:expected,directory:root,progress:{_ in progressEvents+=1}){
            result=$0;group.signal()
        }
        job.start()
        guard group.wait(timeout:.now()+150) == .success else{
            job.cancel();throw CocoaError(.fileReadUnknown)
        }
        guard result["hash"] as? String==expected,(result["bytes"] as? Int64)==size.int64Value,progressEvents>0 else{
            print("FAIL",result["error"] ?? "metadata")
            try fm.removeItem(at:root)
            exit(1)
        }
        let file=root.appendingPathComponent(url.lastPathComponent)
        let attrs=try file.resourceValues(forKeys:[.quarantinePropertiesKey])
        guard attrs.quarantineProperties != nil else{throw CocoaError(.fileReadUnknown)}
        print("PASS",url.lastPathComponent,"verified",size,"bytes",progressEvents,"progress events, quarantine present")
    }
}
