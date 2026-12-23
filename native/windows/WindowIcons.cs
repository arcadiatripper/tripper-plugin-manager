using System;
using System.Runtime.InteropServices;

namespace Tripper {
    // The /win32icon resource is shared by Explorer, shortcuts and this form.
    // ExtractAssociatedIcon returns one bitmap. Loading it again at a smaller
    // size loses the hand-tuned dot grid on the title bar and HiDPI monitors.
    internal sealed class WindowIcons : IDisposable {
        const int SetIcon=0x0080;
        const uint ImageIcon=1;
        // Roslyn's /win32icon uses the Win32 IDI_APPLICATION group in this module.
        static readonly IntPtr Group=(IntPtr)32512;
        IntPtr small,large;

        [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]
        static extern IntPtr GetModuleHandle(string module);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)]
        static extern IntPtr LoadImage(IntPtr module,IntPtr id,uint type,int width,int height,uint flags);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)]
        static extern IntPtr SendMessage(IntPtr window,int message,IntPtr key,IntPtr value);
        [DllImport("user32.dll")]
        static extern bool DestroyIcon(IntPtr icon);

        internal void Apply(IntPtr window,int dpi){
            var module=GetModuleHandle(null);
            if(module==IntPtr.Zero)return;
            if(dpi<=0)dpi=96;
            int caption=(16*dpi+48)/96, task=(32*dpi+48)/96;
            Replace(window,module,caption,0,ref small);
            Replace(window,module,task,1,ref large);
        }
        static void Replace(IntPtr window,IntPtr module,int size,int slot,ref IntPtr current){
            var next=LoadImage(module,Group,ImageIcon,size,size,0);
            if(next==IntPtr.Zero)return;
            SendMessage(window,SetIcon,(IntPtr)slot,next);
            // WM_SETICON's return value can belong to WinForms. Only release our own copies.
            Release(ref current);
            current=next;
        }
        static void Release(ref IntPtr icon){
            if(icon!=IntPtr.Zero)DestroyIcon(icon);
            icon=IntPtr.Zero;
        }
        public void Dispose(){
            Release(ref small);
            Release(ref large);
        }
    }
}
