// Windows-only acceptance tests run by windows-icons.ps1 against the packaged executable.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class ManagerIconChecks {
    [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern IntPtr LoadLibraryEx(string path,IntPtr file,int flags);
    [DllImport("kernel32")] static extern bool FreeLibrary(IntPtr module);
    [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern IntPtr FindResource(IntPtr module,IntPtr name,IntPtr type);
    [DllImport("kernel32")] static extern int SizeofResource(IntPtr module,IntPtr resource);
    [DllImport("kernel32")] static extern IntPtr LoadResource(IntPtr module,IntPtr resource);
    [DllImport("kernel32")] static extern IntPtr LockResource(IntPtr resource);
    [DllImport("user32")] static extern IntPtr CreateIconFromResourceEx(byte[] data,int length,bool icon,uint version,int w,int h,uint flags);
    [DllImport("user32")] static extern bool DestroyIcon(IntPtr icon);
    [DllImport("user32")] static extern bool GetIconInfo(IntPtr icon,out IconInfo info);
    [DllImport("gdi32")] static extern bool DeleteObject(IntPtr handle);
    [DllImport("gdi32", CharSet=CharSet.Unicode)] static extern int GetObject(IntPtr bitmap,int size,byte[] info);
    [DllImport("gdi32")] static extern int GetDIBits(IntPtr dc,IntPtr image,uint first,int count,byte[] pixels,byte[] header,uint usage);
    [DllImport("user32")] static extern IntPtr GetDC(IntPtr window);
    [DllImport("user32")] static extern int ReleaseDC(IntPtr window,IntPtr dc);
    [DllImport("shell32", CharSet=CharSet.Unicode)] static extern int SHDefExtractIcon(string file,int index,uint flags,out IntPtr large,IntPtr small,uint size);
    [DllImport("shell32", CharSet=CharSet.Unicode)] static extern IntPtr SHGetFileInfo(string file,uint attributes,out FileInfoNative info,uint size,uint flags);
    [StructLayout(LayoutKind.Sequential)]
    struct IconInfo { public int Icon,X,Y; public IntPtr Mask,Color; }
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct FileInfoNative {
        public IntPtr Icon;
        public int Index;
        public uint Attributes;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)] public string Display;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=80)] public string Type;
    }
    delegate bool EnumProc(IntPtr window,IntPtr state);
    [DllImport("user32")] static extern bool EnumWindows(EnumProc callback,IntPtr state);
    [DllImport("user32")] static extern int GetWindowThreadProcessId(IntPtr window,out int process);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window,StringBuilder title,int size);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr window,int message,IntPtr slot,IntPtr dpi,uint flags,uint timeout,out IntPtr value);
    [DllImport("user32")] static extern uint GetDpiForWindow(IntPtr window);

    static void Expect(bool ok,string test){if(!ok)throw new InvalidDataException(test);}
    static byte[] Resource(IntPtr module,int type,int id){
        IntPtr item=FindResource(module,(IntPtr)id,(IntPtr)type);
        Expect(item!=IntPtr.Zero,"Missing native icon resource "+type+"/"+id);
        int n=SizeofResource(module,item);
        Expect(n>0&&n<=4*1024*1024,"Resource length");
        IntPtr data=LockResource(LoadResource(module,item));
        Expect(data!=IntPtr.Zero,"Access to icon data");
        var blob=new byte[n];
        Marshal.Copy(data,blob,0,n);
        return blob;
    }
    // Compare decoded pixels including alpha. Always release GDI bitmaps returned by GetIconInfo.
    static byte[] Pixels(IntPtr icon,out int size){
        IconInfo info;
        Expect(icon!=IntPtr.Zero,"Missing icon handle");
        Expect(GetIconInfo(icon,out info),"GetIconInfo");
        var dc=GetDC(IntPtr.Zero);
        try{
            var bm=new byte[32];
            Expect(GetObject(info.Color,bm.Length,bm)>0,"Icon colour bitmap");
            size=BitConverter.ToInt32(bm,4);
            Expect(size==BitConverter.ToInt32(bm,8)&&size>=8&&size<=512,"Square bitmap");
            var header=new byte[40];
            Buffer.BlockCopy(new[]{40,size,-size,0x00200001},0,header,0,16);
            byte[] pixels=new byte[4*size*size];
            Expect(GetDIBits(dc,info.Color,0,size,pixels,header,0)==size,"Read 32-bit bitmap");
            return pixels;
        }finally{
            ReleaseDC(IntPtr.Zero,dc);
            if(info.Mask!=IntPtr.Zero)DeleteObject(info.Mask);
            if(info.Color!=IntPtr.Zero)DeleteObject(info.Color);
        }
    }
    static byte[] Decode(byte[] png,int requested){
        IntPtr icon=CreateIconFromResourceEx(png,png.Length,true,0x30000,requested,requested,0);
        try{
            int n;
            var pixels=Pixels(icon,out n);
            Expect(n==requested,"Decoder size");
            return pixels;
        }finally{if(icon!=IntPtr.Zero)DestroyIcon(icon);}
    }
    static Dictionary<int,byte[]> Embedded(string exe,string ico){
        var map=new Dictionary<int,byte[]>();
        var data=File.ReadAllBytes(ico);
        var module=LoadLibraryEx(exe,IntPtr.Zero,0x22); // resources only
        Expect(module!=IntPtr.Zero,"Open executable as data");
        try{
            byte[] group=Resource(module,14,32512);
            int count=BitConverter.ToUInt16(group,4);
            Expect(count==BitConverter.ToUInt16(data,4)&&count>=10&&group.Length==6+14*count,"Icon directory");
            for(int i=0;i<count;i++){
                int a=6+i*16,b=6+i*14;
                int n=data[a]==0?256:data[a];
                Expect(data[a]==data[a+1]&&group[b]==data[a]&&group[b+1]==data[a+1],"Dimensions "+n);
                byte[] png=Resource(module,3,BitConverter.ToUInt16(group,b+12));
                int offset=BitConverter.ToInt32(data,a+12);
                Expect(png.Length==BitConverter.ToInt32(data,a+8)&&png.SequenceEqual(data.Skip(offset).Take(png.Length)),"Embedded bytes "+n);
                map.Add(n,Decode(png,n));
            }
            for(int scale=4;scale<=16;scale++)foreach(int basis in new[]{16,24,32}){
                int size=scale*basis/4;
                Expect(map.ContainsKey(size),"Required size "+size);
            }
            Expect(map.ContainsKey(256),"Explorer 256px image");
            Console.WriteLine("PASS all "+count+" ICO images are byte-identical in the executable");
            return map;
        }finally{FreeLibrary(module);}
    }
    static void Compare(Dictionary<int,byte[]> expected,string report,string name,IntPtr icon,int requested=0,bool overlay=false){
        int n;
        var pixels=Pixels(icon,out n);
        if(requested!=0)Expect(n==requested,name+" requested "+requested+" but got "+n);
        if(!String.IsNullOrEmpty(report))File.WriteAllBytes(Path.Combine(report,name+"-"+n+".bgra"),pixels);
        Expect(expected.ContainsKey(n),name+" unknown pixel size "+n);
        var source=expected[n];
        int changed=0;
        bool imageList=name=="explorer"||name=="shortcut";
        for(int i=0;i<pixels.Length;i+=4){
            // The shell can superimpose its shortcut marker over the lower left corner.
            int pixel=i/4;
            if(overlay&&pixel%n<n*.6&&pixel/n>=n*.4)continue;
            // The shell image list round-trips straight-alpha colour through
            // premultiplication. Bound error in displayed colour, never in alpha.
            int a=pixels[i+3];
            if(a!=source[i+3])changed++;
            for(int c=i;c<i+3;c++){
                int delta=Math.Abs(pixels[c]-source[c]);
                if(imageList?delta*a>2*255:delta!=0)changed++;
            }
        }
        Expect(changed==0,name+" "+n+"px changed "+changed+" channels");
        if(name!="extract"&&name!="dpi")Console.WriteLine("PASS "+name+" "+n+"px");
    }
    public static void CheckShell(string exe,string ico,string link,string report){
        var expected=Embedded(exe,ico);
        foreach(int size in expected.Keys){
            IntPtr icon;
            int status=SHDefExtractIcon(exe,0,0,out icon,IntPtr.Zero,(uint)size);
            try{
                Expect(status==0,"Shell extraction "+size);
                Compare(expected,report,"extract",icon,size);
            }finally{if(icon!=IntPtr.Zero)DestroyIcon(icon);}
        }
        Console.WriteLine("PASS Windows shell extraction at every native size");
        foreach(string file in new[]{exe,link}){
            if(String.IsNullOrEmpty(file))continue;
            foreach(uint small in new uint[]{0,1}){
                FileInfoNative info;
                var ok=SHGetFileInfo(file,0,out info,(uint)Marshal.SizeOf(typeof(FileInfoNative)),0x100|small);
                try{
                    Expect(ok!=IntPtr.Zero,"Shell file icon");
                    Compare(expected,report,file==exe?"explorer":"shortcut",info.Icon,0,file==link);
                }finally{if(info.Icon!=IntPtr.Zero)DestroyIcon(info.Icon);}
            }
        }
    }
    static IntPtr MainWindow(int processId){
        IntPtr result=IntPtr.Zero;
        EnumWindows((window,state)=>{
            int id;
            GetWindowThreadProcessId(window,out id);
            if(id!=processId)return true;
            var title=new StringBuilder(80);
            GetWindowText(window,title,title.Capacity);
            if(title.ToString()!="tripper plugin manager")return true;
            result=window;
            return false;
        },IntPtr.Zero);
        return result;
    }
    static void CheckHandles(Dictionary<int,byte[]> expected,IntPtr window,int dpi,string report,bool quiet){
        for(int slot=0;slot<2;slot++){
            IntPtr icon;
            Expect(SendMessageTimeout(window,0x007F,(IntPtr)slot,(IntPtr)dpi,2,3000,out icon)!=IntPtr.Zero,"WM_GETICON");
            Compare(expected,report,quiet?"dpi":slot==0?"caption":"task",icon,(16*(slot+1)*dpi+48)/96);
        }
    }
    public static void CheckWindow(string exe,string ico,string report){
        var expected=Embedded(exe,ico);
        using(var process=Process.Start(new ProcessStartInfo(exe,"--test"){
            WorkingDirectory=Path.GetDirectoryName(exe),UseShellExecute=true,WindowStyle=ProcessWindowStyle.Hidden
        })){
            try{
                var timer=Stopwatch.StartNew();
                IntPtr window=IntPtr.Zero;
                do{
                    if(process.HasExited)break;
                    window=MainWindow(process.Id);
                    if(window==IntPtr.Zero)Thread.Sleep(20);
                }while(window==IntPtr.Zero&&timer.ElapsedMilliseconds<18000);
                Expect(window!=IntPtr.Zero,"Application window not found");
                Thread.Sleep(120);
                var dpi=GetDpiForWindow(window);
                Console.WriteLine("Window DPI "+dpi);
                CheckHandles(expected,window,(int)dpi,report,false);
            }finally{
                Expect(process.WaitForExit(60000),"WebView2 timed out");
                Expect(process.ExitCode==0,"WebView2 smoke test failed "+process.ExitCode);
            }
        }
        Console.WriteLine("PASS WebView2 smoke test in disposable profile");
    }
