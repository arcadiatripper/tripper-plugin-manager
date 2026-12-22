import Foundation

// No saved cookies, redirects, query parameters or automatic retries.
final class Report:NSObject,URLSessionTaskDelegate,@unchecked Sendable {
    static let endpoint=URL(string:"https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/formResponse")!
    static let receipt="Your tripper plugin manager report was received."

    static func request(_ fields:Payload)->URLRequest? {
        guard fields["consent"] as? Bool == true,let issue=fields["issue"] as? String,
              !issue.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,issue.utf16.count<=3000,
              let expected=fields["expected"] as? String,expected.utf16.count<=1500,
              let frequency=fields["repeat"] as? String,
              let choice=["":"","yes":"네 / Yes","no":"아니요 / No","sometimes":"가끔 / Sometimes"][frequency],
              let system=fields["system"] as? String,system.utf16.count<=512,
              let email=fields["email"] as? String,email.utf16.count<=254,
              email.rangeOfCharacter(from:.newlines)==nil else{return nil}
        let values=[("19515558",issue),("2063800515",expected),("314466843",choice),("1883770094",system),("1689777247",email)]
        let allowed=CharacterSet.alphanumerics.union(CharacterSet(charactersIn:"-._~"))
        var encoded=[String]()
        for (id,value) in values where !value.isEmpty {
            guard let text=value.addingPercentEncoding(withAllowedCharacters:allowed) else{return nil}
            encoded.append("entry."+id+"="+text)
        }
        var req=URLRequest(url:endpoint)
        req.httpMethod="POST"
        req.setValue("application/x-www-form-urlencoded; charset=utf-8",forHTTPHeaderField:"Content-Type")
        req.httpBody=Data(encoded.joined(separator:"&").utf8)
        return req
    }
    static func received(_ response:URLResponse?,data:Data?)->Bool {
        guard (response as? HTTPURLResponse)?.statusCode==200,let data=data,let html=String(data:data,encoding:.utf8) else{return false}
        return html.contains(receipt) && html.range(of:"<form ",options:.caseInsensitive)==nil
    }
    func submit(_ request:URLRequest,done:@escaping (Bool)->Void)->URLSessionDataTask {
        let config=URLSessionConfiguration.ephemeral
        config.httpCookieStorage=nil
        config.urlCredentialStorage=nil
        config.urlCache=nil
        config.timeoutIntervalForResource=20
        let session=URLSession(configuration:config,delegate:self,delegateQueue:nil)
        let job=session.dataTask(with:request){data,response,error in
            session.finishTasksAndInvalidate()
            DispatchQueue.main.async{done(error==nil && Self.received(response,data:data))}
        }
        job.resume()
        return job
    }
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,
                    newRequest request:URLRequest,completionHandler:@escaping (URLRequest?)->Void){
        completionHandler(nil)
    }
}
