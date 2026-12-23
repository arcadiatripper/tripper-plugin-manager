# Read an existing GitHub Actions run. Does not dispatch a workflow or download a public release.
#Requires -Version 7.4
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[1-9][0-9]+$')][string]$RunId,
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$SourceCommit,
    [Parameter(Mandatory)][string]$UnsignedDirectory,
    [Parameter(Mandatory)][string]$Report
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$Repo='arcadiatripper/tripper-plugin-manager'
$Api="repos/$Repo/actions"
$Root=(Resolve-Path -LiteralPath $UnsignedDirectory).Path
# Set-Location can differ from the process working directory.
$Report=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Report)
if ((Test-Path -LiteralPath $Report) -or [IO.Path]::GetExtension($Report) -ne '.json') {throw 'Choose a new JSON report name.'}
Set-Location (Resolve-Path -LiteralPath "$PSScriptRoot/../..")
function Read-ManagerApi([string]$Endpoint) {
    $Data=gh api --hostname github.com --method GET $Endpoint
    if ($LASTEXITCODE) {throw 'Cannot read workflow evidence.'}
    return $Data | ConvertFrom-Json
}
$Run=Read-ManagerApi "$Api/runs/$RunId"
if ($Run.status -ne 'completed' -or $Run.conclusion -ne 'success' -or $Run.head_sha -cne $SourceCommit -or
    $Run.path -cne '.github/workflows/windows.yml' -or $Run.head_repository.full_name -cne $Repo -or
    $Run.repository.full_name -cne $Repo -or $Run.event -cne 'workflow_dispatch') {
    throw 'Check repository, workflow, commit and successful manual run.'
}
$Jobs=Read-ManagerApi "$Api/runs/$RunId/attempts/$($Run.run_attempt)/jobs?per_page=100"
$Win=@($Jobs.jobs | Where-Object { $_.name -ceq 'windows' -and $_.conclusion -eq 'success' })
if ($Win.Count -ne 1 -or $Jobs.total_count -gt 100 -or 'windows-2022' -notin $Win[0].labels -or
    $Win[0].runner_group_name -cne 'GitHub Actions' -or
    @($Jobs.jobs|Where-Object { $_.conclusion -ne 'skipped' -and
        ($_.runner_group_name -cne 'GitHub Actions' -or 'self-hosted' -in $_.labels) }).Count) {
    throw 'Check runner labels and job history.'
}
$Artifacts=Read-ManagerApi "$Api/runs/$RunId/artifacts?per_page=100"
$Match=@($Artifacts.artifacts | Where-Object { $_.name -ceq 'manager-windows' })
if ($Artifacts.total_count -gt 100 -or $Match.Count -ne 1) {throw 'Expected one manager-windows upload.'}
$Asset=$Match[0]
if ($Asset.expired -or $Asset.workflow_run.head_sha -cne $SourceCommit -or $Asset.digest -cnotmatch '^sha256:[a-f0-9]{64}$' -or
    $Asset.workflow_run.id -ne [long]$RunId -or [datetime]$Asset.created_at -lt [datetime]$Win[0].started_at -or
    [datetime]$Asset.created_at -gt [datetime]$Win[0].completed_at) {
    throw 'Missing, expired, stale or unrelated upload.'
}
$Folder=(New-Item -ItemType Directory -Path ("build/origin-"+[guid]::NewGuid().ToString('N'))).FullName
$Archive=Join-Path $Folder 'manager-windows.zip'
# PowerShell 7.4+ preserves native binary stdout on this redirect.
gh api --hostname github.com --method GET "$Api/artifacts/$($Asset.id)/zip" > $Archive
if ($LASTEXITCODE -or (Get-Item -LiteralPath $Archive).Length -ne $Asset.size_in_bytes -or
    ('sha256:'+(Get-FileHash -LiteralPath $Archive).Hash.ToLowerInvariant()) -cne $Asset.digest) {
    throw 'The artifact ZIP differs from the GitHub REST digest.'
}
$Version=node -p 'require("./core.js").version'
if ($LASTEXITCODE -or $Version -notmatch '^\d+\.\d+\.\d+$') {throw 'Version not available.'}
$Name="tripper-plugin-manager-$Version-Windows-x64.exe"
$Zip=[IO.Compression.ZipFile]::OpenRead($Archive)
try {
    if ($Zip.Entries.Count -ne 2) {throw 'Wrong number of files in CI ZIP.'}
    $Entry=$Zip.GetEntry($Name)
    $Sum=$Zip.GetEntry('SHA256SUMS.txt')
    if (!$Entry -or !$Sum -or $Entry.Length -lt 1 -or $Entry.Length -gt 33554432 -or $Sum.Length -gt 512) {
        throw 'Unexpected Windows artifact layout.'
    }
    $Handle=$Entry.Open()
    try { $Hash=(Get-FileHash -InputStream $Handle -Algorithm SHA256).Hash.ToLowerInvariant() }
    finally { $Handle.Dispose() }
    $Reader=[IO.StreamReader]::new($Sum.Open())
    try { $Line=$Reader.ReadToEnd().Trim() } finally { $Reader.Dispose() }
    if ($Line -cne "$Hash  $Name" -or (Get-FileHash -LiteralPath (Join-Path $Root $Name)).Hash -ne $Hash) {
        throw 'The local EXE differs from the GitHub Actions artifact or its checksums.'
    }
    $Data=[ordered]@{
        repository=$Repo;source_commit=$Run.head_sha;branch=$Run.head_branch;workflow=$Run.path
        review_tool_sha256=(Get-FileHash -LiteralPath $PSCommandPath).Hash.ToLowerInvariant()
        run_url=$Run.html_url;attempt=$Run.run_attempt;event=$Run.event;conclusion=$Run.conclusion
        job_url=$Win[0].html_url;runner_labels=$Win[0].labels;runner_group=$Win[0].runner_group_name
        artifact_id=$Asset.id;artifact_name=$Asset.name;archive_digest=$Asset.digest;archive_bytes=$Asset.size_in_bytes
        created_utc=$Asset.created_at;expires_utc=$Asset.expires_at;checked_utc=[datetime]::UtcNow.ToString('o')
        exe_name=$Name;exe_bytes=$Entry.Length;exe_sha256=$Hash
        scope='GitHub API data and file comparison, not a signed attestation or a signing approval.'
    }
    $Stream=[IO.File]::Open($Report,'CreateNew','Write','None')
    try { $Stream.Write([Text.Encoding]::UTF8.GetBytes(($Data | ConvertTo-Json -Depth 6)+[Environment]::NewLine)) }
    finally { $Stream.Dispose() }
    Write-Host "PASS GitHub run $RunId, job $($Win[0].id), upload $($Asset.id), ZIP digest and matching EXE $Hash"
}finally{ $Zip.Dispose() }
