using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace Tripper {
    // Only the desktop process uses this cache. Never initialise WebView2, read
    // the user's preferences or load user-cache DLLs in a privileged worker.
    internal sealed class Portable : IDisposable {
        const string Loader="WebView2Loader.dll", Config="app.config";
        static readonly Assembly App=typeof(Portable).Assembly;
        static readonly Dictionary<string,Assembly> WebAssemblies=new Dictionary<string,Assembly>(StringComparer.Ordinal);
        readonly List<FileStream> pins=new List<FileStream>();
        internal string DirectoryName {get;private set;}
        internal static string ProfileRoot {
            get{
#if PORTABLE_DESKTOP_TEST
                return Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"trial-profile");
#else
                return Path.Combine(Inventory.User,"tripper","PluginManager");
#endif
            }
        }

        internal static byte[] Read(string id){
            using(var input=App.GetManifestResourceStream("tripper/"+id)){
                if(input==null)throw new FileNotFoundException("Missing bundled resource",id);
                using(var decompressed=new GZipStream(input,CompressionMode.Decompress))
                using(var output=new MemoryStream()){
                    decompressed.CopyTo(output);
                    return output.ToArray();
                }
            }
        }
        internal static string Text(string id){
            using(var input=new MemoryStream(Read(id)))
            using(var reader=new StreamReader(input,Encoding.UTF8,true))return reader.ReadToEnd();
        }
        static Assembly Resolve(object sender,ResolveEventArgs args){
            return WebAssemblies.TryGetValue(args.Name,out var match)?match:null;
        }
        static void Regular(string path){
            if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)
                throw new IOException("Unexpected cache link");
        }
        static void EnsureDirectory(string path){
            Directory.CreateDirectory(path);
            Regular(path);
        }
        static FileStream Verified(string name,byte[] original){
            Regular(name);
            var file=new FileStream(name,FileMode.Open,FileAccess.Read,FileShare.Read);
            try{
                if(file.Length==original.Length){
                    using(var hash=SHA256.Create())
                        if(hash.ComputeHash(file).SequenceEqual(hash.ComputeHash(original)))return file;
                }
                file.Dispose();
                return null;
            }catch{file.Dispose();throw;}
        }
        void Pin(string name,byte[] bytes){
            string file=Path.Combine(DirectoryName,name);
            FileStream handle=File.Exists(file)?Verified(file,bytes):null;
            if(handle==null){
                string temp=Path.Combine(DirectoryName,Guid.NewGuid().ToString("N")+".tmp");
                using(var stream=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                    stream.Write(bytes,0,bytes.Length);
                    stream.Flush(true);
                }
                try{
                    if(File.Exists(file)){Regular(file);File.Replace(temp,file,null);}
                    else File.Move(temp,file);
                }finally{if(File.Exists(temp))File.Delete(temp);}
                handle=Verified(file,bytes);
                if(handle==null)throw new InvalidDataException("Cache verification failed");
            }
            pins.Add(handle);
        }
        // Never remove an unrecognised file, follow a junction or touch an
        // active cache. Versions with identical runtime files share a cache.
        void Collect(string root){
            foreach(var dir in Directory.GetDirectories(root)){
                if(dir==DirectoryName || !Regex.IsMatch(Path.GetFileName(dir),@"\Av1-[0-9a-f]{64}\z"))continue;
                try{
                    Regular(dir);
                    if(Directory.GetLastWriteTimeUtc(dir)>DateTime.UtcNow.AddDays(-14))continue;
                    foreach(string name in new[]{Loader,Config}){
                        string file=Path.Combine(dir,name);
                        if(File.Exists(file)){Regular(file);File.Delete(file);}
                    }
                    Directory.Delete(dir,false);
                }catch(IOException){}catch(UnauthorizedAccessException){}
            }
        }
        internal static Portable Open(){
            var result=new Portable();
            try{
                string root=Path.Combine(ProfileRoot,"Runtime");
                byte[] loader=Read(Loader),config=Read(Config);
                string version;
                using(var sha=SHA256.Create())version=BitConverter.ToString(sha.ComputeHash(loader.Concat(config).ToArray())).Replace("-","").ToLowerInvariant();
                result.DirectoryName=Path.Combine(root,"v1-"+version);
                using(var mutex=new Mutex(false,@"Local\TripperPluginManager.Runtime."+version)){
                    try{if(!mutex.WaitOne(15000))throw new IOException("Runtime cache busy");}
                    catch(AbandonedMutexException){}
                    try{
                        EnsureDirectory(Path.GetDirectoryName(Path.GetDirectoryName(root)));
                        EnsureDirectory(Path.GetDirectoryName(root));
                        EnsureDirectory(root);
                        EnsureDirectory(result.DirectoryName);
                        result.Pin(Loader,loader);
                        result.Pin(Config,config);
                        try{result.Collect(root);}catch(IOException){}catch(UnauthorizedAccessException){}
                    }finally{mutex.ReleaseMutex();}
                }
                AppDomain.CurrentDomain.SetData("APP_CONFIG_FILE",Path.Combine(result.DirectoryName,Config));
                foreach(string name in new[]{"Microsoft.Web.WebView2.Core","Microsoft.Web.WebView2.WinForms"}){
                    var assembly=Assembly.Load(Read(name+".dll"));
                    if(assembly.GetName().Name!=name)throw new InvalidDataException("WebView2 assembly mismatch");
                    WebAssemblies[assembly.FullName]=assembly;
                }
                AppDomain.CurrentDomain.AssemblyResolve+=Resolve;
                return result;
            }catch{result.Dispose();throw;}
        }
        public void Dispose(){
            AppDomain.CurrentDomain.AssemblyResolve-=Resolve;
            foreach(var file in pins)file.Dispose();
            pins.Clear();
        }
    }
}
