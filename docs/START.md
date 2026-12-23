# tripper plugin manager 0.2.1

빌드 26 · Build 26

[홈페이지 · Website](https://arcadiatripper.com/ko/updater/) · [GitHub Releases](https://github.com/arcadiatripper/tripper-plugin-manager/releases/tag/v0.2.1)

## 매니저 업데이트

**Windows 포터블 EXE 처음 열기**

[첫 실행 안내](00-Windows-Start-KO.png)를 확인하세요. `tripper-plugin-manager-0.2.1-Windows-x64.exe` 파일 하나를 보관할 곳으로 옮겨 두 번 클릭합니다. 설치 경로를 정하거나 압축을 풀 필요가 없습니다. Windows용 EXE에는 디지털 서명이 없습니다. SmartScreen 경고가 뜨면 출처와 파일을 확인하세요. 출처를 확신할 수 없거나 악성 프로그램이 감지되면 실행하지 마세요. [매니저 없이 flipper만 받기](https://arcadiatripper.com/ko/flipper/#direct)도 가능합니다.

**기존 ZIP판에서 옮겨 오거나 수동으로 업데이트하기**

기존 매니저를 닫고 새 EXE를 여세요. ZIP판과는 다른 곳에 두고 바로가기의 대상도 바꿔 주세요. 포터블 버전끼리 교체할 때는 기존 이름과 위치를 유지하면 됩니다. 설정과 즐겨찾기는 같은 PC의 Windows 계정에 남습니다. USB를 다른 컴퓨터로 옮기면 해당 컴퓨터의 설정을 사용합니다.

**설정 → 업데이트 → 매니저 업데이트**에서 새 버전을 확인하세요. **업데이트**를 누르고 확인하면 매니저만 교체하고 다시 엽니다. 플러그인과 설정은 그대로 유지됩니다. **자동 확인**을 수동으로 바꾸면 직접 확인할 때만 새 버전을 조회합니다.

운영체제에서 앱을 열지 물어볼 수 있습니다. 쓰기 권한이 없거나 앱을 열 수 없으면 [공식 다운로드](https://arcadiatripper.com/ko/updater/)에서 파일과 출처를 확인하세요.

## 플러그인 찾기

**Ctrl + F**(Mac은 **⌘ + F**)를 누르고 제품명이나 제작자 이름을 입력하세요. **↓**로 목록에 들어가 **↑ / ↓**로 이동하고 **Enter**로 상세 화면을 엽니다. **Esc**로 목록에 돌아갑니다. 검색 결과가 없으면 **전체에서 검색** 또는 **필터 초기화**로 검색어를 유지한 채 범위를 넓힐 수 있습니다.

## Windows에서 수동 설치 확인하기

1. **다운로드 → 설치와 재스캔 안내**에서 이 PC의 VST3와 CLAP 검색 경로를 확인하세요. ZIP을 풀었을 때 설치 프로그램이 있으면 제작자의 안내를 따르세요. 직접 복사하는 제품은 내부 파일까지 포함한 `.vst3` 폴더 전체, `.clap` 파일 또는 VST2 플러그인 `.dll`을 해당 형식의 폴더에 넣습니다.
2. **설치 후 다시 스캔**을 누르세요. **내 플러그인**에서 제품명이나 모듈 이름을 검색할 수 있습니다. 같은 제품의 악기와 이펙트는 상세 화면에서 구분됩니다.
3. **배포본 일치**는 확인한 모듈의 이름, 크기와 SHA-256이 알려진 배포본과 같다는 뜻입니다. 이때는 배포 버전으로 비교합니다. 내부 파일 표기가 다르면 두 값을 함께 표시합니다. 스캔할 때 플러그인을 실행하지 않습니다.

GitHub 요청 한도에 도달하면 **설정 → 업데이트**에서 다시 확인할 수 있는 시각을 확인하세요. 저장된 목록의 다운로드는 계속 이용할 수 있습니다.

## flipper 0.9.0 Beta 설치

1. 사용 중인 컴퓨터에 맞는 매니저를 여세요.
   - macOS 12.3 이상에서 ZIP을 풀고 `tripper plugin manager.app`을 여세요. Apple Silicon과 Intel을 모두 지원합니다. 임시 서명 상태로 Apple 공증을 받지 않았습니다.
   - Windows 10/11 x64에서는 매니저 EXE를 두 번 클릭하세요. 앱은 서명되지 않았으며 .NET Framework 4.8과 [WebView2 런타임](https://developer.microsoft.com/microsoft-edge/webview2/)이 필요합니다.
2. 프로젝트를 저장하고 DAW를 종료하세요. **모든 플러그인**에서 `flipper`를 열어 주세요.
3. **Windows x64**에서는 **설치** 또는 **업데이트**를 누르세요. 매니저가 공식 배포 정보와 ZIP, 번들 파일을 검증합니다. Windows가 관리자 승인을 요청하면 앱과 출처를 확인하세요. 취소하면 기존 설치가 유지됩니다.
4. 매니저가 Windows 공용 VST3 폴더에 번들 전체를 설치한 뒤 다시 스캔합니다. 완료 메시지와 **내 플러그인**의 버전을 확인하세요. 사용 중이라는 안내가 뜨면 DAW와 플러그인 호스트를 닫고 **다시 시도**를 누르세요.

Windows에서 같은 버전이지만 파일이 다르면 **공식 베타로 교체**가 표시됩니다. 기존 빌드를 유지하려면 그대로 두세요. 교체를 선택하면 추가 확인을 거칩니다. 업데이트와 교체 시 기존 번들을 먼저 백업하고, 교체 중 오류가 나면 복원을 시도합니다. **이전 버전 백업 → 백업 위치 열기**에서 확인할 수 있습니다. 자동 복구에 실패하면 다시 설치하기 전에 백업을 확인하세요. 매니저는 사용자 프리셋과 설정을 수정하지 않습니다. 다른 위치에 설치본이 있거나 번들에 알 수 없는 파일이 있으면 자동 설치를 중단합니다.

**Mac 개발 빌드**에서는 곡을 저장하고 DAW와 flipper를 종료한 다음 **설치**, **업데이트**, **다시 설치** 중 표시된 버튼을 누르세요. 확인 창에서 버전과 출처, 대상 경로를 확인하고 동의하면 ZIP 크기와 SHA-256을 검증합니다. AU와 VST3는 사용자 라이브러리, 앱은 `~/Applications`에 설치한 뒤 다시 스캔합니다. 기존 번들은 `~/Library/Application Support/tripper/Flipper Backups`에 백업합니다. 교체에 실패하면 복원 결과를 확인하세요. 이 베타는 Apple 공증 전입니다. 보안 알림이 뜨면 출처를 확인하고 macOS 안내를 따르세요. Logic Pro를 다시 열고 악기 목록에서 **AU → tripper → flipper**를 확인하세요.

**수동 설치**를 원하면 **수동 다운로드**를 선택하세요. 기존 Mac 공개판에서는 **베타 다운로드** 또는 **다시 받기**를 선택하세요. 저장 위치를 확인하고 **다운로드 시작**을 누르세요. **다운로드**에서 ZIP을 찾아 압축을 풀고 `README.txt`를 따라 설치한 뒤 **다시 스캔**을 누르세요. 직접 받으실 때는 공식 릴리스의 `SHA256SUMS.txt`와 비교해 주세요.

[flipper 설치와 복원](https://arcadiatripper.com/ko/flipper/manual/#ch1) · [업데이터 사용법](https://arcadiatripper.com/ko/updater/#flipper)

## 오픈소스 플러그인

**오픈소스** 목록에서 악기나 이펙트를 선택하세요. **자세히 → 다운로드**에서 컴퓨터에 맞는 파일과 저장 위치를 검토한 뒤 **다운로드 시작**을 누르세요. 사용 중인 환경에 맞는 파일이 없으면 제작자 페이지에서 지원 환경을 확인해 주세요.

Windows에서는 다운로드가 끝나면 프로젝트를 저장하고 DAW를 닫으세요. **다운로드 완료**에서 제품 이름 아래의 버튼을 누릅니다. 창을 닫았다면 상단의 **다운로드** 또는 목록의 **설치 계속**을 누르세요.

- **설치 프로그램 실행**을 누르면 파일 이름과 배포처가 표시됩니다. 신뢰하는 파일인지 확인한 뒤 제작자의 안내에 따라 설치하세요. 단독 실행 앱일 수 있는 파일은 **EXE 실행**으로 표시됩니다.
- **ZIP 열기**를 누르고 **모두 압축 풀기**를 선택하세요. 매니저에 설치할 폴더나 파일 이름이 표시되면 참고하세요. 압축을 푼 뒤 제작자의 설명서를 확인하세요.
- **폴더에서 보기**는 파일 위치만 보여 줍니다. 매니저가 열 수 있는 배포본인지 확인되지 않으면 **탐색기에서 파일 보기**로 안내합니다. Mac에서는 **Finder에서 보기**를 누르세요.

설치를 마쳤으면 **설치 후 다시 스캔**을 누르세요. 매니저가 버전을 확인하면 **설치 확인** 옆에 플러그인 형식이 표시됩니다. 이전 버전만 보인다면 설치할 때 선택한 형식을 확인하세요. 다른 위치에 설치했다면 **검색 폴더 확인**에서 해당 폴더를 추가하세요. DAW에서도 플러그인 목록을 새로 고쳐 주세요. 단독 실행 앱과 음원은 플러그인 스캔 대상에서 제외됩니다.

오픈소스 제품의 **업데이트 파일 받기**는 설치 파일을 내려받습니다. 받은 파일을 열어 설치를 마치세요. **버전 차이**가 보이면 제품 상세에서 형식별로 어떤 버전이 설치되어 있는지 먼저 확인하세요.

**이전에 받은 파일**을 펼치면 지난 기록이 보입니다. 앱을 종료하면 최근 20개 기록이 남습니다. **기록만 지우기**를 눌러도 받은 파일은 저장 폴더에 남아 있습니다.

## 매니저 버그 제보

오른쪽 아래 **버그 제보** 또는 **설정 → 정보 → 버그 제보**를 여세요. 문제가 생긴 순서와 화면에 나온 메시지를 적어 주세요. 이메일과 화면에 표시된 환경 정보는 선택 사항입니다. 개인 폴더 경로, 비밀번호, 라이선스 키는 적지 마세요.

전송에 동의하고 **제보 보내기**를 누르면 Google 설문지로 접수합니다. 결과를 확인할 수 없으면 앱을 닫기 전까지 작성한 내용을 다시 열어 복사할 수 있습니다. 중복 접수를 막기 위해 자동으로 다시 보내지 않습니다. 앱이 열리지 않을 때는 [매니저 전용 설문지](https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/viewform)를 이용하세요.

## 업데이트와 개인정보

- flipper는 사용자가 설치나 다운로드를 선택할 때만 받습니다. 첫 정식판 알림은 선택 사항입니다. 자동 설치는 검증한 베타에 한하며, 파일이 일치하지 않으면 설치를 중단합니다.
- 앱은 설치된 플러그인의 이름과 형식, 버전을 기기에서 확인합니다. 목록을 외부로 보내지 않습니다. 공개 목록과 배포 정보를 갱신할 때는 각 정보 제공처에 연결됩니다. 기본 확인 주기는 하루 한 번이며 설정에서 수동으로 바꿀 수 있습니다.
- 다른 제작자의 플러그인도 각 제작자의 설치 방법과 이용 조건을 확인해 주세요. 매니저를 사용하지 않아도 [flipper를 직접 받으실 수 있습니다](https://arcadiatripper.com/ko/flipper/#download).

## Update the manager

**First launch on Windows**

Move `tripper-plugin-manager-0.2.1-Windows-x64.exe` to a convenient location and double-click it. The Windows EXE is unsigned. If SmartScreen appears, check the download source and the file. Stop if the source is unclear or a malware warning appears. You can also [download flipper separately](https://arcadiatripper.com/en/flipper/#direct).

**Moving from a ZIP build or updating manually**

Quit the old manager and open the new EXE. Keep it away from any former ZIP installation and point your shortcuts at the new file. For subsequent manual updates, replace the EXE with the new one at the same path. Preferences and favorites stay in your Windows profile on this PC. Moving the EXE to another computer uses that computer’s settings.

Choose **Settings → Updates → Manager update**. If an update is available, choose **Update** and confirm to replace and reopen the manager. Your plug-ins and preferences stay in place. Set **Check automatically** to **Manually** for on-demand checks only.

Your operating system may ask before opening the updated app. If the folder is read-only or launch is blocked, check the file and its origin on the [official download page](https://arcadiatripper.com/en/updater/).

## Report a manager bug

Select **Report a bug** in the lower-right corner or under **Settings → About**. Describe your steps and any on-screen message. Email and the system details shown are optional. Leave out personal paths, passwords and license keys.

After you agree and select **Send report**, the app submits your report through Google Forms. If receipt is uncertain, you can reopen and copy the draft until you quit. The app will not retry automatically. If the app cannot open, use the [manager report form](https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/viewform).

## Find a plug-in

Press **Ctrl + F** (**⌘ + F** on Mac) and type the product or developer name. Press **↓** to enter the list, **↑ / ↓** to move, **Enter** to open details and **Esc** to return. If there are no results, **Search all plugins** or **Clear filters** keeps your search text while widening the search.

## Check a manual installation on Windows

1. Open **Downloads → Installation and scanning** to find the VST3 and CLAP folders on this PC. Extract ZIP files first. Follow the publisher's instructions for setup programs. For manual installs, copy the complete `.vst3` bundle, `.clap` file or VST2 plug-in `.dll` into the folder for that format.
2. Choose **Rescan after installation**. Search by product or module name under **My plugins**. Open the details to see the instruments and effects in a suite.
3. **Release match** means the module's filename, size and SHA-256 match a known release. The manager compares the release version and also shows the internal file version if it differs. Scanning does not run plug-ins.

If GitHub limits release checks, see **Settings → Updates** for the retry time. Saved downloads remain available from the catalog.

## Install flipper 0.9.0 Beta

1. On macOS 12.3 or later, extract the manager ZIP and open `tripper plugin manager.app`. It includes Intel and Apple Silicon code, is ad hoc signed and has no Apple notarization. On Windows 10/11 x64, double-click the portable EXE. The Windows build is unsigned and needs .NET Framework 4.8 and [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).
2. Save your project and quit your DAW. Open `flipper` under **All plugins**.
3. **On Windows x64**, choose **Install** or **Update**. The manager checks the official release, ZIP and bundle contents. If Windows asks for administrator approval, review the app and its origin. Cancelling leaves the existing installation in place.
4. The manager installs the entire bundle in the shared Windows VST3 folder and rescans it. Check the version under **My plugins**. If the plug-in is in use, close your DAW and any other hosts, then select **Retry**.

On Windows, if the same version has different files, **Switch to official beta** asks for confirmation. Leave it alone to keep your build. The manager backs up the existing bundle before replacement and attempts to restore it on failure. Choose **Previous version backup → Show backup** to find it. If recovery fails, check the backup before retrying. User presets and settings stay in place. An extra copy in another location or unexpected files in the bundle will stop automatic installation.

**Mac development build** — Save your project and quit your DAW and flipper. Choose **Install**, **Update** or **Reinstall**. Review the version, source and paths before confirming. The manager verifies the ZIP size and SHA-256, backs up existing bundles under `~/Library/Application Support/tripper/Flipper Backups`, installs AU and VST3 in your user library and the app in `~/Applications`, then rescans. If replacement fails, check the recovery result. Apple has not notarized this beta. Verify the source and follow any macOS security prompts. Reopen Logic Pro and look for **AU → tripper → flipper** in the instrument list.

For **manual installation**, select **Manual download**. On the earlier public Mac build, choose **Download beta** or **Download again**. Check the destination, then choose **Start download**. Locate the ZIP in **Downloads**, extract it, follow the enclosed `README.txt` and rescan. For direct downloads, compare the digest with `SHA256SUMS.txt` from the official release.

To get third-party instruments and effects, select **Open source**, then **Details → Download**. Review the file and destination before choosing **Start download**. If a compatible download is unavailable, check the developer’s website.

On Windows, save your project and close your DAW. Under **Downloaded**, use the button below the plug-in name. To return to a saved file, choose **Downloads** at the top or **Continue** in the library.

- Choose **Run installer**, check the filename and source, then follow the publisher’s instructions if you trust the file. A program that may run as a standalone app is labeled **Run EXE**.
- Choose **Open ZIP**, then **Extract All**. Look for the file or folder named in the manager and check the publisher’s instructions in the extracted folder.
- **Show in folder** selects the file. For releases the manager cannot identify, use **Show in Explorer**. On Mac, choose **Show in Finder**.

When setup is complete, choose **Rescan after installation**. If the manager detects the matching version, it shows **Installed** with the plug-in format. If you still see an older version, check the formats you selected during setup. If you installed elsewhere, use **Check scan folders** to add that folder. Refresh the plug-in list in your DAW too. Scans exclude standalone apps and sound libraries.

For open-source products, **Download update** saves the file. Open it to finish installing the update. If you see **Mixed versions**, review the installed versions by format in the plug-in details first.

Expand **Earlier downloads** to see older entries. The most recent 20 entries are kept when you quit. **Clear history only** leaves your files in the download folder.

You choose when to install or download flipper. Checks for the first stable release are optional. Automatic installation is limited to the reviewed beta and stops if the package does not match. Your installed plug-in list stays on your computer. Catalog and release checks contact their publishers once a day by default. You can switch these checks to manual in settings.

[Direct download](https://arcadiatripper.com/en/flipper/#download) · [Installation and recovery](https://arcadiatripper.com/en/flipper/manual/#ch1) · [Manager guide](https://arcadiatripper.com/en/updater/#flipper)
