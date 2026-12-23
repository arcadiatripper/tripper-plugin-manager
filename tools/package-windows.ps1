# Package a single Windows x64 GUI executable. Never overwrite a previous candidate.
[CmdletBinding()]
param([string]$Destination='release')
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Set-Location (Split-Path -Parent $PSScriptRoot)
$Version=(node -p 'require("./core.js").version')
if ($LASTEXITCODE -ne 0 -or $Version -notmatch '^\d+\.\d+\.\d+$') {throw 'Invalid application version.'}
$Build=Join-Path $PWD 'build/windows'
$Name="tripper-plugin-manager-$Version-Windows-x64.exe"
$Image=Get-Item -LiteralPath (Join-Path $Build 'tripper plugin manager.exe')
if (@(Get-ChildItem -LiteralPath $Build -Force).Count -ne 1 -or
    ($Image.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
    $Image.Length -lt 1 -or $Image.Length -gt 33554432) {throw 'Rebuild the single-file Windows manager first.'}
$Info=[Diagnostics.FileVersionInfo]::GetVersionInfo($Image.FullName)
$Source=Get-Content -Raw -LiteralPath 'native/windows/ManagerUpdate.cs'
if ($Source -notmatch 'CurrentBuild = (\d+);' -or $Info.FileVersion -ne "$Version.$($Matches[1])" -or
    $Info.ProductName -ne 'tripper plugin manager' -or
    [Reflection.AssemblyName]::GetAssemblyName($Image.FullName).Name -cne 'tripper plugin manager') {
    throw 'Unexpected manager product or version.'
}
node tools/release-files.cjs $Image.FullName $Version $Matches[1]
if ($LASTEXITCODE -ne 0) {throw 'Portable image validation failed.'}
$Directory=(New-Item -ItemType Directory -Path $Destination -Force).FullName
$Output=Join-Path $Directory $Name
[IO.File]::Copy($Image.FullName,$Output,$false)
$Hash=(Get-FileHash -Algorithm SHA256 -LiteralPath $Output).Hash.ToLowerInvariant()
if ($Hash -ne (Get-FileHash -LiteralPath $Image.FullName).Hash) {throw 'Output changed during packaging.'}
"$Hash  $Name"
