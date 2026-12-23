#Requires -Version 7.2
# Read-only tests on copies. No live service, certificate or user profile required.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$UnsignedDirectory)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$Original=(Resolve-Path -LiteralPath $UnsignedDirectory).Path
Set-Location (Resolve-Path -LiteralPath "$PSScriptRoot/..")
$Version=node -p 'require("./core.js").version'
if ($LASTEXITCODE -or $Version -notmatch '^\d+\.\d+\.\d+$') {throw 'Missing manager version.'}
$Name="tripper-plugin-manager-$Version-Windows-x64.exe"
$Reference=Join-Path $Original $Name
$Hash=(Get-FileHash -LiteralPath $Reference).Hash.ToLowerInvariant()
$Work=(New-Item -ItemType Directory -Path ("build/review-tests-"+[guid]::NewGuid().ToString('N'))).FullName
$Copy=Join-Path $Work $Name
$Sum=Join-Path $Work 'SHA256SUMS.txt'
Copy-Item -LiteralPath $Reference -Destination $Copy
$Commit=git rev-parse HEAD
function Confirm-ReviewFailure([string]$Id,[string]$Expected,[hashtable]$Options) {
    $Output=Join-Path $Work "$Id.json"
    $Reason=$null
    try {
        & ./tools/signpath/verify-windows.ps1 -UnsignedDirectory $Work -Report $Output -SourceCommit $Commit @Options
    } catch { $Reason=$_.Exception.Message }
    if (!$Reason -or !$Reason.Contains($Expected) -or (Test-Path -LiteralPath $Output)) {
        throw "Unexpected result for $Id ($Reason)"
    }
    Write-Host "PASS rejected $Id"
}
$Zero='0'*64
"$Zero  $Name" | Set-Content -LiteralPath $Sum -Encoding ascii
# A caller can change PowerShell location without changing the process CWD.
# The existing local report must be detected before checking the bad checksum.
$Reserved='reserved-'+[guid]::NewGuid().ToString('N')+'.json'
'{}' | Set-Content -LiteralPath (Join-Path $Work $Reserved) -Encoding ascii
$Reason=$null
Push-Location -LiteralPath $Work
try {
    & "$PSScriptRoot/../tools/signpath/verify-windows.ps1" -UnsignedDirectory . -Report $Reserved
} catch { $Reason=$_.Exception.Message }
finally { Pop-Location }
if ($Reason -ne 'Choose a new JSON report path.') {throw "Relative report path check failed ($Reason)"}
Write-Host 'PASS refused an existing relative report after Set-Location'
Confirm-ReviewFailure 'incorrect-checksum' 'Unsigned checksum mismatch' @{}
@("$Hash  $Name","$Hash  $Name") | Set-Content -LiteralPath $Sum -Encoding ascii
Confirm-ReviewFailure 'duplicate-checksum' 'Missing or duplicate EXE digest' @{}
"$Hash  $Name" | Set-Content -LiteralPath $Sum -Encoding ascii
$Options=@{SignedFile=$Reference;ApprovedUnsignedSha256=$Zero;ApprovedSignerSha256=$Zero}
Confirm-ReviewFailure 'other-approval' 'approval covers a different unsigned file' $Options
$Options.ApprovedUnsignedSha256=$Hash
Confirm-ReviewFailure 'unsigned-as-signed' 'Require a valid embedded Authenticode signature' $Options
if ((Get-FileHash -LiteralPath $Reference).Hash -ne $Hash) {throw 'Original changed during checks.'}
