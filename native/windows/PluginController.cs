using System;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Map=System.Collections.Generic.Dictionary<string,object>;

namespace Tripper {
    internal sealed partial class Manager {
#if PLUGIN_DESKTOP_TEST
        readonly PluginInstall pluginTarget=DesktopTrialTarget();
        bool AllowPluginInstall {get{return testing&&live;}}
#else
        readonly PluginInstall pluginTarget=PluginInstall.Standard(PluginPackage.SamplerBeta);
        bool AllowPluginInstall {get{return !testing;}}
#endif
        bool pluginBusy,pluginApplying;
        string pluginJob,previousBundle;

        async Task InstallPlugin(Map msg,string id){
            var product=pluginTarget.Product;
            string stamp=Value(msg,"stamp");
            if(!AllowPluginInstall||pluginBusy||openingDownload||download!=null||scanning||installingManager||fetchingManager||reporting){
                Emit("pluginDone",new{id,error="busy"});return;
            }
            if(pluginTarget.HasOtherCopy(inventory)){
                Emit("pluginDone",new{id,error="anotherCopy"});return;
            }
            // A stale panel, manual download or arbitrary WebView payload is not an install request.
            if(id.Length<1||id.Length>24||id.Any(c=>c<'0'||c>'9')||
               Value(msg,"product")!=product.Id||Value(msg,"version")!=product.Number||
               Value(msg,"hash")!=product.Hash||stamp.Length>64){
                Emit("pluginDone",new{id,error="changed"});return;
            }
            pluginBusy=true;
            pluginJob=id;
            download=new CancellationTokenSource();
            var token=download.Token;
            string operation=Guid.NewGuid().ToString("N");
            string work=null;
            string mode="",error=null,backup=null;
            bool committed=false,ownWork=false;
            void Phase(string phase,long bytes=0){
                Emit("pluginProgress",new{id,phase,bytes});
            }
            try{
                Phase("checking");
                var before=await Task.Run(()=>pluginTarget.Preflight(stamp));
                mode=before.Kind;
                if(Value(msg,"mode")!=mode){error="changed";return;}
                if(quitDecision!=null)await quitDecision.Task;
                token.ThrowIfCancellationRequested();
                if(mode=="replace"){
                    var prompt=Tr("설치된 flipper는 버전이 같지만 공식 베타와 파일 구성이 다릅니다. 프로젝트를 저장하고 DAW를 닫아 주세요.\n\n현재 번들을 백업하고 공식 베타로 교체할까요?",
                        "The installed flipper has the same version but differs from the official beta. Save your project and close your DAW.\n\nBack up the current bundle and switch to the official beta?");
#if PLUGIN_DESKTOP_TEST
                    bool confirmed=ConfirmTrialSwitch(prompt);
#else
                    bool confirmed=MessageBox.Show(this,prompt,"flipper",MessageBoxButtons.YesNo,MessageBoxIcon.Question,
                        MessageBoxDefaultButton.Button2)==DialogResult.Yes;
#endif
                    if(!confirmed){error="cancelled";return;}
                }
                var transfer=new Transfer(client);
                var index=await transfer.Fetch(new Uri(product.Index),1048576,null,null,null,token);
                if(index.error!=null){error=index.error;return;}
                if(!product.Latest(index.text)){error="newRelease";return;}
                token.ThrowIfCancellationRequested();
                work=NativePath.Extended(Path.Combine(dataDir,"install-"+operation));
                if(Directory.Exists(work)||File.Exists(work)){error="write";return;}
                Directory.CreateDirectory(work);
                ownWork=true;
                Phase("downloading");
                bool transferring=true;
                IProgress<long> progress=new Progress<long>(n=>{
                    if(transferring&&pluginJob==id)Phase("downloading",n);
                });
                var result=await Task.Run(()=>transfer.Fetch(product.Source,product.Size,product.Hash,work,progress.Report,token));
                transferring=false;
                if(result.error!=null){error=result.error;return;}
                if(result.name!=product.FileName||result.bytes!=product.Size||result.hash!=product.Hash){error="hash";return;}
                token.ThrowIfCancellationRequested();
                Phase("verifying",result.bytes);
                var archive=await Task.Run(()=>{
                    var file=Path.Combine(work,product.FileName);
                    if(!Transfer.InternetMarked(file))throw new InvalidDataException();
                    var bytes=product.ReadDownload(file);
                    product.Unpack(bytes);
                    return bytes;
                });
                // The target might have changed or become busy during the transfer.
                bool elevation=await Task.Run(()=>pluginTarget.NeedsApproval(pluginTarget.Preflight(stamp)));
                if(quitDecision!=null)await quitDecision.Task;
                token.ThrowIfCancellationRequested();
                pluginApplying=true;
                PluginCode outcome;
                if(elevation && !PluginWorker.Administrator()){
#if PLUGIN_DESKTOP_TEST
                    throw new InvalidOperationException("The test root must be writable without UAC");
#else
                    Phase("approval");
                    var owner=Handle;
                    bool waiting=true;
                    IProgress<bool> consent=new Progress<bool>(_=>{if(waiting&&pluginJob==id&&pluginApplying)Phase("installing");});
                    outcome=await Task.Run(()=>PluginWorker.Request(product,archive,stamp,operation,()=>consent.Report(true),owner));
                    waiting=false;
#endif
                }else{
                    Phase("installing");
                    outcome=await Task.Run(()=>pluginTarget.Commit(archive,stamp,operation));
                }
                if(before.Existing&&(outcome==PluginCode.success||outcome==PluginCode.recovery))
                    previousBundle=backup=pluginTarget.Backup(operation);
                if(outcome!=PluginCode.success){error=outcome.ToString();return;}
                committed=true;
                Phase("rescanning");
                await Scan(true);
                bool verified=await Task.Run(()=>pluginTarget.Inspect().Kind=="current");
                if(!verified||!inventory.Locations.Values.Contains(pluginTarget.Target,StringComparer.OrdinalIgnoreCase))error="rescan";
            }catch(Exception e){
                error=committed?"rescan":PluginProblem.Classify(e).ToString();
            }finally{
                try{
                    if(ownWork&&PluginFiles.Exists(work,true)){
                        string file=Path.Combine(work,product.FileName);
                        if(PluginFiles.Exists(file,false))File.Delete(file);
                        Directory.Delete(work,false);
                    }
                }catch(Exception){/* Never remove unrelated files. */}
                if(!closing&&!committed&&(pending||error=="changed"||error=="restored"||error=="recovery")){
                    try{await Scan(true);}catch(Exception){/* Keep the original failure. */}
                }
                pluginBusy=false;pluginApplying=false;pluginJob=null;
                download.Dispose();download=null;
                Emit("pluginDone",new{id,error,mode,version=product.Number,backup});
                if(closing){allowQuit=true;BeginInvoke(new Action(Close));}
            }
        }
    }
}
