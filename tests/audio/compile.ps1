$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Set-Location (Resolve-Path "$PSScriptRoot/../..")
node tests/audio/packages.cjs
if ($LASTEXITCODE -ne 0) { throw 'Unexpected audio package set.' }
$Sdk = dotnet --list-sdks | Select-Object -Last 1
if ($Sdk -notmatch '^([^ ]+) \[(.*)\]$') { throw 'Install a supported .NET SDK first.' }
$Compiler = Join-Path $Matches[2] ($Matches[1] + '/Roslyn/bincore/csc.dll')
$Runtime = Join-Path $env:SystemRoot 'Microsoft.NET/Framework64/v4.0.30319'
$Refs = foreach ($Name in @('mscorlib','System','System.Core','System.Net.Http','System.Runtime.Serialization','System.Web.Extensions','System.Xml')) {
    "/r:$Runtime/$Name.dll"
}
$Files = @('native/windows/ManagerUpdate.cs','native/windows/Transfer.cs','native/windows/Inventory.cs','native/windows/KnownModules.cs','tests/audio/Client.cs')
$Exe = Join-Path $PWD 'build/audio/client.exe'
& dotnet $Compiler /nologo /noconfig /nostdlib /warnaserror+ /langversion:7.3 /target:exe /platform:x64 "/out:$Exe" @Refs @Files
if ($LASTEXITCODE -ne 0) { throw 'Could not build the Windows audio test client.' }
Copy-Item -LiteralPath 'native/windows/tripper plugin manager.exe.config' -Destination "$Exe.config"
& $Exe names build/audio/names.json
if ($LASTEXITCODE -ne 0) { throw 'Windows and UI package names disagree.' }
