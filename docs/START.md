# tripper plugin manager 0.2.1

빌드 24 · Build 24

[홈페이지 · Website](https://arcadiatripper.com/ko/updater/) · [GitHub Releases](https://github.com/arcadiatripper/tripper-plugin-manager/releases/tag/v0.2.1)

## 매니저 업데이트

**Windows 0.2.0에서 연결 오류가 날 때**

기존 앱을 종료하고 [0.2.1 Windows ZIP](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-Windows-x64.zip) 전체를 새 폴더에 풀어 주세요. 새 폴더의 `tripper plugin manager.exe`를 열면 기존 설정과 즐겨찾기를 그대로 사용합니다. 기존 앱에서 업데이트 공지까지 받지 못할 때도 이 방법을 쓸 수 있습니다. 바로가기가 있다면 새 폴더의 실행 파일로 변경해 주세요.

**설정 → 업데이트 → 매니저 업데이트**에서 새 버전을 확인하세요. **업데이트**를 누르고 확인하면 매니저만 교체하고 다시 엽니다. 플러그인과 설정은 그대로 유지됩니다. **자동 확인**을 수동으로 바꾸면 직접 확인할 때만 새 버전을 조회합니다.

운영체제에서 앱을 열지 물어볼 수 있습니다. 쓰기 권한이 없거나 앱을 열 수 없으면 [공식 다운로드](https://arcadiatripper.com/ko/updater/)에서 파일과 출처를 확인하세요.

## Windows에서 설치 확인하기

1. **다운로드 → 설치와 재스캔 안내**에서 이 PC의 VST3와 CLAP 검색 경로를 확인하세요. ZIP을 풀었을 때 설치 프로그램이 있으면 제작자의 안내를 따르세요. 직접 복사하는 제품은 내부 파일까지 포함한 `.vst3` 폴더 전체, `.clap` 파일 또는 VST2 플러그인 `.dll`을 해당 형식의 폴더에 넣습니다.
2. **설치 후 다시 스캔**을 누르세요. **내 플러그인**에서 제품명이나 모듈 이름을 검색할 수 있습니다. 같은 제품의 악기와 이펙트는 상세 화면에서 구분됩니다.
3. **배포본 일치**는 확인한 모듈의 이름, 크기와 SHA-256이 알려진 배포본과 같다는 뜻입니다. 이때는 배포 버전으로 비교합니다. 내부 파일 표기가 다르면 두 값을 함께 표시합니다. 스캔할 때 플러그인을 실행하지 않습니다.

GitHub 요청 한도에 도달하면 **설정 → 업데이트**에서 다시 확인할 수 있는 시각을 확인하세요. 저장된 목록의 다운로드는 계속 이용할 수 있습니다.

## flipper 받기

1. 사용 중인 컴퓨터에 맞는 매니저 ZIP을 풀어 주세요.
   - macOS 12.3 이상에서 `tripper plugin manager.app`을 여세요. Apple Silicon과 Intel을 모두 지원합니다. 임시 서명 상태로 Apple 공증을 받지 않았습니다.
   - Windows 10/11 x64에서는 ZIP 전체를 새 폴더에 풀고 `tripper plugin manager.exe`를 여세요. DLL 파일과 `ui` 폴더를 함께 보관하세요. 앱은 서명되지 않았으며 .NET Framework 4.8과 [WebView2 런타임](https://developer.microsoft.com/microsoft-edge/webview2/)이 필요합니다.
2. **모든 플러그인**에서 `flipper`를 찾아 상세 화면을 열고 **베타 다운로드**를 누르세요. 이미 같은 버전이 있으면 **다시 받기**로 표시됩니다. 운영체제와 형식, 저장 위치를 확인하고 **다운로드 시작**을 누르세요.
3. **다운로드**의 폴더 아이콘을 눌러 ZIP을 찾으세요. 매니저가 파일 크기와 SHA-256을 확인합니다. 직접 받으실 때는 공식 릴리스의 `SHA256SUMS.txt`와 비교해 주세요. 운영체제가 실행을 차단하면 먼저 출처를 확인해 주세요.
4. 곡을 저장하고 DAW를 완전히 종료한 뒤 ZIP을 풀고 `README.txt`의 설치 방법을 따라 주세요. 매니저는 플러그인을 자동으로 설치하거나 교체하지 않습니다. 설치 후 **다시 스캔**으로 확인하세요.

[flipper 설치와 복원](https://arcadiatripper.com/ko/flipper/manual/#ch1) · [업데이터 사용법](https://arcadiatripper.com/ko/updater/#flipper)

## 오픈소스 플러그인

**오픈소스** 목록에서 악기나 이펙트를 선택하세요. **자세히 → 다운로드**에서 컴퓨터에 맞는 파일과 저장 위치를 검토한 뒤 **다운로드 시작**을 누르세요. 사용 중인 환경에 맞는 파일이 없으면 제작자 페이지에서 지원 환경을 확인해 주세요.

## 매니저 버그 제보

오른쪽 아래 **버그 제보** 또는 **설정 → 정보 → 버그 제보**를 여세요. 문제가 생긴 순서와 화면에 나온 메시지를 적어 주세요. 이메일과 화면에 표시된 환경 정보는 선택 사항입니다. 개인 폴더 경로, 비밀번호, 라이선스 키는 적지 마세요.

전송에 동의하고 **제보 보내기**를 누르면 Google 설문지로 접수합니다. 결과를 확인할 수 없으면 앱을 닫기 전까지 작성한 내용을 다시 열어 복사할 수 있습니다. 중복 접수를 막기 위해 자동으로 다시 보내지 않습니다. 앱이 열리지 않을 때는 [매니저 전용 설문지](https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/viewform)를 이용하세요.

## 업데이트와 개인정보

- flipper 0.9.0 Beta는 직접 선택해서 받습니다. flipper의 첫 정식판 확인은 선택 사항입니다. 베타 다운로드에는 이 설정이 필요하지 않습니다.
- 앱은 설치된 플러그인의 이름과 형식, 버전을 기기에서 확인합니다. 목록을 외부로 보내지 않습니다. 공개 목록과 배포 정보를 갱신할 때는 각 정보 제공처에 연결됩니다. 기본 확인 주기는 하루 한 번이며 설정에서 수동으로 바꿀 수 있습니다.
- 다른 제작자의 플러그인도 각 제작자의 설치 방법과 이용 조건을 확인해 주세요. 매니저를 사용하지 않아도 [flipper를 직접 받으실 수 있습니다](https://arcadiatripper.com/ko/flipper/#download).

## Update the manager

**Connection errors on Windows 0.2.0**

Quit the old app and extract the entire [Windows 0.2.1 ZIP](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-Windows-x64.zip) into a new folder. Open `tripper plugin manager.exe` there. It uses your existing settings and favorites. This also works when the old app cannot check for updates. Point any shortcuts to the new executable.

Choose **Settings → Updates → Manager update**. If an update is available, choose **Update** and confirm to replace and reopen the manager. Your plug-ins and preferences stay in place. Set **Check automatically** to **Manually** for on-demand checks only.

Your operating system may ask before opening the updated app. If the folder is read-only or launch is blocked, check the file and its origin on the [official download page](https://arcadiatripper.com/en/updater/).

## Report a manager bug

Select **Report a bug** in the lower-right corner or under **Settings → About**. Describe your steps and any on-screen message. Email and the system details shown are optional. Leave out personal paths, passwords and license keys.

After you agree and select **Send report**, the app submits your report through Google Forms. If receipt is uncertain, you can reopen and copy the draft until you quit. The app will not retry automatically. If the app cannot open, use the [manager report form](https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/viewform).

## Check an installation on Windows

1. Open **Downloads → Installation and scanning** to find the VST3 and CLAP folders on this PC. Extract ZIP files first. Follow the publisher's instructions for setup programs. For manual installs, copy the complete `.vst3` bundle, `.clap` file or VST2 plug-in `.dll` into the folder for that format.
2. Choose **Rescan after installation**. Search by product or module name under **My plugins**. Open the details to see the instruments and effects in a suite.
3. **Release match** means the module's filename, size and SHA-256 match a known release. The manager compares the release version and also shows the internal file version if it differs. Scanning does not run plug-ins.

If GitHub limits release checks, see **Settings → Updates** for the retry time. Saved downloads remain available from the catalog.

## Download flipper

1. Extract the manager ZIP. On macOS 12.3 or later, open `tripper plugin manager.app`. It includes Intel and Apple Silicon code, is ad hoc signed and has no Apple notarization. On Windows 10/11 x64, extract the entire ZIP to a new folder. Run `tripper plugin manager.exe` with its DLLs and `ui` folder. The Windows build is unsigned and needs .NET Framework 4.8 and [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).
2. Search for `flipper` under **All plugins**. Open its details and select **Download beta** or **Download again**. Check the format, filename and destination, then select **Start download**.
3. Use the folder icon in **Downloads** to locate the ZIP. The manager checks its size and SHA-256. For direct downloads, compare the digest with `SHA256SUMS.txt` from the official release. If your system blocks the app, check its origin first.
4. Save your session, quit your DAW, extract the ZIP and follow `README.txt` inside. Run a new scan after installation. The manager never launches installers or replaces plug-ins automatically.

To get third-party instruments and effects, select **Open source**, then **Details → Download**. Review the file and destination before choosing **Start download**. If a compatible download is unavailable, check the developer’s website.

The beta is a manual download. Checking for the first stable flipper release is optional. Your installed plug-in list stays on your computer. Catalog and release checks contact their publishers once a day by default. You can switch these checks to manual in settings.

[Direct download](https://arcadiatripper.com/en/flipper/#download) · [Installation and recovery](https://arcadiatripper.com/en/flipper/manual/#ch1) · [Manager guide](https://arcadiatripper.com/en/updater/#flipper)
