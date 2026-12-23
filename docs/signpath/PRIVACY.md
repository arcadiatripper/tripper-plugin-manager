# 개인정보와 제거 방법 · Privacy and removal

**검토용 초안 / Draft for build 0.2.1.26.** 운영자가 보관 기간, 비공개 연락처와 처리 절차를 확정해야 합니다. / The operator must confirm retention periods, a private contact and the deletion process before publication as a final policy.

## 한국어

**내 컴퓨터에 남는 정보.** 설치된 플러그인의 파일명, 형식, 버전, 설치 위치와 지원하는 모듈의 해시 비교는 기기 안에서 처리합니다. 자동 조회에 개인 경로, 설치 목록, 로컬 파일이나 그 해시를 첨부하지 않습니다. 설정·검색 폴더·저장 위치·즐겨찾기·다운로드 기록과 캐시가 남을 수 있습니다. 직접 저장한 CSV에는 제품·모듈·제작자·형식·설치 범위·버전이 들어갑니다. 공유하기 전에 내용을 확인하세요.

**인터넷 연결.** 기본값은 하루 한 번입니다. 첫 실행에도 카탈로그와 버전 정보를 확인할 수 있습니다. 설정 → 업데이트 → 자동 확인 → **수동**을 선택하면 이후 정기 조회를 끕니다. 앱을 열 때마다 확인하는 선택지도 있습니다. 수동 설정 후에도 직접 요청한 확인·다운로드·웹사이트 열기·제보와 운영체제 구성요소의 통신은 가능합니다.

- 공개 카탈로그는 Open Audio Stack의 GitHub Pages, Dexed·Surge XT 및 해당하는 경우 flipper 릴리스는 GitHub API, 매니저 공지는 GitHub의 공개 파일에서 확인합니다. flipper 첫 정식판 알림은 따로 선택할 수 있습니다. 업데이트나 설치를 직접 선택하면 GitHub와 배포용 CDN에서 선택한 파일을 요청합니다.
- 서버는 일반 인터넷 요청 과정에서 IP 주소, 요청 시각·경로, 요청 헤더를 볼 수 있습니다. 요청 경로로 받으려는 제품이나 버전이 드러날 수 있습니다. 제작자 홈페이지, 외부 링크, 별도 설치 프로그램은 각 운영자의 정책을 따릅니다.
- 앱은 정기 조회만으로 플러그인이나 매니저를 교체하지 않습니다. Windows에서 flipper를 설치하면 공용 VST3 폴더가 변경됩니다. DAW 프로젝트를 저장하고 종료한 뒤 설치 대상을 확인하세요. 필요할 때 표시되는 Windows 권한 요청은 취소할 수 있습니다. 타사 설치 프로그램은 실행을 선택한 뒤 자체 화면에서 내용을 확인하세요. 매니저 자체 업데이트는 실행 중인 앱을 교체하고 다시 여는 별도 작업입니다.

**버그 제보.** 제보는 선택 사항입니다. 앱의 제보 창에서는 문제 설명이 필요하고, 기대한 동작·반복 여부·이메일·화면에 표시된 환경 정보는 선택할 수 있습니다. 환경 정보는 처음에 체크되어 있으므로 원치 않으면 해제하세요. 앱 버전·빌드, OS·아키텍처·언어와 해당하는 오류 코드가 표시됩니다. 작성 내용을 검토하고 전송 동의에 체크한 뒤 **제보 보내기**를 눌러야 Google 설문지로 전달됩니다. 내용을 바꾸면 다시 동의해야 합니다. 비밀번호, 라이선스 키, 개인 경로와 프로젝트 내용은 적지 마세요.

응답은 문제 조사와 선택한 이메일로 후속 연락을 하는 데 사용합니다. 미전송 초안은 창을 닫았다가 다시 열면 남아 있을 수 있습니다. **내용 지우기**를 누르거나 앱을 종료하면 지울 수 있습니다. 성공이 확인되면 초안이 초기화됩니다. 전송 확인이 실패해도 이미 접수됐을 수 있으니 다시 제출할 때 유의하세요. 외부 설문지에서 직접 작성한 내용에는 Google의 브라우저·계정 정책도 적용됩니다.

**제출한 응답의 삭제.** 앱을 지워도 이미 보낸 응답은 남습니다. 비공개 삭제 연락처는 운영자 확정 전입니다. 공개 이슈에 이메일이나 제보 원문을 남기지 마세요. 향후 비공개 요청에는 제출 시각과 제보를 찾을 수 있는 최소 정보만 포함합니다. 익명 제보는 식별이 어려울 수 있습니다.

## English

**On this computer.** The app scans plug-in metadata locally. Known module comparisons stay on the device. Routine checks do not upload your inventory, local files, paths or module hashes. Preferences, folders, favorites, download history and caches can persist. A CSV you choose to save contains inventory details without personal paths. Review it before sharing.

