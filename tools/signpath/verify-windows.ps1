# Read-only verification. There is no signing client, certificate enrollment,
# credential input, public upload or announcement write in this script.
#Requires -Version 7.2
[CmdletBinding(DefaultParameterSetName='Unsigned')]
param(
    [Parameter(Mandatory)][string]$UnsignedDirectory,
    [Parameter(Mandatory)][string]$Report,
    [ValidatePattern('^[0-9a-f]{40}$')][string]$SourceCommit,
    [Parameter(Mandatory,ParameterSetName='Signed')][string]$SignedFile,
    [Parameter(Mandatory,ParameterSetName='Signed')][ValidatePattern('^[0-9a-f]{64}$')][string]$ApprovedUnsignedSha256,
    [Parameter(Mandatory,ParameterSetName='Signed')][ValidatePattern('^[0-9a-f]{64}$')][string]$ApprovedSignerSha256
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if (!$IsWindows) { throw 'Use Windows x64 for Authenticode verification.' }
$Signed=$PSCmdlet.ParameterSetName -eq 'Signed'
if ($Signed -and !$SourceCommit) { throw 'A signed review needs the exact approved source commit.' }
$Root=(Resolve-Path -LiteralPath $UnsignedDirectory).Path
# Set-Location can differ from the process working directory.
$Report=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Report)
if ((Test-Path -LiteralPath $Report) -or [IO.Path]::GetExtension($Report) -ne '.json') { throw 'Choose a new JSON report path.' }
if ($Signed) { $SignedFile=(Resolve-Path -LiteralPath $SignedFile).Path }
Set-Location (Resolve-Path -LiteralPath "$PSScriptRoot/../..")
$Head=git rev-parse --verify HEAD
if ($LASTEXITCODE -or $Head -cnotmatch '^[a-f0-9]{40}$') {throw 'Expected a Git checkout.'}
if (!$SourceCommit) { $SourceCommit=$Head }
$Tree=git rev-parse --verify "$SourceCommit^{tree}"
if ($LASTEXITCODE -or $Tree -cnotmatch '^[a-f0-9]{40}$') { throw 'Missing source tree.' }
$Inputs=@('native/windows','assets','index.html','style.css','core.js','app.js','boot.js','panels.js',
    'transfers.js','report.js','docs/NOTICES.md','tools/windows-assets.cjs','tools/build-windows.ps1',
    'tools/package-windows.ps1','tools/release-files.cjs')
git diff --quiet $SourceCommit -- @Inputs
if ($LASTEXITCODE) {throw 'Build inputs differ from the selected commit.'}
$Extra=@(git ls-files --others -- native/windows)
if ($LASTEXITCODE -or $Extra.Count) {throw 'Unexpected untracked Windows build inputs.'}
$Run=$null
if ($env:GITHUB_ACTIONS -eq 'true') {
    if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -cne 'arcadiatripper/tripper-plugin-manager' -or
        $env:GITHUB_EVENT_NAME -cne 'workflow_dispatch' -or $env:GITHUB_JOB -cne 'windows' -or
        $env:GITHUB_WORKFLOW_SHA -cne $Head -or $env:GITHUB_SHA -cne $Head -or $SourceCommit -cne $Head) {
        throw 'Unexpected CI workflow, repository, revision or runner.'
    }
    git diff --quiet HEAD --
    if ($LASTEXITCODE) {throw 'Tracked files changed during CI.'}
    $Run=[ordered]@{repository=$env:GITHUB_REPOSITORY;ref=$env:GITHUB_REF;event=$env:GITHUB_EVENT_NAME;
        workflow_ref=$env:GITHUB_WORKFLOW_REF;workflow_sha=$env:GITHUB_WORKFLOW_SHA;job=$env:GITHUB_JOB;
        run_id=$env:GITHUB_RUN_ID;attempt=$env:GITHUB_RUN_ATTEMPT;runner=$env:RUNNER_ENVIRONMENT;
        os=$env:RUNNER_OS;arch=$env:RUNNER_ARCH;image=$env:ImageOS;image_version=$env:ImageVersion}
}

