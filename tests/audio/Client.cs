using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Tripper;
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

internal static class LabClient {
    // The desktop transport and scanner, run without the UI. Never opens a plug-in or an installer.
    internal static int Main(string[] args){
        Console.OutputEncoding=new UTF8Encoding(false);
        var json=new JavaScriptSerializer();
        if(args.Length==2 && args[0]=="names"){
            var files=json.Deserialize<string[][]>(File.ReadAllText(args[1]));
            int bad=0;
            foreach(var pair in files){
                if(Sources.FileName(new Uri(pair[0]))!=pair[1]){
                    Console.Error.WriteLine("Unexpected Windows file name: "+pair[1]);
                    bad++;
                }
            }
            if(bad!=0 || files.Length==0)return 6;
            Console.WriteLine("PASS {0} Windows download names agree with the desktop client",files.Length);
            return 0;
        }
        if(args.Length==2 && args[0]=="scan"){
            var inventory=new Inventory();
            var dirs=new[]{Path.GetFullPath(args[1])};
            inventory.Scan(dirs,dirs);
            Console.WriteLine(json.Serialize(new{items=inventory.Items,warnings=inventory.Warnings}));
            return 0;
        }
        if(args.Length!=5 || args[0]!="get")return 2;
        var url=new Uri(args[1]);
        var size=long.Parse(args[2]);
        if(Sources.FileName(url)==null || size<=0 || size>=200000000)return 3;
        string dir=Path.GetFullPath(args[4]);
        Directory.CreateDirectory(dir);
        using(var c=Transfer.Client()){
            int progress=0;
            var result=new Transfer(c).Fetch(url,size,args[3],dir,_=>progress++,CancellationToken.None).GetAwaiter().GetResult();
            if(result.error!=null){Console.Error.WriteLine(result.error);return 4;}
            if(progress<1 || result.name!=Sources.FileName(url) || result.hash!=args[3] || result.bytes!=size ||
               !Transfer.InternetMarked(Path.Combine(dir,result.name)))return 5;
            Console.WriteLine(json.Serialize(new{result.name,result.bytes,result.hash,progress,marked=true}));
            return 0;
        }
    }
}
