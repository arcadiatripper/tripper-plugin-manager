#if PLUGIN_INSTALL_TEST
using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
using System.ComponentModel;
using System.Web.Script.Serialization;
using Tripper;

// Desktop CLR tests. Nothing in this file is included in the shipped application.
internal static class PluginChecks {
    static readonly PluginPackage p=PluginPackage.SamplerBeta;
    static readonly string home=AppDomain.CurrentDomain.BaseDirectory;
    static byte[] archive;
    static int checks;
    static void Expect(bool ok,string label){
        if(!ok)throw new Exception(label);
        checks++;
    }
    static string Id(){return Guid.NewGuid().ToString("N");}
    static string Root(string id){return Path.Combine(home,"sessions",id,"Common Files");}
    static PluginInstall Empty(string id=null){
        string root=Root(id??Id());
        Directory.CreateDirectory(root);
        return new PluginInstall(p,root);
    }
    static string Module(PluginInstall plan){return Path.Combine(plan.Target,"Contents","x86_64-win",p.Bundle);}
    static string Old(PluginInstall plan,string variant="OLD"){
        string binary=Module(plan);
        Directory.CreateDirectory(Path.GetDirectoryName(binary));
        File.Copy(Path.Combine(home,variant+".dll"),binary);
        return ManagerInstall.Digest(binary);
    }
    static void CheckInventory(PluginInstall plan){
        var reader=new Inventory();
        reader.Scan(new[]{plan.Library},new string[0]);
        var text=new JavaScriptSerializer().Serialize(reader.Items);
        Expect(reader.Items.Count==1 && reader.Locations.Values.Single()==plan.Target,"one bundle");
        Expect(text.Contains("\"version\":\"0.9.0\"") && text.Contains("\"packageVersion\":\"0.9.0\"") &&
            text.Contains("\"packageId\":\""+p.Id+"\""),"official installation scan: "+text);
        Expect(plan.Inspect().Kind=="current","official version");
        Expect(Directory.GetFiles(plan.Target,"*",SearchOption.AllDirectories).Length==5,"complete bundle");
        foreach(var part in p.Parts){
            var file=Path.Combine(plan.Target,part.Path);
            Expect(ManagerInstall.Digest(file)==part.Hash && Transfer.InternetMarked(file),part.Path);
        }
    }
    static void Package(){
        var files=p.Unpack(archive);
        Expect(files.Length==5&&files[0].Length==19544064,"all five verified files");
        var asset=new{name=p.FileName,size=p.Size,digest="sha256:"+p.Hash,state="uploaded",browser_download_url=p.Source.AbsoluteUri};
        var release=new{tag_name=p.Tag,html_url=p.ReleaseUrl,draft=false,prerelease=true,assets=new[]{asset}};
        var json=new JavaScriptSerializer();
        string index=json.Serialize(new[]{release});
        Expect(p.Latest(index),"listed release");
        Expect(!p.Latest(index.Replace(p.Hash,new string('0',64))),"changed digest");
        Expect(!p.Latest(index.Replace("8206853","8206852")),"changed asset length");
        Expect(!p.Latest(index.Replace("github.com","example.org")),"changed origin");
        Expect(!p.Latest(index.Replace("uploaded","other")),"withdrawn release");
        Expect(!p.Latest(json.Serialize(new[]{release,release})),"duplicate release");
        Expect(!p.Latest(json.Serialize(new object[]{release,new{tag_name="v0.9.0",draft=false}})),"stable release supersedes beta");
        Expect(!p.Latest(json.Serialize(new object[]{release,new{tag_name="v0.9.1",draft=false}})),"newer version");
        Expect(!p.Latest("[]")&&!p.Latest("{}")&&!p.Latest("invalid"),"missing listing");
        var damaged=(byte[])archive.Clone();
        damaged[damaged.Length/2]^=1;
        var plan=Empty();
        Expect(plan.Commit(damaged,"empty",Id())==PluginCode.invalidPackage,"altered package rejected");
        Expect(plan.Commit(new byte[0],"empty",Id())==PluginCode.invalidPackage,"empty package");
        Expect(plan.Commit(archive,"empty","..")==PluginCode.conflict&&!Directory.Exists(plan.Library),"operation name");
        Expect(!PluginWorker.Valid(new[]{PluginWorker.Switch,p.Name,Id(),"empty","C:\\other"}),"no target arguments");
        Expect(!PluginWorker.Valid(new[]{PluginWorker.Switch,"other",Id(),"empty"}),"unsupported product");
        Console.WriteLine("PASS pinned release, ZIP and bundle, stale catalog and invalid inputs");
    }
    static void Fresh(){
        var plan=Empty();
        var before=plan.Preflight("empty");
        Expect(before.Kind=="install"&&!plan.NeedsApproval(before),"fresh writable folder");
        var result=plan.Commit(archive,before.Stamp,Id());
        Expect(result==PluginCode.success,"fresh install: "+result);
        CheckInventory(plan);
        Expect(plan.Commit(archive,before.Stamp,Id())==PluginCode.changed,"do not replace an intervening copy");
        Expect(plan.Commit(archive,plan.Inspect().Stamp,Id())==PluginCode.changed,"idempotent current");
        var missing=Path.Combine(plan.Target,"Contents/Resources/LICENSE-AGPL.txt");
        File.Delete(missing);
        before=plan.Inspect();
        Expect(before.Kind=="replace","same version, different files");
        result=plan.Commit(archive,before.Stamp,Id());
        Expect(result==PluginCode.success,"same-version repair: "+result);
        CheckInventory(plan);
        Console.WriteLine("PASS fresh install, 5 marked files, version detection, same-version switch");
    }
    static void Upgrade(){
        var plan=Empty();
        string old=Old(plan),op=Id();
        var unrelated=Path.Combine(plan.Library,"flipper drum test.vst3");
        Directory.CreateDirectory(unrelated);
        var preset=Path.Combine(plan.Common,"My preset.vstpreset");
        File.WriteAllText(preset,"user data");
        var before=plan.Inspect();
        Expect(before.Kind=="update"&&before.Version=="0.8.1","earlier version fixture");
        var code=plan.Commit(archive,before.Stamp,op);
        Expect(code==PluginCode.success,"upgrade: "+code);
        CheckInventory(plan);
        string prior=Path.Combine(NativePath.Extended(plan.Backup(op)),p.Parts[0].Path.Replace('/','\\'));
        Expect(ManagerInstall.Digest(prior)==old&&!NativePath.Display(prior).StartsWith(plan.Library+"\\",StringComparison.OrdinalIgnoreCase),"retained outside scan");
        var temporary=Path.Combine(plan.Library,".tripper-"+Id(),"Contents","x86_64-win");
        Directory.CreateDirectory(temporary);
        File.Copy(Module(plan),Path.Combine(temporary,p.Bundle));
        var broad=new Inventory();
        broad.Scan(new[]{plan.Common},new[]{plan.Common},plan.Backups);
        Expect(broad.Locations.Count==1&&broad.Locations.Values.Single()==plan.Target,"broad scan ignores backups and staging");
        Expect(!plan.HasOtherCopy(broad),"single target eligible");
        broad.Locations.Add(Id(),Path.Combine(plan.Common,"Other","FLIPPER.vst3"));
        Expect(plan.HasOtherCopy(broad),"additional location prevents automatic installation");
        Expect(Directory.Exists(unrelated)&&File.ReadAllText(preset)=="user data","presets and unrelated product");
        var newer=Empty();
        var hash=Old(newer,"NEWER");var after=newer.Inspect();
        Expect(after.Kind=="newer"&&newer.Commit(archive,after.Stamp,Id())==PluginCode.changed &&
           ManagerInstall.Digest(Module(newer))==hash,"no downgrade");
        Console.WriteLine("PASS simulated 0.8.1 to real 0.9.0, retained backup, neighbors, no downgrade");
    }
    static void Failures(){
        foreach(string point in new[]{"staged","backedUp","published"}){
            var plan=Empty();
            string old=Old(plan);
            var before=plan.Inspect();
            var result=plan.Commit(archive,before.Stamp,Id(),phase=>{if(point==phase)throw new IOException("test");});
            Expect(result==(point=="staged"?PluginCode.failed:PluginCode.restored),point+" outcome: "+result);
            Expect(ManagerInstall.Digest(Module(plan))==old&&plan.Inspect().Stamp==before.Stamp,point+" restore");
        }
        var blank=Empty();
        string op=Id();
        Expect(blank.Commit(archive,"empty",op,phase=>{
            if(phase=="published")File.WriteAllText(Path.Combine(blank.Target,p.Parts[1].Path),"damaged");
        })==PluginCode.failed&&!Directory.Exists(blank.Target),"failed new install withdrawn");
        var damaged=Empty();
        var priorHash=Old(damaged);
        var previous=damaged.Inspect();
        var damageResult=damaged.Commit(archive,previous.Stamp,Id(),phase=>{
            if(phase=="published")File.WriteAllText(Path.Combine(damaged.Target,p.Parts[1].Path),"incomplete");
        });
        Expect(damageResult==PluginCode.restored&&damaged.Inspect().Stamp==previous.Stamp&&
               PluginPackage.FileDigest(Module(damaged))==priorHash,"damaged update rolled back byte for byte");
        var changed=Empty();
        Old(changed);
        var changeResult=changed.Commit(archive,changed.Inspect().Stamp,Id(),phase=>{
            if(phase=="staged")File.Copy(Path.Combine(home,"NEWER.dll"),Module(changed),true);
        });
        Expect(changeResult==PluginCode.changed&&changed.Inspect().Kind=="newer","concurrent update preserved");
        var interrupted=Empty();
        var originalHash=Old(interrupted);
        string transaction=Id();
        var external=Path.Combine(interrupted.Target,"user.vstpreset");
        var interruptedResult=interrupted.Commit(archive,interrupted.Inspect().Stamp,transaction,phase=>{
            if(phase=="backedUp"){
                Directory.CreateDirectory(interrupted.Target);
                File.WriteAllText(external,"external change");
                throw new IOException("target reappeared");
            }
        });
        var saved=Path.Combine(NativePath.Extended(interrupted.Backup(transaction)),p.Parts[0].Path.Replace('/','\\'));
        Expect(interruptedResult==PluginCode.recovery&&File.ReadAllText(external)=="external change"&&
            PluginPackage.FileDigest(saved)==originalHash,"blocked recovery keeps both backup and unrelated new data");
        var busy=Empty();
        var original=Old(busy);
        string stamp=busy.Inspect().Stamp;
        using(File.Open(Module(busy),FileMode.Open,FileAccess.Read,FileShare.None)){
            var code=busy.Commit(archive,stamp,Id());
            Expect(code==PluginCode.inUse,"in use: "+code);
        }
        var unknown=Path.Combine(busy.Target,"My preset.vstpreset");
        File.WriteAllText(unknown,"song");
        Expect(busy.Commit(archive,stamp,Id())==PluginCode.conflict&&File.ReadAllText(unknown)=="song","unknown user file");
        Expect(ManagerInstall.Digest(Module(busy))==original,"locked or unknown install untouched");
        Console.WriteLine("PASS injected extraction/replacement failures, rollback, live file lock, custom content");
    }
    static void Handoff(){
        var op=Id();
        var plan=Empty(op);
        string old=Old(plan);
        var prior=plan.Inspect();
        int prompts=0;
        bool accepted=false;
        var result=PluginWorker.Request(p,archive,prior.Stamp,op,()=>accepted=true,IntPtr.Zero,request=>{
            prompts++;
            Expect(request.UseShellExecute&&request.Verb=="runas","standard consent request");
            throw new Win32Exception(1223);
        });
        Expect(result==PluginCode.cancelled&&!accepted&&prompts==1&&ManagerInstall.Digest(Module(plan))==old,
            "simulated cancellation: "+result);
        result=PluginWorker.Request(p,archive,prior.Stamp,op,()=>accepted=true,IntPtr.Zero,request=>{
            // Exercise the real process and shared-memory handoff under the same
            // standard user, with the target fixed to this operation's sandbox.
            prompts++;
            Expect(request.Verb=="runas","consent requested");
            return Process.Start(new ProcessStartInfo(request.FileName,request.Arguments){
                UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=home
            });
        });
        Expect(result==PluginCode.success&&accepted&&prompts==2,"isolated child: "+result);
        CheckInventory(plan);
        Console.WriteLine("PASS simulated UAC cancellation and approval, real standard-user IPC and child, no system writes");
    }
    [STAThread]
    public static int Main(string[] args){
        try{
            if(PluginWorker.Valid(args)){
                var target=new PluginInstall(p,Root(args[2]));
                return (int)PluginWorker.Receive(target,args);
            }
            if(args.Length!=1)return 1;
            archive=p.ReadDownload(args[0]);
            Package();Fresh();Upgrade();Failures();Handoff();
            Console.WriteLine("PASS "+checks+" installation assertions");return 0;
        }catch(Exception e){Console.Error.WriteLine(e);return 1;}
    }
}
#endif
