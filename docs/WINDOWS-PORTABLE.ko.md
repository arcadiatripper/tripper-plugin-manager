# Windows 단일 EXE · 0.2.1 빌드 26

[Windows용 EXE](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-Windows-x64.exe) · [Mac용 ZIP](https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v0.2.1/tripper-plugin-manager-0.2.1-macOS-universal.zip) · [빌드 26 검증값](../tools/releases/0.2.1-26.sha256)

이전 ZIP판에서 옮길 때는 매니저를 종료하고 새 EXE를 별도 위치에서 한 번 직접 여세요. 설정과 즐겨찾기는 같은 Windows 계정에 유지됩니다. 파일 공개와 앱 내 공지 서명은 각각 별도 절차입니다.

- [Mac 기준 커밋 36e54c4](https://github.com/arcadiatripper/tripper-plugin-manager/commit/36e54c4822607567ad743f24007ded0c45e69713)에서 `windows/portable-exe`를 만들었습니다.
- [Windows 구현 cd504c1](https://github.com/arcadiatripper/tripper-plugin-manager/commit/cd504c15289f3cb4db8b4a66e38a0605ea0a1472) · [Windows 빌드와 검증](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51244503709)
- [최종 소스 99e3efe](https://github.com/arcadiatripper/tripper-plugin-manager/tree/99e3efef375d9e68dd4dadce184738d5a8f20553) · [Windows 빌드](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51275264308) · [Intel과 Apple Silicon에서 같은 ZIP 실행](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51275259629)
- [Windows 첫 실행 안내](00-Windows-Start-KO.png) · [기존 인수인계](WINDOWS-HANDOFF.ko.md) · [배포 점검 절차](RELEASING.md)

| 검토 항목 | 값 |
| --- | --- |
| 파일 | `tripper-plugin-manager-0.2.1-Windows-x64.exe` |
| 파일 버전 | 0.2.1.26 · Windows x64 |
| 파일 크기 | 2,256,384바이트 |
| SHA-256 | `500ab19b3fe5ee6c08a7195022448ea044c98b5788201893d233002a26629584` |
| Windows 코드 서명 | 없음. 운영체제의 확인 절차를 유지합니다. |

Windows 개발 PC와 GitHub의 Windows Server 2022 실행기에서 만든 EXE의 바이트 수와 SHA-256이 일치했습니다. 이 값은 검토한 EXE에만 적용됩니다. 앞으로 다시 빌드하거나 서명하면 최종 파일에서 새로 계산하세요.

## Windows 동작

- 설치·압축 해제 없이 EXE를 두 번 클릭합니다. .NET Framework 4.8과 Edge WebView2 런타임이 필요합니다. UI, 글꼴, 카탈로그, 고지문, WebView2 SDK와 로더를 EXE에 넣었습니다. 설정 → 정보 → 앱과 글꼴 라이선스 전문에서 동봉한 고지문을 읽을 수 있습니다.
- 매니저는 일반 권한으로 실행됩니다. 검증한 로더와 구성 파일만 사용자별 Runtime 캐시에 둡니다. 설정·즐겨찾기·WebView 데이터는 기존 `%LOCALAPPDATA%\tripper\PluginManager` 프로필을 사용합니다. 다른 컴퓨터로 EXE를 옮겨도 개인 설정은 따라가지 않습니다.
- 현재 파일의 경로와 이름을 유지해 교체합니다. 공지 서명, 버전, 크기와 SHA-256을 확인하고 Windows의 인터넷 출처 표시를 유지합니다. 이전 실행 파일을 백업하고 새 WebView가 초기 화면을 구성하면 교체를 끝냅니다. 실행 취소 또는 시작 실패 시 원래 파일로 복원합니다. 취소 때 실행 중이라 남은 보조 파일은 같은 앱을 다시 열 때 정리합니다. 복원 도중 외부 변경과 충돌하면 복구본을 보존하고 경로를 알립니다.
- 쓰기가 제한된 위치, 링크된 경로, 경로 길이 제한 또는 인터넷 출처 표시를 지원하지 않는 볼륨에서는 자동 교체가 제한될 수 있습니다. 이때 다운로드 폴더에 새 EXE를 받아 열면 됩니다. Windows 보안 설정을 바꾸지 마세요.
- flipper 0.9.0 Beta VST3 설치와 매니저 자체 업데이트는 별도입니다. 관리 권한이 필요한 플러그인 교체에만 Windows UAC를 사용합니다. 타사 플러그인은 사용자가 설치 프로그램 실행 또는 ZIP 열기를 선택한 다음 재스캔합니다.

## 포터블 개발 중 확인한 범위

아래 기록에는 초기 검토본을 사용한 시험도 포함됩니다. 최종 파일은 위 빌드 기록과 해시로 구분하세요.

| 환경 | 검증 결과 |
| --- | --- |
| Windows 실기 | 한글·공백·중복 이름, 변경된 파일명, 읽기 전용 EXE와 쓰기 제한 폴더에서 실행·재실행. 옆에 추가 파일 없음. 실제 TLS 통신과 공지 검증, 재스캔, 공개 베타 다운로드 통과 |
| 별도 WebView2 프로필 | 저장했던 설정 읽기, 언어·테마·즐겨찾기·수동 확인·로컬 저장소 유지, 손상된 캐시 복구, 빈 런타임 폴더로 부재 처리 경로 확인 |
| 업데이트 | 시험용 키와 새 버전 WebView2로 같은 경로에서 빌드 27 실행 및 화면 준비 확인. 사용자가 Windows 실행을 취소한 경우 원래 해시 복구. 손상·다른 버전·시작 오류·교체 충돌 시험 포함 |
| 플러그인 | 실제 flipper 배포본으로 격리 경로에 신규 설치, 모의 0.8.1에서 업데이트, 누락 파일 교체, 잠금·취소·재시도·백업·실패 복구 및 재스캔. 설치 관련 단언 82개 통과 |
| 권한 | 사용자가 직접 승인·취소한 별도 UAC 시험 앱에서 관리자 토큰과 메모리에 전달한 파일 5개 확인. 실제 공용 VST3 경로에는 쓰지 않음 |
| 타사 다운로드 | Dexed EXE, ZL Compressor MSI, RipplerX ZIP을 실제로 받음. 사용자가 실행을 선택한 뒤의 Windows 요청은 기록만 했고 개인 PC에서 설치하지 않음 |
| UI 및 아이콘 | 코어 238개, Windows 관리 코드·PE 147개 검사 통과. 한국어·영어, 밝은·어두운 테마, 검색·목록·대기열·제보 동의 확인. 720×500에서 714개 항목을 열고 다운로드가 있는 528개 항목의 주 버튼 확인. 아이콘 33개와 탐색기·바로가기·제목 표시줄·작업표시줄, 100~400% DPI 13단계 확인 |
| 안내 | 1920·960·480px에서 QR 판독, 실제 사이트의 [flipper만 받기](https://arcadiatripper.com/ko/flipper/#direct) 위치와 Windows 링크 확인 |

### 별도 오디오 호스트

- [flipper 0.9.0 Beta](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51244772260)를 새 Windows 실행기에서 받아 VST3에 샘플을 넣었습니다. 실제 재생·MIDI 제어·이펙트·프로젝트 저장과 다시 열기 등 27개 검사를 통과했습니다.
- [카탈로그 호환성 검사](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51244776506)는 20개 배포본의 46개 모듈을 확인했습니다. VST3 24개는 44.1·48·96kHz와 pluginval, VST2 8개는 pluginval, CLAP 14개는 형식별 검증기로 시험했습니다. 스캔 시 중복이나 잘못된 업데이트 표시는 없었습니다.
- VST3 중 Dragonfly 4종, WSTD CRSHR, Wolf Shaper, YK Chorus는 pluginval에서 오디오 검사를 통과한 뒤 종료 시 참조가 남았다는 DPF 경고를 기록했습니다. 실제 DAW에서 발생하는지 확인이 필요합니다. 매니저 자체는 스캔 중 플러그인 코드를 로드하지 않습니다.

실제 이동식 USB, 초기화한 Windows 10/11 각각의 환경, 런타임을 제거한 실기, 실제 공용 VST3 교체, 개별 사용자의 DAW, 공식 공지 수신 후의 공개 EXE 업데이트는 미검증입니다. 사용자 제보를 새로 전송하지 않았습니다.

## Mac 검증

[최종 Mac 검사](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51275259629)에서 Intel Mac으로 만든 Universal ZIP을 Intel과 Apple Silicon에서 각각 풀고 실행했습니다. Sky Bloom 리소스, Dock 플러그인, 한국어 안내, 앱의 임시 서명과 WebKit 화면을 점검했습니다. 같은 ZIP에 포함된 공통 화면 파일 8개를 Windows 소스와 비교했습니다. flipper 로고, 설치 상태가 다른 행의 정렬, 로고 스타일 옵션 제거를 양쪽에서 검사했습니다.

- 파일 크기 7,301,548바이트
- SHA-256 `09ac3601cba60a4457040d25cfc163d95a8836ae3a69863b30f5e4bf5590d744`

## 서명 준비 자료

[신청 전 점검표](signpath/README.ko.md)와 [산출물 대조 기록](signpath/VERIFICATION.ko.md)을 참고하세요. Windows용 EXE는 미서명입니다. 향후 Windows 서명을 적용하면 다시 검증한 최종 EXE의 크기와 SHA-256으로 Mac의 공지 입력을 갱신합니다.

## Mac에 반영할 내용

1. Mac의 Sky Bloom, Icon Composer, 실행·종료 상태 Dock 플러그인, 한국어 PNG와 ZIP 방식은 유지했습니다. 공통 버전 검증을 위해 Mac 빌드 번호도 26으로 맞췄습니다. 실제 Mac에서는 설치된 앱을 Dock에 고정하고 실행·종료 상태 모두의 투명도를 확인하세요.
2. 공지 형식과 공개키는 동일합니다. `tripper-manager-v1|VERSION|BUILD|MAC_BYTES|MAC_SHA256|WIN_BYTES|WIN_SHA256`의 마지막 두 값에 Windows EXE 자체의 바이트 수와 SHA-256을 넣습니다. Mac은 기존 ZIP을 그대로 사용합니다. 서명 도구와 공지 검증 도구가 두 형식을 구분합니다.
3. 기존 Windows ZIP판은 업데이트 URL이 ZIP으로 고정돼 있어 첫 전환은 수동입니다. 앱을 닫고 기존 ZIP 폴더와 다른 위치에 EXE를 두고 실행하도록 공지하세요. 기존 바로가기의 대상도 바꿔야 합니다.
4. 홈페이지 한국어·영어 매니저 페이지와 flipper 페이지의 Windows 매니저 버튼, 수동 업데이트 링크와 파일 형식을 함께 확인하세요. Windows 버튼 아래에 첫 실행 PNG를 두고 키보드와 모바일에서 열 수 있게 합니다. flipper 자체 ZIP과 Mac ZIP 링크는 그대로 둡니다. 아직 홈페이지는 변경하지 않았습니다.
5. 정식 버전과 빌드가 결정되면 두 플랫폼의 **최종 파일**을 다시 검증해 새 해시 목록을 만드세요. 공개 승인과 별도의 공지 서명 승인 전에는 기존 공지와 해시 목록을 유지하세요. 개인 키는 Mac에 보관하세요.
