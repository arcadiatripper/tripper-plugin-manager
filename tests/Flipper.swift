import Foundation

enum FlipperTests {
    typealias F=FlipperInstall
    static func run(_ root:URL,_ expect:(Bool,String)->Void)throws {
        let fm=FileManager.default
        let home=root.appendingPathComponent("isolated")
        let f=F(home:home)
        func put(_ url:URL,_ content:String)throws {
            try fm.createDirectory(at:url.deletingLastPathComponent(),withIntermediateDirectories:true)
            try Data(content.utf8).write(to:url)
        }
        func rejects(_ wanted:F.Failure,_ block:()throws->Void)throws {
            do{try block();expect(false,"expected "+wanted.rawValue)}
            catch let error as F.Failure{expect(error==wanted,"failure "+wanted.rawValue)}
        }
        func bundles(_ folder:URL,_ version:String)throws {
            for target in f.targets {
                let bundle=folder.appendingPathComponent(target.lastPathComponent)
                let exe=bundle.appendingPathComponent("Contents/MacOS/flipper")
                try put(exe,"fixture "+version)
                try fm.setAttributes([.posixPermissions:0o755],ofItemAtPath:exe.path)
                let plist=["CFBundleIdentifier":"com.tripper.flipper","CFBundleExecutable":"flipper","CFBundleShortVersionString":version]
                try PropertyListSerialization.data(fromPropertyList:plist,format:.xml,options:0)
                    .write(to:bundle.appendingPathComponent("Contents/Info.plist"))
            }
        }
        let protected=(["flips","kits","recorded"].map{"Music/flipper/"+$0} +
            ["Library/Application Support/tripper/flipper-grain"]).map{home.appendingPathComponent($0+"/keep")}
        for file in protected{try put(file,"untouched")}
        let stage=root.appendingPathComponent("official")
        let fixture=URL(fileURLWithPath:"build/fixture/flipper.zip")
        let real=fm.fileExists(atPath:fixture.path)
        if real {
            try f.extract(fixture,into:stage)
            print("Verified and extracted pinned flipper macOS ZIP")
        }else{try bundles(stage,F.version)}
        for name in ["Logic Pro","GarageBand","Ableton Live 12 Suite","FL Studio","Cubase 14","REAPER","Studio One 7","Bitwig Studio","flipper"]{
            expect(F.busy(name,""),"running "+name)
        }
        expect(!F.busy("Finder","com.apple.finder"),"unrelated app")
        let record="-rw-r--r--  2.0 unx 100 b- 99 defN 26-Dec-18 00:00 "+F.root+"/flipper.app/Contents/"
        let linkEntry="l"+String(record.dropFirst())+"link"
        let duplicate=record+"a\n"+record+"A"
        let invalidEntries:[String]=[record+"../../escape",record+"/absolute",record+"bad\\path",linkEntry,duplicate]
        for bad in invalidEntries{
            try rejects(.invalidPackage){_=try F.entries(bad)}
        }
        let link=home.appendingPathComponent("Applications")
        try fm.createSymbolicLink(at:link,withDestinationURL:protected[0].deletingLastPathComponent())
        expect(f.state().status=="conflict","reject symlink parent")
        try fm.removeItem(at:link)
        let empty=f.state()
        expect(empty.status=="install","new install")
        var backup:URL?
        try rejects(.inUse){try f.commit(stage,expected:empty,backup:&backup,busy:{true})}
        try rejects(.restored){try f.commit(stage,expected:empty,backup:&backup,busy:{false},beforeSwap:{if $0==1{throw F.Failure.write}})}
        expect(f.state().status=="install","rollback removes partial fresh install")
        try f.commit(stage,expected:empty,backup:&backup,busy:{false})
        expect(backup==nil,"no initial backup")
        func rescan()->F.State {
            var result=Inventory()
            result.scan(f.targets.prefix(2).map{$0.deletingLastPathComponent()})
            expect(Set(result.items.compactMap{$0["format"] as? String})==Set(["VST3","AU"]),"AU and VST3 inventory")
            return f.scanned(result.items)
        }
        expect(rescan().status=="current","new install rescanned")
        if real {
            for target in f.targets {
                expect(try target.resourceValues(forKeys:[.quarantinePropertiesKey]).quarantineProperties != nil,"quarantine")
            }
        }
        try rejects(.changed){try f.commit(stage,expected:empty,backup:&backup,busy:{false})}
        let old=root.appendingPathComponent("old")
        try bundles(old,"0.8.1")
        for target in f.targets{
            try fm.removeItem(at:target)
            try fm.copyItem(at:old.appendingPathComponent(target.lastPathComponent),to:target)
        }
        expect(f.scanned([["format":"AU","name":"flipper","path":old.appendingPathComponent("flipper.component").path]]).status=="anotherCopy","protect other copies")
        let previous=rescan()
        expect(previous.status=="update","older version")
        let invalid=root.appendingPathComponent("bad.zip")
        try put(invalid,"nope")
        try rejects(.invalidPackage){try F.verify(invalid,size:4)}
        try rejects(.invalidPackage){try f.extract(invalid,into:root.appendingPathComponent("bad"))}
        expect(f.state().stamp==previous.stamp,"failed verification did not touch existing bundles")
        func checkOld(_ urls:[URL])throws {
            for url in urls{
                let data=try Data(contentsOf:url.appendingPathComponent("Contents/MacOS/flipper"))
                expect(data==Data("fixture 0.8.1".utf8),"previous bytes "+url.lastPathComponent)
            }
        }
        var checks=0
        try rejects(.inUse){try f.commit(stage,expected:previous,backup:&backup,busy:{checks+=1;return checks==2})}
        try checkOld(f.targets)
        try rejects(.restored){try f.commit(stage,expected:previous,backup:&backup,busy:{false},beforeSwap:{if $0==2{throw F.Failure.write}})}
        try checkOld(f.targets)
        expect(rescan().status=="update","rollback rescanned")
        backup=nil
        try f.commit(stage,expected:f.state(),backup:&backup,busy:{false})
        expect(backup?.deletingLastPathComponent().path==home.appendingPathComponent(F.backups).path,"backup directory")
        try checkOld(f.targets.map{backup!.appendingPathComponent($0.lastPathComponent)})
        let current=rescan()
        expect(current.status=="current","updated")
        let firstBackup=backup
        backup=nil
        try f.commit(stage,expected:current,backup:&backup,busy:{false})
        expect(backup != firstBackup && rescan().status=="current","reinstall with separate backup")
        for file in protected{expect(try Data(contentsOf:file)==Data("untouched".utf8),"preserved "+file.path)}
    }
}
