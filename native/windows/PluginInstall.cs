using System;
using System.IO;
using System.Diagnostics;
using System.ComponentModel;
using System.Linq;
using System.Text;
using System.Threading;

namespace Tripper {
    // These numbers also travel back as the one-shot helper's exit status.
    internal enum PluginCode {
        success=0,invalidPackage=31,conflict=32,changed=33,inUse=34,denied=35,cancelled=36,
        space=37,failed=38,restored=39,recovery=40,busy=41,newRelease=42,rescan=43
    }
    internal sealed class PluginProblem : Exception {
        internal readonly PluginCode Code;
        internal PluginProblem(PluginCode code):base(code.ToString()){Code=code;}
        internal static PluginCode Classify(Exception error){
            if(error is PluginProblem problem)return problem.Code;
            if(error is OperationCanceledException)return PluginCode.cancelled;
            if(error is InvalidDataException)return PluginCode.invalidPackage;
            if(error is UnauthorizedAccessException)return PluginCode.denied;
            int reason=error is Win32Exception win?win.NativeErrorCode:error.HResult&65535;
            switch(reason){
                case 1223:return PluginCode.cancelled;
                case 32:case 33:case 1224:return PluginCode.inUse;
                case 5:case 740:case 1314:return PluginCode.denied;
                case 39:case 112:return PluginCode.space;
                default:return PluginCode.failed;
            }
        }
    }
    internal sealed class PluginSnapshot {
        internal readonly string Kind,Version,Stamp;
        internal bool Existing { get {return Kind!="install";} }
        internal bool Allowed { get {return Kind=="install"||Kind=="update"||Kind=="replace";} }
        internal PluginSnapshot(string kind,string version="",string stamp="empty"){
            Kind=kind;Version=version;Stamp=stamp;
        }
    }
    internal sealed class PluginInstall {
        internal readonly PluginPackage Product;
        internal readonly string Common,Library,Target,Backups;
        readonly string vendorRoot,backupRoot;
        internal static PluginInstall Standard(PluginPackage p){
            if(!Environment.Is64BitProcess)throw new PluginProblem(PluginCode.conflict);
            return new PluginInstall(p,Environment.GetFolderPath(Environment.SpecialFolder.CommonProgramFiles));
        }
        // Only test assemblies pass an isolated root. Production always uses Standard().
        internal PluginInstall(PluginPackage product,string common){
            Product=product;
            Common=common;
            Library=Path.Combine(common,"VST3");
            Target=Path.Combine(Library,product.Bundle);
            vendorRoot=Path.Combine(common,"tripper");
            backupRoot=Path.Combine(vendorRoot,"Plugin Backups");
            Backups=Path.Combine(backupRoot,product.Name);
        }
        static string Local(string root,string file){return Path.Combine(root,file.Replace('/','\\'));}
        static void Require(bool ok,PluginCode code=PluginCode.conflict){
            if(!ok)throw new PluginProblem(code);
        }
        static Version Normal(Version v){return new Version(v.Major,v.Minor,Math.Max(0,v.Build),Math.Max(0,v.Revision));}
        void CheckChildren(string path,string prefix){
            // Decline to move unfamiliar files, including user content inside a bundle.
            // Scan only the few directories defined by the recipe and never follow links.
            foreach(string child in Directory.EnumerateFileSystemEntries(path)){
                string name=prefix+Path.GetFileName(child);
                bool file=Product.Parts.Any(f=>f.Path==name);
                Require(file||Product.Parts.Any(f=>f.Path.StartsWith(name+"/",StringComparison.Ordinal)));
                Require(PluginFiles.Exists(child,!file));
                if(!file)CheckChildren(child,name+"/");
            }
        }
        PluginSnapshot ReadBundle(string root){
            root=NativePath.Extended(root);
            if(!PluginFiles.Exists(root,true))return new PluginSnapshot("install");
            Require((File.GetAttributes(root)&(FileAttributes.Hidden|FileAttributes.System))==0);
            CheckChildren(root,"");
            string binary=Local(root,Product.Parts[0].Path);
            Require(PluginFiles.Exists(binary,false));
            var hashes=new StringBuilder();
            bool exact=true;
            foreach(var part in Product.Parts){
                string path=Local(root,part.Path),hash="-";
                if(PluginFiles.Exists(path,false)){
                    var fi=new FileInfo(path);
                    Require(fi.Length<=Math.Max(128L*1024*1024,part.Size) &&
                        (fi.Attributes&(FileAttributes.Hidden|FileAttributes.System))==0);
                    hash=PluginPackage.FileDigest(path);
                    if(fi.Length!=part.Size)exact=false;
                }
                hashes.Append(hash).Append('\n');
                if(hash!=part.Hash)exact=false;
            }
            var info=FileVersionInfo.GetVersionInfo(NativePath.ForWin32(NativePath.Display(binary)));
            string version=Inventory.VersionText(String.IsNullOrEmpty(info.ProductVersion)?info.FileVersion:info.ProductVersion);
            Require(String.Equals(info.CompanyName,Product.Vendor,StringComparison.OrdinalIgnoreCase) &&
                    String.Equals(info.ProductName,Product.Name,StringComparison.OrdinalIgnoreCase) &&
                    Version.TryParse(version,out _));
            int c=Normal(new Version(version)).CompareTo(Normal(new Version(Product.Number)));
            string stamp=PluginPackage.Digest(Encoding.ASCII.GetBytes(hashes.ToString()));
            return new PluginSnapshot(c>0?"newer":c<0?"update":exact?"current":"replace",version,stamp);
        }
        internal PluginSnapshot Inspect(){
            PluginFiles.ValidateRoot(Common);
            if(!PluginFiles.Exists(Library,true))return new PluginSnapshot("install");
            return ReadBundle(Target);
        }
        internal PluginSnapshot Status(){
            try{return Inspect();}
            catch(Exception e){return new PluginSnapshot(PluginProblem.Classify(e).ToString());}
        }
        internal bool HasOtherCopy(Inventory inventory){
            return inventory.Locations.Values.Any(path=>
                String.Equals(Path.GetFileName(path),Product.Bundle,StringComparison.OrdinalIgnoreCase)&&
                !String.Equals(path,Target,StringComparison.OrdinalIgnoreCase));
        }
        internal object Capability(Inventory inventory){
            var state=Status();
            var status=HasOtherCopy(inventory)?"anotherCopy":state.Kind;
            return new {id=Product.Id,version=Product.Number,bundle=Product.Bundle,size=Product.Size,hash=Product.Hash,
                url=Product.Source.AbsoluteUri,status,installed=state.Version,stamp=state.Stamp};
        }
        internal PluginSnapshot Preflight(string stamp){
            var state=Inspect();
            Require(state.Allowed&&state.Stamp==stamp,PluginCode.changed);
            if(state.Existing){
                var paths=Product.Parts.Select(f=>Local(Target,f.Path)).Where(File.Exists).ToArray();
                PluginFiles.RequireIdle(paths);
            }
            return state;
        }
        // Test directory creation and rename rights without writing a probe file.
        internal bool NeedsApproval(PluginSnapshot before){
            if(!PluginFiles.Writable(PluginFiles.Exists(Library,true)?Library:Common))return true;
            if(!before.Existing)return false;
            if(!PluginFiles.Writable(Target,true))return true;
            var at=Common;
            foreach(var dir in new[]{vendorRoot,backupRoot,Backups}){
                if(!PluginFiles.Exists(dir,true))break;
                at=dir;
            }
            return !PluginFiles.Writable(at);
        }
        internal string Backup(string operation){
            return Path.Combine(Backups,operation,Product.Bundle);
        }
        void WriteStage(string stage,byte[][] files){
            using(var lockDirs=new PluginFiles()){
                lockDirs.Hold(stage,false);
                foreach(var entry in Product.Parts.Select(p=>Path.GetDirectoryName(Local(stage,p.Path))).Distinct()){
                    lockDirs.Hold(Path.GetDirectoryName(entry),true);
                    lockDirs.Hold(entry,true);
                }
                for(int i=0;i<Product.Parts.Length;i++){
                    string path=Local(stage,Product.Parts[i].Path);
                    using(var f=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                        f.Write(files[i],0,files[i].Length);f.Flush(true);
                    }
                    Transfer.MarkInternet(path);
                    Require(Transfer.InternetMarked(path),PluginCode.failed);
                }
                Require(ReadBundle(stage).Kind=="current",PluginCode.invalidPackage);
            }
        }
        void CleanStage(string stage){
            // Only files from this transaction. Never recursively remove a user's bundle.
            try{
                if(!PluginFiles.Exists(stage,true))return;
                CheckChildren(stage,"");
                foreach(var part in Product.Parts){
                    string file=Local(stage,part.Path);
                    if(PluginFiles.Exists(file,false))File.Delete(file);
                }
                foreach(var dir in Product.Parts.Select(f=>Path.GetDirectoryName(Local(stage,f.Path))).Distinct())
                    if(PluginFiles.Exists(dir,true))Directory.Delete(dir,false);
                string contents=Path.Combine(stage,"Contents");
                if(PluginFiles.Exists(contents,true))Directory.Delete(contents,false);
                Directory.Delete(stage,false);
            }catch(Exception){/* An unexpected item or lock is left for manual review. */}
        }
        // All names below are native constants or a validated GUID. The backup
        // and the next bundle are on the target volume, outside the scan path
        // for replacement. A new installation needs write access only to VST3.
        internal PluginCode Commit(byte[] archive,string expected,string operation
#if PLUGIN_INSTALL_TEST
            ,Action<string> checkpoint=null
#endif
        ){
            try{
                Require(Guid.TryParseExact(operation,"N",out _));
                var files=Product.Unpack(archive);
                using(var gate=new Mutex(false,@"Global\Tripper.PluginInstall."+Product.Name)){
                    try{if(!gate.WaitOne(0))return PluginCode.busy;}catch(AbandonedMutexException){}
                    try{return Exchange(files,expected,operation
#if PLUGIN_INSTALL_TEST
                        ,checkpoint
#endif
                    );}
                    finally{gate.ReleaseMutex();}
                }
            }catch(Exception e){
#if PLUGIN_INSTALL_TEST
                if(PluginProblem.Classify(e)==PluginCode.failed)Console.Error.WriteLine(e);
#endif
                return PluginProblem.Classify(e);
            }
        }
        PluginCode Exchange(byte[][] files,string expected,string operation
#if PLUGIN_INSTALL_TEST
            ,Action<string> checkpoint
#endif
        ){
            var before=Preflight(expected);
            // A localized QA root or a redirected Common Files directory can
            // cross MAX_PATH only after the transaction name is appended.
            string target=NativePath.Extended(Target);
            string backup=NativePath.Extended(Backup(operation));
            string work=before.Existing?Path.GetDirectoryName(backup):NativePath.Extended(Library);
            string stage=Path.Combine(work,".tripper-"+operation);
            if(new DriveInfo(Path.GetPathRoot(Common)).AvailableFreeSpace<files.Sum(b=>(long)b.Length)+2097152)
                return PluginCode.space;
            using(var locks=new PluginFiles()){
                locks.Hold(Common,false);
                locks.Hold(Library,true);
                if(before.Existing){
                    locks.Hold(vendorRoot,true);locks.Hold(backupRoot,true);locks.Hold(Backups,true);
                    Require(!PluginFiles.Exists(work,true));locks.Hold(work,true);
                }
                Require(!PluginFiles.Exists(stage,true));
                Directory.CreateDirectory(stage);
                bool backed=false,published=false,keep=false;
                try{
                    WriteStage(stage,files);
#if PLUGIN_INSTALL_TEST
                    checkpoint?.Invoke("staged");
#endif
                    Preflight(expected);
                    if(before.Existing){
                        Directory.Move(target,backup);
                        backed=true;
                        Require(ReadBundle(backup).Stamp==expected,PluginCode.changed);
#if PLUGIN_INSTALL_TEST
                        checkpoint?.Invoke("backedUp");
#endif
                    }
                    Directory.Move(stage,target);
                    published=true;
#if PLUGIN_INSTALL_TEST
                    checkpoint?.Invoke("published");
#endif
                    Require(ReadBundle(Target).Kind=="current",PluginCode.failed);
                    Require(Product.Parts.All(p=>Transfer.InternetMarked(Local(Target,p.Path))),PluginCode.failed);
                    return PluginCode.success;
                }catch(Exception e){
#if PLUGIN_INSTALL_TEST
                    if(PluginProblem.Classify(e)==PluginCode.failed && checkpoint==null)Console.Error.WriteLine(e);
#endif
                    try{
                        if(published){
                            Require(PluginFiles.Exists(Target,true));
                            Directory.Move(target,stage);
                        }
                        if(backed){
                            Require(PluginFiles.Exists(backup,true));
                            Directory.Move(backup,target);
                            Require(ReadBundle(Target).Stamp==expected);
                            return PluginCode.restored;
                        }
                    }catch(Exception){keep=true;return PluginCode.recovery;}
                    return PluginProblem.Classify(e);
                }finally{
                    if(!keep)CleanStage(stage);
                }
            }
        }
    }
}
