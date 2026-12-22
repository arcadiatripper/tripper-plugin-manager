# Package only the files understood by the 0.2.0 updater. ZIP directory records
# and backslashes in names are deliberately excluded.
[CmdletBinding()]
param([string]$Destination='release')
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Set-Location (Split-Path -Parent $PSScriptRoot)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$Version=(node -p 'require("./core.js").version')
if ($LASTEXITCODE -ne 0 -or $Version -notmatch '^\d+\.\d+\.\d+$') {throw 'Invalid application version.'}
$Build=Join-Path $PWD 'build/windows'
$Base="tripper-plugin-manager-$Version-Windows-x64"
$Exe='tripper plugin manager.exe'
$Info=[Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $Build $Exe))
$Source=Get-Content -Raw -LiteralPath 'native/windows/ManagerUpdate.cs'
if ($Source -notmatch 'CurrentBuild = (\d+);' -or $Info.FileVersion -ne "$Version.$($Matches[1])" -or
    $Info.ProductName -ne 'tripper plugin manager') {throw 'Rebuild the Windows manager first.'}
$Files=@(
    $Exe, "$Exe.config", 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll',
    'notices/LICENSE.txt','notices/NOTICE.txt','notices/NOTICES.md',
    'ui/index.html','ui/app.js','ui/boot.js','ui/core.js','ui/panels.js','ui/transfers.js','ui/report.js','ui/style.css',
    'ui/assets/catalog.js','ui/assets/catalog-ko.js','ui/assets/flipper.svg','ui/assets/tripper.svg',
    'ui/assets/LINESeedKR-Bd.woff2','ui/assets/LINESeedKR-Rg.woff2','ui/assets/OFL.txt'
)
if (@(Get-ChildItem -LiteralPath $Build -Recurse -Force -File).Count -ne $Files.Count) {
    throw 'Unexpected Windows application contents.'
}
$Stamp=[DateTimeOffset]::FromUnixTimeSeconds([long](git log -1 --format=%ct -- native/windows docs/START.md docs/NOTICES.md assets '*.js' index.html style.css))
$Directory=(New-Item -ItemType Directory -Path $Destination -Force).FullName
$Output=Join-Path $Directory "$Base.zip"
$Contents=[ordered]@{}
foreach($Name in ($Files + @('START.md','NOTICES.md') | Sort-Object -CaseSensitive)){
    $Root=if ($Name -in @('START.md','NOTICES.md')) {'docs'} else {$Build}
    $Item=Get-Item -LiteralPath (Join-Path $Root $Name)
    if ($Item.Length -eq 0 -or ($Item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw "Expected a regular file for $Name."}
    $Contents[$Name]=$Item.FullName
}
$Buffer=[IO.MemoryStream]::new()
$Zip=[IO.Compression.ZipArchive]::new($Buffer,[IO.Compression.ZipArchiveMode]::Create,$true)
try {
    foreach ($Name in $Contents.Keys) {
        $Entry=$Zip.CreateEntry("$Base/$Name",[IO.Compression.CompressionLevel]::Optimal)
        $Entry.LastWriteTime=$Stamp
        $InputStream=[IO.File]::OpenRead($Contents[$Name])
        try {
            $EntryStream=$Entry.Open()
            try {$InputStream.CopyTo($EntryStream)} finally {$EntryStream.Dispose()}
        } finally {$InputStream.Dispose()}
    }
} finally {$Zip.Dispose()}
$Archive=[IO.File]::Open($Output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try {$Buffer.WriteTo($Archive)} finally {$Archive.Dispose(); $Buffer.Dispose()}
$Hash=(Get-FileHash -Algorithm SHA256 -LiteralPath $Output).Hash.ToLowerInvariant()
"$Hash  $Base.zip"
