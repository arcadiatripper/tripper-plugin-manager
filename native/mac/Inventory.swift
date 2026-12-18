import Foundation

typealias Payload = [String:Any]
struct Inventory {
    static let types = ["vst3":"VST3", "component":"AU", "clap":"CLAP", "vst":"VST"]
    static let dirs = ["VST3","Components","CLAP","VST"]
    static var standard:[URL] {
        FileManager.default.urls(for:.libraryDirectory,in:[.userDomainMask,.localDomainMask]).flatMap { library in
            dirs.map {library.appendingPathComponent("Audio/Plug-Ins/"+$0)}
        }
    }
    var items = [Payload]()
    var locations = [String:URL]()
    var warnings = [String]()
    var seen = Set<String>()
    var visited = 0
    mutating func scan(_ roots:[URL], required:Set<String>=[]) {
        let fm = FileManager.default
        let props:[URLResourceKey] = [.isSymbolicLinkKey,.isDirectoryKey,.isPackageKey]
        for dir in roots {
            guard fm.fileExists(atPath:dir.path) else {
                if required.contains(dir.path){warnings.append(dir.lastPathComponent)}
                continue
            }
            let base = dir.resolvingSymlinksInPath().standardizedFileURL
            var failed = false
            guard let walk = fm.enumerator(at:base,includingPropertiesForKeys:props,
                    options:[.skipsHiddenFiles,.skipsPackageDescendants],errorHandler:{ _,_ in failed=true;return true }) else {
                warnings.append(dir.lastPathComponent);continue
            }
            for case let url as URL in walk {
                visited += 1
                if visited > 50000 || items.count >= 5000 {warnings.append("limit");return}
                // skipDescendants() on a non-directory can also skip the next sibling in Foundation.
                guard let values=try? url.resourceValues(forKeys:Set(props)) else {failed=true;continue}
                guard values.isSymbolicLink != true,values.isDirectory==true else{continue}
                let format = Self.types[url.pathExtension.lowercased()]
                if walk.level>=8 || format != nil {walk.skipDescendants()}
                guard let format=format else{continue}
                let canonical=url.resolvingSymlinksInPath().standardizedFileURL
                guard seen.insert(canonical.path).inserted else{continue}
                let plist=canonical.appendingPathComponent("Contents/Info.plist").resolvingSymlinksInPath().standardizedFileURL
                guard plist.path.hasPrefix(canonical.path+"/") else {failed=true;continue}
                let length=(try? plist.resourceValues(forKeys:[.fileSizeKey]).fileSize) ?? 0
                var meta:Payload=[:]
                if length>0, length<=2*1024*1024,let data=try? Data(contentsOf:plist),
                   let values=try? PropertyListSerialization.propertyList(from:data,format:nil) as? Payload { meta=values }
                var author=""
                if let parts=meta["AudioComponents"] as? [Payload],let n=parts.first?["name"] as? String,
                   let colon=n.firstIndex(of:":") {author=String(n[..<colon]).trimmingCharacters(in:.whitespaces)}
                let version=meta["CFBundleShortVersionString"] as? String ?? meta["CFBundleVersion"] as? String ?? ""
                let bundle=meta["CFBundleIdentifier"] as? String ?? ""
                let token=UUID().uuidString
                locations[token]=url
                let scope=url.path.hasPrefix("/Library/Audio/Plug-Ins/") ? "System" :
                    (url.path.hasPrefix(fm.homeDirectoryForCurrentUser.path+"/Library/Audio/Plug-Ins/") ? "User" : "Custom")
                items.append(["name":url.deletingPathExtension().lastPathComponent,"format":format,
                    "version":String(version.prefix(50)),"author":String(author.prefix(140)),
                    "bundle":String(bundle.prefix(220)),"token":token,"location":scope,"path":url.path])
            }
            if failed {warnings.append(dir.lastPathComponent)}
        }
    }
}
