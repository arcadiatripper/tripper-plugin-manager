# Run with the public Windows ZIP and SHA256SUMS.txt in build/published.
[CmdletBinding()]
param([string]$Candidate,[string]$Previous)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Set-Location (Split-Path -Parent $PSScriptRoot)
$InputsForTest = @()
$AppArguments = @()
$Folder = 'published'
if ($Previous -and !$Candidate) {throw 'Supply the candidate release directory first.'}
if ($Candidate) {
    $InputsForTest = @('--staged',(Resolve-Path -LiteralPath $Candidate).Path)
    $Folder = 'staged-21'
    if ($Previous) {
        $InputsForTest += (Resolve-Path -LiteralPath $Previous).Path
    }
    $AppArguments = $InputsForTest
}
$Prepared = @(node tests/published.cjs @InputsForTest)
if ($LASTEXITCODE -ne 0) { throw 'Previous client inputs failed.' }
$Prepared | Write-Output
if ($Candidate) {
    $PreviousInfo = @($Prepared | Where-Object { $_ -match '^Previous build (21|22|23)$' })
    if ($PreviousInfo.Count -ne 1) {throw 'Unknown previous build.'}
    $Folder = 'staged-' + $PreviousInfo[0].Split(' ')[2]
}
$Out = Join-Path $PWD "build/$Folder"
$Old = Join-Path $Out 'previous'
$Sdk = dotnet --list-sdks | Select-Object -Last 1
if ($Sdk -notmatch '^([^ ]+) \[(.*)\]$') { throw 'Install a supported .NET SDK first.' }
$Compiler = Join-Path $Matches[2] ($Matches[1] + '/Roslyn/bincore/csc.dll')
$Runtime = Join-Path $env:SystemRoot 'Microsoft.NET/Framework64/v4.0.30319'
$Refs = foreach ($Name in @('mscorlib','System','System.Core','System.Net.Http','System.Runtime.Serialization',
                           'System.IO.Compression','System.IO.Compression.FileSystem','System.Web.Extensions','System.Xml')) {
    "/r:$Runtime/$Name.dll"
}
$Code = @("$Old/Framework.cs","$Old/ManagerUpdate.cs","$Old/ManagerInstall.cs","$Old/Transfer.cs",'tests/PublishedWindows.cs')
$TestExe = Join-Path $Out 'test-previous.exe'
& dotnet $Compiler /nologo /noconfig /nostdlib /warnaserror+ /langversion:7.3 /target:exe /platform:x64 "/out:$TestExe" @Refs @Code
if ($LASTEXITCODE -ne 0) { throw 'Previous updater test compilation failed.' }
Copy-Item -LiteralPath 'native/windows/tripper plugin manager.exe.config' -Destination "$TestExe.config"
& $TestExe @AppArguments
if ($LASTEXITCODE -ne 0) { throw 'Previous Windows updater check failed.' }
