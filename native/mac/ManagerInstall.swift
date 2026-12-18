import Foundation
import CryptoKit
import Darwin

/// Stages on the same volume. Until the new app opens, the original is available for an atomic rollback.
struct ManagerInstall {
    let installed:URL
    let work:URL
    private let fm=FileManager.default
    private var extracted:URL { work.appendingPathComponent("contents",isDirectory:true) }
    private func bundle(_ release:ManagerUpdate)->URL {
        extracted.appendingPathComponent(release.folder).appendingPathComponent(ManagerUpdate.appName)
    }
    static func staging(beside app:URL) throws ->ManagerInstall {
        guard app.isFileURL,app.pathExtension=="app",
              (try app.resourceValues(forKeys:[.isSymbolicLinkKey])).isSymbolicLink==false,
              !app.pathComponents.contains("AppTranslocation"),
              FileManager.default.isWritableFile(atPath:app.deletingLastPathComponent().path)
        else{throw CocoaError(.fileWriteNoPermission)}
        let dir=app.deletingLastPathComponent().appendingPathComponent(".tripper-update-"+UUID().uuidString,isDirectory:true)
        try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        return ManagerInstall(installed:app,work:dir)
    }
    func cleanup(){try? fm.removeItem(at:work)}
    private func run(_ binary:String,_ args:[String])throws{
        let task=Process()
        task.executableURL=URL(fileURLWithPath:binary)
        task.arguments=args
        task.standardOutput=FileHandle.nullDevice
        task.standardError=FileHandle.nullDevice
        try task.run()
        task.waitUntilExit()
        guard task.terminationStatus==0 else{throw CocoaError(.fileReadCorruptFile)}
    }
    func prepare(_ release:ManagerUpdate)throws {
        let file=work.appendingPathComponent(release.source.lastPathComponent)
        let info=try file.resourceValues(forKeys:[.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey,.quarantinePropertiesKey])
        guard release.available,info.isRegularFile==true,info.isSymbolicLink==false,info.fileSize.map(Int64.init)==release.bytes,
              let mark=info.quarantineProperties,
              SHA256.hash(data:try Data(contentsOf:file)).map({String(format:"%02x",$0)}).joined()==release.hash
        else{throw CocoaError(.fileReadCorruptFile)}
        // The archive is authorized by the signed size and digest before extraction.
        try fm.createDirectory(at:extracted,withIntermediateDirectories:false)
        try run("/usr/bin/ditto",["-x","-k",file.path,extracted.path])
        var app=bundle(release)
        let plist=app.appendingPathComponent("Contents/Info.plist")
        let exe=app.appendingPathComponent("Contents/MacOS/Manager")
        guard app.resolvingSymlinksInPath().path==app.standardizedFileURL.path,
              exe.resolvingSymlinksInPath().path==exe.standardizedFileURL.path,
              let values=try PropertyListSerialization.propertyList(from:Data(contentsOf:plist),options:[],format:nil) as? [String:Any],
              values["CFBundleIdentifier"] as? String==ManagerUpdate.identifier,
              values["CFBundleExecutable"] as? String=="Manager",
              values["CFBundleShortVersionString"] as? String==release.number,
              values["CFBundleVersion"] as? String==String(release.build),fm.isExecutableFile(atPath:exe.path)
        else{throw CocoaError(.fileReadCorruptFile)}
        try run("/usr/bin/codesign",["--verify","--deep","--strict",app.path])
        var attributes=URLResourceValues()
        attributes.quarantineProperties=mark
        try app.setResourceValues(attributes)
    }
    func swap(_ release:ManagerUpdate)throws {
        guard renamex_np(installed.path,bundle(release).path,UInt32(RENAME_SWAP))==0
        else{throw POSIXError(POSIXErrorCode(rawValue:errno) ?? .EIO)}
    }
}
