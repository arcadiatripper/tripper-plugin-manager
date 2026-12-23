using System;
using System.IO;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Map=System.Collections.Generic.Dictionary<string,object>;

[assembly:System.Reflection.AssemblyTitle("tripper plugin manager")]
[assembly:System.Reflection.AssemblyCompany("tripper")]
[assembly:System.Reflection.AssemblyProduct("tripper plugin manager")]
// The compiler is invoked directly, without MSBuild's generated framework attributes.
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
[assembly:System.Reflection.AssemblyVersion("0.2.1.0")]
[assembly:System.Reflection.AssemblyFileVersion("0.2.1.27")]

namespace Tripper {
    internal static class Program {
        [STAThread]
        private static int Main(string[] args){
#if PLUGIN_DESKTOP_TEST || DOWNLOAD_DESKTOP_TEST
            if(!args.SequenceEqual(new[]{"--test","--live"}))return 2;
#endif
            if(args.Length>0 && args[0]==PluginWorker.Switch)return PluginWorker.Run(args);
            AppContext.SetSwitch("Switch.System.Net.DontEnableSchUseStrongCrypto",false);
            AppContext.SetSwitch("Switch.System.Net.DontEnableSystemDefaultTlsVersions",false);
            if(args.Length==2 && args[0]=="--finish-update" && int.TryParse(args[1],out int oldPid))
                return ManagerHandoff.Finish(oldPid);
            try{
                using(var runtime=Portable.Open())return Start(args,runtime.DirectoryName);
            }catch(Exception ex){
                if(!args.Contains("--test")&&!args.Contains("--updated"))MessageBox.Show(
                    "매니저를 시작할 수 없습니다. 사용자 폴더에 쓸 수 있는지 확인하고 공식 EXE를 다시 받아 주세요.\n"+
                    "Cannot start the manager. Check access to your user folder and download a fresh copy of the official EXE.","tripper");
                else Console.Error.WriteLine(ex);
                return 6;
            }
        }
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        private static int Start(string[] args,string loaderDirectory){
            CoreWebView2Environment.SetLoaderDllFolderPath(loaderDirectory);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            bool test=Array.IndexOf(args,"--test")>=0;
            using(var mutex=new Mutex(true,test?null:ManagerHandoff.MutexName,out bool unique)){
                if(!unique){
                    if(!args.Contains("--updated"))MessageBox.Show("이미 실행 중입니다.  ·  Already running.","tripper");
                    return 0;
                }
                if(!test&&!args.Contains("--updated"))ManagerInstall.CollectRestored(Application.ExecutablePath);
                using(var window=new Manager(test,test && Array.IndexOf(args,"--live")>=0)){
                    if(args.Length==3 && args[0]=="--updated" && int.TryParse(args[2],out int helperPid))
                        window.ConfirmRestart=()=>ManagerHandoff.OnRestart(args[1],helperPid);
                    Application.Run(window);
                    return window.ExitCode;
                }
            }
        }
    }
    internal sealed class Settings {
        public string prefs {get;set;}="{}";
        public string download {get;set;}="";
        public string[] folders {get;set;}=new string[0];
        public int width {get;set;}=1110;
        public int height {get;set;}=790;
    }
    internal sealed partial class Manager:Form {
        const string Domain="tripper-manager.example";
        const string Home="https://"+Domain+"/index.html";
        const string RuntimeUrl="https://developer.microsoft.com/microsoft-edge/webview2/";
        readonly WebView2 view=new WebView2();
        readonly WindowIcons windowIcons=new WindowIcons();
        readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=32*1024*1024,RecursionLimit=32};
        readonly HttpClient client=Transfer.Client();
        readonly HashSet<string> feeds=new HashSet<string>();
        readonly bool testing,live;
        readonly string dataDir;
        readonly Settings config;
        readonly CancellationTokenSource shuttingDown=new CancellationTokenSource();
        CancellationTokenSource download;
        TaskCompletionSource<bool> quitDecision;
        ManagerUpdate managerRelease;
        string managerEnvelope;
        bool fetchingManager,installingManager,checkingManager,reporting;
        Inventory inventory=new Inventory();
        bool scanning,pending,closing,started,allowQuit,confirmingRestart;
        internal int ExitCode=0;
        internal Func<bool> ConfirmRestart;
        string SettingsFile {get{return Path.Combine(dataDir,"settings.json");}}
        [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
        static extern int SHGetKnownFolderPath(ref Guid id,uint flags,IntPtr token,out IntPtr path);
        static string DefaultFolder(){
            Guid id=new Guid("374DE290-123F-4565-9164-39C4925E467B");
            string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"Downloads");
            if(SHGetKnownFolderPath(ref id,0,IntPtr.Zero,out IntPtr ptr)==0){
                try{dir=Marshal.PtrToStringUni(ptr)??dir;}finally{Marshal.FreeCoTaskMem(ptr);}
            }
            return Path.Combine(dir,"tripper");
        }
        readonly string defaultDownload=DefaultFolder();
        string Destination{get{return testing?Path.Combine(dataDir,"테스트 downloads"):
            string.IsNullOrEmpty(config.download)?defaultDownload:config.download;}}
        string Tr(string ko,string en){return config.prefs.Contains("\"language\":\"en\"")?en:ko;}
        internal Manager(bool test,bool online){
            testing=test;
            live=test && online;
            dataDir=test?Path.Combine(Path.GetTempPath(),"tripper-qa-"+Guid.NewGuid().ToString("N")):Portable.ProfileRoot;
            Directory.CreateDirectory(dataDir);
            config=ReadSettings();
#if DOWNLOAD_DESKTOP_TEST
            PrepareDownloadTrial();
#endif
            Text="tripper plugin manager";
            AutoScaleMode=AutoScaleMode.Dpi;
            AutoScaleDimensions=new SizeF(96,96);
            BackColor=Color.FromArgb(238,245,255);
            StartPosition=FormStartPosition.CenterScreen;
            MinimumSize=new Size(720,500);
            var bounds=Screen.PrimaryScreen.WorkingArea;
            ClientSize=new Size(Math.Max(720,Math.Min(config.width,bounds.Width-30)),Math.Max(500,Math.Min(config.height,bounds.Height-55)));
            view.Dock=DockStyle.Fill;view.DefaultBackgroundColor=BackColor;
            Controls.Add(view);
            Shown+=Open;
            Activated+=(s,e)=>{if(started&&!testing)Emit("active",new{});};
            FormClosing+=Quitting;
            FormClosed+=(s,e)=>{shuttingDown.Cancel();client.Dispose();};
        }
        protected override void CreateHandle(){
            // Form sets its own default icons after raising HandleCreated.
            base.CreateHandle();
            if(IsHandleCreated)windowIcons.Apply(Handle,DeviceDpi);
        }
        protected override void OnDpiChanged(DpiChangedEventArgs e){
            base.OnDpiChanged(e);
            if(IsHandleCreated)windowIcons.Apply(Handle,e.DeviceDpiNew);
        }
        protected override void OnHandleDestroyed(EventArgs e){
            base.OnHandleDestroyed(e);
            windowIcons.Dispose();
        }
        Settings ReadSettings(){
            if(testing || !File.Exists(SettingsFile))return new Settings();
            try {
                if(new FileInfo(SettingsFile).Length>2000000)return new Settings();
                var prefs=json.Deserialize<Settings>(File.ReadAllText(SettingsFile));
                if(prefs==null || prefs.prefs==null || prefs.folders==null)return new Settings();
                prefs.folders=prefs.folders.Where(ValidFolder).Distinct(StringComparer.OrdinalIgnoreCase).Take(12).ToArray();
                if(!ValidFolder(prefs.download))prefs.download="";
                return prefs;
            }catch(Exception){return new Settings();}
        }
        void Save(){
            if(testing||ConfirmRestart!=null)return;
            var temp=SettingsFile+"."+Guid.NewGuid().ToString("N")+".tmp";
            try{
                File.WriteAllText(temp,json.Serialize(config),new UTF8Encoding(false));
                if(File.Exists(SettingsFile))File.Replace(temp,SettingsFile,null);
                else File.Move(temp,SettingsFile);
            } catch(Exception){Emit("error",new{error="prefs"});}
            finally{if(File.Exists(temp))try{File.Delete(temp);}catch(IOException){}catch(UnauthorizedAccessException){}}
        }
        async void Open(object sender,EventArgs eventArgs){
            try{
                string runtimeFolder=null;
#if PORTABLE_DESKTOP_TEST
                if(PortableChecks.Missing)runtimeFolder=Path.Combine(Portable.ProfileRoot,"empty-runtime");
#endif
                var env=await CoreWebView2Environment.CreateAsync(runtimeFolder,Path.Combine(dataDir,"WebView"));
                await view.EnsureCoreWebView2Async(env);
                var core=view.CoreWebView2;
                BindResources(core,env);
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.Settings.AreBrowserAcceleratorKeysEnabled=false;
                core.Settings.AreDefaultScriptDialogsEnabled=false;
                core.Settings.AreDevToolsEnabled=false;
                core.Settings.IsStatusBarEnabled=false;
                core.Settings.IsPasswordAutosaveEnabled=false;
                core.Settings.IsGeneralAutofillEnabled=false;
                core.Settings.AreHostObjectsAllowed=false;
                core.Settings.IsWebMessageEnabled=true;
                core.NavigationStarting+=(s,e)=>{
                    if(!started && e.Uri==Home)return;
                    e.Cancel=true;
                    if(e.IsUserInitiated && !e.IsRedirected && core.Source==Home)External(e.Uri);
                };
                core.NewWindowRequested+=(s,e)=>{e.Handled=true;if(e.IsUserInitiated && core.Source==Home)External(e.Uri);};
                core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
                core.DownloadStarting+=(s,e)=>{e.Cancel=true;};
                core.WebMessageReceived+=Message;
                core.ProcessFailed+=(s,e)=>{
                    if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited || e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited){
                        if(!testing)MessageBox.Show(Tr("화면을 불러올 수 없습니다. 앱을 다시 열어 주세요.","Display process stopped. Reopen the app."),"tripper");
                        ExitCode=7;Close();
                    }
                };
                core.Navigate(Home);
#if PORTABLE_DESKTOP_TEST
                if(!testing){await ExerciseProfile();return;}
#endif
#if DOWNLOAD_DESKTOP_TEST
                if(testing&&live){await ExerciseDownloads();return;}
#endif
#if PLUGIN_DESKTOP_TEST
                if(testing && live){await ExercisePluginInstall();return;}
#endif
                if(testing){
                    ExitCode=2;
                    for(int i=0;i<180 && !IsDisposed;i++){
                        await Task.Delay(100);
                        if(!started||scanning||ConfirmRestart!=null)continue;
                        var result=await core.ExecuteScriptAsync(@"(() => {
                            if(!installed||!env.test||env.os!=='win'||tab!=='all')return false
                            if(env.installer?.id!==TPM.ids.grain||env.installer.bundle!=='flipper.vst3'||!env.installer.status)return false
                            if(!groups.all.length || !selectedFiles(groupsByID.get(TPM.ids.dexed)).length)return false
                            if(groups.tripper.length!==1||groups.tripper[0].id!==TPM.ids.grain||(!bundled.grain&&!grainListed()&&feedIDs.includes('grain')))return false
                            if(groups.tripper[0].installs.some(x=>TPM.identity(x)!==TPM.ids.grain))return false
                            if(!groupsByID.get(TPM.ids.surge)?.descriptionKo)return false
                            $('report').click()
                            if(!$('reportSend')?.disabled||$('reportConsent').checked)return false
                            closePanel();settings('about');$('aboutReport').click()
                            if(!$('report-issue')?.required||$('reportConsent').checked)return false
                            closePanel()
                            settings('updates')
                            if(!$('managerSection') || !$('managerAction') || env.managerVersion!==TPM.version)return false
                            go('mine');settings('paths')
                            return $('modal').open && groups.mine.reduce((s,p)=>s+p.installs.length,0)===installed.length
                        })()");
                        if(result=="true"){ExitCode=0;break;}
                    }
                    if(ExitCode==0){
                        try{if(!Transfer.TestMarker(dataDir))ExitCode=8;}
                        catch(Exception){ExitCode=8;}
                    }
                    if(ExitCode==0 && live)ExitCode=await LiveCheck(core);
                    if(!IsDisposed)Close();
                }
            }catch(WebView2RuntimeNotFoundException){
                ExitCode=3;
                if(!testing&&ConfirmRestart==null&&MessageBox.Show("Microsoft Edge WebView2 런타임이 필요합니다. Microsoft 다운로드 페이지를 여시겠어요?\nMicrosoft Edge WebView2 is required. Open Microsoft’s download page?",
                   "tripper",MessageBoxButtons.YesNo)==DialogResult.Yes)External(RuntimeUrl);
                Close();
            }catch(Exception){
                ExitCode=4;
                if(!testing&&ConfirmRestart==null)MessageBox.Show(Tr("WebView2 런타임을 확인하고 매니저 EXE를 다시 열어 주세요.","Check WebView2 Runtime and reopen the manager EXE."),"tripper");
                Close();
            }
        }
        // Only --test --live uses this path. All transfers stay in the disposable profile.
        async Task<int> LiveCheck(CoreWebView2 core){
            if(System.Net.ServicePointManager.SecurityProtocol!=System.Net.SecurityProtocolType.SystemDefault)return 20;
            await core.ExecuteScriptAsync("closePanel();checkNow(false)");
            for(int i=0;i<450;i++){
                await Task.Delay(100);
                var state=await core.ExecuteScriptAsync(@"(() => {
                    if(checking||manager.busy)return 0
                    if(manager.checkError||!manager.version)return 21
                    if(!lastCheck||feedIDs.some(id=>checks[id]?.error))return 22
                    const saved=lastCheck
                    checks={};feeds={...bundled};lastCheck=0;readCache()
                    if(lastCheck!==saved||!feedIDs.every(id=>checks[id]?.at))return 23
                    return 1
                })()");
                if(state=="0")continue;
                if(state!="1")return int.TryParse(state,out int reason)?reason:24;
                if(await core.ExecuteScriptAsync(@"(() => {
                    const p=groupsByID.get(TPM.ids.grain)
                    if(!p?.beta)return 'stable'
                    review([p])
                    if(!$('startDownload')||$('startDownload').disabled)return 'missing'
                    $('startDownload').click()
                    return 'started'
                })()")=="\"stable\"")return 0;
                for(int n=0;n<900;n++){
                    await Task.Delay(100);
                    var done=await core.ExecuteScriptAsync("activeJob ? 0 : queue.length||prefs.history.length!==1 ? 25 : 1");
                    if(done=="0")continue;
                    if(done!="1")return 25;
                    string file=Directory.GetFiles(Destination).Single();
                    if(!file.EndsWith(".zip",StringComparison.OrdinalIgnoreCase) || !Transfer.InternetMarked(file))return 26;
                    File.Delete(file);
                    Directory.Delete(Destination,false);
                    return 0;
                }
                return 27;
            }
            return 28;
        }
        void Quitting(object sender,FormClosingEventArgs args){
            if((installingManager || pluginApplying) && !allowQuit){args.Cancel=true;return;}
            if(!allowQuit&&download!=null){
                args.Cancel=true;
                if(closing||quitDecision!=null)return;
                // The modal prompt pumps messages. Do not start an installation
                // while the user is deciding whether to cancel this transfer.
                quitDecision=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                try{
                    string question=pluginBusy?Tr("설치를 취소하고 종료할까요?","Cancel installation and quit?"):
                        Tr("진행 중인 다운로드를 취소하고 종료할까요?","Cancel downloads and quit?");
                    if(MessageBox.Show(this,question,"tripper",MessageBoxButtons.YesNo,
                        MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
                    closing=true;
                    if(download!=null)download.Cancel();else{allowQuit=true;BeginInvoke(new Action(Close));}
                }finally{
                    quitDecision.SetResult(closing);
                    quitDecision=null;
                }
                return;
            }
            closing=true;
            if(WindowState==FormWindowState.Normal){
                config.width=ClientSize.Width;config.height=ClientSize.Height;
            }
            Save();
        }
        void External(string raw){
            if(testing || raw==null || raw.Length>1600 || raw.Contains("\\") || !Uri.TryCreate(raw,UriKind.Absolute,out Uri u)||!Sources.Https(u))return;
            try{Process.Start(new ProcessStartInfo(u.AbsoluteUri){UseShellExecute=true});}
            catch(Exception){Emit("error",new{error="gone"});}
        }
        void Reveal(string file,bool folder=false){
            if(testing)return;
            if(string.IsNullOrWhiteSpace(file) || file.Contains("\"") ||
               (!File.Exists(NativePath.ForWin32(file))&&!Directory.Exists(NativePath.ForWin32(file)))){
                Emit("error",new {error="gone"});return;
            }
            // Explorer receives only paths from the current scan or the selected downloads folder.
            string explorer=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
            Process.Start(new ProcessStartInfo(explorer,(folder?"":"/select,")+"\""+file+"\""){UseShellExecute=false});
        }
        void Emit(string type,object data){
            if(closing || IsDisposed || view.CoreWebView2==null || view.CoreWebView2.Source!=Home)return;
            view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{type,data}));
        }
        static bool ValidFolder(string folder){
            if(string.IsNullOrWhiteSpace(folder) || folder.Length<=3 || folder.IndexOfAny(Path.GetInvalidPathChars())>=0 ||
               !char.IsLetter(folder[0]) || folder[1]!=':' || folder[2]!='\\' || folder.Substring(2).Contains(":"))return false;
            try {
                var absolute=Path.GetFullPath(folder).TrimEnd('\\');
                return absolute.Length>3 && absolute.Equals(folder.TrimEnd('\\'),StringComparison.OrdinalIgnoreCase);
            } catch(Exception e) when(e is IOException || e is ArgumentException || e is NotSupportedException) {return false;}
        }
        Map Paths(){
            return new Map{{"standard",Inventory.Standard},{"download",Destination},{"changed",!string.IsNullOrEmpty(config.download)},{"folders",config.folders},
                {"downloadTickets",downloadFiles.Select(f=>f.Ticket).ToArray()}};
        }
        void EmitPaths(){
            ReadDownloadHistory();
            Save();Emit("paths",Paths());
        }
        void Choose(string kind){
            if(testing || (kind=="download"&&(download!=null||openingDownload)))return;
            bool receiving=kind=="download";
            using(var dialog=new FolderBrowserDialog()){
                dialog.ShowNewFolderButton=receiving;
                dialog.Description=receiving?Tr("다운로드 위치","Download folder"):Tr("추가 플러그인 폴더","Additional plugin folder");
                if(receiving && Directory.Exists(NativePath.ForWin32(Destination)))dialog.SelectedPath=Destination;
                if(dialog.ShowDialog(this)!=DialogResult.OK)return;
                var selected=dialog.SelectedPath;
                if(!ValidFolder(selected) || (File.GetAttributes(NativePath.ForWin32(selected))&FileAttributes.ReparsePoint)!=0 ||
                    (!receiving && (config.folders.Length>=12 ||
                     config.folders.Concat(Inventory.Standard).Contains(selected,StringComparer.OrdinalIgnoreCase) ||
                     new[]{Inventory.User,Inventory.Programs,Inventory.Common,Environment.GetFolderPath(Environment.SpecialFolder.Windows),
                      Environment.GetFolderPath(Environment.SpecialFolder.UserProfile)}.Contains(selected,StringComparer.OrdinalIgnoreCase)))){
                    Emit("error",new{error="folder"});return;
                }
                if(receiving)config.download=selected;else config.folders=config.folders.Concat(new[]{selected}).ToArray();
                EmitPaths();
            }
        }
        async Task Scan(bool afterPlugin=false){
            if(scanning || (pluginBusy&&!afterPlugin)){pending=true;return;}
            do{
                pending=false;scanning=true;
                Emit("scanning",new{});
                var custom=config.folders;
                var next=new Inventory();
                object installer=null;
                try{
                    await Task.Run(()=>{
                        next.Scan(Inventory.Standard.Concat(custom),custom,pluginTarget.Backups);
                        installer=pluginTarget.Capability(next);
                    });
                    Emit("inventory",new{items=next.Items,warnings=next.Warnings,installer});
                    inventory=next;
                }catch(Exception){
                    // Keep the previous inventory and its reveal tokens together.
                    // A post-install scan failure must still reach the installer.
                    Emit("scanFailed",new{});
                    if(afterPlugin)throw;
                }
                finally{scanning=false;}
            }while(pending&&!closing);
        }
        static string Value(Map msg,string key){
            return msg.TryGetValue(key,out object o)?o as string??"":"";
        }
        async Task StartDownload(Map msg,string id){
            if((testing && !live) || download!=null || !Uri.TryCreate(Value(msg,"url"),UriKind.Absolute,out Uri url) ||
                !msg.TryGetValue("size",out object size) || !long.TryParse(size.ToString(),out long limit)){
                Emit("download",new{id,error="invalid"});return;
            }
            download=new CancellationTokenSource();
            try{
                var progress=new Progress<long>(bytes=>Emit("progress",new{id,bytes}));
                string dest=Destination;
                string hash=Value(msg,"hash");
                var token=download.Token;
                var result=await Task.Run(()=>new Transfer(client).Fetch(url,limit,hash,dest,bytes=>((IProgress<long>)progress).Report(bytes),token));
                var ticket=RememberDownload(dest,url,result);
                Emit("download",new{id,result.name,result.error,result.hash,result.bytes,ticket});
            } finally{
                download.Dispose();download=null;
                if(closing){allowQuit=true;BeginInvoke(new Action(Close));}
            }
        }
        async Task CheckManager(){
            if(checkingManager || fetchingManager)return;
            checkingManager=true;
            managerRelease=null;managerEnvelope=null;
            try{
                var data=await new Transfer(client).Fetch(new Uri(ManagerUpdate.Feed),2048,null,null,null,shuttingDown.Token);
                var release=ManagerUpdate.Verified(data.text,checking:true);
                if(release==null){Emit("manager",new{error=data.error??"signature"});return;}
                if(release.Available){managerRelease=release;managerEnvelope=data.text;}
                Emit("manager",new{available=release.Available,version=release.Number,build=release.Build,size=release.Bytes,older=release.Build<ManagerUpdate.CurrentBuild});
            }catch(Exception e){Emit("manager",new{error=Transfer.Error(e)});}
            finally{checkingManager=false;}
        }
        async Task ApplyManager(){
            var release=managerRelease;
            if(testing || download!=null || openingDownload || reporting || checkingManager || release==null || !release.Available){
                Emit("managerDone",new{error="busy"});return;
            }
            ManagerInstall plan=null;
            bool handedOff=false;
            try{
                installingManager=true;
                string prompt=Tr("tripper plugin manager "+release.Number+" 빌드 "+release.Build+"로 업데이트하고 다시 열까요?\n플러그인과 설정은 그대로 유지됩니다. Windows에서 실행 여부를 한 번 더 물을 수 있습니다.",
                    "Update and reopen tripper plugin manager "+release.Number+" (build "+release.Build+")?\nYour plug-ins and settings stay in place. Windows may ask for confirmation before opening.");
                if(MessageBox.Show(this,prompt,"tripper",MessageBoxButtons.YesNo,MessageBoxIcon.Question,
                    MessageBoxDefaultButton.Button2)!=DialogResult.Yes){Emit("managerDone",new{error="cancelled"});return;}
                plan=ManagerInstall.Create(Application.ExecutablePath);
                try{if(!Transfer.TestMarker(plan.Work))throw new IOException();}
                catch{Emit("managerDone",new{error="location"});return;}
                installingManager=false;
                fetchingManager=true;download=new CancellationTokenSource();
                var token=download.Token;
                IProgress<long> progress=new Progress<long>(bytes=>{if(fetchingManager)Emit("managerProgress",new{bytes});});
                var result=await Task.Run(()=>new Transfer(client).Fetch(release.Source,release.Bytes,release.Hash,plan.Work,progress.Report,token));
                if(quitDecision!=null)await quitDecision.Task;
                fetchingManager=false;
                if(closing || token.IsCancellationRequested || result.error!=null){
                    Emit("managerDone",new{error=token.IsCancellationRequested?"cancelled":result.error});return;
                }
                if(result.name!=release.FileName){Emit("managerDone",new{error="install"});return;}
                installingManager=true;
                Emit("managerProgress",new{installing=true});
                handedOff=await ManagerHandoff.Begin(plan,managerEnvelope);
                if(!handedOff)Emit("managerDone",new{error="install"});
            }catch{Emit("managerDone",new{error=plan==null?"location":"install"});}
            finally{
                if(!handedOff && plan!=null){
                    plan.DiscardDownloads();
                    try{File.Delete(plan.Helper);Directory.Delete(plan.Work,false);}catch(IOException){}catch(UnauthorizedAccessException){}
                }
                fetchingManager=false;installingManager=false;
                download?.Dispose();download=null;
                if(handedOff || closing){closing=true;allowQuit=true;BeginInvoke(new Action(Close));}
            }
        }
        async Task Feed(string id){
            if((testing && !live) || !Sources.Feeds.TryGetValue(id,out string source)||!feeds.Add(id))return;
            try{
                var result=await new Transfer(client).Fetch(new Uri(source),id=="oas"?12582912:1048576,null,null,null,shuttingDown.Token);
                Emit("feed",new{id,result.error,result.text,result.retryAt});
            }finally{feeds.Remove(id);}
        }
        async Task Notice(string id,string version){
            var url=Sources.Notice(version);
            if((testing && !live)||url==null||id!="grain"||!feeds.Add(id)){Emit("notice",new{id,error="invalid"});return;}
            try{
                var result=await new Transfer(client).Fetch(url,16384,null,null,null,shuttingDown.Token);
                Emit("notice",new{id,result.error,result.text,result.bytes,result.hash});
            }finally{feeds.Remove(id);}
        }
        async Task SendReport(Map msg,string id){
            if(testing || reporting || fetchingManager){Emit("report",new{id,ok=false});return;}
            reporting=true;
            bool ok=false;
            try{
                using(var form=Report.Form(msg.TryGetValue("consent",out var consent) && true.Equals(consent),
                    Value(msg,"issue"),Value(msg,"expected"),Value(msg,"repeat"),Value(msg,"system"),Value(msg,"email"))){
                    ok=await Report.Submit(client,form,shuttingDown.Token);
                }
            }finally{reporting=false;Emit("report",new{id,ok});}
        }
        void Export(string text){
            if(testing || text.Length>10000000)return;
            using(var dialog=new SaveFileDialog()){
                dialog.DefaultExt="csv";dialog.Filter="CSV (*.csv)|*.csv";dialog.FileName="tripper-inventory.csv";
                if(dialog.ShowDialog(this)==DialogResult.OK && string.Equals(Path.GetExtension(dialog.FileName),".csv",StringComparison.OrdinalIgnoreCase)){
                    File.WriteAllText(dialog.FileName,text,new UTF8Encoding(false));Emit("exported",new{});
                }
            }
        }
        async void Message(object sender,CoreWebView2WebMessageReceivedEventArgs e){
            if(closing || installingManager || e.Source!=Home || view.CoreWebView2.Source!=Home)return;
            string cmd="",id="";
            try {
                string raw=e.WebMessageAsJson;
                if(raw.Length>12000000)return;
                var msg=json.Deserialize<Map>(raw);
                if(msg==null)return;
                cmd=Value(msg,"cmd");id=Value(msg,"id");
                switch(cmd){
                    case "init":
                        if(started)return;
                        started=true;
                        ReadDownloadHistory();
                        var ready=Paths();
                        ready["os"]="win";ready["arch"]="x64";ready["system"]=Environment.OSVersion.Version.ToString();
                        ready["prefs"]=config.prefs;ready["test"]=testing;
                        ready["managerVersion"]=ManagerUpdate.CurrentVersion;
                        ready["managerBuild"]=ManagerUpdate.CurrentBuild;
                        ready["portable"]=true;
                        ready["restartCheck"]=ConfirmRestart!=null;
                        Emit("ready",ready);
                        await Scan();break;
                    case "managerReady":
                        if(started&&!confirmingRestart&&ConfirmRestart!=null){
                            confirmingRestart=true;
                            var confirm=ConfirmRestart;
                            if(!await Task.Run(confirm)){ExitCode=9;Close();return;}
                            ConfirmRestart=null;
                        }
                        break;
                    case "save":
                        string p=Value(msg,"prefs");
                        if(Encoding.UTF8.GetByteCount(p)<=524288 && p.StartsWith("{")){
                            config.prefs=p;Save();
                        }break;
                    case "scan":await Scan();break;
                    case "checkManager":await CheckManager();break;
                    case "applyManager":await ApplyManager();break;
                    case "cancelManager":if(fetchingManager)download?.Cancel();break;
                    case "report":await SendReport(msg,id);break;
                    case "feed":await Feed(id);break;
                    case "notice":await Notice(id,Value(msg,"version"));break;
                    case "download":await StartDownload(msg,id);break;
                    case "cancel":if(!fetchingManager&&!pluginBusy)download?.Cancel();break;
                    case "installPlugin":await InstallPlugin(msg,id);break;
                    case "cancelPlugin":if(pluginBusy&&!pluginApplying&&id==pluginJob)download?.Cancel();break;
                    case "showPluginBackup":
                        if(!pluginBusy&&previousBundle!=null)Reveal(previousBundle);
                        break;
                    case "reveal":
                        if(inventory.Locations.TryGetValue(id,out string file))Reveal(file);
                        else Emit("error",new{error="gone"});break;
                    case "choose":
                        int previous=config.folders.Length;
                        if(id=="scan" || id=="download")Choose(id);
                        if(previous!=config.folders.Length)await Scan();break;
                    case "removeRoot":
                        if(int.TryParse(id,out int index) && index>=0 && index<config.folders.Length){
                            config.folders=config.folders.Where((root,n)=>n!=index).ToArray();EmitPaths();await Scan();
                        }break;
                    case "defaultDownload":
                        if(download==null&&!openingDownload){config.download="";EmitPaths();}break;
                    case "openPackage":await OpenDownload(id);break;
                    case "forgetPackages":ForgetDownloads();break;
                    case "showDownload":
                        if(testing)return;
                        if(id.Length==0){Directory.CreateDirectory(NativePath.Extended(Destination));Reveal(Destination,true);}
                        else if(Sources.SafeName(id))Reveal(Path.Combine(Destination,id));
                        else Emit("error",new{error="gone"});
                        break;
                    case "export":Export(Value(msg,"text"));break;
                    case "licenses":ShowLicenses();break;
                }
            }catch(Exception failure){
                if(closing)return;
                if(cmd=="download"||cmd=="feed"||cmd=="notice")Emit(cmd,new{id,error=Transfer.Error(failure)});
                else Emit("error",new{error=cmd=="export"?"write":"folder"});
            }
        }
    }
}
