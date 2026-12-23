// Interactive verification only. Never install, create a directory, or modify a file.
using System;
using Tripper;
internal static class PluginConsent {
    [STAThread]
    static int Main(string[] args){
        try{
            var product=PluginPackage.SamplerBeta;
            if(PluginWorker.Valid(args)){
                if(!PluginWorker.Administrator())return 74;
                var bytes=PluginWorker.ReadArchive(product,args);
                return product.Unpack(bytes).Length==5?0:75;
            }
            if(args.Length!=2||PluginWorker.Administrator()||(args[0]!="cancel"&&args[0]!="approve"))return 76;
            var archive=product.ReadDownload(args[1]);
            product.Unpack(archive);
            bool started=false;
            var result=PluginWorker.Request(product,archive,"empty",Guid.NewGuid().ToString("N"),()=>started=true,IntPtr.Zero);
            Console.WriteLine("UAC result {0}, child started = {1}",result,started);
            bool good=args[0]=="cancel"?(!started&&result==PluginCode.cancelled):(started&&result==PluginCode.success);
            if(!good)return 77;
            Console.WriteLine(started?"PASS administrator token, standard UAC launch and 5 verified files in memory":"PASS Windows cancellation before child launch");
            return 0;
        }catch(Exception e){Console.Error.WriteLine(e);return 78;}
    }
}
