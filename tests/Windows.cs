using System;
using System.Linq;
using System.IO;
using System.Net;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Security.Cryptography;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Text;
using System.Text.Json;
using System.Collections.Generic;
using Tripper;

class PortableTests {
    static int checks;
    static void Check(bool ok,string reason){
        if(!ok)throw new InvalidOperationException(reason);
        checks++;
    }
    static readonly byte[] bytes=Encoding.UTF8.GetBytes("safe fixture bytes – no installer");
    const string Root="https://github.com/example/test/releases/download/1.2.0/";
    class Handler:HttpMessageHandler{
        public string redirect=null;
        public int status=200;
        public int requests=0;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage req,CancellationToken token){
            requests++;
            token.ThrowIfCancellationRequested();
            if(redirect!=null&&req.RequestUri.Host=="github.com"){
                var moved=new HttpResponseMessage(HttpStatusCode.Redirect);
                moved.Headers.Location=new Uri(redirect);
                return Task.FromResult(moved);
            }
            var response=new HttpResponseMessage((HttpStatusCode)status){Content=new ByteArrayContent(bytes)};
            return Task.FromResult(response);
        }
    }
    static async Task Run(string dir){
        var exe="build/windows/tripper plugin manager.exe";
        Check(File.Exists(exe+".config"),"configuration matches the executable name");
        Check(Directory.GetFiles("build/windows","*.exe").Length==1,"one Windows launcher");
        using(var stream=File.OpenRead(exe))
        using(var pe=new PEReader(stream)){
            Check(pe.PEHeaders.CoffHeader.Machine==Machine.Amd64,"x64");
            Check(pe.PEHeaders.PEHeader.Subsystem==Subsystem.WindowsGui,"winexe");
            Check(pe.PEHeaders.PEHeader.ResourceTableDirectory.Size>10000,"icon/manifest");
            var md=pe.GetMetadataReader();
            Check(md.GetAssemblyDefinition().Version.ToString()=="0.2.0.0","version");
            Check(md.GetString(md.GetAssemblyDefinition().Name)=="tripper plugin manager","assembly name");
            Check(md.GetString(md.GetModuleDefinition().Name)==Path.GetFileName(exe),"module name");
            var refs=md.AssemblyReferences.Select(r=>md.GetString(md.GetAssemblyReference(r).Name));
            foreach(string dll in new[]{"Microsoft.Web.WebView2.Core","Microsoft.Web.WebView2.WinForms"}){
                Check(refs.Contains(dll)&&File.Exists("build/windows/"+dll+".dll"),dll);
            }
        }
        using(var stream=File.OpenRead("build/windows/WebView2Loader.dll"))
        using(var pe=new PEReader(stream))Check(pe.PEHeaders.CoffHeader.Machine==Machine.Amd64,"loader");
        string library=Path.Combine(dir,"1");
        string vendor=Path.Combine(library,"VST3","한국어");
        string bundle=Path.Combine(vendor,"Example.vst3","Contents","x86_64-win");
        Directory.CreateDirectory(bundle);
        File.Copy(exe,Path.Combine(bundle,"Example.vst3"));
        File.Copy(exe,Path.Combine(vendor,"Other.clap"));
        File.Copy(exe,Path.Combine(vendor,"Single.vst3"));
        File.WriteAllText(Path.Combine(vendor,"Skip.dll"),"unrelated dll");
        File.WriteAllText(Path.Combine(vendor,"Legacy.dll"),"MZ"+new string('a',32760)+"VSTPluginMain\0");
        File.WriteAllText(Path.Combine(vendor,"notes.txt"),"VST");
        var input=new Inventory();
        var missing=Path.Combine(dir,"missing");
        input.Scan(new[]{library,vendor,missing},new[]{vendor,missing});
        Check(input.Items.Count==4,"standalone, bundle, CLAP, legacy and overlapping roots");
        Check(input.Locations.Count==4,"opaque tokens");
        Check(input.Warnings.Count==1,"missing custom root");
        Check(Inventory.VersionText(" 1, 2, 3, 4 ")=="1.2.3.4","Windows version normalization");
        foreach(string invalid in new[]{"CON.exe","../a.zip","a%2Fpath.exe","bad%3Afoo.msi",".hidden.exe","CON .exe","setup.dmg","a.exe?b=2","a.exe#frag","LPT1.msi","bad.bat","path.exe%00"}){
            Check(Sources.FileName(new Uri(Root+invalid))==null,"reject "+invalid);
        }
        string hash=Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        var source=new Uri(Root+"Installer.exe");
        Check(Sources.FileName(source)=="Installer.exe","installer");
        Check(Sources.FileName(new Uri(Root.Replace("https:","http:")+"Installer.exe"))==null,"TLS");
        var fake=new Handler();
        int marked=0;
        long read=0;
        using(var client=new HttpClient(fake)){
            var transfer=new Transfer(client,path=>{Check(File.Exists(path),"temporary file");marked++;});
            string published=Path.Combine(dir,"Installer.exe");
            async Task<TransferResult> Fetch(string checksum=null,int size=0,CancellationToken token=default(CancellationToken)){
                return await transfer.Fetch(source,size>0?size:bytes.Length,checksum??hash,dir,n=>read=n,token);
            }
            Check((await Fetch(new string('a',64))).error=="hash" && !File.Exists(published),"hash");
            Check((await Fetch(null,1)).error=="size","limit");
            Check((await Fetch(null,bytes.Length+3)).error=="size","truncated");
            Check(marked==0,"unverified not published");
            fake.status=429;
            Check((await Fetch()).error=="rate","rate");
            fake.status=200;
            fake.redirect="https://unrelated.example/installer";
            Check((await Fetch()).error=="redirect","redirect");
            fake.redirect="https://release-assets.githubusercontent.com/files/installer";
            var first=await Fetch();
            Check(first.hash==hash && read==bytes.Length&&first.name=="Installer.exe"&&marked==1,"verified");
            Check(File.ReadAllBytes(published).SequenceEqual(bytes),"content");
            Check((await Fetch()).name=="Installer (1).exe","no overwrite");
            using(var stop=new CancellationTokenSource()){
                stop.Cancel();
                Check((await Fetch(null,0,stop.Token)).error=="cancelled","cancel");
            }
            var blocked=new Transfer(client,path=>{throw new IOException("Simulated volume without alternate data stream support");});
            Check((await blocked.Fetch(source,bytes.Length,hash,dir,n=>{},CancellationToken.None)).error=="write","zone write required");
            Check(!Directory.EnumerateFiles(dir,"*.part").Any(),"cleanup");
            foreach(var bad in new[]{"1.2.3-alpha","../dev","02.3.4","1.2.3\n","1234567.1.0","v1.2.3"})
                Check(Sources.Notice(bad)==null,"notice version");
            var notice=Sources.Notice("0.8.2");
            Check(Sources.IsNotice(notice)&&notice.AbsoluteUri=="https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.8.2/flipper-update.json","notice endpoint");
            Check(!Sources.IsNotice(new Uri(notice.AbsoluteUri.Replace("flipper-update","update"))),"legacy notice");
            var meta=await transfer.Fetch(notice,16384,null,null,null,CancellationToken.None);
            Check(meta.bytes==bytes.Length&&meta.hash==hash&&meta.text==Encoding.UTF8.GetString(bytes),"notice exact bytes and hash");
            Check((await transfer.Fetch(notice,65536,null,null,null,CancellationToken.None)).error=="invalid","notice byte cap");
            fake.redirect="https://unrelated.example/notice";
            Check((await transfer.Fetch(notice,16384,null,null,null,CancellationToken.None)).error=="redirect","notice redirect host");
            fake.redirect=null;
            Check((await transfer.Fetch(new Uri(Sources.Feeds["oas"]),65536,null,null,null,CancellationToken.None)).text!=null,"metadata");
        }
        Console.WriteLine("PASS "+checks+" Windows managed code and PE checks");
    }
    // Explicitly requested integration test. Fetch to a temporary directory, never launch the file.
    static async Task Live(string temp){
        using(var client=Transfer.Client()){
            bool marker=false;
            long observed=0;
            var transfer=new Transfer(client,file=>{marker=File.Exists(file);});
            using(var doc=JsonDocument.Parse(File.ReadAllText("build/beta-files.json"))){
                var asset=doc.RootElement.GetProperty("win");
                var name="flipper-0.9.0-beta-Windows-x64.zip";
                var link=asset.GetProperty("url").GetString();
                string digest=asset.GetProperty("hash").GetString();
                long size=asset.GetProperty("size").GetInt64();
                Check(link=="https://github.com/arcadiatripper/flipper-sampler/releases/download/v0.9.0-beta/"+name,"asset");
                Check(size>0&&size<150000000&&digest!=null&&digest.Length==64,"metadata");
                var job=await transfer.Fetch(new Uri(link),size,digest,temp,n=>observed=n,CancellationToken.None);
                Check(job.error==null,"transfer: "+job.error);
                Check(marker&&observed>0&&job.bytes==size&&job.name==name,"live progress");
                using(var stream=File.OpenRead(Path.Combine(temp,name))){
                    Check(Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant()==digest,"independent rehash");
                }
                Console.WriteLine("PASS "+name+" "+size+" bytes, SHA-256 and .NET transfer. OS marker simulated. No installation.");
            }
        }
    }
    static void UpdateChecks(){
        string Fixture(string file)=>File.ReadAllText(Path.Combine("build","updates-test",file));
        var key=Fixture("public.txt");
        var release=ManagerUpdate.Verified(Fixture("new.json"),key);
        Check(release!=null && release.Available && release.Bytes==2049 && release.Hash==new string('d',64),"manager Windows fields");
        Check(release.Source.AbsoluteUri=="https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-Windows-x64.zip","fixed manager location");
        Check(ManagerUpdate.Verified(Fixture("new.json"))==null,"reject unrelated key");
        Check(ManagerUpdate.Verified(Fixture("same-version.json"),key)?.Available==true,"build update");
        Check(ManagerUpdate.Verified(Fixture("current.json"),key)?.Available==false,"no repeat");
        foreach(var bad in Fixture("reject.txt").Split('\n'))Check(ManagerUpdate.Verified(bad,key)==null,"invalid manager manifest");
    }
    static async Task<int> Main(string[] args){
        UpdateChecks();
        string temp=Path.Combine(Path.GetTempPath(),"tripper-check-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        try{await Run(temp);if(args.Contains("--live"))await Live(temp);return 0;}catch(Exception e){Console.WriteLine("FAIL "+e.Message);return 1;}
        finally{Directory.Delete(temp,true);}
    }
}
