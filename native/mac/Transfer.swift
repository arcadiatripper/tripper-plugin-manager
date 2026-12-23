import Foundation
import CryptoKit
import CoreServices
import Darwin

enum Sources {
    static let feeds = [
        "grain":"https://api.github.com/repos/arcadiatripper/flipper-sampler/releases/latest",
        "oas":"https://open-audio-stack.github.io/open-audio-stack-registry/",
        "dexed":"https://api.github.com/repos/asb2m10/dexed/releases/latest",
        "surge":"https://api.github.com/repos/surge-synthesizer/releases-xt/releases/latest"
    ]
    static let hosts:Set<String>=["github.com","objects.githubusercontent.com","release-assets.githubusercontent.com","github-releases.githubusercontent.com"]
    static func https(_ url:URL) -> Bool {
        url.scheme=="https" && url.user==nil && url.password==nil && url.port==nil && url.host != nil
    }
    static func notice(_ version:String) -> URL? {
        guard version.range(of:#"\A(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){2}\z"#,options:.regularExpression) != nil else{return nil}
        return URL(string:"https://github.com/arcadiatripper/flipper-sampler/releases/download/v\(version)/flipper-update.json")
    }
    static func file(_ raw:String) -> URL? {
        guard raw.count<900, let u=URL(string:raw),https(u),u.host=="github.com",u.query==nil,u.fragment==nil,
              let decoded=u.path.removingPercentEncoding,!decoded.contains("\\") else{return nil}
        let parts=decoded.components(separatedBy:"/")
        guard parts.count==7,parts[3]=="releases",parts[4]=="download",
              parts.dropFirst().allSatisfy({!$0.isEmpty && $0 != "." && $0 != ".."}),
              ["zip","dmg","pkg"].contains(u.pathExtension.lowercased()),
              u.lastPathComponent.utf8.count<=225,!u.lastPathComponent.hasPrefix("."),
              u.lastPathComponent.range(of:#"^[\p{L}\p{N} ()+._-]+$"#,options:.regularExpression) != nil else{return nil}
        return u
    }
    static func quarantine(_ temp:URL,source:URL) throws {
        var file=temp, attrs=URLResourceValues()
        attrs.quarantineProperties=[
            kLSQuarantineTypeKey as String:kLSQuarantineTypeWebDownload,
            kLSQuarantineDataURLKey as String:source,
            kLSQuarantineTimeStampKey as String:Date(),
            kLSQuarantineAgentNameKey as String:"tripper plugin manager"
        ]
        try file.setResourceValues(attrs)
    }
    static func publish(_ file:URL,dir:URL,source:URL) throws ->URL{
        try quarantine(file,source:source)
        let name=source.deletingPathExtension().lastPathComponent
        for i in 0...999 {
            let target=dir.appendingPathComponent(name+(i==0 ? "" : " (\(i))")).appendingPathExtension(source.pathExtension)
            // Atomic no-replace rename in the user-selected directory.
            if renamex_np(file.path,target.path,UInt32(RENAME_EXCL)) == 0 {return target}
            if errno != EEXIST {throw POSIXError(POSIXErrorCode(rawValue:errno) ?? .EIO)}
        }
        throw CocoaError(.fileWriteFileExists)
    }
}

// One request on one serial delegate queue. The main thread never parses plugin binaries or hashes files.
final class Transfer:NSObject,URLSessionDataDelegate,@unchecked Sendable {
    let source:URL
    let limit:Int64
    let expected:String?
    let directory:URL?
    // Only the hard-coded Grain notice endpoint can request a metadata asset.
    private var metadataAsset:Bool {
        guard expected==nil,directory==nil,limit==16384 else{return false}
        let tag=source.deletingLastPathComponent().lastPathComponent
        return tag.hasPrefix("v") && Sources.notice(String(tag.dropFirst()))==source
    }
    let progress:(Int64)->Void
    let complete:(Payload)->Void
    private var bytes:Int64=0
    private var digest=SHA256()
    private var data=Data()
    private var temp:URL?
    private var output:FileHandle?
    private var reason:String?
    private var retryAt:Int64?
    private var last=Date.distantPast
    private var task:URLSessionDataTask?
    init(source:URL,limit:Int64,expected:String?=nil,directory:URL?=nil,
         progress:@escaping(Int64)->Void={_ in},complete:@escaping(Payload)->Void){
        self.source=source;self.limit=limit;self.expected=expected;self.directory=directory
        self.progress=progress;self.complete=complete
    }
    func start(){
        let config=URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies=false
        config.urlCache=nil
        config.urlCredentialStorage=nil
        config.timeoutIntervalForRequest=expected==nil ? 14:35
        config.timeoutIntervalForResource=expected==nil ? 35:3600
        let session=URLSession(configuration:config,delegate:self,delegateQueue:nil)
        var req=URLRequest(url:source)
        req.setValue("tripper-plugin-manager/"+ManagerUpdate.version,forHTTPHeaderField:"User-Agent")
        req.setValue(expected==nil && !metadataAsset ? "application/json":"application/octet-stream",forHTTPHeaderField:"Accept")
        task=session.dataTask(with:req)
        task?.resume()
        session.finishTasksAndInvalidate()
    }
    func cancel(){task?.cancel()}
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,
                    newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void){
        if let u=request.url,Sources.https(u),let host=u.host,
           (expected==nil && !metadataAsset ? host==source.host : Sources.hosts.contains(host)){
            completionHandler(request)
        }else{reason="redirect";completionHandler(nil)}
    }
    func urlSession(_ session:URLSession,dataTask:URLSessionDataTask,didReceive response:URLResponse,
                    completionHandler:@escaping(URLSession.ResponseDisposition)->Void){
        let http=response as? HTTPURLResponse
        let status=http?.statusCode ?? 0
        guard status==200 else{
            if reason==nil,let http=http,[403,429].contains(status){
                let empty=http.value(forHTTPHeaderField:"X-RateLimit-Remaining")=="0"
                let now=Int64(Date().timeIntervalSince1970*1000)
                var until:Int64=0
                if let seconds=Int64(http.value(forHTTPHeaderField:"Retry-After") ?? ""),seconds>0,seconds<=86400{
                    until=now+seconds*1000
                }
                if empty,let reset=Int64(http.value(forHTTPHeaderField:"X-RateLimit-Reset") ?? ""),reset>now/1000,reset<=now/1000+86400{
                    until=max(until,reset*1000)
                }
                if status==429 || empty || until>0{
                    reason="rate";retryAt=until>now ? until:now+60000
                }
            }
            reason=reason ?? "http\(status)"
            completionHandler(.cancel);return
        }
        if response.expectedContentLength>limit {reason="size";completionHandler(.cancel);return}
        if let dir=directory {
            do {
                try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
                if let free=try? dir.resourceValues(forKeys:[.volumeAvailableCapacityKey]).volumeAvailableCapacity,
                   Int64(free)<limit+1048576 {reason="space";completionHandler(.cancel);return}
                let file=dir.appendingPathComponent(".tripper-\(UUID().uuidString).part")
                let fd=Darwin.open(file.path,O_EXCL|O_CREAT|O_WRONLY|O_NOFOLLOW,0o600)
                guard fd>=0 else{throw CocoaError(.fileWriteUnknown)}
                temp=file;output=FileHandle(fileDescriptor:fd,closeOnDealloc:true)
            }catch{reason="write";completionHandler(.cancel);return}
        }
        completionHandler(.allow)
    }
    func urlSession(_ session:URLSession,dataTask:URLSessionDataTask,didReceive chunk:Data){
        if reason != nil {return}
        bytes+=Int64(chunk.count)
        guard bytes<=limit else{reason="size";dataTask.cancel();return}
        if let out=output {
            do{try out.write(contentsOf:chunk)}catch{reason="write";dataTask.cancel();return}
            digest.update(data:chunk)
            if Date().timeIntervalSince(last)>0.15 {last=Date();progress(bytes)}
        }else if expected==nil{data.append(chunk)}
    }
    func urlSession(_ session:URLSession,task:URLSessionTask,didCompleteWithError error:Error?){
        defer{ if let file=temp{try? FileManager.default.removeItem(at:file)} }
        do{try output?.close()}catch{reason="write"}
        if let code=reason {
            var failure:Payload=["error":code]
            if let retryAt=retryAt{failure["retryAt"]=retryAt}
            complete(failure);return
        }
        if let e=error as? URLError{
            complete(["error":e.code == .cancelled ? "cancelled":e.code == .timedOut ? "timeout":"offline"]);return
        }
        guard error==nil else{complete(["error":"offline"]);return}
        if let hash=expected,let dir=directory,let file=temp{
            guard bytes==limit else{complete(["error":"size"]);return}
            let actual=digest.finalize().map{String(format:"%02x",$0)}.joined()
            guard actual==hash else{complete(["error":"hash"]);return}
            do{
                let result=try Sources.publish(file,dir:dir,source:source)
                temp=nil
                complete(["name":result.lastPathComponent,"bytes":bytes,"hash":actual])
            }catch{complete(["error":"write"])}
        }else if expected==nil,let text=String(data:data,encoding:.utf8) {
            var receipt:Payload=["text":text]
            if metadataAsset{
                receipt["bytes"]=data.count
                receipt["hash"]=SHA256.hash(data:data).map{String(format:"%02x",$0)}.joined()
            }
            complete(receipt)
        }else{complete(["error":"data"])}
    }
}
