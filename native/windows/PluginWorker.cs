using System;
using System.Diagnostics;
using System.IO;
using System.IO.MemoryMappedFiles;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text.RegularExpressions;
using System.Windows.Forms;

namespace Tripper {
    // Launch the same shipped binary in a separate, one-operation mode. This
    // entry point runs before WinForms or WebView2. It neither reads settings
    // nor accepts a destination, URL, archive path, executable or user command.
    internal static class PluginWorker {
        internal const string Switch="--install-vst3";
        static string Channel(string operation){return @"Local\tripper-vst3-"+operation;}
        internal static bool Administrator(){
            using(var user=WindowsIdentity.GetCurrent())
                return new WindowsPrincipal(user).IsInRole(WindowsBuiltInRole.Administrator);
        }
        internal static bool Valid(string[] args){
            return args.Length==4 && args[0]==Switch && args[1]==PluginPackage.SamplerBeta.Name &&
                Guid.TryParseExact(args[2],"N",out _) &&
                (args[3]=="empty"||Regex.IsMatch(args[3]??"",@"\A[a-f0-9]{64}\z"));
        }
        internal static int Run(string[] args){
            try{
                if(!Valid(args))return (int)PluginCode.denied;
                if(!Administrator())return (int)PluginCode.denied;
                return (int)Receive(PluginInstall.Standard(PluginPackage.SamplerBeta),args);
            }catch(Exception e){return (int)PluginProblem.Classify(e);}
        }
        internal static PluginCode Receive(PluginInstall install,string[] args){
            if(!Valid(args))return PluginCode.denied;
            return install.Commit(ReadArchive(install.Product,args),args[3],args[2]);
        }
        internal static byte[] ReadArchive(PluginPackage package,string[] args){
            if(!Valid(args))throw new InvalidDataException();
            // Copy once into private memory. Commit hashes those same bytes before extraction.
            int size=package.Size;
            using(var shared=MemoryMappedFile.OpenExisting(Channel(args[2]),MemoryMappedFileRights.Read))
            using(var view=shared.CreateViewStream(0,size,MemoryMappedFileAccess.Read)){
                return PluginPackage.ReadExactly(view,size);
            }
        }
        internal static PluginCode Request(PluginPackage product,byte[] archive,string stamp,string operation,
            Action started,IntPtr owner
#if PLUGIN_INSTALL_TEST
            ,Func<ProcessStartInfo,Process> testLaunch=null
#endif
        ){
            var args=new[]{Switch,product.Name,operation,stamp};
            if(!Valid(args) || archive.Length!=product.Size)return PluginCode.denied;
            // A session-local, in-memory handoff works when the person approving
            // UAC is a different account. It never grants admin access to a profile.
            var security=new MemoryMappedFileSecurity();
            using(var user=WindowsIdentity.GetCurrent()){
                security.AddAccessRule(new AccessRule<MemoryMappedFileRights>(user.User,MemoryMappedFileRights.ReadWrite,AccessControlType.Allow));
            }
            security.AddAccessRule(new AccessRule<MemoryMappedFileRights>(
                new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid,null),
                MemoryMappedFileRights.Read,AccessControlType.Allow));
            using(var shared=MemoryMappedFile.CreateNew(Channel(operation),archive.Length,MemoryMappedFileAccess.ReadWrite,
                MemoryMappedFileOptions.None,security,HandleInheritability.None)){
                using(var output=shared.CreateViewStream(0,archive.Length,MemoryMappedFileAccess.Write))
                    output.Write(archive,0,archive.Length);
                var request=new ProcessStartInfo(Application.ExecutablePath,String.Join(" ",args)){
                    UseShellExecute=true,Verb="runas",WorkingDirectory=Environment.SystemDirectory,
                    ErrorDialogParentHandle=owner
                };
                try{
#if PLUGIN_INSTALL_TEST
                    using(var helper=testLaunch!=null?testLaunch(request):Process.Start(request)){
#else
                    using(var helper=Process.Start(request)){
#endif
                        if(helper==null)return PluginCode.failed;
                        started();
                        helper.WaitForExit();
                        int code=helper.ExitCode;
                        return Enum.IsDefined(typeof(PluginCode),code)?(PluginCode)code:PluginCode.failed;
                    }
                }catch(Exception e){return PluginProblem.Classify(e);}
            }
        }
    }
}
