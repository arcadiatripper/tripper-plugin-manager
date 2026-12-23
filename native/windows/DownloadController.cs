using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Tripper {
    internal sealed partial class Manager {
        // Keep files from large batches accessible without saving a longer history.
        readonly Dictionary<string,DownloadedFile> sessionFiles=new Dictionary<string,DownloadedFile>(StringComparer.OrdinalIgnoreCase);
        List<DownloadedFile> downloadFiles=new List<DownloadedFile>();
        bool openingDownload;
        object RememberDownload(string destination,Uri url,TransferResult result){
            if(result.error!=null)return null;
            string saved=Path.Combine(destination,result.name);
            sessionFiles.Remove(saved);
            downloadFiles.RemoveAll(f=>String.Equals(f.Name,result.name,StringComparison.OrdinalIgnoreCase));
            var item=DownloadedFile.Match(destination,result.name,result.bytes,result.hash,url);
            if(item==null)return null;
            sessionFiles[saved]=item;
            downloadFiles.Insert(0,item);
            return item.Ticket;
        }
        void ReadDownloadHistory(){
            var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            downloadFiles=sessionFiles.Values.Select(f=>f.ForFolder(Destination)).Where(f=>f!=null)
                .Concat(DownloadedFile.Restore(Destination,config.prefs)).Where(f=>seen.Add(f.Name)).ToList();
        }
        void ForgetDownloads(){
            sessionFiles.Clear();downloadFiles.Clear();
        }
        async Task OpenDownload(string id){
            // The UI supplies only a per-session token. No command, arguments,
            // path, publisher or checksum is accepted from the open request.
            var item=downloadFiles.FirstOrDefault(f=>f.Token==id);
            if(item==null){Emit("packageOpened",new{id,error="openManually"});return;}
            if(openingDownload||installingManager||fetchingManager||pluginBusy){
                Emit("packageOpened",new{id,error="busy"});return;
            }
            string error=null,current=Destination;
            object guide=null;
            openingDownload=true;
            try{
                using(var file=await Task.Run(()=>new DownloadedFile.Checked(item,current))){
                    if(closing||IsDisposed)return;
                    if(file.Error!=null){error=file.Error;return;}
                    if(current!=Destination||!downloadFiles.Contains(item)){error="folderChanged";return;}
                    if(PluginWorker.Administrator()){error="openManually";return;}
                    if(!item.Archive){
                        string origin=item.Source.AbsolutePath.Split(new[]{"/releases/"},StringSplitOptions.None)[0].TrimStart('/');
                        string prompt=Tr("제작사 파일을 실행할까요?","Open this publisher’s file?")+"\n\n"+
                            item.Name+"\nGitHub · "+origin+"\n\n"+
                            Tr("프로젝트를 저장하고 DAW를 종료해 주세요. 출처를 신뢰하는 경우에만 실행하세요. 설치와 권한 확인은 다음 창에서 진행합니다.",
                               "Save your project and close your DAW. Continue only if you trust this source. Follow the installer and any Windows prompts.");
                        if(!ConfirmDownload(prompt)){error="cancelled";return;}
                    }
                    if(closing||current!=Destination||!downloadFiles.Contains(item)){error="cancelled";return;}
                    LaunchDownload(file.Request);
                    guide=file.Guide;
                }
            }catch(Win32Exception ex){error=ex.NativeErrorCode==1223?"cancelled":"openManually";}
            catch(Exception){error="openManually";}
            finally{
                openingDownload=false;
                if(!closing&&!IsDisposed)Emit("packageOpened",new{id,error,guide});
            }
        }
#if !DOWNLOAD_DESKTOP_TEST
        bool ConfirmDownload(string text){
            return !testing&&MessageBox.Show(this,text,Tr("파일 실행 확인","Confirm launch"),
                MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes;
        }
        void LaunchDownload(ProcessStartInfo request){
            if(testing)throw new InvalidOperationException();
            using(var process=Process.Start(request)){}
        }
#endif
    }
}
