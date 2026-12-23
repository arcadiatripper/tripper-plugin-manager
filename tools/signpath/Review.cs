// Offline reader. Never loads or executes the EXE or any bundled assembly.
using System.Diagnostics;
using System.IO.Compression;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

static class Review {
    const string Product = "tripper plugin manager";
    const string Sdk = "microsoft.web.webview2.1.0.4402.50.nupkg";
    const string Framework = "microsoft.netframework.referenceassemblies.net48.1.0.3.nupkg";
    const string SdkHash = "ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b";
    const string FrameworkHash = "8a7e348538e7eb91351696911689f49e3d4f63f8bab517432bbe159b8b1104a2";

    static string Digest(byte[] bytes)=>Convert.ToHexStringLower(SHA256.HashData(bytes));
    static void Check(bool ok,string message){
        if(!ok)throw new InvalidDataException(message);
    }
    static byte[] Input(string name,int limit=33554432){
        var item=new FileInfo(name);
        Check(item.Exists && item.LinkTarget==null && item.Length>0 && item.Length<=limit,"Check regular file "+item.Name);
        return File.ReadAllBytes(name);
    }
    static string Field(string file,string pattern){
        var m=Regex.Match(File.ReadAllText(file),pattern);
        Check(m.Success,"Missing version data in "+file);
        return m.Groups[1].Value;
    }
    static byte[] Resource(PEReader pe,ManifestResource entry,int expected){
        Check(entry.Implementation.IsNil,"External resource");
        var dir=pe.PEHeaders.CorHeader!.ResourcesDirectory;
        int offset=checked((int)entry.Offset);
        var block=pe.GetSectionData(checked(dir.RelativeVirtualAddress+offset)).GetReader();
        int length=block.ReadInt32();
        Check(length>0&&length<=dir.Size-offset-4,"Invalid embedded size");
        using var stream=new GZipStream(new MemoryStream(block.ReadBytes(length)),CompressionMode.Decompress);
        var bytes=new byte[expected];
        stream.ReadExactly(bytes);
        Check(stream.ReadByte()==-1,"Resource has changed size");
        return bytes;
    }
    // Independent inventory. Any addition has to receive an explicit classification.
    static Dictionary<string,(string source,string scope)> Inputs(){
        var entries=new Dictionary<string,(string,string)>(StringComparer.Ordinal);
        foreach(string file in new[]{"index.html","style.css","core.js","app.js","boot.js","panels.js","report.js","transfers.js"})
            entries.Add("ui/"+file,(file,"manager"));
        foreach(string file in new[]{"tripper.svg","flipper.png"})
            entries.Add("ui/assets/"+file,("assets/"+file,"brand"));
        foreach(string file in new[]{"LINESeedKR-Bd.woff2","LINESeedKR-Rg.woff2","OFL.txt"})
            entries.Add("ui/assets/"+file,("assets/"+file,"font-OFL-1.1"));
        entries.Add("ui/assets/catalog.js",("assets/catalog.js","registry-and-release-data"));
        entries.Add("ui/assets/catalog-ko.js",("assets/catalog-ko.js","localized-summaries"));
        entries.Add("notices/NOTICES.md",("docs/NOTICES.md","manager-notices"));
        entries.Add("app.config",("native/windows/tripper plugin manager.exe.config","manager"));
        foreach(string name in new[]{"Core","WinForms"}){
            string dll="Microsoft.Web.WebView2."+name+".dll";
            entries.Add(dll,("lib/net462/"+dll,"WebView2-SDK"));
        }
        entries.Add("WebView2Loader.dll",("runtimes/win-x64/native/WebView2Loader.dll","WebView2-SDK"));
        foreach(string name in new[]{"NOTICE.txt","LICENSE.txt"})entries.Add("notices/"+name,(name,"WebView2-SDK"));
        return entries;
    }
    static string[] Sections(PEReader pe){
        var entries=pe.PEHeaders.SectionHeaders;
        return entries.Select(s=>s.Name+":"+s.VirtualAddress+":"+s.VirtualSize+":"+s.SectionCharacteristics+":"+
            Digest(pe.GetEntireImage().GetContent(s.PointerToRawData,s.SizeOfRawData).ToArray())).ToArray();
    }
    static object[] FrameworkReferences(byte[] package){
        using var zip=new ZipArchive(new MemoryStream(package),ZipArchiveMode.Read);
        string[] names={"mscorlib","System","System.Core","System.Drawing","System.IO.Compression","System.Net.Http",
            "System.Web","System.Web.Extensions","System.Windows.Forms","System.Xml","System.Configuration","System.Runtime.Serialization"};
        return names.Select(name=>{
            string path="build/.NETFramework/v4.8/"+name+".dll";
            byte[] reference=Input("build/"+FrameworkHash+"/"+path);
            var part=zip.Entries.Single(x=>x.FullName==path);
            Check(part.Length==reference.Length,"Reference size changed: "+name);
            using var stream=part.Open();
            var bytes=new byte[reference.Length];
            stream.ReadExactly(bytes);
            Check(bytes.SequenceEqual(reference),"Extracted reference changed: "+name);
            return (object)new{path,sha256=Digest(reference)};
        }).ToArray();
    }
    static int Main(string[] args){
        try{
            Check(args.Length==3,"Usage: Review EXE UNSIGNED_REFERENCE REPORT");
            var version=Field("native/windows/ManagerUpdate.cs","CurrentVersion = \"([0-9.]+)\";");
            var build=Field("native/windows/ManagerUpdate.cs",@"CurrentBuild = (\d+);");
            string name="tripper-plugin-manager-"+version+"-Windows-x64.exe";
            Check(Path.GetFileName(args[0])==name && Path.GetFileName(args[1])==name,"Unexpected package name");
            var image=Input(args[0]);
            var reference=Input(args[1]);
            using var pe=new PEReader(new MemoryStream(image));
            using var before=new PEReader(new MemoryStream(reference));
            Check(pe.PEHeaders.CoffHeader.Machine==Machine.Amd64 && pe.PEHeaders.PEHeader?.Subsystem==Subsystem.WindowsGui,"Expected x64 GUI");
            Check(pe.PEHeaders.PEHeader!.ResourceTableDirectory.Size>10000,"Missing native resources");
            var info=FileVersionInfo.GetVersionInfo(Path.GetFullPath(args[0]));
            Check(info.ProductName==Product && info.FileDescription==Product && info.CompanyName=="tripper" &&
                info.ProductVersion==version+"."+build && info.FileVersion==info.ProductVersion &&
                info.OriginalFilename==Product+".exe","Windows version resource mismatch");
            var md=pe.GetMetadataReader();
            Check(md.GetString(md.GetAssemblyDefinition().Name)==Product&&md.GetAssemblyDefinition().Version.ToString()==version+".0",
                  "Assembly identity mismatch");
            var sections=Sections(pe);
            Check(sections.SequenceEqual(Sections(before)),"Executable sections differ from the approved unsigned image");

            var sdk=Input("build/tmp/nuget/"+Sdk,160*1024*1024);
            var framework=Input("build/tmp/nuget/"+Framework,160*1024*1024);
            Check(Digest(sdk)==SdkHash&&Digest(framework)==FrameworkHash,"Unexpected NuGet inputs");
            using var zip=new ZipArchive(new MemoryStream(sdk),ZipArchiveMode.Read);
            var resources=md.ManifestResources.Select(r=>md.GetManifestResource(r)).ToDictionary(r=>md.GetString(r.Name),StringComparer.Ordinal);
            var entries=Inputs();
            Check(entries.Count==22 && resources.Count==entries.Count,"Unreviewed resource list");
            var inventory=new List<object>();
            foreach(var pair in entries.OrderBy(x=>x.Key,StringComparer.Ordinal)){
                var (source,scope)=pair.Value;
                string id="tripper/"+pair.Key;
                var entry=resources[id];
                bool fromSdk=scope=="WebView2-SDK";
                byte[] original;
                if(fromSdk){
                    var part=zip.Entries.Single(x=>x.FullName==source);
                    using var stream=part.Open();
                    original=new byte[checked((int)part.Length)];
                    stream.ReadExactly(original);
                    Check(original.SequenceEqual(Input("build/"+SdkHash+"/"+source)),"Extracted SDK changed: "+source);
                }else original=Input(source);
                var bytes=Resource(pe,entry,original.Length);
                Check(bytes.SequenceEqual(original),"Does not match source bytes: "+id);
                inventory.Add(new{id,source=(fromSdk?Sdk+"!/":"")+source,scope,bytes=bytes.Length,sha256=Digest(bytes)});
            }
            var report=new{
                name,info.ProductName,info.ProductVersion,info.FileVersion,info.OriginalFilename,info.CompanyName,
                architecture="x64",bytes=image.Length,sha256=Digest(image),unsigned_sha256=Digest(reference),
                sections,icon_sha256=Digest(Input("native/windows/Tripper.ico")),manifest_sha256=Digest(Input("native/windows/app.manifest")),
                packages=new[]{new{name=Sdk,sha256=SdkHash},new{name=Framework,sha256=FrameworkHash}},
                build_only_references=FrameworkReferences(framework),
                resources=inventory
            };
            using var output=new FileStream(args[2],FileMode.CreateNew,FileAccess.Write,FileShare.None);
            JsonSerializer.Serialize(output,report,new JsonSerializerOptions{WriteIndented=true});
            Console.WriteLine("PASS Windows metadata, PE section comparison, pinned NuGet packages and all 22 embedded resources");
            return 0;
        }catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}
    }
}