#if ICON_DPI
    // In the isolated test host, exercise the same Form and its real WM_DPICHANGED
    // handler without changing Windows display settings or creating a WebView profile.
    [StructLayout(LayoutKind.Sequential)]
    struct SuggestedBounds { public int X,Y,Right,Bottom; }
    [DllImport("user32",CharSet=CharSet.Unicode)]
    static extern IntPtr SendMessage(IntPtr window,int message,IntPtr dpi,ref SuggestedBounds rectangle);
    [DllImport("user32")] static extern uint GetGuiResources(IntPtr proc,uint kind);
    [STAThread]
    public static int Main(string[] args){
        using(var runtime=Tripper.Portable.Open())return CheckScale(args,runtime.DirectoryName);
    }
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static int CheckScale(string[] args,string loader){
        try {
            Microsoft.Web.WebView2.Core.CoreWebView2Environment.SetLoaderDllFolderPath(loader);
            System.Windows.Forms.Application.EnableVisualStyles();
            System.Windows.Forms.Application.SetCompatibleTextRenderingDefault(false);
            var images=Embedded(System.Windows.Forms.Application.ExecutablePath,args[0]);
            using(var process=Process.GetCurrentProcess())
            using(var form=new Tripper.Manager(true,false)){
                var window=form.Handle;
                int initial=form.DeviceDpi;
                CheckHandles(images,window,initial,null,true);
                uint objects=0;
                // Include the first return from 400% to 100% in the warm-up.
                // WinForms lazily allocates USER objects on that transition even
                // when no icons are installed. Compare equal complete round trips.
                for(int pass=0;pass<=6;pass++){
                    for(int step=1;step<=13;step++){
                        int i=4+step%13;
                        int dpi=i*24;
                        var bounds=new SuggestedBounds{X=0,Y=0,Right=i*230,Bottom=i*160};
                        SendMessage(form.Handle,0x02E0,(IntPtr)((dpi<<16)|dpi),ref bounds);
                        Expect(form.DeviceDpi==dpi,"Expected DPI "+dpi+", got "+form.DeviceDpi);
                        CheckHandles(images,form.Handle,dpi,null,true);
                    }
                    System.Windows.Forms.Application.DoEvents();
                    uint now=GetGuiResources(process.Handle,1);
                    Expect(now>0,"GetGuiResources");
                    if(pass==0)objects=now;
                    else Expect(now<=objects+2,"Unexpected USER object growth "+objects+" -> "+now);
                }
                Console.WriteLine("PASS 13 DPI values from 100% to 400%, 6 cycles after warm-up with stable USER resources");
            }
            return 0;
        }catch(Exception ex){Console.Error.WriteLine(ex.ToString());return 1;}
    }
#endif
}
