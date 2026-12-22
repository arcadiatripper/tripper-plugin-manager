# tripper plugin manager · 0.2.1

설치한 플러그인의 버전을 확인하고 원하는 파일을 받는 한국어·영어 데스크톱 앱입니다. flipper 0.9.0 Beta를 받을 수 있습니다. **설정 → 업데이트 → 매니저 업데이트**에서 매니저 자체를 업데이트할 수 있습니다. 플러그인 설치와 교체는 직접 진행해 주세요.

[다운로드 · Downloads](https://github.com/arcadiatripper/tripper-plugin-manager/releases/tag/v0.2.1) · [시작하기 · Getting started](docs/START.md) · [버그 제보 · Report a bug](https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/viewform) · [출처 · Notices](docs/NOTICES.md) · [flipper](https://github.com/arcadiatripper/flipper-sampler)

**Windows 0.2.0 연결 오류**가 있으면 기존 앱을 종료하고 [0.2.1 Windows ZIP](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-Windows-x64.zip) 전체를 새 폴더에 풀어 실행하세요. 기존 설정과 즐겨찾기는 유지됩니다. 0.2.1부터는 Windows가 지원하는 보안 연결 방식을 사용합니다.

Browse instruments and effects, compare versions and download files. To update the app itself, open **Settings → Updates → Manager update**. The manager asks before replacing itself. It does not install plug-ins or run their installers.

[홈페이지](https://arcadiatripper.com/ko/updater/) · [Website](https://arcadiatripper.com/en/updater/)

If Windows 0.2.0 cannot connect, quit it and extract the [Windows 0.2.1 ZIP](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-Windows-x64.zip) into a fresh folder. Your settings and favorites carry over. The new Windows build uses the operating system's TLS defaults.

앱 오른쪽 아래 또는 **설정 → 정보 → 버그 제보**에서 문제를 알려 주세요. 이메일과 환경 정보는 선택 사항입니다.

Choose **Report a bug** in the lower-right corner or under **Settings → About**. Email and system details are optional.

## Platforms

- macOS 12.3 or newer, Universal. The build is ad hoc signed and has no Apple notarization.
- Windows 10/11 x64, .NET Framework 4.8 and Edge WebView2 Runtime. The build is unsigned. Extract the full ZIP and open `tripper plugin manager.exe` from its folder.

## Build and check

The desktop apps share the local HTML, CSS and JavaScript interface. Their native hosts read plug-in metadata and handle downloads. Node.js 20 or newer is used for the catalog checks.

```sh
node tests/core.cjs
node tests/beta-files.cjs
```

The second command also accepts a directory containing both official flipper ZIPs. It checks the exact byte counts and SHA-256 digests offered by the app.

### Mac

Use the Xcode command line tools from a Mac with the macOS SDK.

```sh
sh tests/mac.sh
sh tools/build-mac.sh
"tripper plugin manager.app/Contents/MacOS/Manager" --test
```

### Windows

Use PowerShell and a .NET SDK. The script retrieves the pinned reference assemblies and WebView2 SDK from NuGet, verifies the package hashes, and creates `build/windows`. The managed tests require the .NET 10 SDK. The desktop test also needs WebView2 Runtime.

```powershell
.\tools\build-windows.ps1 -Test -UpdateTest
dotnet run --project tests/TransferChecks.csproj -c Release
```

On a Mac with the .NET 10 SDK, `sh tools/build-windows.sh` and `sh tests/windows.sh` build the Windows package and check the managed code and PE files. Run the desktop tests on Windows.

### Optional integration checks

`sh tests/mac.sh --live` or `sh tests/windows.sh --live` downloads the corresponding flipper beta into temporary storage and verifies the transfer without installing it. On Windows, run `node tests/beta-files.cjs` and append `-- --live` to the managed test command. Use `.\tests\on-windows.ps1 -Release <directory>` with the manager ZIP and its official `SHA256SUMS.txt` to test the packaged app.

Third-party catalog data, fonts and runtime components are described in [NOTICES](docs/NOTICES.md).

### Windows audio compatibility

Use the optional **Windows manager** workflow on a disposable GitHub-hosted Windows runner. Choose `catalog` to test the [pinned packages](tests/audio/pins.json) using the manager's own downloader and scanner. Choose `flipper` to exercise sample playback and project recall with the matching VST3 host.

The catalog job verifies release files, extracts the packages without running setup, then loads each audio module in a separate test process. VST3 checks use generated MIDI and stereo signals at 44.1, 48 and 96 kHz. VST2 and VST3 modules also run basic audio checks in the pinned [pluginval distribution](https://github.com/Tracktion/pluginval/releases/tag/v1.0.4). CLAP checks use the validator's basic audio tests. The separate flipper test supplies a sample to the empty sampler. No test host or plug-in is bundled with the manager.

On Windows, a matching filename and length can trigger a local SHA-256 comparison against [known modules](native/windows/KnownModules.cs). The per-scan read budget for this check is 512 MiB. Other modules retain the normal version and manual matching behavior. The scanner never loads plug-in code. For release maintenance, review the generated module list with `node tests/audio/index.cjs build/audio/results.json` after generating `build/audio/packages.json` with `node tests/audio/packages.cjs`.
