# Exercise the portable updater with a disposable prior build number.
# No production keys, Windows shell launch or live user settings are required.
[CmdletBinding()]
param([string]$Candidate)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if ($Candidate) { $Candidate=(Resolve-Path -LiteralPath $Candidate).Path }
Set-Location (Split-Path -Parent $PSScriptRoot)
$AppArguments=@()
$Out=Join-Path $PWD 'build/published'
if ($Candidate) {
    $AppArguments=@('--staged',$Candidate)
    $Out=Join-Path $PWD 'build/staged-portable'
}
node tests/published.cjs @AppArguments
if ($LASTEXITCODE -ne 0) { throw 'Expected a Mac ZIP and Windows EXE with matching checksums.' }
$Source=Get-Content -LiteralPath native/windows/ManagerUpdate.cs -Raw -Encoding utf8
if ($Source -notmatch 'CurrentBuild = (\d+);') { throw 'Missing build number.' }
$Source.Replace($Matches[0],"CurrentBuild = $([int]$Matches[1]-1);") | Set-Content -LiteralPath "$Out/PriorPortable.cs" -Encoding utf8
$Sdk = dotnet --list-sdks | Select-Object -Last 1
if ($Sdk -notmatch '^([^ ]+) \[(.*)\]$') { throw 'Install a supported .NET SDK first.' }
$Compiler = Join-Path $Matches[2] ($Matches[1] + '/Roslyn/bincore/csc.dll')
$Runtime = Join-Path $env:SystemRoot 'Microsoft.NET/Framework64/v4.0.30319'
$Refs = foreach ($Name in @('mscorlib','System','System.Core','System.Net.Http','System.Runtime.Serialization',
                           'System.IO.Compression','System.IO.Compression.FileSystem','System.Web.Extensions','System.Xml')) {
    "/r:$Runtime/$Name.dll"
}
$Code=@("$Out/PriorPortable.cs",'native/windows/ManagerInstall.cs','native/windows/Transfer.cs','tests/PublishedWindows.cs')
$TestExe=Join-Path $Out 'test-portable.exe'
& dotnet $Compiler /nologo /noconfig /nostdlib /warnaserror+ /langversion:7.3 /target:exe /platform:x64 "/out:$TestExe" @Refs @Code
if ($LASTEXITCODE -ne 0) { throw 'Portable updater test compilation failed.' }
Copy-Item -LiteralPath 'native/windows/tripper plugin manager.exe.config' -Destination "$TestExe.config"
& $TestExe @AppArguments
if ($LASTEXITCODE -ne 0) { throw 'Portable Windows updater check failed.' }
