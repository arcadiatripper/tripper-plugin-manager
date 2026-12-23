#if PORTABLE_DESKTOP_TEST
using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Tripper {
    // Separate entry point, compiled only under build/portable-tests.
    // All settings, standard scan roots and runtime files live in this trial.
    internal static class PortableChecks {
        internal static bool Missing,Reload;
        internal static string Log {get{return Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"profile.log");}}
        internal static void Pass(string message){File.AppendAllText(Log,"PASS "+message+Environment.NewLine);}
        [STAThread]
        static int Main(string[] args){
            try{
                if(args.Length!=1||!File.Exists(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"trial-only.txt"))||
                   PluginWorker.Administrator())return 1;
                Missing=args[0]=="missing";
                Reload=args[0]=="reload";
                var profile=Portable.ProfileRoot;
                var root=Path.Combine(profile,"Runtime");
                var prefs=Path.Combine(profile,"settings.json");
                if(args[0]=="first"){
                    if(Directory.Exists(profile))return 2;
                    Directory.CreateDirectory(profile);
                    var prior=new Settings{prefs="{\"language\":\"ko\",\"frequency\":\"manual\",\"theme\":\"light\",\"style\":\"F\"}",width=800,height=560};
                    File.WriteAllText(prefs,new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(prior));
                }else if(!File.Exists(prefs)||(!Missing&&!Reload))return 2;
                for(int n=0;n<Inventory.Standard.Length;n++)Inventory.Standard[n]=Path.Combine(profile,"scan-"+n);
                string stale=Path.Combine(root,"v1-"+new string('a',64));
                if(Reload){
                    string cached=Directory.GetDirectories(root).Single();
                    File.WriteAllText(Path.Combine(cached,"WebView2Loader.dll"),"incomplete");
                    File.WriteAllText(Path.Combine(cached,"app.config"),"incomplete");
                    Directory.CreateDirectory(stale);
                    File.WriteAllText(Path.Combine(stale,"WebView2Loader.dll"),"old");
                    File.WriteAllText(Path.Combine(stale,"keep.txt"),"mine");
                    Directory.SetLastWriteTimeUtc(stale,DateTime.UtcNow.AddDays(-21));
                }
                if(Missing)Directory.CreateDirectory(Path.Combine(profile,"empty-runtime"));
                using(var runtime=Portable.Open()){
                    if(Reload){
                        if(File.Exists(Path.Combine(stale,"WebView2Loader.dll"))||
                           File.ReadAllText(Path.Combine(stale,"keep.txt"))!="mine")return 4;
                        Pass("old cache retired without removing unknown files");
                    }
                    foreach(string name in new[]{"WebView2Loader.dll","app.config"}){
                        string file=Path.Combine(runtime.DirectoryName,name);
                        if(!File.ReadAllBytes(file).SequenceEqual(Portable.Read(name)))return 5;
                        try{using(File.OpenWrite(file))return 6;}catch(IOException){}
                    }
                    Pass((Reload?"repaired":"verified")+" and pinned loader and configuration");
                    return Open(runtime.DirectoryName);
                }
            }catch(Exception ex){File.AppendAllText(Log,ex.ToString()+Environment.NewLine);return 7;}
        }
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        static int Open(string directory){
            CoreWebView2Environment.SetLoaderDllFolderPath(directory);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using(var form=new Manager(Missing,false)){
                Application.Run(form);
                if(Missing && form.ExitCode==3){Pass("empty WebView2 runtime selects missing-runtime handler");return 0;}
                if(Missing)return 30+form.ExitCode;
                return form.ExitCode;
            }
        }
    }
    internal sealed partial class Manager {
        async Task ExerciseProfile(){
            ExitCode=8;
            try{
                for(int i=0;i<180;i++){
                    await Task.Delay(100);
                    if(!started||scanning)continue;
                    var core=view.CoreWebView2;
                    if(await core.ExecuteScriptAsync("!!(installed&&groups.all.length&&document.fonts.status==='loaded'&&document.querySelector('.product-logo')?.complete)")!="true")continue;
                    if(await core.ExecuteScriptAsync(@"(() => {
                        const mark=document.querySelector('.grain-mark'),logo=mark.querySelector('.product-logo')
                        if(logo.naturalWidth!==322||logo.naturalHeight!==112||logo.alt!=='flipper'||logo.clientWidth<1)return false
                        if(mark.scrollWidth>mark.clientWidth+1||'style' in prefs)return false
                        settings('general')
                        const ok=!!$('setting-language')&&!$('setting-style')
                        closePanel()
                        return ok
                    })()")!="true")throw new InvalidDataException("wordmarks and appearance settings");
                    PortableChecks.Pass("embedded 4x flipper logo and fixed header with legacy preferences");
                    string script=PortableChecks.Reload ?
                        @"prefs.language==='en'&&prefs.frequency==='manual'&&document.documentElement.dataset.theme==='dark'&&
                            groups.stars.length===1&&groups.stars[0].id===TPM.ids.grain&&localStorage.getItem('probe')==='kept'":
                        @"(() => {
                           if(prefs.language!=='ko'||prefs.frequency!=='manual'||prefs.stars.length)return false
                           localStorage.setItem('probe','kept')
                           starButton(groupsByID.get(TPM.ids.grain)).click()
                           $('lang').click()
                           prefs.theme='dark'; save(); render()
                           return groups.stars.length===1
                         })()";
                    if(await core.ExecuteScriptAsync(script)!="true")throw new InvalidDataException("preferences");
                    for(int j=0;j<50;j++){
                        await Task.Delay(50);
                        if(config.prefs.Contains("\"theme\":\"dark\"")&&config.prefs.Contains("\"language\":\"en\"")&&File.Exists(SettingsFile)){
                            PortableChecks.Pass(PortableChecks.Reload?"restored language, dark mode, flipper favorite, check frequency and WebView storage":
                                "loaded old settings, saved favorite, language and theme");
                            ExitCode=0;return;
                        }
                    }
                    throw new InvalidDataException("save");
                }
            }catch(Exception ex){File.AppendAllText(PortableChecks.Log,ex.ToString()+Environment.NewLine);}
            finally{allowQuit=true;Close();}
        }
    }
}
#endif