$Version=node -p 'require("./core.js").version'
if ($LASTEXITCODE -or $Version -notmatch '^\d+\.\d+\.\d+$') {throw 'Invalid manager version.'}
$Name="tripper-plugin-manager-$Version-Windows-x64.exe"
$Reference=Join-Path $Root $Name
$Image=if ($Signed) { $SignedFile } else { $Reference }
if ((Split-Path -Leaf $Image) -cne $Name) {throw 'Wrong executable name.'}
$Sums=Get-Content -LiteralPath (Join-Path $Root 'SHA256SUMS.txt')
$Rows=@($Sums | Where-Object { $_.EndsWith("  $Name",[StringComparison]::Ordinal) })
if ($Rows.Count -ne 1 -or $Rows[0] -cnotmatch ('^([a-f0-9]{64})  '+[regex]::Escape($Name)+'$')) {throw 'Missing or duplicate EXE digest.'}
$Listed=$Matches[1]
$Proof=Join-Path $PWD ('build/pe-'+[guid]::NewGuid().ToString('N')+'.json')
$env:DOTNET_CLI_HOME=Join-Path $PWD 'build/tmp'
$env:DOTNET_NOLOGO='1'
$env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
$Locks=[Collections.Generic.List[IO.Stream]]::new()
try {
    foreach($Path in @($Reference,$Image)){
        if ((Get-Item -LiteralPath $Path).Attributes -band [IO.FileAttributes]::ReparsePoint) {throw 'Expected regular EXEs.'}
        $Locks.Add([IO.File]::Open($Path,'Open','Read','Read'))
    }
    if ((Get-FileHash -LiteralPath $Reference).Hash -ne $Listed) {throw 'Unsigned checksum mismatch.'}
    if ((Get-AuthenticodeSignature -LiteralPath $Reference).Status -ne 'NotSigned') {throw 'Reference must be the unsigned CI file.'}
    $Signer=$null
    if ($Signed) {
        if ($Listed -ne $ApprovedUnsignedSha256) {throw 'The approval covers a different unsigned file.'}
        $Sig=Get-AuthenticodeSignature -LiteralPath $Image
        if ($Sig.Status -ne 'Valid' -or $Sig.SignatureType -ne 'Authenticode' -or !$Sig.SignerCertificate -or
            !$Sig.TimeStamperCertificate) {throw 'Require a valid embedded Authenticode signature and timestamp.'}
        $Fingerprint=$Sig.SignerCertificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256).ToLowerInvariant()
        if ($Fingerprint -ne $ApprovedSignerSha256) {throw 'Signer is not the independently approved certificate.'}
        $Signer=[ordered]@{status='Valid';certificate_sha256=$Fingerprint;subject=$Sig.SignerCertificate.Subject;
            timestamp_authority=$Sig.TimeStamperCertificate.Subject}
    }
    & dotnet run --project tools/signpath/Review.csproj -c Release -- $Image $Reference $Proof
    if ($LASTEXITCODE -ne 0) {throw 'PE or package review failed.'}
    $Inventory=Get-Content -LiteralPath $Proof -Raw | ConvertFrom-Json -AsHashtable
    if ($Inventory.unsigned_sha256 -ne $Listed -or $Inventory.sha256 -ne (Get-FileHash -LiteralPath $Image).Hash) {throw 'Byte mismatch.'}
    $Provider=@()
    foreach($Item in $Inventory.resources){
        if (!$Item.id.EndsWith('.dll')) {continue}
        $Relative=$Item.source.Split('!/')[-1]
        $Dll=Join-Path $PWD ('build/'+$Inventory.packages[0].sha256+'/'+$Relative)
        $Authenticode=Get-AuthenticodeSignature -LiteralPath $Dll
        if ((Get-FileHash -LiteralPath $Dll).Hash -ne $Item.sha256 -or $Authenticode.Status -ne 'Valid' -or
            $Authenticode.SignerCertificate.Subject -notmatch '(^|, )CN=Microsoft Corporation(,|$)') {
            throw "Check upstream Microsoft signature and package for $Relative."
        }
        $Provider+=[ordered]@{id=$Item.id;status='Valid';publisher=$Authenticode.SignerCertificate.Subject}
    }
    if ($Provider.Count -ne 3) {throw 'Unexpected WebView2 DLL count.'}
    # The desktop script uses the last listed SDK's csc.dll, which can
    # differ from the SDK selected for dotnet run on a hosted runner.
    $Compiler=dotnet --list-sdks | Select-Object -Last 1
    if ($Compiler -notmatch '^([^ ]+) \[(.*)\]$') {throw 'Compiler SDK is unknown.'}
    $CompilerVersion=$Matches[1]
    $CompilerPath=Join-Path $Matches[2] "$CompilerVersion/Roslyn/bincore/csc.dll"
    $ReviewTools=[ordered]@{}
    foreach ($File in 'Review.cs','Review.csproj','verify-windows.ps1') {
        $ReviewTools[$File]=(Get-FileHash -LiteralPath "$PSScriptRoot/$File").Hash.ToLowerInvariant()
    }
    $Record=[ordered]@{
        format='tripper-windows-review-v1';review_utc=[DateTime]::UtcNow.ToString('o')
        source_commit=$SourceCommit;source_tree=$Tree;review_checkout=$Head;github_actions=$Run
        review_tools=$ReviewTools
        review_environment=[ordered]@{dotnet=(dotnet --version);node=(node --version);pwsh=$PSVersionTable.PSVersion.ToString()
            desktop_compiler_sdk=$CompilerVersion;desktop_compiler_sha256=(Get-FileHash -LiteralPath $CompilerPath).Hash.ToLowerInvariant()}
        manager_signature=$Signer;upstream_signatures=$Provider;image=$Inventory
    }
    $Text=($Record | ConvertTo-Json -Depth 12)+[Environment]::NewLine
    $Stream=[IO.File]::Open($Report,'CreateNew','Write','None')
    try { $Stream.Write([Text.Encoding]::UTF8.GetBytes($Text)) } finally { $Stream.Dispose() }
    Write-Host "PASS $Name $($Inventory.bytes) bytes, SHA-256 $($Inventory.sha256)"
    if ($Signed) {Write-Host 'Signed file verified. Use its NEW hash after separate release review.'}
    else {Write-Host 'Unsigned review only. No signing or publishing performed.'}
} finally {
    foreach($Lock in $Locks){$Lock.Dispose()}
}
