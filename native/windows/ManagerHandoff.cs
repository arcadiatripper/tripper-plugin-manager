using System;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Tripper {
    // A temporary copy of this app waits for the original process to release WebView2 and its DLLs.
    // Paths come from the running binary, never a command-line destination or a web message.
    internal static class ManagerHandoff {
        internal static Action<string> Report=message=>{};
        internal static Action<string> Warn=message=>MessageBox.Show(message,"tripper");
        internal const string MutexName=@"Local\TripperPluginManager.02";
        static string Signal(ManagerInstall work){return @"Local\"+work.Id;}
        static string Home {get{return Path.GetDirectoryName(Application.ExecutablePath);}}
        internal static async Task<bool> Begin(ManagerInstall plan,string envelope){
            File.WriteAllText(plan.Manifest,envelope,new System.Text.UTF8Encoding(false));
            File.Copy(plan.Original,plan.Helper,false);
            using(var ready=new EventWaitHandle(false,EventResetMode.ManualReset,Signal(plan),out bool fresh)){
                if(!fresh)return false;
                using(var me=Process.GetCurrentProcess())
                using(var helper=Process.Start(new ProcessStartInfo(plan.Helper,"--finish-update "+me.Id){
                    WorkingDirectory=plan.Work,UseShellExecute=true})){
                    if(helper==null)return false;
                    return await Task.Run(()=>{
                        for(int n=0;n<600;++n){
                            if(ready.WaitOne(100))return true;
                            if(helper.HasExited)return false;
                        }
                        return false;
                    });
                }
            }
        }
        internal static int Finish(int parent){
            ManagerInstall plan=null;
            bool stopped=false;
            try{
                plan=new ManagerInstall(Path.GetDirectoryName(Home),Home);
                if(plan.Helper!=Application.ExecutablePath || new FileInfo(plan.Manifest).Length>2048)return 10;
                using(var ready=EventWaitHandle.OpenExisting(Signal(plan)))
                using(var old=Process.GetProcessById(parent)){
                    if(!string.Equals(old.MainModule.FileName,plan.Original,StringComparison.OrdinalIgnoreCase) ||
                       ManagerInstall.Digest(plan.Original)!=ManagerInstall.Digest(plan.Helper))return 11;
                    var release=ManagerUpdate.Verified(File.ReadAllText(plan.Manifest));
                    if(release==null || !release.Available)return 12;
                    plan.Prepare(release,Transfer.MarkInternet);
                    Report("Verified staged files");
                    ready.Set();
                    if(!old.WaitForExit(60000))return 13;
                    stopped=true;
                    Report("Old manager exited");
                }
                using(var mutex=new Mutex(true,MutexName,out bool alone)){
                    if(!alone)throw new IOException();
                    if(ManagerInstall.Digest(plan.Original)!=ManagerInstall.Digest(plan.Helper))throw new IOException();
                    plan.Apply(()=>{
                        // The single-instance name must only become free once every file is in place.
                        mutex.Dispose();
                        Report("Files exchanged, opening in Windows");
                        using(var me=Process.GetCurrentProcess())
                        using(var next=Process.Start(new ProcessStartInfo(plan.Original,"--updated "+plan.Id+" "+me.Id){
                            WorkingDirectory=plan.Home,UseShellExecute=true})){
                            if(next==null || next.WaitForExit(1500))throw new IOException("New manager did not stay open");
                            Report("Reopened manager");
                        }
                    });
                }
                plan.DiscardDownloads();
                return 0;
            }catch(System.ComponentModel.Win32Exception error) when(stopped && error.NativeErrorCode==1223){
                // Apply rethrows the original cancellation only when rollback succeeded.
                plan.DiscardDownloads();
                Warn("업데이트를 취소해 기존 매니저를 복원했습니다. 매니저를 다시 열어 주세요.\n"+
                     "Update cancelled. Reopen the previous manager in its original folder.");
                return 15;
            }catch(Exception error){
                Report(error.ToString());
                if(stopped)Warn("업데이트를 마치지 못했습니다. 매니저 폴더와 다음 위치의 복구 파일을 확인해 주세요.\n"+
                    "Update failed. Check the manager folder and recovery files in\n"+plan.Work);
                return 14;
            }
        }
        internal static void OnRestart(string id,int pid){
            try{
                var plan=new ManagerInstall(Home,Path.Combine(Home,id));
                if(id!=plan.Id || (File.GetAttributes(plan.Work)&FileAttributes.ReparsePoint)!=0)return;
                using(var previous=Process.GetProcessById(pid)){
                    if(!string.Equals(previous.MainModule.FileName,plan.Helper,StringComparison.OrdinalIgnoreCase))return;
                    if(!previous.WaitForExit(10000) || previous.ExitCode!=0)return;
                }
                File.Delete(plan.Helper);
                Directory.Delete(plan.Work,false);
            }catch{ /* A locked recovery directory can be left for the user. */ }
        }
    }
}
