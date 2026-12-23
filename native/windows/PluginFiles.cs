using System;
using System.IO;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace Tripper {
    // A fresh set of leases is acquired independently on either side of UAC.
    // Hold directory handles without sharing DELETE while writing below them.
    internal sealed class PluginFiles : IDisposable {
        const uint AddDirectory=4,ReadAttributes=128,DeleteAccess=0x10000;
        const uint OpenDirectory=0x02000000,OpenReparsePoint=0x00200000;
        const FileAttributes Unsafe=FileAttributes.ReparsePoint|FileAttributes.Offline;
        readonly List<SafeFileHandle> leases=new List<SafeFileHandle>();

        [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
        static extern SafeFileHandle CreateFile(string path,uint access,FileShare share,IntPtr security,
            FileMode disposition,uint flags,IntPtr template);
        [DllImport("kernel32.dll",SetLastError=true)]
        static extern bool GetFileInformationByHandleEx(SafeFileHandle handle,int infoClass,out AttributeTag info,uint size);
        [StructLayout(LayoutKind.Sequential)]
        struct AttributeTag {public FileAttributes Attributes;public uint Tag;}

        internal static bool Exists(string path,bool directory){
            FileAttributes attrs;
            try{attrs=File.GetAttributes(path);}
            catch(FileNotFoundException){return false;}
            catch(DirectoryNotFoundException){return false;}
            if((attrs&Unsafe)!=0 || ((attrs&FileAttributes.Directory)!=0)!=directory)throw new PluginProblem(PluginCode.conflict);
            return true;
        }
        internal static void ValidateRoot(string path){
            if(!Path.IsPathRooted(path)||path.StartsWith(@"\\",StringComparison.Ordinal)||path.Length<4 ||
                Path.GetFullPath(path)!=path)throw new PluginProblem(PluginCode.conflict);
            for(var part=new DirectoryInfo(path);part!=null;part=part.Parent)
                if(!Exists(part.FullName,true))throw new PluginProblem(PluginCode.conflict);
        }
        internal void Hold(string path,bool create){
            if(!Exists(path,true)){
                if(!create)throw new PluginProblem(PluginCode.conflict);
                Directory.CreateDirectory(path);
            }
            var handle=CreateFile(path,ReadAttributes,FileShare.ReadWrite,IntPtr.Zero,FileMode.Open,
                OpenDirectory|OpenReparsePoint,IntPtr.Zero);
            leases.Add(handle);
            if(handle.IsInvalid)throw new Win32Exception(Marshal.GetLastWin32Error());
            if(!GetFileInformationByHandleEx(handle,9,out var info,8))throw new Win32Exception(Marshal.GetLastWin32Error());
            if((info.Attributes&(Unsafe|FileAttributes.Directory))!=FileAttributes.Directory)
                throw new PluginProblem(PluginCode.conflict);
        }
        public void Dispose(){
            foreach(var handle in leases)handle.Dispose();
            leases.Clear();
        }
        internal static bool Writable(string path,bool replacing=false){
            using(var handle=CreateFile(path,replacing?DeleteAccess:AddDirectory,FileShare.ReadWrite|FileShare.Delete,
                IntPtr.Zero,FileMode.Open,OpenDirectory|OpenReparsePoint,IntPtr.Zero)){
                if(!handle.IsInvalid)return true;
                int error=Marshal.GetLastWin32Error();
                if(error==5 || error==1314)return false;
                throw new Win32Exception(error);
            }
        }
        // Restart Manager is queried for file users. Never ask it to stop or restart anything.
        [DllImport("rstrtmgr.dll",CharSet=CharSet.Unicode)]
        static extern int RmStartSession(out uint session,uint flags,StringBuilder key);
        [DllImport("rstrtmgr.dll",CharSet=CharSet.Unicode)]
        static extern int RmRegisterResources(uint session,uint count,string[] files,uint apps,IntPtr list,uint services,IntPtr names);
        [DllImport("rstrtmgr.dll")]
        static extern int RmGetList(uint session,out uint needed,ref uint count,IntPtr list,out uint reasons);
        [DllImport("rstrtmgr.dll")]
        static extern int RmEndSession(uint session);
        internal static void RequireIdle(string[] files){
            foreach(string file in files){
                // Catch exclusive file handles as well as plug-ins mapped by a host.
                using(File.Open(file,FileMode.Open,FileAccess.Read,FileShare.None)){}
            }
            if(RmStartSession(out uint session,0,new StringBuilder(33))!=0)throw new PluginProblem(PluginCode.busy);
            try{
                if(RmRegisterResources(session,(uint)files.Length,files,0,IntPtr.Zero,0,IntPtr.Zero)!=0)
                    throw new PluginProblem(PluginCode.busy);
                uint count=0;
                int result=RmGetList(session,out uint needed,ref count,IntPtr.Zero,out uint reasons);
                if(result==234 || needed!=0)throw new PluginProblem(PluginCode.inUse);
                if(result!=0)throw new PluginProblem(PluginCode.busy);
            }finally{RmEndSession(session);}
        }
    }
}
