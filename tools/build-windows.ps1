# Windows 10/11 x64, PowerShell and a .NET SDK. Creates an app folder without installing anything.
[CmdletBinding()]
param([switch]$Test,[switch]$UpdateTest,[switch]$IconTest,[string]$PluginArchive,[switch]$PluginLiveTest,[switch]$BuildConsentTest,[switch]$DownloadLiveTest)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($PluginLiveTest -and !$PluginArchive) { throw 'Use -PluginLiveTest with -PluginArchive.' }
if ($PluginArchive) { $PluginArchive=(Resolve-Path -LiteralPath $PluginArchive).Path }
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
$env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE = '1'
$env:DOTNET_CLI_HOME = Join-Path $PWD 'build/tmp'
$Build = Join-Path $PWD 'build'
$Cache = Join-Path $Build 'tmp/nuget'
$Output = Join-Path $Build 'windows'
$Stage = Join-Path $Build ('win-' + [guid]::NewGuid().ToString('N'))
foreach ($Directory in @($Cache, "$Stage/ui/assets", "$Stage/notices")) {
    New-Item -ItemType Directory -Path $Directory -Force | Out-Null
}
function Expand-VerifiedPackage([string]$Package, [string]$Version, [string]$Digest) {
    $Filename = "$Package.$Version.nupkg"
    $Path = Join-Path $Cache $Filename
    if (!(Test-Path -LiteralPath $Path)) {
        $Uri = "https://api.nuget.org/v3-flatcontainer/$Package/$Version/$Filename"
        Invoke-WebRequest -UseBasicParsing -Uri $Uri -OutFile $Path
    }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash -ne $Digest) {
        throw "Package verification failed for $Package"
    }
    $Destination = Join-Path $Build $Digest
    if (!(Test-Path -LiteralPath $Destination)) {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($Path, $Destination)
    }
    return $Destination
}
$Sdk = dotnet --list-sdks | Select-Object -Last 1
if ($Sdk -notmatch '^([^ ]+) \[(.*)\]$') { throw 'Install a supported .NET SDK first.' }
$Compiler = Join-Path $Matches[2] ($Matches[1] + '/Roslyn/bincore/csc.dll')
$Framework = Expand-VerifiedPackage 'microsoft.netframework.referenceassemblies.net48' '1.0.3' '8a7e348538e7eb91351696911689f49e3d4f63f8bab517432bbe159b8b1104a2'
$WebView = Expand-VerifiedPackage 'microsoft.web.webview2' '1.0.4402.50' 'ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b'
$AssemblyRefs = foreach ($Lib in @('mscorlib','System','System.Core','System.Drawing','System.IO.Compression','System.Net.Http','System.Web','System.Web.Extensions','System.Windows.Forms','System.Xml','System.Configuration','System.Runtime.Serialization')) {
    "/r:$Framework/build/.NETFramework/v4.8/$Lib.dll"
}
foreach ($Lib in @('Core','WinForms')) {
    $File = Join-Path $WebView "lib/net462/Microsoft.Web.WebView2.$Lib.dll"
    $AssemblyRefs += "/r:$File"
    Copy-Item -LiteralPath $File -Destination $Stage
}
$Code = Get-ChildItem -Path 'native/windows/*.cs' -File | Select-Object -ExpandProperty FullName
& dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /target:winexe /platform:x64 "/out:$Stage/tripper plugin manager.exe" /win32icon:native/windows/Tripper.ico /win32manifest:native/windows/app.manifest @AssemblyRefs @Code
if ($LASTEXITCODE -ne 0) { throw 'C# compilation failed.' }
Copy-Item -Path 'native/windows/tripper plugin manager.exe.config',"$WebView/runtimes/win-x64/native/WebView2Loader.dll" -Destination $Stage
Copy-Item -Path "$WebView/LICENSE.txt","$WebView/NOTICE.txt",'docs/NOTICES.md' -Destination "$Stage/notices"
Copy-Item -Path 'index.html','app.js','core.js','boot.js','panels.js','transfers.js','report.js','style.css' -Destination "$Stage/ui"
Copy-Item -Path 'assets/*.woff2','assets/*.svg','assets/OFL.txt','assets/catalog.js','assets/catalog-ko.js' -Destination "$Stage/ui/assets"
if (Test-Path $Output) { Move-Item -LiteralPath $Output -Destination "$Stage.previous" }
Move-Item -LiteralPath $Stage -Destination $Output
if ($UpdateTest) {
    # This fixture never enters the release directory or the shipping executable.
    $Trial = New-Item -ItemType Directory -Force -Path "$Build/updates-test"
    # The running desktop manager must never share its instance lock with this test.
    $TrialMutex = 'Local\TripperPluginManager.Trial.' + [guid]::NewGuid().ToString('N')
    $Handoff = (Get-Content -Encoding utf8 -Raw native/windows/ManagerHandoff.cs).Replace('Local\TripperPluginManager.02',$TrialMutex)
    if (!$Handoff.Contains($TrialMutex)) { throw 'Could not isolate the handoff test.' }
    $Handoff | Set-Content -Encoding utf8 "$Trial/IsolatedHandoff.cs"
    $UpdateCode = @("$Trial/IsolatedHandoff.cs",'native/windows/ManagerInstall.cs','native/windows/Transfer.cs')
    & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /define:HANDOFF /target:winexe /platform:x64 "/out:$Trial/tripper plugin manager.exe" @AssemblyRefs @UpdateCode native/windows/ManagerUpdate.cs tests/NextManager.cs
    if ($LASTEXITCODE -ne 0) { throw 'Update fixture build failed.' }
    & dotnet run --project tests/TransferChecks.csproj -c Release
    if ($LASTEXITCODE -ne 0) { throw 'Update verification tests failed.' }
    & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /target:exe /platform:x64 "/out:$Trial/DesktopPaths.exe" @AssemblyRefs native/windows/Inventory.cs native/windows/KnownModules.cs native/windows/Transfer.cs native/windows/ManagerUpdate.cs native/windows/ManagerInstall.cs tests/DesktopPaths.cs
    if ($LASTEXITCODE -ne 0) { throw 'Desktop path test build failed.' }
    & "$Trial/DesktopPaths.exe"
    if ($LASTEXITCODE -ne 0) { throw 'Desktop path checks failed.' }
    $Public = (Get-Content -Raw -LiteralPath "$Trial/trial.txt").Trim()
    if ($Public -cnotmatch '^[A-Za-z0-9+/]{87}=$') { throw 'Bad fixture key.' }
    $Pinned = (Get-Content -Raw -LiteralPath 'tools/update-public.txt').Trim()
    $Harness = New-Item -ItemType Directory -Path "$Trial/trial $([guid]::NewGuid().ToString('N'))"
    (Get-Content -Raw native/windows/ManagerUpdate.cs).Replace($Pinned,$Public) | Set-Content -Encoding utf8 "$Harness/Trial.cs"
    Copy-Item "$Trial/trial.json","$Trial/tripper-plugin-manager-0.2.1-Windows-x64.zip" -Destination $Harness
    Set-Content -LiteralPath "$Harness/trial-only.txt" -Value 'isolated test'
    & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /target:winexe /platform:x64 "/out:$Harness/tripper plugin manager.exe" @AssemblyRefs @UpdateCode "$Harness/Trial.cs" tests/Handoff.cs
    if ($LASTEXITCODE -ne 0) { throw 'Update parent build failed.' }
    $Before = (Get-FileHash "$Harness/tripper plugin manager.exe").Hash
    $Parent = Start-Process -FilePath "$Harness/tripper plugin manager.exe" -WindowStyle Hidden -PassThru
    if (!$Parent.WaitForExit(90000)) { throw 'Update handoff timed out.' }
    $Parent.Refresh()
    if ($Parent.ExitCode -ne 0) {
        if (Test-Path "$Harness/handoff.log") { Get-Content "$Harness/handoff.log" }
        throw "Failed to transfer control $($Parent.ExitCode)"
    }
    $Declined = $false
    for ($n=0; $n -lt 300; $n++) {
        if ((Test-Path "$Harness/reopened.txt") -and !(Get-ChildItem -Directory -Path "$Harness/tripper-update-*")) { break }
        # Leave Windows protection on. In an unattended test only close our own fixture's prompt.
        $Prompt = Get-Process -Name Update -ErrorAction SilentlyContinue | Where-Object {
            $_.Path -and $_.Path.StartsWith("$Harness\tripper-update-") -and
            $_.MainWindowTitle -in @('Open File - Security Warning','파일 열기 - 보안 경고')
        } | Select-Object -First 1
        if ($Prompt) {
            if ((Get-FileHash "$Harness/tripper plugin manager.exe").Hash -ne (Get-FileHash "$Trial/tripper plugin manager.exe").Hash) { throw 'Wrong executable at consent.' }
            if ((Get-Content -LiteralPath "$Harness/tripper plugin manager.exe" -Stream Zone.Identifier -Raw) -notmatch 'ZoneId=3') { throw 'Missing internet mark.' }
            if (!$Prompt.CloseMainWindow() -or !$Prompt.WaitForExit(12000)) { throw 'Could not cancel the fixture consent dialog.' }
            if ((Get-FileHash "$Harness/tripper plugin manager.exe").Hash -ne $Before) { throw 'Original executable not recovered.' }
            if ((Test-Path "$Harness/reopened.txt") -or (Test-Path "$Harness/ui/index.html")) { throw 'Cancelled launch left new app files.' }
            $Declined = $true
            break
        }
        Start-Sleep -Milliseconds 100
    }
    if (Test-Path "$Harness/handoff.log") { Get-Content "$Harness/handoff.log" }
    if ($Declined) {
        Write-Host 'PASS Windows signed update, exit, replacement, internet mark, system consent and rollback on cancellation. Successful restart requires interactive consent.'
    } else {
    if (!(Test-Path "$Harness/reopened.txt") -or (Get-ChildItem -Directory -Path "$Harness/tripper-update-*")) {
        Get-Process -Name 'Update','tripper plugin manager' -ErrorAction SilentlyContinue | Where-Object {
            $_.Path -and $_.Path.StartsWith($Harness.FullName + '\')
        } | Format-Table Name,Id,MainWindowTitle
        Get-ChildItem "$Harness" -Recurse -File | ForEach-Object { Write-Host $_.FullName.Substring($Harness.FullName.Length) }
        throw 'No restart or incomplete cleanup.'
    }
    if ((Get-FileHash "$Harness/tripper plugin manager.exe").Hash -ne (Get-FileHash "$Trial/tripper plugin manager.exe").Hash) { throw 'Wrong executable after restart.' }
    if ((Get-Content -LiteralPath "$Harness/tripper plugin manager.exe" -Stream Zone.Identifier -Raw) -notmatch 'ZoneId=3') { throw 'Missing internet mark.' }
    Write-Host 'PASS Windows signed update, app exit, replacement, restart, internet mark and cleanup.'
    }
}
if ($PluginArchive) {
    # Rehearse with the genuine release in private VST3 roots. Only a separate
    # test binary can inject fault points or substitute a non-elevated helper.
    $Archive=(Resolve-Path -LiteralPath $PluginArchive).Path
    if ((Get-FileHash -LiteralPath $Archive).Hash -ne '160ec2658cf620200409d6f6b06bedf8c6cfffb9e73739508f702af796cf82d6') {
        throw 'Expected the official flipper 0.9.0 Beta Windows archive.'
    }
    $Lab=(New-Item -ItemType Directory -Force -Path "$Build/plugin-tests").FullName
    Copy-Item -LiteralPath 'native/windows/tripper plugin manager.exe.config' -Destination "$Lab/PluginChecks.exe.config"
    foreach ($Variant in 'OLD','NEWER') {
        & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 "/define:$Variant" /target:library /platform:x64 "/out:$Lab/$Variant.dll" @AssemblyRefs tests/PluginStub.cs
        if ($LASTEXITCODE -ne 0) { throw 'Plugin version fixture compilation failed.' }
    }
    & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /define:PLUGIN_INSTALL_TEST /target:exe /platform:x64 /main:PluginChecks "/out:$Lab/PluginChecks.exe" /win32manifest:native/windows/app.manifest @AssemblyRefs @Code tests/PluginInstallChecks.cs
    if ($LASTEXITCODE -ne 0) { throw 'Plugin test compilation failed.' }
    & "$Lab/PluginChecks.exe" $Archive
    if ($LASTEXITCODE -ne 0) { throw 'Plugin installation tests failed.' }
    if ($PluginLiveTest) {
        $TrialPath=Join-Path $Lab ('live-'+[guid]::NewGuid().ToString('N').Substring(0,12))
        if (Test-Path -LiteralPath $TrialPath) { throw 'Unexpected test folder.' }
        Copy-Item -LiteralPath $Output -Destination $TrialPath -Recurse
        Copy-Item -LiteralPath "$Lab/OLD.dll" -Destination $TrialPath
        $TrialExe=Join-Path $TrialPath 'tripper plugin manager.exe'
        & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /define:PLUGIN_DESKTOP_TEST /target:winexe /platform:x64 "/out:$TrialExe" /win32icon:native/windows/Tripper.ico /win32manifest:native/windows/app.manifest @AssemblyRefs @Code tests/PluginDesktop.cs
        if ($LASTEXITCODE -ne 0) { throw 'WebView2 trial build failed.' }
        "Testing Windows plugin installation in $TrialPath"
        foreach ($Case in 'install','update','replace') {
            if ($Case -eq 'update') { Set-Content -LiteralPath "$TrialPath/earlier.txt" -Value '0.8.1 version fixture' }
            if ($Case -eq 'replace') { Set-Content -LiteralPath "$TrialPath/different.txt" -Value 'same module, incomplete resources' }
            $TrialApp=Start-Process -FilePath $TrialExe -WorkingDirectory $TrialPath -ArgumentList '--test --live' -WindowStyle Hidden -PassThru
            if (!$TrialApp.WaitForExit(200000)) { throw 'Plugin desktop test timed out.' }
            $TrialApp.Refresh()
            $Log=Join-Path $TrialPath "$Case-steps.log"
            if (Test-Path -LiteralPath $Log) { Get-Content -LiteralPath $Log }
            if ($TrialApp.ExitCode -ne 0) { throw "Plugin desktop test failed ($Case, $($TrialApp.ExitCode))." }
        }
    }
}
if ($DownloadLiveTest) {
    # Only the test assembly replaces the Windows launch with a recording stub.
    $Lab=(New-Item -ItemType Directory -Force -Path "$Build/download-tests").FullName
    $TrialPath=Join-Path $Lab ('live-'+[guid]::NewGuid().ToString('N').Substring(0,12))
    if (Test-Path -LiteralPath $TrialPath) { throw 'Unexpected download test folder.' }
    Copy-Item -LiteralPath $Output -Destination $TrialPath -Recurse
    $TrialExe=Join-Path $TrialPath 'tripper plugin manager.exe'
    & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /define:DOWNLOAD_DESKTOP_TEST /target:winexe /platform:x64 "/out:$TrialExe" /win32icon:native/windows/Tripper.ico /win32manifest:native/windows/app.manifest @AssemblyRefs @Code tests/DownloadDesktop.cs
    if ($LASTEXITCODE -ne 0) { throw 'Download UI test build failed.' }
    "Testing download actions in $TrialPath"
    $TrialApp=Start-Process -FilePath $TrialExe -WorkingDirectory $TrialPath -ArgumentList '--test --live' -WindowStyle Hidden -PassThru
    if (!$TrialApp.WaitForExit(420000)) { throw 'Download UI test timed out.' }
    $TrialApp.Refresh()
    $Log=Join-Path $TrialPath 'downloads.log'
    if (Test-Path -LiteralPath $Log) { Get-Content -LiteralPath $Log }
    if ($TrialApp.ExitCode -ne 0) { throw "Download UI test failed ($($TrialApp.ExitCode))." }
}
if ($BuildConsentTest) {
    # Build only. Running this helper is an interactive, separately requested test.
    $Lab=(New-Item -ItemType Directory -Force -Path "$Build/plugin-tests").FullName
    $Consent=Join-Path $Lab 'tripper Flipper UAC Test.exe'
    $ConsentCode=Get-ChildItem -Path 'native/windows/*.cs' | Where-Object { $_.BaseName -in 'Transfer','ManagerUpdate','Inventory','KnownModules','PluginFiles','PluginPackage','PluginInstall','PluginWorker' } | Select-Object -ExpandProperty FullName
    & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /target:exe /platform:x64 /main:PluginConsent "/out:$Consent" /win32icon:native/windows/Tripper.ico /win32manifest:native/windows/app.manifest @AssemblyRefs @ConsentCode tests/PluginConsent.cs
    if ($LASTEXITCODE -ne 0) { throw 'UAC test compilation failed.' }
    Copy-Item -LiteralPath 'native/windows/tripper plugin manager.exe.config' -Destination "$Consent.config"
    "Interactive UAC probe built at $Consent"
}
if ($IconTest) {
    # Keep the DPI harness and its test entry point out of the distributed folder.
    $Icons=New-Item -ItemType Directory -Force -Path (Join-Path $Build 'icon-tests')
    foreach ($Name in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll'){
        Copy-Item -LiteralPath (Join-Path $Output $Name) -Destination $Icons.FullName
    }
    Copy-Item -LiteralPath 'native/windows/tripper plugin manager.exe.config' -Destination "$Icons/Scale.exe.config"
    & dotnet $Compiler /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ /langversion:7.3 /define:ICON_DPI /target:exe /platform:x64 /main:ManagerIconChecks "/out:$Icons/Scale.exe" /win32icon:native/windows/Tripper.ico /win32manifest:native/windows/app.manifest @AssemblyRefs @Code tests/WindowsIcons.cs
    if ($LASTEXITCODE -ne 0) { throw 'Icon DPI harness compilation failed.' }
    & "$Icons/Scale.exe" native/windows/Tripper.ico
    if ($LASTEXITCODE -ne 0) { throw 'DPI test failed.' }
    & ./tests/windows-icons.ps1 -AppFolder $Output
}
if ($Test -and !$IconTest) {
    $Smoke = Start-Process -FilePath "$Output/tripper plugin manager.exe" -ArgumentList '--test' -WindowStyle Hidden -PassThru
    if (!$Smoke.WaitForExit(60000)) { throw 'Windows UI check timed out.' }
    $Smoke.Refresh()
    if ($Smoke.ExitCode -ne 0) { throw "Windows UI check failed with exit code $($Smoke.ExitCode)." }
}
Write-Output "$Output/tripper plugin manager.exe"
