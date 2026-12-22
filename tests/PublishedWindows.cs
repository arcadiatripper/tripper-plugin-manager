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

// Compiled with the actual 0.2.0 updater and the corrected .config. No installed app is opened.
internal static class PublishedWindows {
    static readonly string Root=Path.Combine("build","published");
    static void Check(bool ok,string label){if(!ok)throw new InvalidDataException(label);}
    static string Download(Transfer transfer,ManagerUpdate release,string dir){
        var data=transfer.Fetch(release.Source,release.Bytes,release.Hash,dir,_=>{},CancellationToken.None).GetAwaiter().GetResult();
        Check(data.hash==release.Hash && data.bytes==release.Bytes,release.Folder+" "+data.error);
        Console.WriteLine("PASS original 0.2.0 transfer verified {0} {1} bytes",release.Folder,data.bytes);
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
        // Before publication use a test-only public key for this fixture, never the production signer.
        using(var key=new ECDsaCng(256){HashAlgorithm=CngAlgorithm.Sha256}){
            var point=key.Key.Export(CngKeyBlobFormat.EccPublicBlob).Skip(8).ToArray();
            var testKey=Convert.ToBase64String(new byte[]{4}.Concat(point).ToArray());
            string signature=Convert.ToBase64String(key.SignData(Encoding.UTF8.GetBytes(payload)));
            string fixture=json.Serialize(new{release=payload,signature});
            Check(ManagerUpdate.Verified(fixture)==null,"production trust must reject the fixture");
            var next=ManagerUpdate.Verified(fixture,testKey);
            Check(next!=null,"test notice");
            Console.WriteLine("PASS production notice still at {0} build {1}, using test-only notice for {2} build {3}",
                record.Number,record.Build,next.Number,next.Build);
            return next;
        }
    }
    static int Main(){
        try{Test();return 0;}
        catch(Exception error){
            Console.Error.WriteLine("FAIL {0} (0x{1:X8})",error.GetType().FullName,error.HResult);
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
    static void Test(){
        Check(ServicePointManager.SecurityProtocol==SecurityProtocolType.SystemDefault,"0.2.0 TLS configuration");
        var old=ManagerUpdate.Verified(File.ReadAllText(Path.Combine(Root,"previous","manager-update.json")));
        Check(old!=null && !old.Available,"0.2.0 signed record");
        // 0.2.0 still has the old desktop CLR path limit. Prefer the shorter test location.
        string temp=new[]{Path.GetFullPath(Path.GetTempPath()),Path.GetFullPath("build")}
            .OrderBy(path=>path.Length).First().TrimEnd(Path.DirectorySeparatorChar);
        string scratch=Path.GetFullPath(Path.Combine(temp,"t"+Guid.NewGuid().ToString("N").Substring(0,16)));
        Check(Path.GetDirectoryName(scratch)==temp && !Directory.Exists(scratch),"fresh temporary folder");
        Directory.CreateDirectory(scratch);
        try{
            using(var client=Transfer.Client()){
                var transfer=new Transfer(client);
                var next=Target(transfer,old);
                Check(next.Available,"0.2.0 should offer this release");
                ZipFile.ExtractToDirectory(Download(transfer,old,scratch),scratch);
                string home=Path.Combine(scratch,old.Folder);
                File.Copy(AppDomain.CurrentDomain.SetupInformation.ConfigurationFile,Path.Combine(home,ManagerUpdate.AppName+".config"),true);
                var before=Directory.GetFiles(home,"*",SearchOption.AllDirectories).ToDictionary(file=>file,file=>ManagerInstall.Digest(file));
                var plan=ManagerInstall.Create(home);
                string archive=Download(transfer,next,plan.Work);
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
                        Check(count>0,"no runtime files");
                        Console.WriteLine("PASS {0} installed files match the published ZIP",count);
                        throw new OperationCanceledException("simulate refusing the launch");
                    });
                }catch(OperationCanceledException){cancelled=true;}
                Check(cancelled && before.All(item=>File.Exists(item.Key) && ManagerInstall.Digest(item.Key)==item.Value),"restore previous files");
                Check(Directory.GetFiles(home,"*",SearchOption.AllDirectories).All(file=>
                    file.StartsWith(plan.Work+Path.DirectorySeparatorChar,StringComparison.Ordinal) || before.ContainsKey(file)),"remove new files");
                Console.WriteLine("PASS cancellation restored the original files, including the 0.2.0 TLS correction");
            }
        }finally{
            if((File.GetAttributes(scratch)&FileAttributes.ReparsePoint)==0)Directory.Delete(scratch,true);
        }
    }
}
