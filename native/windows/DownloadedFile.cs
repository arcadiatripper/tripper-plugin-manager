using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace Tripper {
    // Manual handoff to Windows. This code cannot select an installation path,
    // run a silent setup, elevate the manager or call the VST3 installer.
    internal sealed class DownloadedFile {
        internal const string CatalogHash="bcb026f4676aecded525b20ab7aea29913cc8e04b877ef2e6fff42c07086c061";
        readonly string folder;
        internal readonly string Name,Hash,Token;
        internal readonly long Bytes;
        internal readonly Uri Source;
        internal bool Archive {get{return Name.EndsWith(".zip",StringComparison.OrdinalIgnoreCase);}}
        internal object Ticket {get{return new {file=Name,hash=Hash,bytes=Bytes,token=Token};}}
        internal DownloadedFile ForFolder(string directory){
            return String.Equals(folder,directory,StringComparison.OrdinalIgnoreCase)?
                new DownloadedFile(directory,Name,Source,Bytes,Hash):null;
        }
        DownloadedFile(string directory,string name,Uri source,long bytes,string hash){
            folder=directory;Name=name;Source=source;Bytes=bytes;Hash=hash;
            Token=Guid.NewGuid().ToString("N");
        }
        sealed class History {
            public Entry[] history {get;set;}
        }
        sealed class Entry {
            public string folder {get;set;}
            public string file {get;set;}
            public string hash {get;set;}
            public long bytes {get;set;}
        }
        sealed class Catalog {
            public Product[] oas {get;set;}
            public Product dexed {get;set;}
            public Product surge {get;set;}
        }
        sealed class Product {public Asset[] files {get;set;}}
        sealed class Asset {
            public string os {get;set;}
            public string url {get;set;}
            public long size {get;set;}
            public string hash {get;set;}
        }
        static readonly Lazy<Dictionary<string,Asset>> known=new Lazy<Dictionary<string,Asset>>(ReadCatalog);
        static Dictionary<string,Asset> ReadCatalog(){
            var offers=new Dictionary<string,Asset>(StringComparer.Ordinal);
            var beta=PluginPackage.Flipper;
            offers[beta.Hash]=new Asset{os="win",url=beta.Source.AbsoluteUri,size=beta.Size,hash=beta.Hash};
            // Old download history has no native receipt. Recover a launch
            // action only when the original asset is in this build's snapshot.
            try{
                var path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"ui","assets","catalog.js");
                if(new FileInfo(path).Length>4*1024*1024)return offers;
                string input=File.ReadAllText(path,Encoding.UTF8).Trim();
                const string prefix="const bundled=";
                if(!input.StartsWith(prefix,StringComparison.Ordinal)||!input.EndsWith(";",StringComparison.Ordinal)||
                   PluginPackage.Digest(Encoding.UTF8.GetBytes(input))!=CatalogHash)return offers;
                var reader=new JavaScriptSerializer{MaxJsonLength=4*1024*1024,RecursionLimit=32};
                var catalog=reader.Deserialize<Catalog>(input.Substring(prefix.Length,input.Length-prefix.Length-1));
                foreach(var product in catalog.oas.Concat(new[]{catalog.surge,catalog.dexed})){
                    if(product?.files==null)continue;
                    foreach(var asset in product.files)
                        if(asset.os=="win"&&asset.hash!=null&&asset.size>0&&asset.size<2147483648L)
                            offers[asset.hash]=asset;
                }
            }catch(Exception){/* Missing catalog leaves the file manager available. */}
            return offers;
        }
        static bool ExpectedName(string actual,string original){
            if(!Sources.SafeName(actual)||original==null)return false;
            if(actual==original)return true;
            // Transfer.Publish numbers collisions from 1 through 999.
            return Regex.IsMatch(actual,@"\A"+Regex.Escape(Path.GetFileNameWithoutExtension(original))+
                @" \([1-9][0-9]{0,2}\)"+Regex.Escape(Path.GetExtension(original))+@"\z");
        }
        internal static DownloadedFile Match(string directory,string name,long size,string hash,Uri source=null){
            if(String.IsNullOrEmpty(hash)||!known.Value.TryGetValue(hash,out var offer)||offer.size!=size||
                !Uri.TryCreate(offer.url,UriKind.Absolute,out var url)||!ExpectedName(name,Sources.FileName(url))||
                (source!=null&&source.OriginalString!=url.OriginalString))return null;
            return new DownloadedFile(directory,name,url,size,hash);
        }
        internal static List<DownloadedFile> Restore(string directory,string prefs){
            var tickets=new List<DownloadedFile>();
            try{
                var entries=new JavaScriptSerializer{MaxJsonLength=524288,RecursionLimit=32}.Deserialize<History>(prefs)?.history;
                if(entries==null)return tickets;
                foreach(var entry in entries.Take(20)){
                    if(entry==null||!String.Equals(entry.folder,directory,StringComparison.OrdinalIgnoreCase))continue;
                    var match=Match(directory,entry.file,entry.bytes,entry.hash);
                    if(match!=null)tickets.Add(match);
                }
            }catch(Exception){/* Stale preferences never authorize new files. */}
            return tickets;
        }

        // Read names only, after verification. Never extract archive paths or
        // use a ZIP entry as a launch target. Ambiguous layouts keep the guide.
        internal static object ArchiveGuide(Stream input){
            if(input.Length>268435456)return null;
            try{
                input.Position=0;
                using(var zip=new ZipArchive(input,ZipArchiveMode.Read,true)){
                    if(zip.Entries.Count>4096)return null;
                    // Count full entries, not distinct basenames. Identical names
                    // in different folders are ambiguous for a manual install.
                    var installers=new List<string>();
                    var bundles=new List<string>();
                    var claps=new List<string>();
                    foreach(var entry in zip.Entries){
                        string path=entry.FullName.Replace('\\','/');
                        if(path.Length>512||path.Contains("../")||path.Contains("__MACOSX")||entry.Length==0)continue;
                        if(Regex.IsMatch(path,@"(?:^|[/ ._()-])(?:arm64|aarch64|win32|x32|x86(?![_-]?64)|32[ -]?bit)(?:$|[/ ._()-])",RegexOptions.IgnoreCase))continue;
                        string name=path.Substring(path.LastIndexOf('/')+1);
                        if(!Regex.IsMatch(name,@"\A[\p{L}\p{N}][\p{L}\p{N} ().+_-]{0,125}\z"))continue;
                        if(!Regex.IsMatch(name,@"un[\s_-]*install|unins\d*\.exe\z",RegexOptions.IgnoreCase)&&
                           Regex.IsMatch(name,@"(?:setup|install).*\.exe\z|\.msi\z",RegexOptions.IgnoreCase))installers.Add(name);
                        if(name.EndsWith(".clap",StringComparison.OrdinalIgnoreCase))claps.Add(name);
                        if(name.EndsWith(".vst3",StringComparison.OrdinalIgnoreCase)&&
                            ("/"+path).EndsWith("/"+name+"/Contents/x86_64-win/"+name,StringComparison.OrdinalIgnoreCase))bundles.Add(name);
                    }
                    if(installers.Count>0)return installers.Count==1?new {kind="setup",name=installers.Single()}:null;
                    if(bundles.Count==1)return new {kind="vst3",name=bundles.Single()};
                    if(bundles.Count==0&&claps.Count==1)return new {kind="clap",name=claps.Single()};
                }
            }catch(IOException){}catch(InvalidDataException){}catch(NotSupportedException){}
            return null;
        }

        // Keep read and directory handles through confirmation and handoff.
        // A missing file, a changed hash or a missing internet mark stops here.
        internal sealed class Checked : IDisposable {
            readonly PluginFiles directory=new PluginFiles();
            FileStream stream;
            internal string Error {get;private set;}
            internal ProcessStartInfo Request {get;private set;}
            internal object Guide {get;private set;}
            internal Checked(DownloadedFile item,string current){
                try{
                    if(!String.Equals(item.folder,current,StringComparison.OrdinalIgnoreCase)){Error="folderChanged";return;}
                    PluginFiles.ValidateRoot(current);
                    directory.Hold(current,false);
                    string file=Path.Combine(current,item.Name);
                    if(file.Length>=260){Error="openManually";return;}
                    if(!PluginFiles.Exists(file,false)){Error="gone";return;}
                    stream=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read,65536,FileOptions.SequentialScan);
                    if(stream.Length!=item.Bytes){Error="fileChanged";return;}
                    using(var sha=SHA256.Create()){
                        var digest=BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","");
                        if(!String.Equals(item.Hash,digest,StringComparison.OrdinalIgnoreCase)){Error="fileChanged";return;}
                    }
                    if(!Transfer.InternetMarked(file)){Error="missingMark";return;}
                    if(item.Archive)Guide=ArchiveGuide(stream);
                    // ZIPs are browsed in Explorer. Executables and MSI files
                    // use the normal Windows action after native confirmation.
                    Request=item.Archive?
                        new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),"\""+file+"\""){UseShellExecute=false}:
                        new ProcessStartInfo(file){UseShellExecute=true};
                    Request.WorkingDirectory=Environment.SystemDirectory;
                }catch(FileNotFoundException){Error="gone";}
                catch(DirectoryNotFoundException){Error="gone";}
                catch(Exception){Error="openManually";}
            }
            public void Dispose(){stream?.Dispose();directory.Dispose();}
        }
    }
}
