// A disposable GUI-subsystem executable used only inside build/updates-test.
using System;
using System.IO;
using System.Threading;
#if HANDOFF
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
#endif
[assembly:System.Reflection.AssemblyProduct("tripper plugin manager")]
[assembly:System.Reflection.AssemblyVersion("0.2.1.0")]
[assembly:System.Reflection.AssemblyFileVersion("0.2.1.23")]
class NextManager {
    [STAThread]
    static int Main(string[] args){
        var home=AppDomain.CurrentDomain.BaseDirectory;
        if(args.Length!=3 || args[0]!="--updated" || !File.Exists(Path.Combine(home,"trial-only.txt")))return 1;
#if HANDOFF
        int pid=int.Parse(args[2]);
        System.Threading.Tasks.Task.Run(()=>Tripper.ManagerHandoff.OnRestart(args[1],pid));
#endif
        File.WriteAllText(Path.Combine(home,"reopened.txt"),"OK");
        Thread.Sleep(4500);
        return 0;
    }
}
