using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace Tripper {
    // Win32 version resources and alternate streams can silently fail at MAX_PATH
    // even if the managed file operations accepted the same absolute path.
    internal static class NativePath {
        internal static string ForWin32(string path){return path.Length<260?path:Extended(path);}
        // Child paths can cross MAX_PATH even when their selected root is short.
        internal static string Extended(string path){
            if(Path.DirectorySeparatorChar!='\\')return path;
            string full=Path.GetFullPath(path);
            if(full.StartsWith(@"\\?\",StringComparison.Ordinal) || full.StartsWith(@"\\.\",StringComparison.Ordinal))return full;
            return full.StartsWith(@"\\",StringComparison.Ordinal)?@"\\?\UNC\"+full.Substring(2):@"\\?\"+full;
        }
        internal static string Display(string path){
            if(path.StartsWith(@"\\?\UNC\",StringComparison.OrdinalIgnoreCase))return @"\\"+path.Substring(8);
            return path.StartsWith(@"\\?\",StringComparison.Ordinal)?path.Substring(4):path;
        }
    }
    internal static class Sources {
        // The beta is a prerelease and is absent from GitHub's /releases/latest.
        internal const string FlipperReleases="https://api.github.com/repos/arcadiatripper/flipper-sampler/releases?per_page=20";
        internal static readonly Dictionary<string,string> Feeds=new Dictionary<string,string>{
            {"grain","https://api.github.com/repos/arcadiatripper/flipper-sampler/releases/latest"},
            {"oas","https://open-audio-stack.github.io/open-audio-stack-registry/"},
            {"dexed","https://api.github.com/repos/asb2m10/dexed/releases/latest"},
            {"surge","https://api.github.com/repos/surge-synthesizer/releases-xt/releases/latest"}
        };
        internal static readonly HashSet<string> Hosts=new HashSet<string>(StringComparer.OrdinalIgnoreCase){
            "github.com","objects.githubusercontent.com","release-assets.githubusercontent.com","github-releases.githubusercontent.com"
        };
        internal static bool Https(Uri u) {
            return u!=null && u.IsAbsoluteUri && u.Scheme==Uri.UriSchemeHttps && u.IsDefaultPort &&
                u.UserInfo.Length==0 && u.HostNameType==UriHostNameType.Dns && u.Host.Contains(".");
        }
        internal static Uri Notice(string version) {
            if(version==null||!Regex.IsMatch(version,@"\A(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){2}\z"))return null;
            return new Uri("https://github.com/arcadiatripper/flipper-sampler/releases/download/v"+version+"/flipper-update.json");
        }
        internal static bool IsNotice(Uri u){
            if(!Https(u))return false;
            var parts=u.OriginalString.Split('/');
            return parts.Length==9 && parts[7].StartsWith("v",StringComparison.Ordinal)
                && Notice(parts[7].Substring(1))?.OriginalString==u.OriginalString;
        }
        internal static string FileName(Uri u) {
            if(!Https(u) || u.Host!="github.com" || u.Query.Length>0 || u.Fragment.Length>0)return null;
            string raw=u.OriginalString;
            if(raw.Length>900 || raw.Contains("\\") || !Regex.IsMatch(raw,
                @"\Ahttps://github\.com/[\w.-]+/[\w.-]+/releases/download/[^/?#]+/[^/?#]+\z"))return null;
            string[] parts=Uri.UnescapeDataString(raw).Split('/');
            if(parts.Length!=9 || Array.Exists(parts,p=>p=="."||p==".."))return null;
            string name=parts[8];
            if(!SafeName(name) || name.Length>179)return null;
            return name;
        }
        internal static bool SafeName(string name) {
            return !string.IsNullOrWhiteSpace(name) && name==name.Trim() && !name.StartsWith(".") &&
              Regex.IsMatch(name,@"\A[\p{L}\p{N} ()+._-]{1,190}\.(exe|msi|zip)\z",RegexOptions.IgnoreCase) &&
              !Regex.IsMatch(name,@"\A(con|prn|aux|nul|com[0-9]|lpt[0-9])\s*\.",RegexOptions.IgnoreCase);
        }
    }
    internal sealed class TransferResult {
        public string error;
        public string name;
        public string text;
        public string hash;
        public long bytes;
        public long retryAt;
    }
    internal sealed class Transfer {
        readonly HttpClient client;
        readonly Action<string> mark;
        internal Transfer(HttpClient client,Action<string> marker=null) {
            this.client=client;
            mark=marker??MarkInternet;
        }
        internal static HttpClient Client(){
            var handler=new HttpClientHandler{
                AllowAutoRedirect=false,UseCookies=false,UseDefaultCredentials=false,
                AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate
            };
            var client=new HttpClient(handler){Timeout=Timeout.InfiniteTimeSpan};
            client.DefaultRequestHeaders.UserAgent.ParseAdd("tripper-plugin-manager/"+ManagerUpdate.CurrentVersion);
            return client;
        }
        internal static string Error(Exception error,bool writing=false){
            if(writing)return "write";
            for(Exception e=error;e!=null;e=e.InnerException){
                if(e is System.Security.Authentication.AuthenticationException)return "tls";
                if(e is WebException web){
                    switch(web.Status){
                        case WebExceptionStatus.TrustFailure:
                        case WebExceptionStatus.SecureChannelFailure:return "tls";
                        case WebExceptionStatus.Timeout:return "timeout";
                        case WebExceptionStatus.NameResolutionFailure:
                        case WebExceptionStatus.ProxyNameResolutionFailure:return "dns";
                    }
                }
            }
            return error is HttpRequestException || error is WebException || error is IOException?"offline":"transfer";
        }
        [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true,ExactSpelling=true)]
        static extern SafeFileHandle CreateFileW(string name,uint desiredAccess,uint shareMode,IntPtr attributes,
            uint creationDisposition,uint flagsAndAttributes,IntPtr templateFile);
        internal static void MarkInternet(string path) {
            // A failed Zone.Identifier write fails closed on unsupported volumes.
            using(var handle=CreateFileW(NativePath.Extended(path)+":Zone.Identifier",0x40000000,0,IntPtr.Zero,2,0x80,IntPtr.Zero)) {
                if(handle.IsInvalid)throw new IOException("Zone information unavailable");
                using(var stream=new FileStream(handle,FileAccess.Write)){
                    byte[] data=Encoding.ASCII.GetBytes("[ZoneTransfer]\r\nZoneId=3\r\n");
                    stream.Write(data,0,data.Length);stream.Flush();
                }
            }
        }
        internal static bool TestMarker(string directory){
            string file=NativePath.ForWin32(Path.Combine(directory,"marker-"+Guid.NewGuid().ToString("N")+".txt"));
            using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write))output.WriteByte(49);
            try{
                MarkInternet(file);
                return InternetMarked(file);
            }finally{File.Delete(file);}
        }
        internal static bool InternetMarked(string file){
            using(var handle=CreateFileW(NativePath.Extended(file)+":Zone.Identifier",0x80000000,1,IntPtr.Zero,3,0x80,IntPtr.Zero)){
                if(handle.IsInvalid)return false;
                using(var stream=new FileStream(handle,FileAccess.Read))
                using(var reader=new StreamReader(stream,Encoding.ASCII))
                    return reader.ReadToEnd().Contains("ZoneId=3");
            }
        }
        private static string Publish(string temp,string dir,string name){
            for(int i=0;i<1000;i++){
                var candidate=i==0?name:Path.GetFileNameWithoutExtension(name)+" ("+i+")"+Path.GetExtension(name);
                var path=Path.Combine(dir,candidate);
                try{File.Move(temp,path);return candidate;}
                catch(IOException){if(!File.Exists(path)&&!Directory.Exists(path))throw;}
            }
            throw new IOException("No available name");
        }
        static TransferResult Fail(string error){return new TransferResult{error=error};}
        static string Header(HttpResponseMessage response,string name){
            if(response.Headers.TryGetValues(name,out var values))
                foreach(string value in values)return value.Trim();
            return null;
        }
        static TransferResult HttpFailure(HttpResponseMessage response){
            int status=(int)response.StatusCode;
            if(status!=403 && status!=429)return Fail("http"+status);
            bool empty=Header(response,"X-RateLimit-Remaining")=="0";
            long now=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            long until=0;
            if(long.TryParse(Header(response,"Retry-After"),out var seconds) && seconds>0 && seconds<=86400)
                until=now+seconds*1000;
            if(empty && long.TryParse(Header(response,"X-RateLimit-Reset"),out var reset)
                    && reset>now/1000 && reset<=now/1000+86400)
                until=Math.Max(until,reset*1000);
            if(status==403 && !empty && until==0)return Fail("http403");
            return new TransferResult{error="rate",retryAt=until>now?until:now+60000};
        }
        internal async Task<TransferResult> Fetch(Uri url,long limit,string hash,string directory,Action<long> progress,CancellationToken user) {
            bool asset=hash!=null;
            bool notice=!asset && limit==16384 && Sources.IsNotice(url);
            string name=asset?Sources.FileName(url):null;
            if(!Sources.Https(url)||limit<=0||limit>=2147483648L ||
              (asset?(name==null || directory==null || !Regex.IsMatch(hash,@"\A[0-9a-f]{64}\z")):
                ((!notice&&!Sources.Feeds.ContainsValue(url.AbsoluteUri)&&!(limit==2048&&url.OriginalString==ManagerUpdate.Feed)
                 &&!(limit==1048576&&url.OriginalString==Sources.FlipperReleases))||directory!=null)))return Fail("invalid");
            string temp=null;
            bool writing=false;
            // Disposing a stalled HTTP stream can surface as I/O failure instead
            // of OperationCanceledException. Keep the per-request deadline too.
            CancellationToken pending=CancellationToken.None;
            using(var life=CancellationTokenSource.CreateLinkedTokenSource(user)){
                life.CancelAfter(TimeSpan.FromSeconds(asset?3600:35));
                try {
                    Uri target=url;
                    for(int hop=0;hop<6;hop++){
                        using(var request=new HttpRequestMessage(HttpMethod.Get,target)){
                            request.Headers.Accept.ParseAdd(asset||notice?"application/octet-stream":"application/json");
                            using(var wait=CancellationTokenSource.CreateLinkedTokenSource(life.Token)){
                                pending=wait.Token;
                                wait.CancelAfter(TimeSpan.FromSeconds(asset?35:15));
                                using(var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,wait.Token).ConfigureAwait(false)){
                                    int status=(int)response.StatusCode;
                                    if(status>=300 && status<400){
                                        var next=response.Headers.Location;
                                        if(next==null)return Fail("redirect");
                                        if(!next.IsAbsoluteUri)next=new Uri(target,next);
                                        if(!Sources.Https(next) || !(asset||notice?Sources.Hosts.Contains(next.Host):next.Host==url.Host))return Fail("redirect");
                                        target=next;continue;
                                    }
                                    if(status!=200)return HttpFailure(response);
                                    if(response.Content.Headers.ContentLength>limit)return Fail("size");
                                    if(asset){
                                        writing=true;
                                        string drive=Path.GetPathRoot(directory);
                                        directory=NativePath.Extended(directory);
                                        Directory.CreateDirectory(directory);
                                        if(!string.IsNullOrEmpty(drive) && !drive.StartsWith(@"\\") && new DriveInfo(drive).AvailableFreeSpace<limit+1048576L)return Fail("space");
                                        temp=Path.Combine(directory,".tripper-"+Guid.NewGuid().ToString("N")+".part");
                                    }
                                    long bytes=0;
                                    string computed=null;
                                    var output=asset?(Stream)new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None,65536,true):new MemoryStream();
                                    writing=false;
                                    using(output)
                                    using(var sha=SHA256.Create())
                                    using(wait.Token.Register(()=>response.Dispose()))
                                    using(var input=await response.Content.ReadAsStreamAsync().ConfigureAwait(false)){
                                        var buffer=new byte[65536];
                                        DateTime last=DateTime.MinValue;
                                        while(true){
                                            writing=false;
                                            wait.CancelAfter(TimeSpan.FromSeconds(asset?35:15));
                                            int n=await input.ReadAsync(buffer,0,buffer.Length,wait.Token).ConfigureAwait(false);
                                            if(n==0)break;
                                            bytes+=n;
                                            if(bytes>limit)return Fail("size");
                                            writing=asset;
                                            await output.WriteAsync(buffer,0,n,wait.Token).ConfigureAwait(false);
                                            if(asset){
                                                sha.TransformBlock(buffer,0,n,null,0);
                                                if((DateTime.UtcNow-last).TotalMilliseconds>=150){last=DateTime.UtcNow;progress?.Invoke(bytes);}
                                            }
                                        }
                                        wait.Token.ThrowIfCancellationRequested();
                                        if(!asset){
                                            var utf8=new UTF8Encoding(false,true);
                                            var data=((MemoryStream)output).ToArray();
                                            return new TransferResult{text=utf8.GetString(data),bytes=data.LongLength,
                                                hash=notice?BitConverter.ToString(sha.ComputeHash(data)).Replace("-","").ToLowerInvariant():null};
                                        }
                                        writing=true;
                                        if(bytes!=limit)return Fail("size");
                                        sha.TransformFinalBlock(new byte[0],0,0);
                                        computed=BitConverter.ToString(sha.Hash).Replace("-","").ToLowerInvariant();
                                        if(computed!=hash)return Fail("hash");
                                    }
                                    life.Token.ThrowIfCancellationRequested();
                                    mark(temp);
                                    life.Token.ThrowIfCancellationRequested();
                                    string published=Publish(temp,directory,name);
                                    temp=null;
                                    return new TransferResult{name=published,hash=computed,bytes=bytes};
                                }
                            }
                        }
                    }
                    return Fail("redirect");
                } catch(OperationCanceledException){return Fail(user.IsCancellationRequested?"cancelled":"timeout");}
                catch(DecoderFallbackException){return Fail("schema");}
                catch(Exception e){
                    if(user.IsCancellationRequested)return Fail("cancelled");
                    if(pending.IsCancellationRequested||life.IsCancellationRequested)return Fail("timeout");
                    return Fail(Error(e,writing));
                }
                finally{if(temp!=null)try{File.Delete(temp);}catch(IOException){}catch(UnauthorizedAccessException){}}
            }
        }
    }
}
