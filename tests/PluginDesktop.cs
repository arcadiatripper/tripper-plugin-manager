#if PLUGIN_DESKTOP_TEST
using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

namespace Tripper {
    // Compiled only into build/plugin-tests/live-*/tripper plugin manager.exe.
    // The test cases never scan production roots or write to Program Files.
    internal sealed partial class Manager {
        static readonly string TrialHome=AppDomain.CurrentDomain.BaseDirectory;
        static readonly bool SwitchTrial=File.Exists(Path.Combine(TrialHome,"different.txt"));
        static readonly bool UpgradeTrial=!SwitchTrial&&File.Exists(Path.Combine(TrialHome,"earlier.txt"));
        static string TrialName {get{return SwitchTrial?"replace":UpgradeTrial?"update":"install";}}
        static string TrialOutput(string name){return Path.Combine(TrialHome,TrialName+"-"+name);}
        int switchQuestions;
        bool ConfirmTrialSwitch(string prompt){
            if(!SwitchTrial||!prompt.Contains("백업"))throw new Exception("unexpected switch prompt");
            // Simulate only the manager's same-version confirmation. No Windows prompt here.
            return ++switchQuestions==2;
        }
        static string FreshPart(PluginPackage.Part part){
            return Path.Combine(TrialHome,"install","Common Files","VST3","flipper.vst3",part.Path.Replace('/','\\'));
        }
        static PluginInstall DesktopTrialTarget(){
            if(PluginWorker.Administrator())throw new InvalidOperationException("Run this exercise without elevation");
            string root=Path.Combine(TrialHome,TrialName,"Common Files");
            if(Directory.Exists(root))throw new IOException("Use a fresh test root");
            Directory.CreateDirectory(root);
            var plan=new PluginInstall(PluginPackage.SamplerBeta,root);
            for(int n=0;n<Inventory.Standard.Length;n++)
                Inventory.Standard[n]=n==0?plan.Library:Path.Combine(root,"unused-"+n);
            if(UpgradeTrial){
                var module=Path.Combine(plan.Target,"Contents","x86_64-win",plan.Product.Bundle);
                Directory.CreateDirectory(Path.GetDirectoryName(module));
                File.Copy(Path.Combine(TrialHome,"OLD.dll"),module);
            }
            if(SwitchTrial){
                foreach(var part in plan.Product.Parts.Take(2)){
                    string path=Path.Combine(plan.Target,part.Path.Replace('/','\\'));
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    File.Copy(FreshPart(part),path);
                }
            }
            if(plan.NeedsApproval(plan.Inspect()))throw new IOException("Test root must be writable");
            return plan;
        }
        async Task<string> EvaluateUI(string expression){return await view.CoreWebView2.ExecuteScriptAsync(expression);}
        async Task AssertUI(string expression,string label,int attempts=1){
            for(int i=0;i<attempts;i++){
                if(i>0)await Task.Delay(120);
                if(await EvaluateUI("!!("+expression+")")=="true"){
                    File.AppendAllText(TrialOutput("steps.log"),"PASS "+label+Environment.NewLine);return;
                }
            }
            throw new Exception(label+" / "+await EvaluateUI("({status:env.installer?.status, job:pluginJob?.phase, error:pluginJob?.error, title:$('pluginStatus')?.textContent, installs:installed?.length})"));
        }
        async Task CaptureInstall(string name){
            await Task.Delay(180);
            using(var output=File.Open(TrialOutput(name+".png"),FileMode.CreateNew))
                await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
        }
        async Task ExercisePluginInstall(){
            ExitCode=85;
            try{
                await AssertUI("installed!==null&&!scanning&&env.os==='win'&&env.installer?.status==='"+TrialName+"'","isolated "+TrialName+" snapshot",180);
                await EvaluateUI(@"go('tripper');detail(TPM.ids.grain);
                    window.steps=[];
                    const updatePhase=onPluginProgress;
                    onPluginProgress=data=>{if(steps.at(-1)!==data.phase)steps.push(data.phase);updatePhase(data)};");
                string action=SwitchTrial?"공식 베타로 교체":UpgradeTrial?"업데이트":"설치";
                await AssertUI("$('pluginManual')&&!$('pluginInstall').disabled&&$('pluginInstall').textContent==='"+action+"'","primary and manual actions");
                await CaptureInstall("before");
                if(SwitchTrial){
                    await AssertUI("$('content').textContent.includes('다른 빌드')&&!$('content').textContent.includes('버전 일치')&&!$('content').textContent.includes('배포본 일치')","different bundle distinguished from a full match");
                    string before=pluginTarget.Inspect().Stamp;
                    await EvaluateUI("$('pluginInstall').click()");
                    await AssertUI("pluginJob&&!pluginJob.busy&&pluginJob.error==='cancelled'&&steps.join(',')==='checking'","cancel switch before downloading",40);
                    if(switchQuestions!=1||pluginTarget.Inspect().Stamp!=before||Directory.Exists(pluginTarget.Backups))throw new Exception("cancelled switch changed the original");
                }else if(UpgradeTrial){
                    string module=Path.Combine(pluginTarget.Target,"Contents","x86_64-win",pluginTarget.Product.Bundle);
                    using(File.Open(module,FileMode.Open,FileAccess.Read,FileShare.None)){
                        await EvaluateUI("$('pluginInstall').click()");
                        await AssertUI("pluginJob&&!pluginJob.busy&&pluginJob.error==='inUse'","locked module rejected before download",40);
                        await AssertUI("$('pluginStatus').textContent.includes('DAW')&&$('pluginInstall').textContent==='다시 시도'&&steps.join(',')==='checking'","save and close DAW guidance, retry available");
                        await CaptureInstall("locked");
                    }
                    if(PluginPackage.FileDigest(module)!=PluginPackage.FileDigest(Path.Combine(TrialHome,"OLD.dll")))throw new Exception("lock changed file");
                }else{
                    await EvaluateUI("$('pluginInstall').click();$('pluginCancel').click()");
                    await AssertUI("pluginJob&&!pluginJob.busy&&pluginJob.error==='cancelled'","cancel from installation panel",60);
                    await AssertUI("$('pluginInstall').textContent==='다시 시도'&&!!$('pluginManual')","cancel keeps manual download and retry");
                    if(Directory.Exists(pluginTarget.Target))throw new Exception("cancel created a target");
                    await CaptureInstall("cancelled");
                }
                await EvaluateUI("steps.length=0");
                await EvaluateUI("$('pluginInstall').click()");
                await AssertUI("pluginJob&&!pluginJob.busy","desktop result",1350);
                await AssertUI("!pluginJob.error&&pluginJob.mode==='"+TrialName+"'&&env.installer.status==='current'","official package verified and committed");
                await AssertUI("steps.join(',')==='checking,downloading,verifying,installing,rescanning'","check, download, verify, install, rescan");
                await AssertUI("groups.mine.length===1&&groups.updates.length===0&&groups.tripper[0].installs[0]?.matchedPackage&&groups.tripper[0].installs[0].version==='0.9.0'","recognized module and version");
                await AssertUI("$('pluginStatus').textContent.includes('"+(UpgradeTrial?"업데이트 완료":"설치 완료")+"')&&$('pluginStatus').textContent.includes('v0.9.0')","completion message");
                if(UpgradeTrial||SwitchTrial){
                    var backups=Directory.GetDirectories(pluginTarget.Backups);
                    if(backups.Length!=1)throw new Exception("backup count");
                    var old=Path.Combine(NativePath.Extended(backups.Single()),"flipper.vst3","Contents","x86_64-win","flipper.vst3");
                    string previous=SwitchTrial?FreshPart(pluginTarget.Product.Parts[0]):Path.Combine(TrialHome,"OLD.dll");
                    if(PluginPackage.FileDigest(old)!=PluginPackage.FileDigest(previous))throw new Exception("previous module");
                    if(SwitchTrial&&(switchQuestions!=2||Directory.GetFiles(NativePath.Extended(backups.Single()),"*",SearchOption.AllDirectories).Length!=2))throw new Exception("different build backup");
                    await AssertUI("!!pluginJob.backup","retained original file and reported backup");
                }
                if(Directory.GetDirectories(dataDir,"install-*").Length!=0)throw new Exception("temporary downloads remained");
                await CaptureInstall("after");
                await EvaluateUI("closePanel();go('mine')");
                await CaptureInstall("inventory");
                ExitCode=0;
            }catch(Exception e){File.AppendAllText(TrialOutput("steps.log"),e.ToString());}
            finally{allowQuit=true;Close();}
        }
    }
}
#endif
