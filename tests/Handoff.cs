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
        var release=File.ReadAllText(Path.Combine(home,"trial.json"));
        var next=ManagerUpdate.Verified(release);
        if(next==null || !next.Available || ManagerUpdate.Verified(release.Replace("|23|","|24|"))!=null)return 2;
        var plan=ManagerInstall.Create(home);
        File.Copy(Path.Combine(home,next.Folder+".zip"),Path.Combine(plan.Work,next.Folder+".zip"));
        return ManagerHandoff.Begin(plan,release).GetAwaiter().GetResult()?0:3;
    }
}
