# Work only on disposable copies, with a new WebView2 test profile per run.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Release,[switch]$Live,[switch]$Restricted)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if ($env:OS -ne 'Windows_NT' -or ![Environment]::Is64BitOperatingSystem) { throw 'Requires Windows x64.' }
$Root=(Resolve-Path -LiteralPath $Release).Path
$Repo=Split-Path -Parent $PSScriptRoot
$Version=(node -p "require(process.argv[1]).version" "$Repo/core.js")
if ($LASTEXITCODE -ne 0 -or $Version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid manager version.' }
$Name="tripper-plugin-manager-$Version-Windows-x64.exe"
$Image=Join-Path $Root $Name
$Rows=@(Get-Content -LiteralPath (Join-Path $Root 'SHA256SUMS.txt') | Where-Object { $_.EndsWith("  $Name") })
if ($Rows.Count -ne 1 -or !($Rows[0] -cmatch '^([0-9a-f]{64})  ')) { throw 'Expected one EXE checksum.' }
$Hash=$Matches[1]
if ((Get-FileHash -LiteralPath $Image).Hash -ne $Hash) { throw 'Checksum mismatch.' }
if ((Get-Content -Raw -LiteralPath "$Repo/native/windows/ManagerUpdate.cs") -notmatch 'CurrentBuild = (\d+);' -or
    [Diagnostics.FileVersionInfo]::GetVersionInfo($Image).FileVersion -ne "$Version.$($Matches[1])") {throw 'Unexpected build.'}
$Signature=Get-AuthenticodeSignature -LiteralPath $Image
if ($Signature.Status -notin @('Valid','NotSigned')) { throw "Signature validation failed ($($Signature.Status))." }
Write-Output "Authenticode $($Signature.Status)"
if ($Signature.Status -eq 'NotSigned') { Write-Warning 'Unsigned build. Check the source and checksum before using.' }
$Lab=Join-Path ([IO.Path]::GetTempPath()) ('tripper-release-'+[guid]::NewGuid().ToString('N'))
$App=(New-Item -ItemType Directory -Path (Join-Path $Lab '한글 폴더')).FullName
$Exe=Join-Path $App $Name
[IO.File]::Copy($Image,$Exe,$false)
function Test-ManagerStart([string]$Path,[string]$Arguments) {
    $Run=Start-Process -FilePath $Path -ArgumentList $Arguments -WindowStyle Hidden -WorkingDirectory $App -PassThru
    if (!$Run.WaitForExit(180000)) { throw 'Windows test did not return. Close the test window before retrying.' }
    $Run.Refresh()
    if ($Run.ExitCode -ne 0) { throw "Desktop test failed ($($Run.ExitCode))." }
    if (@(Get-ChildItem -LiteralPath $App -Force).Count -ne 1 -or (Get-FileHash -LiteralPath $Path).Hash -ne $Hash) {
        throw 'The app wrote beside its EXE or the EXE changed.'
    }
    Write-Output "PASS $(Split-Path -Leaf $Path) $Arguments"
}
$Arguments=if ($Live) {'--test --live'} else {'--test'}
Test-ManagerStart $Exe $Arguments
$Renamed=Join-Path $App '내 매니저 (1).exe'
[IO.File]::Move($Exe,$Renamed)
(Get-Item -LiteralPath $Renamed).IsReadOnly=$true
try {
    if ($Restricted) {
        # Deny file/folder creation only on this newly created, empty-of-user-data
        # temp directory. Do not inherit the rule, touch system ACLs or elevate.
        $Original=Get-Acl -LiteralPath $App
        $Acl=Get-Acl -LiteralPath $App
        $User=[Security.Principal.WindowsIdentity]::GetCurrent().User
        $Rule=[Security.AccessControl.FileSystemAccessRule]::new($User,'CreateFiles,CreateDirectories','Deny')
        $Acl.AddAccessRule($Rule)
        try {
            Set-Acl -LiteralPath $App -AclObject $Acl
            $Denied=$false
            try { [IO.File]::WriteAllText((Join-Path $App 'write-probe'),'probe') }
            catch [UnauthorizedAccessException] { $Denied=$true }
            if (!$Denied) { throw 'Write restriction was ineffective.' }
            Test-ManagerStart $Renamed '--test'
            Write-Output 'PASS write-restricted folder'
        } finally { Set-Acl -LiteralPath $App -AclObject $Original }
    } else { Test-ManagerStart $Renamed '--test' }
} finally { (Get-Item -LiteralPath $Renamed).IsReadOnly=$false }
Test-ManagerStart $Renamed '--test'
Write-Output 'PASS SHA-256, single file, Korean path, renamed duplicate, read-only EXE, restart, WebView2, scan, report form without sending and internet marker.'
if ($Live) { Write-Output 'PASS Windows TLS, manager signature, release sources, cache restore and beta download when offered.' }
