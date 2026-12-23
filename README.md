# tripper plugin manager · 0.2.1

설치한 플러그인의 버전을 확인하고 원하는 파일을 받는 한국어·영어 데스크톱 앱입니다. Windows x64에서는 flipper 0.9.0 Beta VST3 상세 화면에서 **설치** 또는 **업데이트**를 선택할 수 있습니다. 오픈소스 플러그인은 다운로드 후 **설치 프로그램 실행** 또는 **ZIP 열기**로 설치를 진행하고 **설치 후 다시 스캔**을 누르세요. Mac 개발 빌드에서는 flipper 베타의 AU, VST3와 앱을 함께 설치·업데이트·다시 설치할 수 있습니다. 수동 다운로드는 Finder에서 여세요. 매니저 자체는 **설정 → 업데이트 → 매니저 업데이트**에서 따로 업데이트합니다.

[다운로드 · Downloads](https://github.com/arcadiatripper/tripper-plugin-manager/releases/tag/v0.2.1) · [시작하기 · Getting started](docs/START.md) · [버그 제보 · Report a bug](https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/viewform) · [출처 · Notices](docs/NOTICES.md) · [flipper](https://github.com/arcadiatripper/flipper-sampler)

**0.2.1 빌드 26** · [Windows x64 EXE](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-Windows-x64.exe) · [Mac Universal ZIP](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-macOS-universal.zip) · [SHA-256](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/SHA256SUMS.txt)

Windows에서는 받은 EXE 하나를 두 번 클릭하세요. 기존 ZIP판 사용자는 매니저를 종료하고 새 EXE를 다른 위치에 저장해 연 뒤 바로가기를 바꿔 주세요. 같은 Windows 계정의 설정과 즐겨찾기는 유지됩니다. [첫 실행 안내](docs/00-Windows-Start-KO.png)에서 보안 경고와 [flipper 단독 다운로드](https://arcadiatripper.com/ko/flipper/#direct)를 확인할 수 있습니다. [검증 결과와 Mac 인수인계](docs/WINDOWS-PORTABLE.ko.md)를 함께 확인하세요.

Browse instruments and effects, compare versions and download files. On Windows x64, select **Install** or **Update** for flipper 0.9.0 Beta VST3. For open-source plug-ins, choose **Run installer** or **Open ZIP**, complete the installation, then choose **Rescan after installation**. The Mac development build can install, update or reinstall the flipper beta (AU, VST3 and app). Open manual downloads in Finder. Update the app itself separately in **Settings → Updates → Manager update**.

[홈페이지](https://arcadiatripper.com/ko/updater/) · [Website](https://arcadiatripper.com/en/updater/)

[Code signing policy](docs/signpath/CODE-SIGNING.md) · [개인정보와 제거 방법 · Privacy and removal](docs/signpath/PRIVACY.md) · [심사 준비 현황](docs/signpath/README.ko.md)

Windows 코드 서명 정책은 신청 전 초안입니다. 현재 Windows EXE는 미서명입니다. The Windows policy is a draft. No application has been submitted and the Windows EXE is unsigned.

**Windows portable** · Build 26 runs from a single EXE. When moving from a ZIP build, close it and open the new EXE from a separate location. Your settings and favorites stay with your Windows account.

앱 오른쪽 아래 또는 **설정 → 정보 → 버그 제보**에서 문제를 알려 주세요. 이메일과 환경 정보는 선택 사항입니다.

Choose **Report a bug** in the lower-right corner or under **Settings → About**. Email and system details are optional.

## Platforms

- macOS 12.3 or newer, Universal. The build is ad hoc signed and has no Apple notarization.
- Windows 10/11 x64, .NET Framework 4.8 and Edge WebView2 Runtime. The build is unsigned. Double-click the portable EXE. The app stores preferences, WebView data and a verified loader cache in the local user profile.

## Build and check

The desktop apps share the local HTML, CSS and JavaScript interface. Their native hosts read plug-in metadata and handle downloads. Node.js 20 or newer is used for the catalog checks.

```sh
node tests/core.cjs
node tests/beta-files.cjs
```

The second command also accepts a directory containing both official flipper ZIPs. It checks the exact byte counts and SHA-256 digests offered by the app.

### Mac

Use Xcode 26 or later on a Mac to compile the Icon Composer asset and Universal executable. CI builds on macOS 26. Select the optional Intel check to run the same extracted Universal ZIP on an Intel Mac.

```sh
sh tests/mac.sh
sh tools/build-mac.sh
"tripper plugin manager.app/Contents/MacOS/Manager" --test
```

Mac installer tests use an isolated home. To exercise real extraction and quarantine propagation, place the official macOS beta ZIP at `build/fixture/flipper.zip` before running `sh tests/mac.sh`. Otherwise the tests stage synthetic bundles. See [Mac verification](docs/PLUGIN-INSTALL.md#mac-development-build).

### Windows

Use PowerShell 7, Node.js 20 or later and a .NET SDK. The script retrieves the pinned reference assemblies and WebView2 SDK from NuGet, verifies the package hashes, and creates `build/windows`. The managed tests require the .NET 10 SDK. The desktop test also needs WebView2 Runtime.

```powershell
.\tools\build-windows.ps1 -Test -UpdateTest -PortableTest
$line = .\tools\package-windows.ps1 -Destination release/review
$line | Set-Content release/review/SHA256SUMS.txt -Encoding ascii
.\tests\on-windows.ps1 -Release release/review -Restricted
dotnet run --project tests/TransferChecks.csproj -c Release
```

Use a fresh output folder for each candidate. Run `-InteractiveUpdate` separately for a supervised launch and cancellation rehearsal. The mock notice uses an ephemeral key. For the Windows guide, run `npm ci --ignore-scripts --prefix tools/windows-start` then `npm --prefix tools/windows-start run generate`.

On a Mac with the .NET 10 SDK, `sh tools/build-windows.sh` and `sh tests/windows.sh` build the Windows package and check the managed code and PE files. Run the desktop tests on Windows.

Add `-IconTest` on Windows to check the embedded artwork, Explorer, a temporary shortcut, the live window and repeated DPI changes. See [Sky Bloom artwork](tools/icon/README.md) for the transparent glass renderer, size-specific previews and macOS ICNS and iconset exports.

To test the Windows VST3 installer, pass `-PluginArchive <path-to-official-Windows-beta.zip>` and optionally `-PluginLiveTest`. These tests use isolated directories. The latter runs a test build of the desktop UI and downloads the official beta. See [Windows plug-in installation](docs/PLUGIN-INSTALL.md) for the separate consent test and the release review checklist.

Use `-DownloadLiveTest` to check the Windows download actions. A separate WebView2 test build downloads Dexed (EXE), ZL Compressor (MSI) and RipplerX (ZIP) into a temporary profile. It records the Windows launch requests without starting any installers or Explorer. Screenshots and a log are saved in `build/download-tests`.

After `-UpdateTest`, run `dotnet run --project tests/TransferChecks.csproj -c Release -- --idle` to exercise a stalled response and distinguish the 15-second metadata timeout from a user cancellation. This test uses an in-memory HTTP handler.

Direct file opening requires a match against the bundled catalog or the pinned flipper package. New release files remain available through Explorer until reviewed. When refreshing `assets/catalog.js`, review the Windows offers and update `CatalogHash` in `native/windows/DownloadedFile.cs` to the SHA-256 of the trimmed UTF-8 text. Verify with `node tests/core.cjs` and `-DownloadLiveTest`.

### Check the smallest Windows layout

Open `tests/screen.html?win-actions,720,460` or `tests/screen.html?en-dark-win-actions,720,460` locally. The page title reports the test result and the number of products with compatible packages. The check visits every detail page, checks horizontal overflow and verifies that each available main action fits without scrolling. It uses the test inventory and makes no downloads.

### Optional integration checks

`sh tests/mac.sh --live` or `sh tests/windows.sh --live` downloads the corresponding flipper beta into temporary storage and verifies the transfer without installing it. On Windows, run `node tests/beta-files.cjs` and append `-- --live` to the managed test command. Use `.\tests\on-windows.ps1 -Release <directory>` with the manager ZIP and its official `SHA256SUMS.txt` to test the packaged app.

Third-party catalog data, fonts and runtime components are described in [NOTICES](docs/NOTICES.md).

### Windows audio compatibility

Use the optional **Windows manager** workflow on a disposable GitHub-hosted Windows runner. Choose `catalog` to test the [pinned packages](tests/audio/pins.json) using the manager's own downloader and scanner. Choose `flipper` to exercise sample playback and project recall with the matching VST3 host.

The catalog job verifies release files, extracts the packages without running setup, then loads each audio module in a separate test process. VST3 checks use generated MIDI and stereo signals at 44.1, 48 and 96 kHz. VST2 and VST3 modules also run basic audio checks in the pinned [pluginval distribution](https://github.com/Tracktion/pluginval/releases/tag/v1.0.4). CLAP checks use the validator's basic audio tests. The separate flipper test supplies a sample to the empty sampler. No test host or plug-in is bundled with the manager.

On Windows, a matching filename and length can trigger a local SHA-256 comparison against [known modules](native/windows/KnownModules.cs). The per-scan read budget for this check is 512 MiB. Other modules retain the normal version and manual matching behavior. The scanner never loads plug-in code. For release maintenance, review the generated module list with `node tests/audio/index.cjs build/audio/results.json` after generating `build/audio/packages.json` with `node tests/audio/packages.cjs`.