**Network choices.** Public checks default to once a day and may start on the first launch. Choose **Settings → Updates → Check automatically → Manually** to stop future scheduled checks. The alternative is a check at startup. Manual checks, requested downloads, web links, reports and operating system services can still use the network. The app checks the Open Audio Stack registry on GitHub Pages, GitHub releases for Dexed, Surge XT and, when applicable, flipper, and the manager notice on GitHub. You can opt into following the first stable flipper release. Downloads use GitHub and its asset delivery network. Hosts may receive IP addresses, request times, headers and paths that identify a product or version.

**Actions you control.** Checking alone does not install a release. Save work and close your DAW before changing flipper in the shared Windows VST3 folder. You can decline elevation. Check each third-party publisher's prompts and terms before proceeding. Updating the manager separately replaces and restarts the app.

**Reports.** Google Forms receives the required issue description and your selected optional expected behavior, recurrence, email and environment after you check consent and press **Send report**. You can uncheck the initially selected environment box. The preview may list version, build, OS, architecture, language and predefined error codes. Editing resets consent. Omit secrets, personal paths and project content. Reports help investigate bugs and allow follow-up if you provide an address. Use **Clear draft** or quit to discard an unsent draft. A successful receipt clears it. A missing receipt can mean uncertain delivery. A browser form can have separate Google account and draft behavior.

Removing the app does not delete submitted reports. The private deletion contact and retention period are pending operator confirmation. Do not submit personal information in public issues. Use only the time and minimum matching details needed for a private request. Anonymous submissions may be difficult to identify.

## 제거 · Removal

| 대상 | 한국어 | English |
| --- | --- | --- |
| Windows | 매니저를 완전히 종료하고 EXE와 직접 만든 바로가기를 삭제합니다. 설정까지 지우려면 백업 후 `%LOCALAPPDATA%\tripper\PluginManager`만 삭제합니다. 이 안의 `settings.json`, `Runtime`, `WebView`와 웹 저장소도 사라집니다. 상위 tripper 폴더와 시스템 런타임은 유지하세요. | Quit, remove the EXE and your shortcuts. To reset preferences and caches, back up and remove only the manager profile shown here. Leave sibling data and shared runtimes intact. |
| macOS | 종료 후 앱을 휴지통에 넣고 Dock 고정을 해제합니다. 필요하면 백업한 뒤 `com.tripper.pluginmanager`에 해당하는 사용자 기본 설정과 앱 전용 WebKit·캐시 자료만 제거합니다. | Quit, move the app to Trash and unpin it from the Dock. For a reset, back up and remove only this bundle's preferences, WebKit data and caches. |
| 다운로드·CSV | 기본 다운로드 폴더의 `tripper` 하위 또는 지정한 폴더와 CSV 저장 위치에서 원하는 파일만 별도로 지웁니다. | Remove only chosen files under Downloads/tripper, the selected destination and your CSV save location. |
| Windows flipper | 다른 사용자도 영향을 받습니다. DAW를 종료하고 프리셋·설정을 보관한 뒤 `%CommonProgramFiles%\VST3\flipper.vst3` 번들 전체만 제거하고 재스캔합니다. 권한 요청이 있을 수 있습니다. `%CommonProgramFiles%\tripper\Plugin Backups\flipper`의 개별 백업은 복구 필요가 없을 때만 따로 정리합니다. | Close the DAW, protect presets and settings and consider other users. Remove only the named bundle, then rescan. Elevation may be required. Preserve backups until recovery is no longer needed. |
| 기타 플러그인 | 매니저를 지워도 남습니다. 해당 제조사의 제거 도구·안내를 사용하고 재스캔합니다. | Removing the manager leaves plug-ins installed. Use the publisher's uninstaller or instructions and rescan. |

[GitHub privacy](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) · [Google privacy](https://policies.google.com/privacy) · [Microsoft & WebView2](https://privacy.microsoft.com/en-us/privacystatement) · [Apple privacy](https://www.apple.com/legal/privacy/)

## 운영자가 확정할 사항 · Operator checklist

- [ ] Verify Google Forms email collection, sign-in requirements, linked Sheets access, sharing and any response exports. Limit access to authorized staff. Set and disclose purposes, controller, private contact, retention period, backup expiry and response time. Do not publish addresses from private accounts.
- [ ] Test a deletion across the form, linked response sheet, exports, correspondence, trash and backups under the approved policy. Verify minimal identity, handle anonymous records carefully and record completion without copying report text. This review did not submit or delete any response.
- [ ] Show a working policy link and offer choices **before** covered network activity at installation or first run. Build 26 can check public feeds before settings are opened. If these requests fall under the Foundation's user data condition, offer prior disablement or default to manual until the user chooses. Verify decline, later changes, offline use and OS component behavior on both platforms. A link alone does not demonstrate consent.
- [ ] Recheck actual behavior in [boot.js](../../boot.js), [report.js](../../report.js), [Windows](../../native/windows/Program.cs) and [macOS](../../native/mac/Host.swift) whenever data flows change.
