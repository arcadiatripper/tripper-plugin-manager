using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Tripper;

// Link the previous updater. The optional local trial only operates on disposable copies.
internal static class PublishedWindows {
    static string Root=Path.Combine("build","published");
    static void Check(bool ok,string label){if(!ok)throw new InvalidDataException(label);}
    static string Download(Transfer transfer,ManagerUpdate release,string dir){
        var data=transfer.Fetch(release.Source,release.Bytes,release.Hash,dir,_=>{},CancellationToken.None).GetAwaiter().GetResult();
        Check(data.hash==release.Hash && data.bytes==release.Bytes,release.Folder+" "+data.error);
        Console.WriteLine("PASS original transfer verified {0} {1} bytes",release.Folder,data.bytes);
        return Path.Combine(dir,data.name);
    }
    static ManagerUpdate Target(Transfer transfer,ManagerUpdate previous){
        var data=transfer.Fetch(new Uri(ManagerUpdate.Feed),2048,null,null,_=>{},CancellationToken.None).GetAwaiter().GetResult();
        var record=ManagerUpdate.Verified(data.text);
        Check(record!=null,"production notice "+data.error);
        string payload=File.ReadAllText(Path.Combine(Root,"payload.txt"));
        var json=new JavaScriptSerializer();
        if(record.Available){
            Check(json.Deserialize<System.Collections.Generic.Dictionary<string,string>>(data.text)["release"]==payload,
                "public update must match the two tested archives");
            Console.WriteLine("PASS production notice for {0} build {1}",record.Number,record.Build);
            return record;
        }
        Check(record.Hash==previous.Hash && record.Bytes==previous.Bytes,"previous release");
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
        bool staged=args.Length!=0,same=args.Length==3;
        if(staged){
            Check((args.Length==2||same)&&args[0]=="--staged","trial arguments");
            Root=Path.Combine("build","staged-"+ManagerUpdate.CurrentBuild);
        }
        var old=same?Trial(File.ReadAllText(Path.Combine(Root,"prior.txt"))):
            ManagerUpdate.Verified(File.ReadAllText(Path.Combine(Root,"previous","manager-update.json")));
        Check(old!=null && !old.Available && old.Build==ManagerUpdate.CurrentBuild,"initial build");
        // 0.2.0 still has the old desktop CLR path limit. Prefer the shorter test location.
        string temp=new[]{Path.GetFullPath(Path.GetTempPath()),Path.GetFullPath("build")}
            .OrderBy(path=>path.Length).First().TrimEnd(Path.DirectorySeparatorChar);
        string scratch=Path.GetFullPath(Path.Combine(temp,"t"+Guid.NewGuid().ToString("N").Substring(0,16)));
        Check(Path.GetDirectoryName(scratch)==temp && !Directory.Exists(scratch),"fresh temporary folder");
        Directory.CreateDirectory(scratch);
        try{
            using(var client=Transfer.Client()){
                var transfer=new Transfer(client);
                var next=staged?Trial(File.ReadAllText(Path.Combine(Root,"payload.txt"))):Target(transfer,old);
                Check(next.Available && (!same || old.Number==next.Number),"update eligibility");
                string initial=same?Path.Combine(args[2],old.Folder+".zip"):Download(transfer,old,scratch);
                Check(new FileInfo(initial).Length==old.Bytes && ManagerInstall.Digest(initial)==old.Hash,"initial ZIP mismatch");
                ZipFile.ExtractToDirectory(initial,scratch);
                string home=Path.Combine(scratch,old.Folder);
                string exe=Path.Combine(home,ManagerUpdate.AppName);
                if(!same)File.Copy(AppDomain.CurrentDomain.SetupInformation.ConfigurationFile,exe+".config",true);
                Check(System.Diagnostics.FileVersionInfo.GetVersionInfo(exe).FileVersion==old.Number+"."+old.Build,"source version");
                Console.WriteLine("PASS {0} build {1} offers {2} build {3}",old.Number,old.Build,next.Number,next.Build);
                var before=Directory.GetFiles(home,"*",SearchOption.AllDirectories).ToDictionary(file=>file,file=>ManagerInstall.Digest(file));
                var plan=ManagerInstall.Create(home);
                string archive;
                if(staged){
                    archive=Path.Combine(plan.Work,next.Folder+".zip");
                    File.Copy(Path.Combine(args[1],next.Folder+".zip"),archive);
                    Check(ManagerInstall.Digest(archive)==next.Hash,"staged hash");
                    Transfer.MarkInternet(archive);
                }else archive=Download(transfer,next,plan.Work);
                string reference=Path.Combine(scratch,"reference");
                ZipFile.ExtractToDirectory(archive,reference);
                reference=Path.Combine(reference,next.Folder);
                plan.Prepare(next,Transfer.MarkInternet);
                bool cancelled=false;
                try{
                    plan.Apply(()=>{
                        int count=0;
                        foreach(string file in Directory.GetFiles(reference,"*",SearchOption.AllDirectories)){
                            var relative=file.Substring(reference.Length+1);
                            if(relative=="START.md" || relative=="NOTICES.md")continue;
                            Check(ManagerInstall.Digest(file)==ManagerInstall.Digest(Path.Combine(home,relative)),relative);
                            count++;
                        }
                        Check(count>0 && System.Diagnostics.FileVersionInfo.GetVersionInfo(exe).FileVersion==next.Number+"."+next.Build,"target version");
                        Console.WriteLine("PASS {0} installed files match the {1} ZIP",count,staged?"staged":"published");
                        throw new OperationCanceledException("simulate refusing the launch");
                    });
                }catch(OperationCanceledException){cancelled=true;}
                Check(cancelled && before.All(item=>File.Exists(item.Key) && ManagerInstall.Digest(item.Key)==item.Value),"restore previous files");
                Check(Directory.GetFiles(home,"*",SearchOption.AllDirectories).All(file=>
                    file.StartsWith(plan.Work+Path.DirectorySeparatorChar,StringComparison.Ordinal) || before.ContainsKey(file)),"remove new files");
                Console.WriteLine("PASS cancellation restored all original files and configuration for build {0}",old.Build);
            }
        }finally{
            if((File.GetAttributes(scratch)&FileAttributes.ReparsePoint)==0)Directory.Delete(scratch,true);
        }
    }
}
