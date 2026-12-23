// Temporary build used by the native handoff test. It runs a real WebView2
// with a disposable profile. It cannot open the user's settings or send reports.
using System;
using System.IO;
#if HANDOFF
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Tripper;
#else
[assembly:System.Reflection.AssemblyProduct("tripper plugin manager")]
[assembly:System.Reflection.AssemblyVersion("0.2.1.0")]
[assembly:System.Reflection.AssemblyFileVersion("0.2.1.28")]
#endif
class NextManager {
    [STAThread]
    static int Main(string[] args){
#if HANDOFF
        var home=AppDomain.CurrentDomain.BaseDirectory;
        if(args.Length!=3||args[0]!="--updated"||!File.Exists(Path.Combine(home,"trial-only.txt")))return 1;
        using(var runtime=Portable.Open())return Run(runtime.DirectoryName,args,home);
#else
        return 1; // Cross-platform metadata fixture, never executed.
#endif
    }
#if HANDOFF
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static int Run(string loader,string[] args,string home){
        CoreWebView2Environment.SetLoaderDllFolderPath(loader);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using(var window=new Manager(true,false)){
            bool confirmed=false;
            window.ConfirmRestart=()=>{
                confirmed=ManagerHandoff.OnRestart(args[1],int.Parse(args[2]));
                return confirmed;
            };
            Application.Run(window);
            if(window.ExitCode!=0||!confirmed)return 2;
            File.WriteAllText(Path.Combine(home,"reopened.txt"),ManagerUpdate.CurrentVersion+"."+ManagerUpdate.CurrentBuild);
            return 0;
        }
    }
#endif
}
