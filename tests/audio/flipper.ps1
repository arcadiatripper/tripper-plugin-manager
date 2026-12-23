$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'This check runs only in a disposable hosted Windows job.'
}
& "$PSScriptRoot/compile.ps1"
$Package = Get-Content -LiteralPath build/audio/packages.json -Raw | ConvertFrom-Json | Where-Object key -eq 'flipper'
$Out = Join-Path $env:RUNNER_TEMP 'flipper-from-manager'
& ./build/audio/client.exe get $Package.url $Package.size $Package.hash $Out
if ($LASTEXITCODE -ne 0) { throw 'flipper download failed.' }
$File = Join-Path $Out $Package.name
if ((Get-FileHash -LiteralPath $File).Hash -ne $Package.hash) { throw 'Unexpected bytes.' }
Expand-Archive -LiteralPath $File -DestinationPath "$Out/checked"
$Scan = & ./build/audio/client.exe scan "$Out/checked" | ConvertFrom-Json
if ($Scan.items.Count -ne 1 -or $Scan.items[0].version -ne $Package.version -or $Scan.items[0].format -ne 'VST3') {
    throw 'The scanner did not recognize the published sampler.'
}
$Bundle = $Scan.items[0].path
if ($Bundle -ne "$Out\checked\flipper-0.9.0-beta-Windows-x64\flipper.vst3") { throw 'Wrong bundle.' }
$HostExe = Resolve-Path 'build/host/flipper_hosttest_artefacts/Release/flipper_hosttest.exe'
$env:FLIPPER_TEST_ROOT = "$Out/sessions"
New-Item -Type Directory -Path $env:FLIPPER_TEST_ROOT | Out-Null
& $HostExe $Bundle | Tee-Object -FilePath build/audio/playback.txt
if ($LASTEXITCODE -ne 0 -or !(Select-String -LiteralPath build/audio/playback.txt -Pattern '[0-9]+ checks, 0 failed')) {
    throw 'flipper host playback failed.'
}
