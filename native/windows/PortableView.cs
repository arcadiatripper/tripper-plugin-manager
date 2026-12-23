using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Tripper {
    internal sealed partial class Manager {
        // Keep the original HTTPS origin (including localStorage) but never
        // resolve a request to a filesystem path or an external server.
        static void BindResources(CoreWebView2 core,CoreWebView2Environment environment){
            const string origin="https://"+Domain+"/";
            var types=new Dictionary<string,string>(StringComparer.Ordinal){
                {".html","text/html; charset=utf-8"},{".css","text/css; charset=utf-8"},
                {".js","text/javascript; charset=utf-8"},{".svg","image/svg+xml"},{".png","image/png"},{".woff2","font/woff2"}
            };
            const string prefix="tripper/ui/";
            var pages=typeof(Manager).Assembly.GetManifestResourceNames()
                .Where(key=>key.StartsWith(prefix,StringComparison.Ordinal)&&types.ContainsKey(Path.GetExtension(key)))
                .ToDictionary(key=>origin+key.Substring(prefix.Length),key=>key.Substring("tripper/".Length),StringComparer.Ordinal);
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested+=(sender,request)=>{
                if(request.Request.Method=="GET" && pages.TryGetValue(request.Request.Uri,out var name)){
                    var stream=new MemoryStream(Portable.Read(name),false);
                    request.Response=environment.CreateWebResourceResponse(stream,200,"OK","Content-Type: "+
                        types[Path.GetExtension(name)]+"\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
                }else request.Response=environment.CreateWebResourceResponse(null,404,"Not Found","");
            };
        }
        void ShowLicenses(){
            if(testing)return;
            using(var dialog=new Form{Text=Tr("출처 및 라이선스","Sources and licenses"),StartPosition=FormStartPosition.CenterParent,
                Size=new Size(700,510),MinimumSize=new Size(370,240),ShowInTaskbar=false,ShowIcon=false,MinimizeBox=false})
            using(var tabs=new TabControl{Dock=DockStyle.Fill}){
                foreach(var entry in new[]{
                    new[]{Tr("배포 정보","Notices"),"notices/NOTICES.md"},new[]{"LINE Seed KR","ui/assets/OFL.txt"},
                    new[]{"WebView2 License","notices/LICENSE.txt"},new[]{"WebView2 Notice","notices/NOTICE.txt"}}){
                    var page=new TabPage(entry[0]);
                    page.Controls.Add(new TextBox{Dock=DockStyle.Fill,ReadOnly=true,Multiline=true,WordWrap=true,
                        ScrollBars=ScrollBars.Vertical,Text=Portable.Text(entry[1]).Replace("\r\n","\n").Replace("\n","\r\n")});
                    tabs.TabPages.Add(page);
                }
                dialog.Controls.Add(tabs);
                dialog.ShowDialog(this);
            }
        }
    }
}
