using System;
using System.Linq;
using System.IO;
using System.IO.Compression;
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
    class DisconnectedContent:HttpContent{
        protected override bool TryComputeLength(out long length){length=0;return false;}
        protected override Task SerializeToStreamAsync(Stream s,TransportContext c){throw new IOException("disconnected");}
        protected override Task<Stream> CreateContentReadStreamAsync(){throw new IOException("disconnected");}
    }
    class Handler:HttpMessageHandler{
        public bool disconnected;
        public string redirect=null;
        public int status=200;
        public string after,remaining,reset;
        public int requests=0;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage req,CancellationToken token){
            requests++;
            token.ThrowIfCancellationRequested();
            if(redirect!=null&&req.RequestUri.Host=="github.com"){
                var moved=new HttpResponseMessage(HttpStatusCode.Redirect);
                moved.Headers.Location=new Uri(redirect);
                return Task.FromResult(moved);
            }
            var response=new HttpResponseMessage((HttpStatusCode)status){
                Content=disconnected?(HttpContent)new DisconnectedContent():new ByteArrayContent(bytes)
            };
            if(after!=null)response.Headers.TryAddWithoutValidation("Retry-After",after);
            if(remaining!=null)response.Headers.TryAddWithoutValidation("X-RateLimit-Remaining",remaining);
            if(reset!=null)response.Headers.TryAddWithoutValidation("X-RateLimit-Reset",reset);
            return Task.FromResult(response);
        }
    }
    class Stalled:HttpMessageHandler{
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken token){
            var task=new TaskCompletionSource<HttpResponseMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
            using(token.Register(()=>task.TrySetException(new IOException("stream closed at idle deadline"))))
                return await task.Task;
        }
    }
    static async Task IdleChecks(){
        using(var client=new HttpClient(new Stalled()){Timeout=TimeSpan.FromSeconds(25)})
        using(var cancel=new CancellationTokenSource(100)){
            var transfer=new Transfer(client);
            var feed=new Uri(Sources.Feeds["oas"]);
            Check((await transfer.Fetch(feed,65536,null,null,null,cancel.Token)).error=="cancelled","user cancelled stalled request");
            var clock=System.Diagnostics.Stopwatch.StartNew();
            var result=await transfer.Fetch(feed,65536,null,null,null,CancellationToken.None);
            Check(result.error=="timeout" && clock.Elapsed.TotalSeconds<24,"idle stream signalled I/O failure, not offline");
            Console.WriteLine("PASS cancellation and idle response deadline");
        }
    }
    static async Task Run(string dir){
        var exe="build/windows/tripper plugin manager.exe";
        Check(Directory.GetFileSystemEntries("build/windows").Length==1&&File.Exists(exe),"only one Windows executable");
        using(var stream=File.OpenRead(exe))
        using(var pe=new PEReader(stream)){
            Check(pe.PEHeaders.CoffHeader.Machine==Machine.Amd64,"x64");
            Check(pe.PEHeaders.PEHeader.Subsystem==Subsystem.WindowsGui,"winexe");
            Check(pe.PEHeaders.PEHeader.ResourceTableDirectory.Size>10000,"icon/manifest");
            var md=pe.GetMetadataReader();
            Check(md.GetAssemblyDefinition().Version.ToString()=="0.2.1.0","version");
            Check(md.GetAssemblyDefinition().GetCustomAttributes().Any(handle=>{
                var attribute=md.GetCustomAttribute(handle);
                if(attribute.Constructor.Kind!=HandleKind.MemberReference)return false;
                var parent=md.GetMemberReference((MemberReferenceHandle)attribute.Constructor).Parent;
                if(parent.Kind!=HandleKind.TypeReference || md.GetString(md.GetTypeReference((TypeReferenceHandle)parent).Name)!="TargetFrameworkAttribute")return false;
                var blob=md.GetBlobReader(attribute.Value);
                return blob.ReadUInt16()==1 && blob.ReadSerializedString()==".NETFramework,Version=v4.8";
            }),"Windows executable targets .NET Framework 4.8");
            Check(md.GetString(md.GetAssemblyDefinition().Name)=="tripper plugin manager","assembly name");
            Check(md.GetString(md.GetModuleDefinition().Name)==Path.GetFileName(exe),"module name");
            var resources=md.ManifestResources.Select(r=>md.GetManifestResource(r)).ToDictionary(r=>md.GetString(r.Name));
            Check(resources.Count==22,"portable resource count");
            byte[] Content(string name){
                var file=resources["tripper/"+name];
                var dir=pe.PEHeaders.CorHeader.ResourcesDirectory;
                var block=pe.GetSectionData(dir.RelativeVirtualAddress+(int)file.Offset).GetReader();
                int length=block.ReadInt32();
                using(var input=new GZipStream(new MemoryStream(block.ReadBytes(length)),CompressionMode.Decompress))
                using(var output=new MemoryStream()){
                    input.CopyTo(output);
                    return output.ToArray();
                }
            }
            foreach(var relative in new[]{"index.html","style.css","core.js","app.js","boot.js","panels.js","report.js","transfers.js",
                "assets/catalog.js","assets/catalog-ko.js","assets/tripper.svg","assets/flipper.png","assets/LINESeedKR-Bd.woff2",
                "assets/LINESeedKR-Rg.woff2","assets/OFL.txt"})
                Check(Content("ui/"+relative).SequenceEqual(File.ReadAllBytes(relative)),relative);
            foreach(var name in new[]{"LICENSE.txt","NOTICE.txt","NOTICES.md"})
                Check(Content("notices/"+name).Length>0,name);
            foreach(var module in new[]{"WebView2Loader","Microsoft.Web.WebView2.Core","Microsoft.Web.WebView2.WinForms"}){
                using(var part=new PEReader(new MemoryStream(Content(module+".dll")))){
                    if(module=="WebView2Loader")Check(part.PEHeaders.CoffHeader.Machine==Machine.Amd64,"x64 loader");
                    else {
                        var dll=part.GetMetadataReader();
                        Check(dll.GetString(dll.GetAssemblyDefinition().Name)==module,module);
                    }
                }
            }
            var config=System.Xml.Linq.XDocument.Load(new MemoryStream(Content("app.config"))).Root;
            var switches=config.Element("runtime").Element("AppContextSwitchOverrides").Attribute("value").Value.Split(';');
            Check(switches.Contains("Switch.System.Net.DontEnableSchUseStrongCrypto=false") &&
                switches.Contains("Switch.System.Net.DontEnableSystemDefaultTlsVersions=false"),"OS TLS defaults");
            Check(config.Descendants("add").Any(node=>(string)node.Attribute("value")=="PerMonitorV2"),"DPI");
        }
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
        if(OperatingSystem.IsWindows()){
            string deep=Path.Combine(dir,"한국어",new string('x',106),new string('y',106));
            Directory.CreateDirectory(deep);
            var plugin=Path.Combine(deep,"Long path.clap");
            File.Copy(exe,plugin);
            var native=NativePath.ForWin32(plugin);
            Check(plugin.Length>=260 && NativePath.ForWin32(native)==native,"extended Windows path");
            Check(NativePath.Display(native)==plugin,"normal path for display and Explorer");
            Check(System.Diagnostics.FileVersionInfo.GetVersionInfo(native).FileVersion=="0.2.1.26","version in a long path");
            Check(Transfer.TestMarker(deep),"internet mark in a long path");
            var deepInventory=new Inventory();
            deepInventory.Scan(new[]{Path.Combine(dir,"한국어"),deep},new[]{deep});
            Check(deepInventory.Items.Count==1 && deepInventory.Locations.Values.Single()==plugin &&
                  deepInventory.Warnings.Count==0,"long Windows inventory path and duplicate roots");
        }
        Check(Inventory.VersionText(" 1, 2, 3, 4 ")=="1.2.3.4","Windows version normalization");
        Check(Inventory.VersionText("1.3.0.0\"")=="1.3.0.0","WetReverb metadata");
        Check(Inventory.VersionText("1.3.0-preview")=="1.3.0-preview","keep version suffixes");
        var fingerprint=new Inventory.Module("Other.clap",new FileInfo(exe).Length,
            ManagerInstall.Digest(exe),"example/fixture","1.0.0");
        string targetModule=Path.Combine(vendor,"Other.clap");
        Check(fingerprint.Matches(targetModule),"exact installed binary matches");
        Check(!fingerprint.Matches(Path.Combine(vendor,"Single.vst3")),"same bytes under another module name");
        using(var data=File.Open(targetModule,FileMode.Open,FileAccess.ReadWrite)){
            int first=data.ReadByte();data.Position=0;data.WriteByte((byte)(first^1));
        }
        Check(!fingerprint.Matches(targetModule),"same name and size with changed bytes stays unrecognized");
        foreach(string invalid in new[]{"CON.exe","../a.zip","a%2Fpath.exe","bad%3Afoo.msi",".hidden.exe","CON .exe","setup.dmg","a.exe?b=2","a.exe#frag","LPT1.msi","bad.bat","path.exe%00"}){
            Check(Sources.FileName(new Uri(Root+invalid))==null,"reject "+invalid);
        }
        string hash=Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        var source=new Uri(Root+"Installer.exe");
        Check(Sources.FileName(source)=="Installer.exe","installer");
        Check(Sources.FileName(new Uri(Root.Replace("https:","http:")+"Installer.exe"))==null,"TLS");
        var fake=new Handler();
        Check(Transfer.Error(new HttpRequestException("test",new WebException("test",WebExceptionStatus.SecureChannelFailure)))=="tls","secure channel");
        Check(Transfer.Error(new WebException("test",WebExceptionStatus.TrustFailure))=="tls","TLS trust");
        Check(Transfer.Error(new System.Security.Authentication.AuthenticationException())=="tls","TLS handshake");
        Check(Transfer.Error(new WebException("test",WebExceptionStatus.NameResolutionFailure))=="dns","DNS");
        Check(Transfer.Error(new WebException("test",WebExceptionStatus.Timeout))=="timeout","timeout");
        Check(Transfer.Error(new IOException(),true)=="write","disk error");
        Check(Transfer.Error(new InvalidOperationException())=="transfer","unexpected exception is not reported as offline");
        Check(Report.Form(false,"example","","","","")==null,"no report without consent");
        Check(Report.Form(true,"  ","","","","")==null,"required field");
        Check(Report.Form(true,"example","","unknown","","")==null,"report choice");
        using(var form=Report.Form(true,"A&B + 한글","","no","","")){
            var body=await form.ReadAsStringAsync();
            Check(body.Contains("A%26B+%2B+")&&body.Contains("entry.314466843=")&&!body.Contains("1883770094")&&!body.Contains("1689777247"),"encoding and optional fields");
            using(var dummy=new HttpClient(new Handler())){
                Check(!await Report.Submit(dummy,form,CancellationToken.None),"plain 200 without receipt is not confirmation");
            }
        }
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
            fake.disconnected=true;
            Check((await Fetch()).error=="offline" && !File.Exists(published),"response body failure before first byte is not a storage error");
            fake.disconnected=false;
            Check(marked==0,"unverified not published");
            fake.status=429;
            long now=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var limited=await Fetch();
            Check(limited.error=="rate" && limited.retryAt>=now+60000,"rate fallback");
            fake.status=403;
            Check((await Fetch()).error=="http403","forbidden without rate evidence");
            fake.after="125";
            Check((await Fetch()).retryAt>=now+125000,"secondary retry delay");
            fake.remaining="0";fake.reset=(now/1000+300).ToString();
            Check((await Fetch()).retryAt==long.Parse(fake.reset)*1000,"primary reset time");
            fake.reset=long.MaxValue.ToString();fake.after="300000";
            Check((await Fetch()).retryAt<now+120000,"bound oversized reset values");
            fake.after=fake.remaining=fake.reset=null;
            fake.status=200;
            fake.redirect="https://unrelated.example/installer";
            Check((await Fetch()).error=="redirect","redirect");
            fake.redirect="https://release-assets.githubusercontent.com/files/installer";
            var first=await Fetch();
            Check(first.hash==hash && read==bytes.Length&&first.name=="Installer.exe"&&marked==1,"verified");
            Check(File.ReadAllBytes(published).SequenceEqual(bytes),"content");
            Check((await Fetch()).name=="Installer (1).exe","no overwrite");
            Check((await transfer.Fetch(source,bytes.Length,hash,dir,null,CancellationToken.None)).name=="Installer (2).exe","optional progress callback");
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
    static void ReplacementChecks(string temp){
        var candidate=Path.Combine("build","updates-test",ManagerUpdate.AppName);
        if(!File.Exists(candidate)){Console.WriteLine("Use tests/windows.sh or tools/build-windows.ps1 -UpdateTest for replacement checks.");return;}
        var home=Path.Combine(temp,"한국어 manager room");
        Directory.CreateDirectory(Path.Combine(home,"ui"));
        string exe=Path.Combine(home,"내 매니저 (1).exe"),html=Path.Combine(home,"ui","index.html"),keep=Path.Combine(home,"settings.json");
        File.WriteAllText(exe,"old");File.WriteAllText(html,"unrelated");File.WriteAllText(keep,"personal file");
        var plan=ManagerInstall.Create(exe);
        using(var signer=ECDsa.Create(ECCurve.NamedCurves.nistP256)){
            var point=signer.ExportParameters(false).Q;
            var key=Convert.ToBase64String(new byte[]{4}.Concat(point.X).Concat(point.Y).ToArray());
            var release="tripper-manager-v1|0.2.1|27|123|"+new string('e',64)+"|"+new FileInfo(candidate).Length+"|"+ManagerInstall.Digest(candidate);
            var signature=Convert.ToBase64String(signer.SignData(Encoding.UTF8.GetBytes(release),HashAlgorithmName.SHA256));
            var envelope=JsonSerializer.Serialize(new{release,signature});
            var update=ManagerUpdate.Verified(envelope,key);
            Check(update!=null && update.Available,"trusted fixture");
            Check(ManagerUpdate.Verified(envelope)==null,"reject trial signature");
            var archive=plan.Package(update);
            File.Copy(candidate,archive);
            int marked=0;
            plan.Prepare(update,f=>marked++);
            Check(marked==1,"only the new EXE is marked");
            bool refused=false;
            try{plan.Apply(()=>{throw new System.ComponentModel.Win32Exception(1223);});}
            catch(System.ComponentModel.Win32Exception e){refused=e.NativeErrorCode==1223;}
            Check(refused && File.ReadAllText(exe)=="old" && !File.Exists(plan.Previous),"system cancellation restores original");
            File.Copy(exe,plan.Helper);
            plan.Restored();
            File.WriteAllText(plan.Previous,"never discard a backup");
            ManagerInstall.CollectRestored(exe);
            Check(File.Exists(plan.Helper)&&File.ReadAllText(plan.Previous)=="never discard a backup","cleaner refuses pending recovery");
            File.Delete(plan.Previous);
            File.WriteAllText(plan.Helper,"changed by the user");
            ManagerInstall.CollectRestored(exe);
            Check(File.Exists(plan.Helper),"cleaner ignores mismatched helper");
            File.Copy(exe,plan.Helper,true);
            ManagerInstall.CollectRestored(exe);
            Check(!Directory.Exists(plan.Work)&&File.ReadAllText(exe)=="old","clean up verified helper on next launch");
            var broken=ManagerInstall.Create(exe);
            File.Copy(candidate,broken.Package(update));
            broken.Prepare(update,f=>{});
            bool noUI=false;
            try{broken.Apply(()=>{throw new IOException("No first render");});}
            catch(IOException e){noUI=e.Message=="No first render";}
            Check(noUI&&File.ReadAllText(exe)=="old"&&!File.Exists(broken.Previous),"startup error restores original");
            var conflict=ManagerInstall.Create(exe);
            File.Copy(candidate,conflict.Package(update));
            conflict.Prepare(update,f=>{});
            bool recovery=false;
            try{conflict.Apply(()=>{File.WriteAllText(exe,"independent file");throw new IOException();});}
            catch(IOException e){recovery=e.Message.Contains("Recovery file");}
            conflict.DiscardDownloads();
            Check(recovery&&File.ReadAllText(exe)=="independent file"&&File.ReadAllText(conflict.Previous)=="old",
                "never erase a competing change or the recovery file");
            File.Move(conflict.Previous,exe,true);
            File.SetAttributes(exe,FileAttributes.ReadOnly);
            bool readOnly=false;
            try{ManagerInstall.Create(exe);}catch(UnauthorizedAccessException){readOnly=true;}
            finally{File.SetAttributes(exe,FileAttributes.Normal);}
            Check(readOnly&&File.ReadAllText(exe)=="old","read-only EXE offers manual recovery");
            var mismatched=ManagerInstall.Create(exe);
            var wrongBuild=release.Replace("|27|","|28|");
            var wrongSignature=Convert.ToBase64String(signer.SignData(Encoding.UTF8.GetBytes(wrongBuild),HashAlgorithmName.SHA256));
            var metadata=ManagerUpdate.Verified(JsonSerializer.Serialize(new{release=wrongBuild,signature=wrongSignature}),key);
            File.Copy(candidate,mismatched.Package(metadata));
            bool versionRejected=false;
            try{mismatched.Prepare(metadata,f=>throw new Exception("wrong build marked"));}
            catch(InvalidDataException){versionRejected=true;}
            Check(versionRejected,"correct hash but incorrect signed build metadata");
            var next=ManagerInstall.Create(exe);
            File.Copy(candidate,next.Package(update));
            next.Prepare(update,f=>{});
            next.Apply(()=>Check(ManagerInstall.Digest(exe)==ManagerInstall.Digest(candidate),"replacement under renamed path"));
            Check(File.ReadAllText(keep)=="personal file" && File.ReadAllText(html)=="unrelated" &&
                  File.ReadAllText(next.Previous)=="old","preserve settings and unrelated data");
            next.DiscardDownloads();
            Check(!File.Exists(next.Previous),"confirmed backup cleanup");
            var name=Path.Combine("build","updates-test");
            File.WriteAllText(Path.Combine(name,"trial.txt"),key);
            File.WriteAllText(Path.Combine(name,"trial.json"),envelope);
            File.Copy(candidate,Path.Combine(name,update.FileName),true);
            var damaged=ManagerInstall.Create(exe);
            var stage=damaged.Package(update);
            File.Copy(candidate,stage);
            using(var change=File.OpenWrite(stage))change.WriteByte(0);
            bool rejected=false;
            try{damaged.Prepare(update,f=>{});}catch(InvalidDataException){rejected=true;}
            Check(rejected,"corrupt update blocked");
            File.Copy(candidate,stage,true);
            damaged.Prepare(update,f=>{});
            using(var change=File.OpenWrite(stage))change.WriteByte(0);
            rejected=false;
            try{damaged.Apply(()=>throw new Exception("modified bytes reached launch"));}catch(InvalidDataException){rejected=true;}
            Check(rejected&&ManagerInstall.Digest(exe)==update.Hash,"rehash before exchange");
            var moved=ManagerInstall.Create(exe);
            File.Copy(candidate,moved.Package(update));
            moved.Prepare(update,f=>{});
            File.WriteAllText(exe,"user edited the original");
            rejected=false;
            try{moved.Apply(()=>throw new Exception("changed original overwritten"));}catch(InvalidDataException){rejected=true;}
            Check(rejected&&File.ReadAllText(exe)=="user edited the original","do not overwrite another update");
        }
    }
    static void UpdateChecks(){
        string Fixture(string file)=>File.ReadAllText(Path.Combine("build","updates-test",file));
        var key=Fixture("public.txt");
        var release=ManagerUpdate.Verified(Fixture("new.json"),key);
        Check(release!=null && release.Available && release.Bytes==2049 && release.Hash==new string('d',64),"manager Windows fields");
        Check(release.Source.AbsoluteUri=="https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.2/tripper-plugin-manager-0.2.2-Windows-x64.exe","fixed manager location");
        Check(ManagerUpdate.Verified(Fixture("new.json"))==null,"reject unrelated key");
        Check(ManagerUpdate.Verified(Fixture("same-version.json"),key)?.Available==true,"build update");
        Check(ManagerUpdate.Verified(Fixture("current.json"),key)?.Available==false,"no repeat");
        Check(ManagerUpdate.Verified(Fixture("previous.json"),key,checking:true)?.Available==false,"previous signed announcement after manual upgrade");
        Check(ManagerUpdate.Verified(Fixture("previous.json"),key)==null,"previous build cannot be installed");
        Check(ManagerUpdate.Verified(Fixture("previous.json"),checking:true)==null,"check still requires the correct signer");
        foreach(var bad in Fixture("reject.txt").Split('\n'))Check(ManagerUpdate.Verified(bad,key)==null,"invalid manager manifest");
    }
    static async Task<int> Main(string[] args){
        UpdateChecks();
        string temp=Path.Combine(Path.GetTempPath(),"tripper-check-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        try{
            ReplacementChecks(temp);
            await Run(temp);
            if(args.Contains("--idle"))await IdleChecks();
            if(args.Contains("--live"))await Live(temp);
            return 0;
        }catch(Exception e){Console.WriteLine("FAIL "+e);return 1;}
        finally{Directory.Delete(temp,true);}
    }
}
