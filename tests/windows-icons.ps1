# Read the final Windows package. No desktop or Start menu shortcuts are modified.
[CmdletBinding()]
param([string]$AppFolder='build/windows',[string]$ProofDirectory,[string]$AppFile)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if (!$AppFile) { $AppFile=Join-Path $AppFolder 'tripper plugin manager.exe' }
$Exe=(Resolve-Path -LiteralPath $AppFile).Path
$Ico=(Resolve-Path -LiteralPath "$PSScriptRoot/../native/windows/Tripper.ico").Path
$Proof=''
if($ProofDirectory){
    $Proof=(New-Item -Path $ProofDirectory -ItemType Directory -Force).FullName
}
if(-not ('ManagerIconChecks' -as [type])){
    Add-Type -Path (Join-Path $PSScriptRoot 'WindowsIcons.cs')
}
$Temp=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$Shortcut=Join-Path $Temp ('tripper-icon-test-'+[guid]::NewGuid().ToString('N')+'.lnk')
if(Test-Path -LiteralPath $Shortcut){throw 'Unexpected shortcut collision.'}
$Shell=New-Object -ComObject WScript.Shell
$Link=$Shell.CreateShortcut($Shortcut)
$Link.TargetPath=$Exe
$Link.WorkingDirectory=Split-Path -Parent $Exe
$Link.Save()
try {
    if($Shell.CreateShortcut($Shortcut).TargetPath -ne $Exe){throw 'Unexpected shortcut target.'}
    [ManagerIconChecks]::CheckShell($Exe,$Ico,$Shortcut,$Proof)
    [ManagerIconChecks]::CheckWindow($Exe,$Ico,$Proof)
}finally{
    if((Split-Path -Parent $Shortcut) -eq $Temp -and
       (Split-Path -Leaf $Shortcut) -match '^tripper-icon-test-[a-f0-9]{32}\.lnk$' -and
       (Test-Path -LiteralPath $Shortcut -PathType Leaf) -and
       $Shell.CreateShortcut($Shortcut).TargetPath -eq $Exe){
        Remove-Item -LiteralPath $Shortcut
    }
}
