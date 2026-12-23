using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Tripper;

// The first portable client has no shipped EXE predecessor. The test compiles
// today's installer at build N-1 and replaces only a disposable test image.
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
internal static class PublishedWindows {
    static string Root=Path.Combine("build","published");
    static void Check(bool ok,string label){if(!ok)throw new InvalidDataException(label);}
    static string Download(Transfer transfer,ManagerUpdate release,string dir){
        var data=transfer.Fetch(release.Source,release.Bytes,release.Hash,dir,_=>{},CancellationToken.None).GetAwaiter().GetResult();
        Check(data.hash==release.Hash && data.bytes==release.Bytes,release.FileName+" "+data.error);
        Console.WriteLine("PASS original transfer verified {0} {1} bytes",release.FileName,data.bytes);
        return Path.Combine(dir,data.name);
    }
    static ManagerUpdate Target(Transfer transfer){
        var data=transfer.Fetch(new Uri(ManagerUpdate.Feed),2048,null,null,_=>{},CancellationToken.None).GetAwaiter().GetResult();
        var record=ManagerUpdate.Verified(data.text,checking:true);
        Check(record!=null,"production notice "+data.error);
        string payload=File.ReadAllText(Path.Combine(Root,"payload.txt"));
        var json=new JavaScriptSerializer();
        if(record.Available){
            Check(json.Deserialize<System.Collections.Generic.Dictionary<string,string>>(data.text)["release"]==payload,
                "public update must match the tested ZIP and EXE");
            Console.WriteLine("PASS production notice for {0} build {1}",record.Number,record.Build);
            return record;
        }
        Console.WriteLine("PASS production notice still at {0} build {1}",record.Number,record.Build);
        return Trial(payload);
    }
    static ManagerUpdate Trial(string payload){
        // Before publication use a test-only public key for this fixture, never the production signer.
        var json=new JavaScriptSerializer();
        using(var key=new ECDsaCng(256){HashAlgorithm=CngAlgorithm.Sha256}){
            var point=key.Key.Export(CngKeyBlobFormat.EccPublicBlob).Skip(8).ToArray();
            var testKey=Convert.ToBase64String(new byte[]{4}.Concat(point).ToArray());
            string signature=Convert.ToBase64String(key.SignData(Encoding.UTF8.GetBytes(payload)));
            string fixture=json.Serialize(new{release=payload,signature});
            Check(ManagerUpdate.Verified(fixture)==null,"production trust must reject the fixture");
            var next=ManagerUpdate.Verified(fixture,testKey);
            Check(next!=null,"test notice");
            Console.WriteLine("PASS using test-only notice for {0} build {1}",next.Number,next.Build);
            return next;
        }
    }
    static int Main(string[] args){
        try{Test(args);return 0;}
        catch(Exception error){
            Console.Error.WriteLine("FAIL {0} (0x{1:X8})",error.GetType().FullName,error.HResult);
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
    static void Test(string[] args){
        Check(ServicePointManager.SecurityProtocol==SecurityProtocolType.SystemDefault,"TLS configuration");
        bool staged=args.Length==2&&args[0]=="--staged";
        Check(staged||args.Length==0,"trial arguments");
        if(staged)Root=Path.Combine("build","staged-portable");
        var temp=Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar);
        var home=Path.Combine(temp,"portable-test-"+Guid.NewGuid().ToString("N"));
        Check(Path.GetDirectoryName(home)==temp&&!Directory.Exists(home),"fresh temporary folder");
        Directory.CreateDirectory(home);
        try{
            using(var client=Transfer.Client()){
                var transfer=new Transfer(client);
                var next=staged?Trial(File.ReadAllText(Path.Combine(Root,"payload.txt"))):Target(transfer);
                Check(next.Available&&next.Build==ManagerUpdate.CurrentBuild+1,"update eligibility");
                string exe=Path.Combine(home,"매니저 (1).exe");
                File.Copy(typeof(PublishedWindows).Assembly.Location,exe);
                string prefs=Path.Combine(home,"settings.json");
                File.WriteAllText(prefs,"unchanged");
                var before=ManagerInstall.Digest(exe);
                var plan=ManagerInstall.Create(exe);
                if(staged)File.Copy(Path.Combine(args[1],next.FileName),plan.Package(next));
                else Check(Download(transfer,next,plan.Work)==plan.Package(next),"portable URL");
                plan.Prepare(next,Transfer.MarkInternet);
                bool cancelled=false;
                try{
                    plan.Apply(()=>{
                        Check(ManagerInstall.Digest(exe)==next.Hash&&Transfer.InternetMarked(exe),"image and zone");
                        Check(System.Diagnostics.FileVersionInfo.GetVersionInfo(exe).FileVersion==next.Number+"."+next.Build,"target version");
                        throw new OperationCanceledException("simulated launch cancellation");
                    });
                }catch(OperationCanceledException){cancelled=true;}
                Check(cancelled&&ManagerInstall.Digest(exe)==before&&File.ReadAllText(prefs)=="unchanged","restore previous files");
                Check(!File.Exists(plan.Previous),"redundant backup");
                Console.WriteLine("PASS portable EXE build {0}, replacement and rollback on simulated cancellation",next.Build);
            }
        }finally{
            if(Path.GetDirectoryName(home)==temp&&(File.GetAttributes(home)&FileAttributes.ReparsePoint)==0)Directory.Delete(home,true);
        }
    }
}
