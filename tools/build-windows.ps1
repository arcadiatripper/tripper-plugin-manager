# Windows 10/11 x64, PowerShell and a .NET SDK. Creates an app folder without installing anything.
[CmdletBinding()]
param([switch]$Test)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
$env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE = '1'
$env:DOTNET_CLI_HOME = Join-Path $PWD 'build/tmp'
$Build = Join-Path $PWD 'build'
$Cache = Join-Path $Build 'tmp/nuget'
$Output = Join-Path $Build 'windows'
$Stage = Join-Path $Build ('win-' + [guid]::NewGuid().ToString('N'))
foreach ($Directory in @($Cache, "$Stage/ui/assets", "$Stage/notices")) {
    New-Item -ItemType Directory -Path $Directory -Force | Out-Null
}
function Expand-VerifiedPackage([string]$Package, [string]$Version, [string]$Digest) {
    $Filename = "$Package.$Version.nupkg"
    $Path = Join-Path $Cache $Filename
    if (!(Test-Path -LiteralPath $Path)) {
        $Uri = "https://api.nuget.org/v3-flatcontainer/$Package/$Version/$Filename"
        Invoke-WebRequest -UseBasicParsing -Uri $Uri -OutFile $Path
    }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash -ne $Digest) {
        throw "Package verification failed for $Package"
    }
    $Destination = Join-Path $Build $Digest
    if (!(Test-Path -LiteralPath $Destination)) {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($Path, $Destination)
    }
    return $Destination
}
$Sdk = dotnet --list-sdks | Select-Object -Last 1
if ($Sdk -notmatch '^([^ ]+) \[(.*)\]$') { throw 'Install a supported .NET SDK first.' }
$Compiler = Join-Path $Matches[2] ($Matches[1] + '/Roslyn/bincore/csc.dll')
$Framework = Expand-VerifiedPackage 'microsoft.netframework.referenceassemblies.net48' '1.0.3' '8a7e348538e7eb91351696911689f49e3d4f63f8bab517432bbe159b8b1104a2'
$WebView = Expand-VerifiedPackage 'microsoft.web.webview2' '1.0.4402.50' 'ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b'
$AssemblyRefs = foreach ($Lib in @('mscorlib','System','System.Core','System.Drawing','System.Net.Http','System.Web','System.Web.Extensions','System.Windows.Forms','System.Xml','System.Configuration','System.Runtime.Serialization')) {
    "/r:$Framework/build/.NETFramework/v4.8/$Lib.dll"
}
foreach ($Lib in @('Core','WinForms')) {
    $File = Join-Path $WebView "lib/net462/Microsoft.Web.WebView2.$Lib.dll"
    $AssemblyRefs += "/r:$File"
    Copy-Item -LiteralPath $File -Destination $Stage
}
$Code = Get-ChildItem -Path 'native/windows/*.cs' -File | Select-Object -ExpandProperty FullName
& dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /target:winexe /platform:x64 "/out:$Stage/tripper plugin manager.exe" /win32icon:native/windows/Tripper.ico /win32manifest:native/windows/app.manifest @AssemblyRefs @Code
if ($LASTEXITCODE -ne 0) { throw 'C# compilation failed.' }
Copy-Item -Path 'native/windows/tripper plugin manager.exe.config',"$WebView/runtimes/win-x64/native/WebView2Loader.dll" -Destination $Stage
Copy-Item -Path "$WebView/LICENSE.txt","$WebView/NOTICE.txt",'docs/NOTICES.md' -Destination "$Stage/notices"
Copy-Item -Path 'index.html','app.js','core.js','boot.js','panels.js','transfers.js','style.css' -Destination "$Stage/ui"
Copy-Item -Path 'assets/*.woff2','assets/*.svg','assets/OFL.txt','assets/catalog.js','assets/catalog-ko.js' -Destination "$Stage/ui/assets"
if (Test-Path $Output) { Move-Item -LiteralPath $Output -Destination "$Stage.previous" }
Move-Item -LiteralPath $Stage -Destination $Output
if ($Test) {
    $Smoke = Start-Process -FilePath "$Output/tripper plugin manager.exe" -ArgumentList '--test' -Wait -PassThru
    if ($Smoke.ExitCode -ne 0) { throw "Windows UI check failed with exit code $($Smoke.ExitCode)." }
}
Write-Output "$Output/tripper plugin manager.exe"
