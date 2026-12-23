// Compiled only in a disposable Windows test folder with an ephemeral public key.
using System;
using System.IO;
using System.Windows.Forms;
using Tripper;
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

class ManagerTrial {
    [STAThread]
    static int Main(string[] args){
        if(args.Length==2 && args[0]=="--finish-update"){
            var log=Path.Combine(Directory.GetParent(Path.GetDirectoryName(Application.ExecutablePath)).FullName,"handoff.log");
            ManagerHandoff.Report=message=>File.AppendAllText(log,message+Environment.NewLine);
            ManagerHandoff.Warn=ManagerHandoff.Report;
            return ManagerHandoff.Finish(int.Parse(args[1]));
        }
        string home=Path.GetDirectoryName(Application.ExecutablePath);
        if(!File.Exists(Path.Combine(home,"trial-only.txt")))return 1;
        if(args.Length==1&&args[0]=="--test-recovery"){
            ManagerInstall.CollectRestored(Application.ExecutablePath);
            return 0;
        }
        var release=File.ReadAllText(Path.Combine(home,"trial.json"));
        var next=ManagerUpdate.Verified(release);
        if(next==null || !next.Available || ManagerUpdate.Verified(release.Replace("|28|","|29|"))!=null)return 2;
        var plan=ManagerInstall.Create(Application.ExecutablePath);
        File.Copy(Path.Combine(home,next.FileName),Path.Combine(plan.Work,next.FileName));
        return ManagerHandoff.Begin(plan,release).GetAwaiter().GetResult()?0:3;
    }
}
