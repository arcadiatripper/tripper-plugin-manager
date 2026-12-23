#if DOWNLOAD_DESKTOP_TEST
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

namespace Tripper {
    // The real downloader and verification path run in a disposable profile.
    // The test assembly never starts third-party programs or Explorer.
    internal sealed partial class Manager {
        static readonly string DownloadTrial=AppDomain.CurrentDomain.BaseDirectory;
        static readonly string DownloadLog=Path.Combine(DownloadTrial,"downloads.log");
        bool acceptLaunch;
        string question;
        ProcessStartInfo requested;
        bool ConfirmDownload(string prompt){question=prompt;return acceptLaunch;}
        void LaunchDownload(ProcessStartInfo file){requested=file;}
        void PrepareDownloadTrial(){
            if(!testing||!live||PluginWorker.Administrator()||File.Exists(DownloadLog))throw new InvalidOperationException();
            for(int n=0;n<Inventory.Standard.Length;n++)Inventory.Standard[n]=Path.Combine(dataDir,"scan-"+n);
        }
        static void Pass(string text){File.AppendAllText(DownloadLog,"PASS "+text+Environment.NewLine);}
        async Task<string> Script(string command){return await view.CoreWebView2.ExecuteScriptAsync(command);}
        async Task CheckUI(string expression,string label,int limit=1){
            for(int n=0;n<limit;n++){
                if(n>0)await Task.Delay(100);
                if(await Script("!!("+expression+")")=="true"){Pass(label);return;}
                if(n>5&&await Script("queue.some(j=>j.state==='failed')")=="true")break;
            }
            throw new Exception(label+" "+await Script("({panel:activePanel,history:prefs.history.length,queue:queue.map(j=>[j.state,j.error]),tickets:env.downloadTickets?.length,error:packageResults.get(prefs.history[0])?.error})"));
        }
        async Task Shot(string name){
            await Task.Delay(140);
            using(var file=File.Open(Path.Combine(DownloadTrial,name+".png"),FileMode.CreateNew))
                await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        }
        async Task CheckHighlight(){
            // Move only the virtual pointer in this isolated WebView2.
            await Script(@"go('all');window.focusRow=document.querySelectorAll('.row')[2];");
            foreach(string theme in new[]{"light","dark"}){
                await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent","{\"type\":\"mouseMoved\",\"x\":1,\"y\":1}");
                await Script("prefs.theme='"+theme+"';applyPrefs();window.baseRow=getComputedStyle(focusRow).backgroundColor");
                var point=await Script(@"(()=>{const r=focusRow.getBoundingClientRect();return {type:'mouseMoved',x:Math.round(r.x+90),y:Math.round(r.top+r.height*.5)}})()");
                await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",point);
                await CheckUI("focusRow.matches(':hover')&&getComputedStyle(focusRow).backgroundColor!==baseRow&&getComputedStyle(focusRow).boxShadow.includes('inset')",theme+" WebView2 row highlight",40);
                await Shot("hover-"+theme);
            }
            await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent","{\"type\":\"mouseMoved\",\"x\":1,\"y\":1}");
            await Script("prefs.theme='light';applyPrefs()");
        }
        void CheckArchiveGuides(){
            string Guide(params string[] paths){
                using(var stream=new MemoryStream()){
                    using(var archive=new ZipArchive(stream,ZipArchiveMode.Create,true))
                        foreach(var path in paths)using(var file=archive.CreateEntry(path).Open())file.WriteByte(1);
                    return json.Serialize(DownloadedFile.ArchiveGuide(stream));
                }
            }
            if(!Guide("Readme.txt","Tools/Install Synth.exe","Tools/Uninstall Synth.exe").Contains("Install Synth.exe")||
               !Guide("win64/Synth.msi").Contains("Synth.msi")||!Guide("win64/Synth.clap").Contains("Synth.clap")||
               !Guide("Synth.vst3/Contents/x86_64-win/Synth.vst3").Contains("Synth.vst3"))
                throw new Exception("clear ZIP instructions");
            if(Guide("Uninstall.exe")!="null"||Guide("win32/setup.exe")!="null"||
               Guide("one/setup.exe","two/setup.exe")!="null"||Guide("A.clap","B.clap")!="null"||
               Guide("A.vst3/Contents/arm64-win/A.vst3")!="null"||Guide("Readme.txt")!="null")
                throw new Exception("generic ZIP instructions");
            Pass("clear setup, MSI, CLAP and x64 VST3 names, no uninstaller, wrong architecture or ambiguous ZIP guidance");
        }
        async Task CheckCatalog(){
            var offers=json.Deserialize<string[][]>(await Script(@"products.flatMap(p=>TPM.packagesFor(p,env).map(f=>[TPM.githubFile(f.url),String(f.size),f.hash,f.url]))"));
            int mismatches=0;
            foreach(string[] f in offers){
                if(DownloadedFile.Match(Destination,f[0],long.Parse(f[1]),f[2],new Uri(f[3]))==null)mismatches++;
            }
            if(offers.Length<500||mismatches!=0)throw new Exception("Catalog offers "+offers.Length+", missing "+mismatches);
            Pass(offers.Length+" Windows assets matched by name, source, size and SHA-256");
            var batch=offers.GroupBy(f=>f[0],StringComparer.OrdinalIgnoreCase).Select(g=>g.First()).Take(35).ToArray();
            foreach(var f in batch)
                RememberDownload(Destination,new Uri(f[3]),new TransferResult{name=f[0],bytes=long.Parse(f[1]),hash=f[2]});
            if(downloadFiles.Count!=35||downloadFiles.Last().Name!=batch.First()[0])throw new Exception("early file lost");
            var previous=downloadFiles.Select(f=>f.Token).ToArray();
            ReadDownloadHistory();
            if(downloadFiles.Count!=35||downloadFiles.Any(f=>previous.Contains(f.Token)))throw new Exception("stale token or short history");
            ForgetDownloads();ReadDownloadHistory();
            if(downloadFiles.Any()||sessionFiles.Any())throw new Exception("forgotten file still registered");
            Pass("35 simulated receipts retained in-session, tokens renewed, cleared history stays cleared");
        }
        async Task ExerciseOne(string product,string kind,string expected){
            question=null;requested=null;acceptLaunch=false;
            await Script("detail('"+product+"');$('content').querySelector('.action.primary').click()");
            await CheckUI("activePanel==='review'&&!!$('startDownload')&&!$('startDownload').disabled&&!!document.querySelector('.next-step')",kind+" guidance before download");
            if(kind=="exe")await Shot("review");
            await Script("$('startDownload').click()");
            await CheckUI("!activeJob&&queue.length===0&&prefs.history[0]?.product==='"+product+"'","download "+product,1150);
            await CheckUI("document.querySelector('.download-card .open-package.primary')?.textContent==='"+expected+"'&&!groups.mine.length",kind+" opening action, no premature installation");
            var latest=downloadFiles.First();
            if(requested!=null||question!=null||!Transfer.InternetMarked(Path.Combine(Destination,latest.Name)))
                throw new Exception("unexpected open before user action or missing internet mark");
            await Shot(kind+"-ready");
            if(kind=="exe"){
                if(!latest.Name.EndsWith(" (1).exe",StringComparison.Ordinal))throw new Exception("expected numbered file");
                await CheckUI("Array.from(document.querySelectorAll('#rows .action.saved')).some(a=>a.dataset.product==='asb2m10/dexed'&&a.textContent==='설치 계속')","library action updates as soon as the file is saved");
                await Script("document.querySelector('.open-package').click()");
                await CheckUI("!packageRequest&&packageResults.get(prefs.history[0])?.error==='cancelled'","cancel before Windows handoff",100);
                if(requested!=null||!question.Contains(latest.Name)||!question.Contains("asb2m10/dexed"))throw new Exception("wrong confirmation");
                await Script("detail('"+product+"')");
                await CheckUI("!!document.querySelector('.open-package.primary')","return to details and continue without another download");
            }
            acceptLaunch=true;
            await Script("document.querySelector('.open-package').click()");
            await CheckUI("!packageRequest&&packageResults.has(prefs.history[0])&&!packageResults.get(prefs.history[0]).error&&!!document.querySelector('.scan-again')","explicit "+kind+" handoff and rescan action",100);
            string location=Path.Combine(Destination,latest.Name);
            if(requested==null||requested.Verb!=""||requested.WorkingDirectory!=Environment.SystemDirectory)throw new Exception("launch parameters");
            if(latest.Archive){
                if(question!=null||requested.UseShellExecute||Path.GetFileName(requested.FileName)!="explorer.exe"||requested.Arguments!="\""+location+"\"")throw new Exception("Explorer handoff");
                await CheckUI("document.querySelector('.copy-path')?.textContent===env.standard[0]&&document.querySelector('.file-guide').textContent.includes('RipplerX.vst3')","archive shows the actual VST3 bundle and destination");
                await Shot("zip-guide");
            }else if(question==null||!requested.UseShellExecute||requested.FileName!=location||requested.Arguments!="")throw new Exception("executable handoff");
            await CheckUI("activePanel==='activity'&&!groups.mine.length&&!!document.querySelector('.scan-again')","launch does not claim installation");
            if(kind=="exe")await Shot("exe-opened");
            await Script("document.querySelector('.scan-again').click()");
            await CheckUI("!scanning&&!groups.mine.length","rescan without a false success",90);
            await CheckUI("!!document.querySelector('.download-card .scan-help')","no installation found links to scan folders",90);
            Pass(kind+" checked shell request without executing the file");
        }
        async Task ValidateHistory(){
            var restored=DownloadedFile.Restore(Destination,config.prefs);
            if(restored.Count!=3||restored.Any(x=>downloadFiles.Any(old=>old.Token==x.Token)))throw new Exception("old history tickets");
            if(DownloadedFile.Restore(Path.Combine(Destination,"other"),config.prefs).Count!=0)throw new Exception("folder change");
            var item=restored.First();
            if(DownloadedFile.Match(Destination,"wrong.exe",item.Bytes,item.Hash)!=null||
               DownloadedFile.Match(Destination,item.Name,item.Bytes+1,item.Hash)!=null||
               DownloadedFile.Match(Destination,item.Name,item.Bytes,item.Hash,new Uri("https://example.org/other"))!=null)
                throw new Exception("metadata mismatch");
            Pass("existing history restored with fresh tokens, wrong location/name/size/source blocked");
            var example=new DownloadedFile.Checked(item,Destination+"-other");
            using(example)if(example.Error!="folderChanged"||example.Request!=null)throw new Exception("directory guard");
            string copy=Path.Combine(Destination,item.Name);
            string newName=Path.GetFileNameWithoutExtension(item.Name)+" (2).zip";
            var extra=DownloadedFile.Match(Destination,newName,item.Bytes,item.Hash);
            using(var missing=new DownloadedFile.Checked(extra,Destination))
                if(missing.Error!="gone"||missing.Request!=null)throw new Exception("missing copy");
            File.WriteAllBytes(Path.Combine(Destination,newName),File.ReadAllBytes(copy));
            using(var unmarked=new DownloadedFile.Checked(extra,Destination))
                if(unmarked.Error!="missingMark"||unmarked.Request!=null)throw new Exception("missing zone");
            File.Delete(Path.Combine(Destination,newName));
            Pass("missing file and missing internet mark blocked");
            using(var stream=new FileStream(copy,FileMode.Open,FileAccess.ReadWrite)){
                int first=stream.ReadByte();stream.Position=0;stream.WriteByte((byte)(first^1));
            }
            requested=null;question=null;
            await Script("document.querySelector('.open-package').click()");
            await CheckUI("!packageRequest&&packageResults.get(prefs.history[0])?.error==='fileChanged'&&!document.querySelector('.download-card').querySelector('.open-package')","changed ZIP stopped and shown in UI",90);
            await CheckUI("document.querySelectorAll('.scan-again').length===2","previous handoffs retain their own state");
            if(requested!=null||question!=null)throw new Exception("unexpected launch after file changed");
            await Shot("changed");
        }
        async Task ExerciseDownloads(){
            ExitCode=86;
            try{
                await CheckUI("installed!==null&&!scanning&&env.os==='win'&&groups.all.length>500","Windows WebView2 in isolated profile",150);
                CheckArchiveGuides();
                await CheckCatalog();
                await CheckHighlight();
                Directory.CreateDirectory(Destination);
                var first=Path.Combine(Destination,"Dexed-1.1.1-win.exe");
                File.WriteAllText(first,"existing file");
                await ExerciseOne("asb2m10/dexed","exe","설치 프로그램 실행");
                if(File.ReadAllText(first)!="existing file")throw new Exception("existing file was overwritten");
                await ExerciseOne("zl-audio/zlcompressor","msi","설치 프로그램 실행");
                await ExerciseOne("tiagolr/ripplerx","zip","ZIP 열기");
                await ValidateHistory();
                // Only the files created above, inside this test's unique temporary profile.
                PluginFiles.ValidateRoot(Destination);
                foreach(var artifact in downloadFiles)File.Delete(Path.Combine(Destination,artifact.Name));
                File.Delete(first);
                Directory.Delete(Destination,false);
                Pass("disposable download files removed");
                ExitCode=0;
            }catch(Exception e){File.AppendAllText(DownloadLog,e.ToString());}
            finally{allowQuit=true;Close();}
        }
    }
}
#endif
