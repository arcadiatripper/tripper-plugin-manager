using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace Tripper {
    // Read VERSIONINFO resources without loading a plugin in the host process.
    internal sealed partial class Inventory {
        // Some official VST2, VST3 and CLAP modules have no VERSIONINFO. Others retain the prior
        // build's version. Only a byte match can supply the release version in that case.
        internal sealed class Module {
            internal readonly string Name,Hash,Product,Release;
            internal readonly long Length;
            internal Module(string name,long length,string hash,string product,string release){
                Name=name;Length=length;Hash=hash;Product=product;Release=release;
            }
            internal bool Matches(string file){
                if(!string.Equals(Path.GetFileName(file),Name,StringComparison.OrdinalIgnoreCase))return false;
                var info=new FileInfo(file);
                if(!info.Exists || info.Length!=Length || (info.Attributes&(FileAttributes.ReparsePoint|FileAttributes.Offline))!=0)return false;
                using(var input=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete,65536,FileOptions.SequentialScan))
                using(var sha=SHA256.Create()){
                    return input.Length==Length && BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").Equals(Hash,StringComparison.OrdinalIgnoreCase);
                }
            }
        }
        private static readonly Dictionary<string,Module> ModuleByName;
        static Inventory(){
            ModuleByName=KnownModules.ToDictionary(x=>x.Name,StringComparer.OrdinalIgnoreCase);
        }
        // Bound extra disk reads even if a custom folder holds a large collection of copies.
        private long remaining=512L*1024*1024;
        private Module Identify(string file){
            if(!ModuleByName.TryGetValue(Path.GetFileName(file),out var item) || item.Length>remaining)return null;
            try{
                if(new FileInfo(file).Length!=item.Length)return null;
                remaining-=item.Length;
                return item.Matches(file)?item:null;
            }catch(Exception e) when(IsReadError(e) || e is CryptographicException){return null;}
        }
        internal readonly List<object> Items = new List<object>();
        internal readonly Dictionary<string, string> Locations = new Dictionary<string, string>();
        internal readonly List<string> Warnings = new List<string>();
        private readonly HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        private int visited;
        private bool limited;
        internal static readonly string User = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        internal static readonly string Programs = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        internal static readonly string Common = Environment.GetFolderPath(Environment.SpecialFolder.CommonProgramFiles);
        internal static readonly string[] Standard = new [] {
            Path.Combine(Common,"VST3"), Path.Combine(User,"Programs","Common","VST3"),
            Path.Combine(Common,"CLAP"), Path.Combine(User,"Programs","Common","CLAP"),
            Path.Combine(Programs,"VstPlugins"), Path.Combine(Programs,"Steinberg","VstPlugins"),
            Path.Combine(Common,"VST2")
        };
        private string excluded;
        internal void Scan(IEnumerable<string> roots, IEnumerable<string> custom, string backupFolder=null) {
            excluded=backupFolder==null?null:NativePath.Extended(backupFolder);
            var required = new HashSet<string>(custom, StringComparer.OrdinalIgnoreCase);
            foreach(string root in roots) {
                if(limited) break;
                string scanPath;
                try{scanPath=NativePath.Extended(root);}
                catch(Exception e) when(IsReadError(e)){Warn(root);continue;}
                if(!Directory.Exists(scanPath)) {
                    if(required.Contains(root)) Warn(root);
                    continue;
                }
                string location = required.Contains(root) ? "Custom" :
                    root.StartsWith(User+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase) ? "User" : "System";
                Walk(scanPath, location, 0);
            }
        }
        private void Warn(string path) {
            string part=Path.GetFileName(path);
            if(Warnings.Count<50 && !Warnings.Contains(part)) Warnings.Add(part);
        }
        private static bool Skip(string path) {
            var attrs=File.GetAttributes(path);
            return (attrs & (FileAttributes.ReparsePoint|FileAttributes.Hidden|FileAttributes.System))!=0;
        }
        private void Walk(string path, string location, int depth) {
            try {
                // Custom roots may include Common Files. Only the published bundle counts.
                if(excluded!=null && (path.Equals(excluded,StringComparison.OrdinalIgnoreCase) ||
                    path.StartsWith(excluded+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)))return;
                string name=Path.GetFileName(path);
                if(name.StartsWith(".tripper-",StringComparison.OrdinalIgnoreCase) &&
                    Guid.TryParseExact(name.Substring(9),"N",out _))return;
                if(Skip(path)) {if(depth==0)Warn(path);return;}
                foreach(string entry in Directory.EnumerateFileSystemEntries(path)) {
                    if(limited)return;
                    if(++visited>50000 || Items.Count>=5000) {Warnings.Add("limit");limited=true;return;}
                    try {
                        if(Skip(entry))continue;
                        bool dir=Directory.Exists(entry);
                        string ext=Path.GetExtension(entry).ToLowerInvariant();
                        if(ext==".vst3" || ext==".clap" || (!dir && ext==".dll")) {
                            if(!seen.Add(Path.GetFullPath(entry)))continue;
                            string binary=entry;
                            if(dir) {
                                string contents=Path.Combine(entry,"Contents");
                                string architecture=Path.Combine(contents,"x86_64-win");
                                if(!Directory.Exists(architecture) || Skip(contents) || Skip(architecture))continue;
                                binary=Path.Combine(architecture,Path.GetFileName(entry));
                                if(!File.Exists(binary) || Skip(binary))continue;
                            }
                            Add(entry,binary,ext,location);
                        } else if(dir && depth<7) Walk(entry,location,depth+1);
                    } catch(Exception e) when (IsReadError(e)) {Warn(path);}
                }
            } catch(Exception e) when (IsReadError(e)) {Warn(path);}
        }
        private static bool IsReadError(Exception e) {
            return e is IOException || e is UnauthorizedAccessException || e is ArgumentException ||
                e is NotSupportedException || e is System.Security.SecurityException || e is System.ComponentModel.Win32Exception;
        }
        internal static string VersionText(string value) {
            if(string.IsNullOrWhiteSpace(value))return "";
            var cleaned=value.Trim().Replace(", ", ".").Replace(",",".");
            if(cleaned.Length<=52 && Regex.IsMatch(cleaned,"^\"?[0-9]{1,8}(\\.[0-9]{1,8}){1,3}\"?$"))
                cleaned=cleaned.Trim('"');
            return cleaned.Length>50?cleaned.Substring(0,50):cleaned;
        }
        private static bool LooksLikeVst2(string file) {
            // Legacy .dll folders often contain non-audio support files.
            // Treat a VST2 entry marker as a candidate, never call it.
            using(var f=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)) {
                if(f.Length<128 || f.ReadByte()!=77 || f.ReadByte()!=90)return false;
                byte[] needle=System.Text.Encoding.ASCII.GetBytes("VSTPluginMain\0");
                int matched=0;
                var buffer=new byte[32768];
                int read;
                while(f.Position<32*1024*1024 && (read=f.Read(buffer,0,buffer.Length))>0){
                    for(int i=0;i<read;i++){
                        if(buffer[i]==needle[matched]){
                            if(++matched==needle.Length)return true;
                        }else matched=buffer[i]==needle[0]?1:0;
                    }
                }
            }
            return false;
        }
        private void Add(string entry,string file,string ext,string location) {
            entry=NativePath.Display(entry);
            string name=Path.GetFileNameWithoutExtension(entry);
            if(string.IsNullOrWhiteSpace(name))return;
            if(ext==".dll" && !LooksLikeVst2(file))return;
            string version="",company="";
            try {
                var info=FileVersionInfo.GetVersionInfo(NativePath.ForWin32(file));
                version=VersionText(string.IsNullOrWhiteSpace(info.ProductVersion)?info.FileVersion:info.ProductVersion);
                company=(info.CompanyName??"").Trim();
                if(company.Length>140)company=company.Substring(0,140);
            } catch(Exception e) when(IsReadError(e)) {Warn(Path.GetDirectoryName(entry));}
            string token=Guid.NewGuid().ToString("N");
            Locations[token]=entry;
            var match=Identify(file);
            Items.Add(new {name,format=ext==".vst3"?"VST3":ext==".clap"?"CLAP":"VST",version,
                author=company,bundle="",token,location,path=entry,
                packageId=match?.Product,packageVersion=match?.Release});
        }
    }
}
