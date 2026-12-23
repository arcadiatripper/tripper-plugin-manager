using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace Tripper {
    // Only reviewed, first-party layouts are installable. A feed or UI message
    // can invalidate this recipe but cannot select code, paths or a new hash.
    internal sealed class PluginPackage {
        internal sealed class Part {
            internal readonly string Path,Hash;
            internal readonly int Size;
            internal Part(string path,int size,string hash){Path=path;Size=size;Hash=hash;}
        }
        internal static readonly PluginPackage SamplerBeta=new PluginPackage(
            "arcadiatripper/flipper-sampler","flipper","tripper","0.9.0","v0.9.0-beta",Sources.SamplerReleases,
            8206853,"160ec2658cf620200409d6f6b06bedf8c6cfffb9e73739508f702af796cf82d6",
            new[]{
                new Part("Contents/x86_64-win/flipper.vst3",19544064,"4cec796d1ca48bba05672d85e4d10e352384e0f8bdacb0597dd2fdc11badacf2"),
                new Part("Contents/Resources/moduleinfo.json",1081,"dcd62197d661de290f386e42b5e7dbc38c26c4766dd9a44ef3aa17d06d7c86ce"),
                new Part("Contents/Resources/LICENSE-AGPL.txt",34756,"2db15b9b7f9561c7dcd6ad14686c95e4b7d04370a8c65e2b6fd9077a1c869e7a"),
                new Part("Contents/Resources/LICENSE-MIT-source.txt",1914,"aea3e4dee9f7755d6f23709f22fbab79b0ae6cb98353d9dada6e45f6c5e2a09f"),
                new Part("Contents/Resources/THIRD_PARTY_NOTICES.txt",93240,"6b479c7b2ab93e50a19ee38e2c222e5a6aa74be19494b848680c7cb2f2447bcb")
            });
        internal readonly string Id,Name,Vendor,Number,Tag,Index,Hash,Bundle,Root;
        internal readonly int Size;
        internal readonly Uri Source;
        internal readonly Part[] Parts;
        internal string FileName {get{return Root+".zip";}}
        internal string ReleaseUrl {get{return "https://github.com/"+Id+"/releases/tag/"+Tag;}}
        PluginPackage(string id,string name,string vendor,string number,string tag,string index,int size,string hash,Part[] parts){
            Id=id;Name=name;Vendor=vendor;Number=number;Tag=tag;Index=index;Size=size;Hash=hash;Parts=parts;
            Bundle=name+".vst3";
            Root=name+"-"+tag.Substring(1)+"-Windows-x64";
            Source=new Uri("https://github.com/"+Id+"/releases/download/"+tag+"/"+FileName);
        }
        sealed class Release {
            public string tag_name {get;set;}
            public string html_url {get;set;}
            public bool? draft {get;set;}
            public bool? prerelease {get;set;}
            public Asset[] assets {get;set;}
        }
        sealed class Asset {
            public string name {get;set;}
            public string state {get;set;}
            public string browser_download_url {get;set;}
            public string digest {get;set;}
            public long size {get;set;}
        }
        // Compare against the publisher immediately before downloading. Never
        // silently replace a newer release with the bundled beta.
        internal bool Latest(string json){
            try{
                var releases=new JavaScriptSerializer{MaxJsonLength=1048576,RecursionLimit=32}.Deserialize<Release[]>(json);
                if(releases==null || releases.Length==0 || releases.Length>20)return false;
                var found=releases.Single(r=>r.tag_name==Tag);
                if(found.draft!=false || found.prerelease!=Tag.Contains("-") || found.html_url!=ReleaseUrl)return false;
                foreach(var r in releases){
                    if(r==found || r.draft==true)continue;
                    var m=Regex.Match(r.tag_name??"",@"\Av?([0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6})(?:[-+].*)?\z");
                    if(m.Success && new Version(m.Groups[1].Value)>=new Version(Number))return false;
                }
                var a=found.assets.Single(asset=>asset.name==FileName);
                return a.state=="uploaded" && a.browser_download_url==Source.AbsoluteUri &&
                    a.size==Size && String.Equals(a.digest,"sha256:"+Hash,StringComparison.OrdinalIgnoreCase);
            }catch(Exception){return false;}
        }
        internal static string Digest(byte[] data){
            using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(data)).Replace("-","").ToLowerInvariant();
        }
        internal static string FileDigest(string file){
            using(var input=File.OpenRead(file))
            using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
        }
        internal static byte[] ReadExactly(Stream input,int size){
            var data=new byte[size];
            int pos=0;
            while(pos<data.Length){
                int n=input.Read(data,pos,data.Length-pos);
                if(n==0)throw new InvalidDataException();
                pos+=n;
            }
            if(input.ReadByte()!=-1)throw new InvalidDataException();
            return data;
        }
        internal byte[] ReadDownload(string file){
            using(var input=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read)){
                if(input.Length!=Size)throw new InvalidDataException();
                return ReadExactly(input,Size);
            }
        }
        // Decompress only the fixed entries below. No archive path is ever
        // passed to a filesystem API. Both processes verify their own bytes.
        internal byte[][] Unpack(byte[] data){
            if(data==null || data.Length!=Size || Digest(data)!=Hash)throw new InvalidDataException();
            var files=new byte[Parts.Length][];
            var prefix=Root+"/"+Bundle+"/";
            using(var stream=new MemoryStream(data,false))
            using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
                if(zip.Entries.Count!=Parts.Length+4)throw new InvalidDataException();
                foreach(var name in new[]{"README.txt","LICENSE","LICENSE-AGPL.txt","THIRD_PARTY_NOTICES.txt"})
                    if(zip.GetEntry(Root+"/"+name)==null)throw new InvalidDataException();
                for(int i=0;i<Parts.Length;i++){
                    var part=Parts[i];
                    var entry=zip.GetEntry(prefix+part.Path);
                    if(entry==null || entry.Length!=part.Size || ((entry.ExternalAttributes>>16)&0xf000)!=0x8000 ||
                       (entry.ExternalAttributes&(int)FileAttributes.ReparsePoint)!=0)throw new InvalidDataException();
                    using(var input=entry.Open())files[i]=ReadExactly(input,part.Size);
                    if(Digest(files[i])!=part.Hash)throw new InvalidDataException();
                }
            }
            return files;
        }
    }
}
