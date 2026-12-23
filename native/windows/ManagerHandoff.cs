using System;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Tripper {
    // The helper accepts only its parent's PID. The live process supplies
    // the original path, including a user-chosen filename or " (1)" suffix.
    internal static class ManagerHandoff {
        internal static Action<string> Report=message=>{};
        internal static Action<string> Warn=message=>MessageBox.Show(message,"tripper");
        internal const string MutexName=@"Local\TripperPluginManager.02";
        static string Signal(ManagerInstall work){return @"Local\"+work.Id;}
        static string Home {get{return Path.GetDirectoryName(Application.ExecutablePath);}}
        static bool Same(string a,string b){return string.Equals(a,b,StringComparison.OrdinalIgnoreCase);}
        internal static async Task<bool> Begin(ManagerInstall plan,string envelope){
            if(!Same(plan.Original,Application.ExecutablePath))return false;
            using(var file=new FileStream(plan.Manifest,FileMode.CreateNew,FileAccess.Write,FileShare.None))
            using(var writer=new StreamWriter(file,new System.Text.UTF8Encoding(false)))writer.Write(envelope);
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
        static void Reopen(ManagerInstall plan){
            if(!Transfer.InternetMarked(plan.Original))throw new IOException("Internet marker missing");
            using(var ready=new EventWaitHandle(false,EventResetMode.ManualReset,Signal(plan)+"-ui",out bool fresh)){
                if(!fresh)throw new IOException("Unexpected restart signal");
                using(var me=Process.GetCurrentProcess())
                using(var next=Process.Start(new ProcessStartInfo(plan.Original,"--updated "+plan.Id+" "+me.Id){
                    WorkingDirectory=plan.Home,UseShellExecute=true})){
                    if(next==null)throw new IOException("Windows did not open the new manager");
                    // A process can stay alive with a failed or empty WebView.
                    // Keep the backup until the first actual UI render succeeds.
                    for(int i=0;i<600;i++){
                        if(ready.WaitOne(100)&&!next.HasExited)return;
                        if(next.HasExited)throw new IOException("The new app closed before it was ready");
                    }
                    if(!next.HasExited){next.CloseMainWindow();next.WaitForExit(10000);}
                    throw new IOException("The new manager never confirmed its first render");
                }
            }
        }
        internal static int Finish(int parent){
            ManagerInstall plan=null;
            bool stopped=false;
            try{
                using(var old=Process.GetProcessById(parent)){
                    plan=new ManagerInstall(old.MainModule.FileName,Home);
                    if(!Same(plan.Helper,Application.ExecutablePath)||new FileInfo(plan.Manifest).Length>2048)return 10;
                    using(var ready=EventWaitHandle.OpenExisting(Signal(plan))){
                        if(ManagerInstall.Digest(plan.Original)!=ManagerInstall.Digest(plan.Helper))return 11;
                        var release=ManagerUpdate.Verified(File.ReadAllText(plan.Manifest));
                        if(release==null || !release.Available)return 12;
                        plan.Prepare(release,Transfer.MarkInternet);
                        Report("Verified signed portable EXE");
                        ready.Set();
                        if(!old.WaitForExit(60000))return 13;
                        stopped=true;
                        Report("Old manager exited");
                    }
                }
                using(var mutex=new Mutex(true,MutexName,out bool alone)){
                    if(!alone)throw new IOException();
                    if(ManagerInstall.Digest(plan.Original)!=ManagerInstall.Digest(plan.Helper))throw new IOException();
                    plan.Apply(()=>{
                        mutex.ReleaseMutex();
                        mutex.Dispose();
                        Report("EXE exchanged, opening in Windows");
                        Reopen(plan);
                        Report("Reopened manager and received UI confirmation");
                    });
                }
                plan.DiscardDownloads();
                return 0;
            }catch(System.ComponentModel.Win32Exception error) when(stopped && error.NativeErrorCode==1223){
                plan.Restored();
                Warn("업데이트를 취소해 기존 매니저를 복원했습니다. 이전 EXE를 다시 열어 주세요.\n"+
                     "Update cancelled. Reopen the previous EXE in its original location.");
                return 15;
            }catch(Exception error){
                Report(error.ToString());
                if(stopped){
                    if(File.Exists(plan.Previous)||!File.Exists(plan.Original)){
                        Warn("업데이트를 완료하지 못했습니다. 아래 복구 파일을 보존해 주세요.\n"+
                            "Update failed. Keep the recovery file at\n"+NativePath.Display(plan.Previous));
                    }else{
                        plan.Restored();
                        Warn("업데이트하지 못했습니다. 원래 위치의 EXE를 다시 열어 주세요.\n"+
                            "The update failed. Reopen the previous manager in its original location.");
                    }
                }
                return 14;
            }
        }
        internal static bool OnRestart(string id,int pid){
            try{
                var plan=new ManagerInstall(Application.ExecutablePath,Path.Combine(Home,id));
                if(id!=plan.Id || (File.GetAttributes(plan.Work)&FileAttributes.ReparsePoint)!=0)return false;
                using(var previous=Process.GetProcessById(pid)){
                    if(!Same(previous.MainModule.FileName,plan.Helper) ||
                       ManagerInstall.Digest(plan.Helper)!=ManagerInstall.Digest(plan.Previous))return false;
                    // Keep a process handle across the event so rapid helper exit
                    // cannot race the cleanup or allow PID reuse.
                    var handle=previous.Handle;
                    using(var ready=EventWaitHandle.OpenExisting(Signal(plan)+"-ui"))ready.Set();
                    if(previous.WaitForExit(10000)&&previous.ExitCode==0){
                        try{
                            if((File.GetAttributes(plan.Work)&FileAttributes.ReparsePoint)==0){
                                File.Delete(plan.Helper);
                                Directory.Delete(plan.Work,false);
                            }
                        }catch(IOException){}catch(UnauthorizedAccessException){}
                    }
                    return true;
                }
            }catch{return false;}
        }
    }
}
