// Exercise the actual .NET Framework file APIs. The SDK runtime handles long paths differently.
using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Tripper;
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

class DesktopPaths {
    sealed class Mock:HttpMessageHandler {
        readonly string file;
        internal Mock(string path){file=path;}
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken stop){
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new StreamContent(File.OpenRead(file))});
        }
    }
    static void Check(bool valid,string name){
        if(!valid)throw new InvalidDataException(name);
    }
    static void Run(string root){
        string app=Path.Combine("build","windows",ManagerUpdate.AppName);
        var dir=Path.Combine(root,"한국어",new string('a',110),new string('b',110));
        var folder=NativePath.Extended(dir);
        Directory.CreateDirectory(folder);
        var plugin=Path.Combine(dir,"Example.clap");
        File.Copy(app,NativePath.Extended(plugin));
        var scan=new Inventory();
        scan.Scan(new[]{root,dir},new[]{dir});
        Check(plugin.Length>=260 && scan.Warnings.Count==0 && scan.Locations.Values.Single()==plugin,"deep scan");
        Check(System.Diagnostics.FileVersionInfo.GetVersionInfo(NativePath.ForWin32(plugin)).FileVersion==
            ManagerUpdate.CurrentVersion+"."+ManagerUpdate.CurrentBuild,"desktop file version");
        Check(Transfer.TestMarker(dir),"extended path mark");
        string trial=Path.Combine("build","updates-test");
        var release=ManagerUpdate.Verified(File.ReadAllText(Path.Combine(trial,"trial.json")),File.ReadAllText(Path.Combine(trial,"trial.txt")).Trim());
        Check(release!=null && release.Available,"signed fixture");
        string image=Path.Combine(trial,release.FileName);
        using(var client=new HttpClient(new Mock(image))){
            var transfer=new Transfer(client);
            for(int i=0;i<2;i++){
                var saved=transfer.Fetch(release.Source,release.Bytes,release.Hash,dir,n=>{},CancellationToken.None).GetAwaiter().GetResult();
                Check(saved.error==null && saved.name==Path.GetFileNameWithoutExtension(release.FileName)+(i==0?"":" (1)")+".exe","deep download");
                Check(Transfer.InternetMarked(Path.Combine(dir,saved.name)),"Internet mark survived publish");
            }
        }
        // The helper itself must still fit into ShellExecute's working path.
        string home=Path.Combine(root,new string('m',Math.Max(1,182-root.Length-1)));
        Directory.CreateDirectory(home);
        File.Copy(app,Path.Combine(home,ManagerUpdate.AppName));
        var plan=ManagerInstall.Create(Path.Combine(home,ManagerUpdate.AppName));
        File.Copy(image,NativePath.Extended(Path.Combine(plan.Work,release.FileName)));
        Check(NativePath.Display(plan.Package(release)).Length>=260,"deep staging");
        plan.Prepare(release,Transfer.MarkInternet);
        bool cancelled=false;
        try{
            plan.Apply(()=>{
                Check(ManagerInstall.Digest(plan.Original)==ManagerInstall.Digest(Path.Combine(trial,ManagerUpdate.AppName)),"replacement");
                throw new OperationCanceledException();
            });
        }catch(OperationCanceledException){cancelled=true;}
        Check(cancelled && ManagerInstall.Digest(plan.Original)==ManagerInstall.Digest(app),"deep rollback");
        plan.DiscardDownloads();
        Check(!Directory.EnumerateFileSystemEntries(NativePath.Extended(plan.Work)).Any(),"deep cleanup");
    }
    static int Main(){
        var root=Path.Combine(Path.GetTempPath(),"tripper-paths-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(root);
        try{
            Run(root);
            Console.WriteLine("PASS desktop CLR long paths, scan, duplicate downloads, marks, update metadata and rollback");
            return 0;
        }catch(Exception e){Console.Error.WriteLine(e);return 1;}
        finally{Directory.Delete(NativePath.Extended(root),true);}
    }
}
