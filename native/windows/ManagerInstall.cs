using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.RegularExpressions;

namespace Tripper {
    // Install only files owned by this portable app. Never replace the directory containing it.
    internal sealed class ManagerInstall {
        internal const string Prefix="tripper-update-";
        internal readonly string Home,Work;
        internal string Helper { get {return Path.Combine(Work,"Update.exe");} }
        internal string Manifest { get {return NativePath.ForWin32(Path.Combine(Work,"manager-update.json"));} }
        internal string Original { get {return Path.Combine(Home,ManagerUpdate.AppName);} }
        internal string Previous { get {return NativePath.Extended(Path.Combine(Work,"previous"));} }
        internal string Pending { get {return NativePath.Extended(Path.Combine(Work,"pending"));} }
        internal string Id { get {return Path.GetFileName(Work);} }
        internal ManagerInstall(string home,string work){
            Home=Path.GetFullPath(home).TrimEnd(Path.DirectorySeparatorChar);
            Work=Path.GetFullPath(work).TrimEnd(Path.DirectorySeparatorChar);
            Require(Regex.IsMatch(Id,@"\Atripper-update-[a-f0-9]{32}\z") && Path.GetDirectoryName(Work)==Home);
            Regular(Home);Regular(Original);
        }
        internal static ManagerInstall Create(string home){
            var stage=new ManagerInstall(home,Path.Combine(home,Prefix+Guid.NewGuid().ToString("N")));
            // Windows ShellExecute still needs a normal working directory and helper path.
            if(Path.DirectorySeparatorChar=='\\' && stage.Helper.Length>=260)throw new PathTooLongException();
            Require(!Directory.Exists(stage.Work));
            Directory.CreateDirectory(stage.Work);
            Regular(stage.Work);
            return stage;
        }
        static void Require(bool ok){if(!ok)throw new InvalidDataException("Unexpected manager package");}
        static void Regular(string path){Require((File.GetAttributes(path)&FileAttributes.ReparsePoint)==0);}
        static string Digest(Stream input){
            using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
        }
        internal static string Digest(string file){using(var stream=File.OpenRead(file))return Digest(stream);}
        internal void DiscardDownloads(){
            // Only the freshly created staging area. Failed transactions keep their recovery files.
            try{
                Regular(Work);
                foreach(var part in new[]{Pending,Previous}){
                    if(Directory.Exists(part)){Regular(part);Directory.Delete(part,true);}
                }
                foreach(var path in Directory.GetFiles(NativePath.Extended(Work),"tripper-plugin-manager-*-Windows-x64.zip"))File.Delete(path);
                File.Delete(Manifest);
            }catch(IOException){}catch(UnauthorizedAccessException){}
        }
        static readonly string[] required={
            ManagerUpdate.AppName, ManagerUpdate.AppName+".config", "Microsoft.Web.WebView2.Core.dll",
            "Microsoft.Web.WebView2.WinForms.dll","WebView2Loader.dll","ui/index.html","ui/app.js",
            "ui/core.js","ui/boot.js","ui/panels.js","ui/transfers.js","ui/report.js","ui/style.css",
            "ui/assets/catalog.js","ui/assets/catalog-ko.js","ui/assets/tripper.svg","ui/assets/flipper.svg"
        };
        static bool Allowed(string name){
            return required.Contains(name) ||
                Regex.IsMatch(name,@"\A(?:ui/(?:assets/)?[A-Za-z0-9_-]+\.(?:css|js|svg|woff2|txt)|notices/(?:LICENSE\.txt|NOTICE\.txt|NOTICES\.md))\z");
        }
        static string Target(string dir,string name){
            dir=NativePath.Extended(dir);
            Regular(dir);
            var parts=name.Split('/');
            for(int i=0;i<parts.Length-1;i++){
                dir=Path.Combine(dir,parts[i]);
                if(!Directory.Exists(dir))Directory.CreateDirectory(dir);
                Regular(dir);
            }
            var file=Path.Combine(dir,parts.Last());
            Require(!Directory.Exists(file));
            if(File.Exists(file))Regular(file);
            return file;
        }
        readonly Dictionary<string,string> contents=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        internal void Prepare(ManagerUpdate release,Action<string> mark){
            Require(release!=null && release.Available);
            Regular(Work);
            var path=NativePath.ForWin32(Path.Combine(Work,release.Folder+".zip"));
            Regular(path);
            using(var file=File.OpenRead(path)){
                Require(file.Length==release.Bytes && Digest(file)==release.Hash);
                file.Position=0;
                Require(!Directory.Exists(Pending));
                Directory.CreateDirectory(Pending);
                using(var zip=new ZipArchive(file,ZipArchiveMode.Read)){
                    Require(zip.Entries.Count<=128);
                    long total=0;
                    var root=release.Folder+"/";
                    foreach(var entry in zip.Entries){
                        Require(entry.FullName.StartsWith(root,StringComparison.Ordinal));
                        string name=entry.FullName.Substring(root.Length);
                        if(name=="START.md" || name=="NOTICES.md")continue; // Never overwrite loose user documents.
                        Require(Allowed(name) && !contents.ContainsKey(name) && entry.Length>0 && entry.Length<=33554432);
                        total+=entry.Length;Require(total<=134217728);
                        string destination=Target(Pending,name);
                        using(var source=entry.Open())
                        using(var output=new FileStream(destination,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                            var buffer=new byte[65536];
                            int count;
                            while((count=source.Read(buffer,0,buffer.Length))>0){
                                Require(output.Length+count<=entry.Length);
                                output.Write(buffer,0,count);
                            }
                            Require(output.Length==entry.Length);
                        }
                        mark(destination);
                        contents.Add(name,Digest(destination));
                    }
                }
            }
            Require(required.All(contents.ContainsKey));
            var next=Path.Combine(Pending,ManagerUpdate.AppName);
            var normal=NativePath.Display(next);
            // The desktop CLR's assembly-name reader rejects extended paths. For
            // deeply staged packages inspect the verified image as metadata only.
#if NET8_0_OR_GREATER
            var id=AssemblyName.GetAssemblyName(normal);
#else
            var id=normal.Length<260?AssemblyName.GetAssemblyName(normal):
                Assembly.ReflectionOnlyLoad(File.ReadAllBytes(next)).GetName();
#endif
            var info=FileVersionInfo.GetVersionInfo(next);
            Require(id.Name=="tripper plugin manager" && id.Version.ToString(3)==release.Number &&
                info.FileVersion==release.Number+"."+release.Build && info.ProductName=="tripper plugin manager");
        }
        // Keep the old executable until last. If a file is locked or launch is refused, restore in reverse order.
        internal void Apply(Action launch){
            Require(required.All(contents.ContainsKey) && !Directory.Exists(Previous));
            Directory.CreateDirectory(Previous);
            var changed=new Stack<string>();
            try{
                foreach(var name in contents.Keys.OrderBy(n=>n==ManagerUpdate.AppName?1:0)){
                    string source=Target(Pending,name),target=Target(Home,name),backup=Target(Previous,name);
                    Require(Digest(source)==contents[name]);
                    if(File.Exists(target)){
                        if(Digest(target)==contents[name])continue;
                        File.Move(target,backup);
                    }
                    changed.Push(name);
                    File.Move(source,target);
                }
                launch();
            }catch{
                bool restored=true;
                foreach(string name in changed){
                    try{
                        string target=Target(Home,name),backup=Target(Previous,name);
                        if(File.Exists(target)){
                            Require(Digest(target)==contents[name]);
                            File.Move(target,Target(Pending,name));
                        }
                        if(File.Exists(backup))File.Move(backup,target);
                    }catch{restored=false;}
                }
                if(!restored)throw new IOException("Recovery folder: "+NativePath.Display(Previous));
                throw;
            }
        }
    }
}
