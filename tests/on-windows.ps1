# Run on a Windows QA machine with the full, trusted release directory.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Release,[switch]$Live)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($env:OS -ne 'Windows_NT' -or ![Environment]::Is64BitOperatingSystem) {
    throw 'This acceptance check requires Windows x64.'
}
$Root = (Resolve-Path -LiteralPath $Release).Path
$Base = 'tripper-plugin-manager-0.2.1-Windows-x64'
$Archive = "$Base.zip"
$Zip = Join-Path $Root $Archive
$List = Join-Path $Root 'SHA256SUMS.txt'
$Rows = @(Get-Content -LiteralPath $List | Where-Object { $_.EndsWith("  $Archive") })
if ($Rows.Count -ne 1 -or !($Rows[0] -match '^([0-9a-f]{64})  ')) { throw 'Expected a single ZIP checksum.' }
$Hash = $Matches[1]
if ((Get-FileHash -LiteralPath $Zip -Algorithm SHA256).Hash -ne $Hash) { throw 'Checksum mismatch.' }
$Lab = Join-Path ([IO.Path]::GetTempPath()) ('tripper-release-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $Zip -DestinationPath $Lab
$App = Join-Path $Lab $Base
$Exe = Join-Path $App 'tripper plugin manager.exe'
foreach ($Name in @('tripper plugin manager.exe','tripper plugin manager.exe.config','WebView2Loader.dll','Microsoft.Web.WebView2.Core.dll',
                    'Microsoft.Web.WebView2.WinForms.dll','ui/index.html','ui/report.js','ui/assets/catalog.js','ui/assets/catalog-ko.js','notices/LICENSE.txt','START.md')) {
    if (!(Test-Path -LiteralPath (Join-Path $App $Name) -PathType Leaf)) { throw "File missing: $Name" }
}
if ([Diagnostics.FileVersionInfo]::GetVersionInfo($Exe).FileVersion -ne '0.2.1.24') { throw 'Unexpected manager build.' }
if (@(Get-ChildItem -LiteralPath $App -File -Filter '*.exe').Count -ne 1) { throw 'Expected one launcher.' }
$Signature = Get-AuthenticodeSignature -LiteralPath $Exe
if ($Signature.Status -notin @('Valid','NotSigned')) { throw "Signature validation failed: $($Signature.Status)" }
Write-Output "tripper plugin manager.exe Authenticode: $($Signature.Status)"
if ($Signature.Status -eq 'NotSigned') { Write-Warning 'Unsigned build. Check the source and checksum before use.' }
$Arguments = if ($Live) { '--test --live' } else { '--test' }
$Run = Start-Process -FilePath $Exe -ArgumentList $Arguments -WindowStyle Hidden -WorkingDirectory $App -PassThru
if (!$Run.WaitForExit(165000)) { throw 'Windows test did not return. Close the test window before retrying.' }
$Run.Refresh()
if ($Run.ExitCode -ne 0) { throw "Desktop acceptance check failed with exit code $($Run.ExitCode)." }
Write-Output 'PASS: SHA-256, app files, version, WebView2, standard read-only scan and local Zone.Identifier marker.'
if ($Live) { Write-Output 'PASS: Windows system TLS, manager signature, live feeds, cache restore and beta download when offered.' }
Write-Output "For manual review use $App"
