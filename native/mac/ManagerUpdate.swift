import Foundation
import CryptoKit
import Darwin

/// The web UI can request a check or confirm it. Only the native app can select the release.
struct ManagerUpdate {
    static let version = "0.2.1"
    static let currentBuild = 27
    static let feed = URL(string:"https://raw.githubusercontent.com/arcadiatripper/tripper-plugin-manager/main/manager-update.json")!
    static let publicKey = "BDYSs2BgVueXgtSQdHUYxNue/uimDUMXLnbue1WU8PlYErzHncb1fchnpNEt51+HgeHgniuOuNuuqh1GFresHz8="
    static let identifier = "com.tripper.pluginmanager"
    static let appName = "tripper plugin manager.app"
    let number:String
    let build:Int
    let bytes:Int64
    let hash:String
    var folder:String { "tripper-plugin-manager-\(number)-macOS-universal" }
    var source:URL { URL(string:"https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v\(number)/\(folder).zip")! }
    var available:Bool { build > Self.currentBuild }

    private struct Envelope:Decodable { let release:String; let signature:Data }
    static func verified(_ text:String,key:String=publicKey,checking:Bool=false)->ManagerUpdate? {
        guard text.utf8.count<=2048,
              let item=try? JSONDecoder().decode(Envelope.self,from:Data(text.utf8)),
              let raw=Data(base64Encoded:key),
              let signer=try? P256.Signing.PublicKey(x963Representation:raw),
              let signature=try? P256.Signing.ECDSASignature(rawRepresentation:item.signature),
              signer.isValidSignature(signature,for:Data(item.release.utf8)) else{return nil}
        let f=item.release.components(separatedBy:"|")
        func decimal(_ s:String,max:Int)->Int? {
            guard let n=Int(s), n>=0, n<=max, String(n)==s else{return nil}
            return n
        }
        func digest(_ s:String)->Bool { s.utf8.count==64 && s.utf8.allSatisfy{(48...57).contains($0)||(97...102).contains($0)} }
        guard f.count==7,f[0]=="tripper-manager-v1",
              let build=decimal(f[2],max:65534),build>0,
              let mac=decimal(f[3],max:33554432),mac>0,digest(f[4]),
              let win=decimal(f[5],max:33554432),win>0,digest(f[6]) else{return nil}
        let words=f[1].components(separatedBy:".")
        let numbers=words.compactMap{decimal($0,max:9999)}
        let current=version.components(separatedBy:".").compactMap{Int($0)}
        guard words.count==3,numbers.count==3 else{return nil}
        if build<currentBuild {
            guard checking,!current.lexicographicallyPrecedes(numbers) else{return nil}
        }else if numbers.lexicographicallyPrecedes(current) || (build==currentBuild && f[1] != version) {
            return nil
        }
        return ManagerUpdate(number:f[1],build:build,bytes:Int64(mac),hash:f[4])
    }
}
