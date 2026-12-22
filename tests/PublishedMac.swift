import Foundation
import CryptoKit

// Link the previous shipping updater. No installed copy is opened or modified.
@main struct PublishedMac {
    static func check(_ ok: Bool, _ label: String) {
        if !ok { print("FAIL", label); exit(1) }
    }

    static func receive(_ url: URL, release: ManagerUpdate? = nil, into dir: URL? = nil) -> Payload {
        let done = DispatchSemaphore(value: 0)
        var response = Payload()
        let job = Transfer(source: url, limit: release?.bytes ?? 2048, expected: release?.hash, directory: dir) {
            response = $0
            done.signal()
        }
        job.start()
        guard done.wait(timeout: .now() + 120) == .success else {
            job.cancel()
            print("FAIL transfer timeout", url.lastPathComponent)
            exit(1)
        }
        if let error = response["error"] { print("FAIL", url.lastPathComponent, error); exit(1) }
        if let asset = release {
            check(response["hash"] as? String == asset.hash && response["bytes"] as? Int64 == asset.bytes,
                  "downloaded archive size and digest")
            print("PASS original 0.2.0 transfer verified", asset.folder, asset.bytes, "bytes")
        }
        return response
    }

    static func target(_ payload: String, previous: ManagerUpdate) throws -> ManagerUpdate {
        let live = receive(ManagerUpdate.feed)
        guard let text = live["text"] as? String, let record = ManagerUpdate.verified(text) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        if record.available {
            let fields = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? Payload
            check(fields?["release"] as? String == payload, "public update must match the two tested archives")
            print("PASS production notice for", record.number, record.build)
            return record
        }
        check(record.hash == previous.hash && record.bytes == previous.bytes, "previous public release")
        return try trial(payload)
    }

    static func trial(_ payload:String) throws -> ManagerUpdate {
        // Until the release owner signs the announcement, test only with an in-memory key.
        let key = P256.Signing.PrivateKey()
        let sig = try key.signature(for: Data(payload.utf8))
        let data = try JSONSerialization.data(withJSONObject: [
            "release": payload, "signature": sig.rawRepresentation.base64EncodedString()
        ])
        let fixture = String(decoding: data, as: UTF8.self)
        check(ManagerUpdate.verified(fixture) == nil, "production trust must reject the fixture")
        guard let next = ManagerUpdate.verified(fixture, key: key.publicKey.x963Representation.base64EncodedString()) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        print("PASS using test-only notice for", next.number, next.build)
        return next
    }

    static func run(_ path: String, _ arguments: [String]) throws {
        let child = Process()
        child.executableURL = URL(fileURLWithPath: path)
        child.arguments = arguments
        try child.run()
        child.waitUntilExit()
        check(child.terminationStatus == 0, path)
    }

    static func inspect(_ app: URL, _ version: ManagerUpdate) throws -> Data {
        let plist = try Data(contentsOf: app.appendingPathComponent("Contents/Info.plist"))
        let values = try PropertyListSerialization.propertyList(from: plist, format: nil) as? Payload
        check(values?["CFBundleShortVersionString"] as? String == version.number &&
              values?["CFBundleVersion"] as? String == String(version.build), "installed build")
        try run("/usr/bin/codesign", ["--verify", "--deep", "--strict", app.path])
        return try Data(contentsOf: app.appendingPathComponent("Contents/MacOS/Manager"))
    }

    static func main() throws {
        let fm = FileManager.default
        let root = fm.temporaryDirectory.resolvingSymlinksInPath().appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at: root, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        defer { try? fm.removeItem(at: root) }
        let published = URL(fileURLWithPath: "build/published", isDirectory: true)
        let original = try String(contentsOf: published.appendingPathComponent("previous/manager-update.json"), encoding: .utf8)
        let prior=ProcessInfo.processInfo.environment["TRIAL_PRIOR"]
        let old:ManagerUpdate
        if prior=="22" {
            old=try trial(String(contentsOf:published.appendingPathComponent("prior.txt"),encoding:.utf8))
        } else {
            guard let initial=ManagerUpdate.verified(original) else {throw CocoaError(.fileReadCorruptFile)}
            old=initial
        }
        check(!old.available && old.build==ManagerUpdate.currentBuild,"initial build")
        let payload = try String(contentsOf: published.appendingPathComponent("payload.txt"), encoding: .utf8)
        let next = try prior == nil ? target(payload, previous: old) : trial(payload)
        check(next.available, "offer the candidate")
        print("PASS upgrade from build",old.build,"to build",next.build)
        _ = receive(old.source, release: old, into: root)
        try run("/usr/bin/ditto", ["-x", "-k", root.appendingPathComponent(old.source.lastPathComponent).path, root.path])
        let installed = root.appendingPathComponent(old.folder).appendingPathComponent(ManagerUpdate.appName)
        let before = try inspect(installed, old)
        let expected = try inspect(published.appendingPathComponent(next.folder).appendingPathComponent(ManagerUpdate.appName), next)
        let plan = try ManagerInstall.staging(beside: installed)
        defer { plan.cleanup() }
        if prior != nil {
            let file=plan.work.appendingPathComponent("download.tmp")
            try fm.copyItem(at:published.appendingPathComponent(next.source.lastPathComponent),to:file)
            _ = try Sources.publish(file,dir:plan.work,source:next.source)
        }else{
            _ = receive(next.source, release: next, into: plan.work)
        }
        try plan.prepare(next)
        try plan.swap(next)
        check(try inspect(installed, next) == expected, "replaced executable")
        let attributes = try installed.resourceValues(forKeys: [.quarantinePropertiesKey])
        check(attributes.quarantineProperties != nil, "preserve download quarantine")
        print("PASS exchanged both apps and preserved quarantine")
        try plan.swap(next)
        check(try inspect(installed, old) == before, "restored executable")
        print("PASS restored the original bundle for build",old.build)
    }
}
