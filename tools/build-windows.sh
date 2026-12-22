#!/bin/sh
# Cross-compile a Windows x64 app with Roslyn and Microsoft's .NET Framework reference assemblies.
set -eu
cd "$(dirname "$0")/.."
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1 DOTNET_CLI_HOME="$PWD/build/tmp" DOTNET_NOLOGO=1
if [ -f "build/tmp/.dotnet/dotnet" ]; then dotnet="build/tmp/.dotnet/dotnet";else dotnet=$(command -v dotnet);fi
csc=$("$dotnet" --list-sdks | tail -1 | sed -E 's/^([^ ]+) \[(.*)\]$/\2\/\1\/Roslyn\/bincore\/csc.dll/')
nuget=build/tmp/nuget
refPackage="$nuget/microsoft.netframework.referenceassemblies.net48.1.0.3.nupkg"
webPackage="$nuget/microsoft.web.webview2.1.0.4402.50.nupkg"
mkdir -p "$nuget" build/wv build/refs
verify(){
 path="$1"
 digest="$2"
 if [ ! -e "$path" ]; then
   pkg=$(basename "$path")
   if [ "$path" = "$refPackage" ]; then id=microsoft.netframework.referenceassemblies.net48; v=1.0.3
   else id=microsoft.web.webview2; v=1.0.4402.50; fi
   curl -fsSL "https://api.nuget.org/v3-flatcontainer/$id/$v/$pkg" -o "$path"
 fi
 echo "$digest  $path" | shasum -a 256 -c -
}
verify "$refPackage" 8a7e348538e7eb91351696911689f49e3d4f63f8bab517432bbe159b8b1104a2
verify "$webPackage" ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b
unzip -qo "$refPackage" -d build/refs
unzip -qo "$webPackage" -d build/wv
ref="build/refs/build/.NETFramework/v4.8"
web="build/wv/lib/net462"
target="build/windows"
stage=$(mktemp -d "build/win-stage.XXXXXX")
mkdir -p "$stage/ui/assets" "$stage/notices"
set -- "/r:$ref/mscorlib.dll"
for lib in System System.Core System.Drawing System.IO.Compression System.Net.Http System.Web System.Web.Extensions System.Windows.Forms System.Xml System.Configuration System.Runtime.Serialization; do
  set -- "$@" "/r:$ref/$lib.dll"
done
for lib in Core WinForms; do
  dll="$web/Microsoft.Web.WebView2.$lib.dll"
  set -- "$@" "/r:$dll"
  cp "$dll" "$stage/"
done
"$dotnet" "$csc" /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /platform:x64 \
  /target:winexe /out:"$stage/tripper plugin manager.exe" /win32icon:native/windows/Tripper.ico /win32manifest:native/windows/app.manifest \
  "$@" native/windows/*.cs
cp "native/windows/tripper plugin manager.exe.config" build/wv/runtimes/win-x64/native/WebView2Loader.dll "$stage/"
cp build/wv/LICENSE.txt build/wv/NOTICE.txt "$stage/notices/"
if [ -f docs/NOTICES.md ]; then cp docs/NOTICES.md "$stage/notices/"; fi
cp index.html app.js core.js boot.js panels.js transfers.js report.js style.css "$stage/ui/"
cp assets/*.woff2 assets/*.svg assets/OFL.txt assets/catalog.js assets/catalog-ko.js "$stage/ui/assets/"
if [ -d "$target" ]; then mv "$target" "$stage.previous"; fi
mv "$stage" "$target"
file "$target/tripper plugin manager.exe"
