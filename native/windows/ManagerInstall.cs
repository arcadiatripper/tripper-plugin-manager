using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.RegularExpressions;

namespace Tripper {
    // A transaction owns one existing executable and a new sibling directory
    // on the same volume. It never enumerates or replaces the user's folder.
    internal sealed class ManagerInstall {
        internal const string Prefix="tripper-update-";
        internal readonly string Original,Home,Work;
        internal string Helper {get{return Path.Combine(Work,"Update.exe");}}
        internal string Manifest {get{return NativePath.ForWin32(Path.Combine(Work,"manager-update.json"));}}
        internal string Previous {get{return NativePath.ForWin32(Path.Combine(Work,"previous.exe.bak"));}}
        internal string Id {get{return Path.GetFileName(Work);}}
        internal string Package(ManagerUpdate release){return NativePath.ForWin32(Path.Combine(Work,release.FileName));}
        string pending,expected,prior;
        bool committed;
        internal ManagerInstall(string executable,string work){
            Original=Path.GetFullPath(executable);
            Home=Path.GetDirectoryName(Original);
            Work=Path.GetFullPath(work);
            Require(String.Equals(Path.GetExtension(Original),".exe",StringComparison.OrdinalIgnoreCase) &&
                Regex.IsMatch(Id,@"\Atripper-update-[a-f0-9]{32}\z") &&
                String.Equals(Path.GetDirectoryName(Work),Home,StringComparison.OrdinalIgnoreCase));
            Regular(Home);Regular(Original);
        }
        internal static ManagerInstall Create(string executable){
            var stage=new ManagerInstall(executable,Path.Combine(Path.GetDirectoryName(Path.GetFullPath(executable)),
                Prefix+Guid.NewGuid().ToString("N")));
            // ShellExecute uses ordinary paths for the original and the helper.
            if(Path.DirectorySeparatorChar=='\\' && (stage.Helper.Length>=260||stage.Original.Length>=260))
                throw new PathTooLongException();
            if((File.GetAttributes(stage.Original)&FileAttributes.ReadOnly)!=0)throw new UnauthorizedAccessException();
            Require(!Directory.Exists(stage.Work));
            Directory.CreateDirectory(stage.Work);
            Regular(stage.Work);
            return stage;
        }
        static void Require(bool ok){if(!ok)throw new InvalidDataException("Unexpected portable manager image or location");}
        static void Regular(string path){Require((File.GetAttributes(path)&FileAttributes.ReparsePoint)==0);}
        static string Digest(Stream input){
            using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
        }
        internal static string Digest(string file){using(var stream=File.OpenRead(file))return Digest(stream);}

        // Windows locks the helper's image until it exits. On a cancelled
        // restart the old app reclaims just that copy on the next launch.
        string Receipt {get{return Path.Combine(Work,"restored.txt");}}
        internal void Restored(){
            DiscardDownloads();
            try{
                Regular(Work);Regular(Helper);Regular(Original);
                if(File.Exists(Previous)||Digest(Original)!=Digest(Helper))return;
                using(var stream=File.Open(Receipt,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                using(var writer=new StreamWriter(stream))writer.Write(Path.GetFileName(Original));
            }catch(IOException){}catch(UnauthorizedAccessException){}catch(InvalidDataException){}
        }
        internal static void CollectRestored(string executable){
            try{
                var home=Path.GetDirectoryName(executable);
                Regular(home);
                foreach(var path in Directory.EnumerateDirectories(home,Prefix+"*")){
                    if(!Regex.IsMatch(Path.GetFileName(path),@"\Atripper-update-[a-f0-9]{32}\z"))continue;
                    try{
                        var plan=new ManagerInstall(executable,path);
                        Regular(path);Regular(plan.Receipt);Regular(plan.Helper);
                        if(File.Exists(plan.Previous)||new FileInfo(plan.Receipt).Length>1024||
                           File.ReadAllText(plan.Receipt)!=Path.GetFileName(executable)||
                           Digest(plan.Helper)!=Digest(executable))continue;
                        File.Delete(plan.Helper);
                        File.Delete(plan.Receipt);
                        Directory.Delete(path,false);
                    }catch(IOException){}catch(UnauthorizedAccessException){}catch(InvalidDataException){}
                }
            }catch(IOException){}catch(UnauthorizedAccessException){}catch(InvalidDataException){}
        }

        internal void DiscardDownloads(){
            try{
                Regular(Work);
                foreach(string file in Directory.GetFiles(NativePath.Extended(Work),"tripper-plugin-manager-*-Windows-x64.exe")){
                    Regular(file);
                    File.Delete(file);
                }
                File.Delete(Manifest);
                // A failed restore must always leave the recovery file intact.
                if(committed&&File.Exists(Previous)){
                    Regular(Previous);
                    if(Digest(Previous)==prior)File.Delete(Previous);
                }
            }catch(IOException){}catch(UnauthorizedAccessException){}catch(InvalidDataException){}
        }
        internal void Prepare(ManagerUpdate release,Action<string> mark){
            Require(release!=null&&release.Available&&expected==null);
            Regular(Work);
            string path=Package(release);
            Regular(path);
            using(var file=File.OpenRead(path)){
                Require(file.Length==release.Bytes && Digest(file)==release.Hash);
                var normal=NativePath.Display(path);
#if NET8_0_OR_GREATER
                var id=AssemblyName.GetAssemblyName(normal);
#else
                var id=normal.Length<260?AssemblyName.GetAssemblyName(normal):
                    Assembly.ReflectionOnlyLoad(File.ReadAllBytes(path)).GetName();
#endif
                var info=FileVersionInfo.GetVersionInfo(path);
                Require(id.Name=="tripper plugin manager" && id.Version.ToString(3)==release.Number &&
                    info.FileVersion==release.Number+"."+release.Build && info.ProductName=="tripper plugin manager");
            }
            mark(path);
            pending=path;
            expected=release.Hash;
            prior=Digest(Original);
        }
        internal void Apply(Action launch){
            Require(expected!=null&&!committed&&!File.Exists(Previous));
            Regular(Home);Regular(Work);Regular(Original);Regular(pending);
            Require(Digest(Original)==prior && Digest(pending)==expected);
            // ReplaceFileW keeps the old image as the backup during the exchange.
            // The release name is never used as the destination: the user can
            // rename their copy, including the browser's duplicate suffix.
            try{
                File.Replace(pending,Original,Previous);
                Regular(Original);Regular(Previous);
                Require(Digest(Original)==expected && Digest(Previous)==prior);
                launch();
                committed=true;
            }catch{
                if(File.Exists(Previous)){
                    try{
                        Regular(Work);Regular(Previous);
                        Require(Digest(Previous)==prior);
                        if(File.Exists(Original)){
                            Regular(Original);
                            Require(Digest(Original)==expected);
                            File.Replace(Previous,Original,null);
                        }else File.Move(Previous,Original);
                        Require(Digest(Original)==prior);
                    }catch(Exception error){throw new IOException("Recovery file: "+NativePath.Display(Previous),error);}
                }
                throw;
            }
        }
    }
}
