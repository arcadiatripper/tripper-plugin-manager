# tripper plugin manager · Windows 단일 EXE 인수인계

## 개발 목표

Windows 사용자가 EXE 하나만 내려받아 설치나 압축 해제 없이 더블클릭으로 매니저를 쓸 수 있게 설계하고 구현해 주세요. ZIP 기반 업데이트 구조도 변경할 수 있습니다. 기존 Windows 작업 트리와 원격 main의 차이를 먼저 확인하고, 작업 중인 변경을 보존하세요. 이번 인수인계 시점에 포터블 EXE는 구상 단계입니다.

[저장소](https://github.com/arcadiatripper/tripper-plugin-manager) · [배포 기준 main f9e37f1](https://github.com/arcadiatripper/tripper-plugin-manager/commit/f9e37f1b7987e9e5dd3733ebde062c2b360d2eeb) · [현재 공개 릴리스](https://github.com/arcadiatripper/tripper-plugin-manager/releases/tag/v0.2.1)

작업 시작점은 `design/mac-sky-bloom`입니다. 이 브랜치의 Mac 전용 Icon Composer, NSDockTile, NSDockTilePlugIn 및 안내 PNG를 보존하세요. Windows 변경은 이 브랜치에서 새 작업 브랜치를 만들어 진행하세요.

## 1. 이미 공개한 Windows 기능

- 0.2.1 빌드 25, Windows x64. Windows 작업 브랜치의 80d882a를 통합하고 양 OS 빌드 번호를 25로 맞췄습니다. 후보 소스는 b4fa19d, 최종 해시 등록은 03ea661, 공식 업데이트 공지는 f9e37f1입니다. 빌드 24 검토본에서 다시 시작하지 마세요.
- flipper 0.9.0 Beta VST3 설치·업데이트·복구, 권한 요청은 Windows 전용입니다. 매니저 자체 업데이트와 분리돼 있습니다. 타사 파일은 사용자가 설치 프로그램 실행·ZIP 열기·폴더 보기를 선택합니다. 설치 여부는 재스캔으로 확인합니다.
- 다운로드 대기열과 전체 취소, 중복 방지, 이미 받은 파일의 일괄 선택 해제, 연결·시간 초과·저장 오류 구분을 유지하세요.
- 한영 UI, 밝은·어두운 테마, 작은 창의 주요 버튼, 키보드 검색, 스캔 중 검색어와 선택 위치 보존, 실패 시 직전 목록 유지, 동의 기반 제보와 선택 이메일 검증을 유지하세요.
- Windows 아이콘은 native/windows/Tripper.ico입니다. 하늘빛·구름·옅은 굴절선이 있는 투명 Sky Bloom 최종안으로 t와 도트가 없습니다. Mac의 후속 Dock 작업은 별개입니다.

[Windows 빌드 검증](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51231293319)에서 118개 검사, WebView2 실행, 실제 flipper 다운로드와 ZIP 실행을 통과했습니다. [공개본 검증](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51231955059)에서 0.2.0 빌드 21이 공식 공지를 받아 빌드 25를 제안했고, 교체 후 취소 시 파일과 설정 복구를 확인했습니다. Windows 사용자가 재실행을 승인한 경우의 실제 자동 재실행은 미확인입니다. 이 결과는 기존 ZIP판에 해당합니다.

## 2. 이 브랜치의 Windows 안내 자료

[Windows 안내 이미지](00-Windows-Start-KO.png)는 첫 실행, SmartScreen 경고 구분, [매니저 없이 flipper만 받는 주소](https://arcadiatripper.com/ko/flipper/#direct)와 QR 코드, 매니저를 만든 이유를 담고 있습니다. QR 판독을 확인했습니다. **현재 그림은 ZIP판용입니다.** EXE 전환 시 압축 풀기와 DLL 안내를 없애고 실제 파일명으로 바꿔 주세요. 첫 실행 전에 읽을 수 있게 홈페이지와 릴리스 다운로드 버튼 옆에 두는 방식을 권합니다. 단일 EXE 전환만으로 SmartScreen 경고가 사라지지는 않습니다.

기존 ManagerInstall.cs는 ZIP 최상위의 START.md와 NOTICES.md만 건너뛰고 나머지는 허용 목록으로 검사합니다. PNG 추가 시 구버전이 ZIP을 거부합니다. 이 때문에 수동용 ZIP만 따로 만드는 `tools/windows-guide.py`와 `.github/workflows/windows.yml`의 별도 패키징 단계를 준비했습니다. 앱 구성 파일 24개가 그대로임을 확인했으며 새 ZIP을 Windows에서 실행해 보지는 않았습니다. 포터블 전환 후 수동 설치용 ZIP은 유지할 필요가 없습니다. tools/mac-guide.swift는 Mac에서 --windows 옵션으로 안내 이미지를 만드는 소스입니다.

## 3. 단일 EXE 설계 시 확인할 지점

- 현재 .NET Framework 4.8 WinForms와 WebView2를 사용합니다. Program.cs가 실행 폴더의 ui를 읽고 WebView2에 연결합니다. EXE 옆의 DLL 3개, exe.config, 폰트, 카탈로그, 라이선스 파일에 의존합니다. EXE 하나만 옮겨도 작동하도록 묶어 주세요. 설정과 캐시를 사용자 폴더에 저장해도 됩니다. USB에 설정까지 담는 방식은 아직 요청하지 않았습니다.
- 구현 방식은 Windows에서 결정하세요. 리소스를 내장하고 필요한 것만 사용자별 버전 캐시에 풀거나 .NET 단일 파일 게시를 검토할 수 있습니다. WebView2 런타임 의존성, DPI와 TLS 설정, 기존 설정·즐겨찾기 보존, 라이선스 안내 접근을 확인하세요.
- ManagerUpdate.cs는 ZIP URL을 조립하고 ManagerInstall.cs와 ManagerHandoff.cs는 고정 파일명과 폴더 교체를 전제로 합니다. 직접 받은 EXE와 실제 실행 파일이 다른 구조라면 업데이트 후 구버전이 다시 실행되지 않게 하세요. PluginWorker.cs의 권한 요청도 같은 실행 파일을 다시 호출하므로 함께 시험하세요.
- 공개 다운로드가 EXE 한 개라는 요구와 내부 업데이트 형식은 구분할 수 있습니다. 업데이트도 EXE로 변경할 경우 tools/sign-update.cjs, tools/announce-update.cjs, 해시 목록, 공개본 시험과 CI의 ZIP 가정까지 함께 변경하세요. 서명된 공지 검증, 파일 크기와 SHA-256 검사, 사용자 확인, 실패·취소 복구는 유지하세요. Mac ZIP과 공지 호환성에 미치는 영향은 Mac 세션으로 알려 주세요.
- 다음 공개 후보는 빌드 25보다 높은 번호가 필요합니다. 버전과 배포 일정은 미정입니다. 이번 요청에는 공개 배포나 공지 재서명이 포함되지 않습니다.

## 4. Windows 실기에서 확인할 완료 기준

1. 깨끗한 Windows 10/11 x64에서 파일 하나만 옮겨 일반 사용자로 실행하고 옆에 DLL·ui 폴더가 없어도 정상인지 확인합니다. 한글·공백 경로, 이름 변경, 중복 다운로드 파일명, 쓰기 제한 경로도 확인합니다.
2. 최초 실행과 재실행, 설정·즐겨찾기, WebView2 런타임 부재 시 안내, 스캔, 실제 다운로드, 취소·재시도, flipper 권한 요청 및 복구를 시험합니다. 실제 제보는 발송하지 않습니다.
3. 다음 시험 빌드로 업데이트한 뒤 원래 EXE에서 새 버전이 열리는지 확인합니다. 취소·오류·손상 파일에서 복구하고 플러그인과 설정이 보존되는지 확인합니다.
4. 검토용 EXE, 파일 크기와 SHA-256, 실제 검증 결과와 남은 항목, Mac 쪽 변경 필요 사항을 회신해 주세요.
