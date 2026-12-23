# 매니저 권리와 배포물 검토

2026-12-23 UTC에 확인한 0.2.1 빌드 26의 기술 검토 기록입니다. **권리자와 재단의 판단이 남아 있습니다.** 이 문서는 소프트웨어와 자료에 새 권리를 부여하지 않습니다.

## 매니저 자체에 대한 변경안

- 기준 커밋 [36e54c4](https://github.com/arcadiatripper/tripper-plugin-manager/commit/36e54c4822607567ad743f24007ded0c45e69713)까지 커밋 40개, 작성자 표기 2종입니다. 확인 가능한 로컬 Git 이력에서 매니저 전체에 적용되는 LICENSE 또는 COPYING을 찾지 못했습니다. [공개 저장소 측정](evidence/demand-2026-12-23.json)에서도 감지된 라이선스가 없었습니다. 커밋 표시 이름이나 GitHub 계정 수로 권리자 수를 확정할 수 없습니다.
- [기존 고지](../NOTICES.md)와 [OFL 전문](../../assets/OFL.txt)은 개별 자료와 구성요소에 적용됩니다. 공개 저장소의 열람·포크 가능성만으로 코드 재배포 권한이 확정되지는 않습니다. [GitHub의 라이선스 안내](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)를 참고하세요.
- **제안**은 권리자가 허용한 매니저 소스, 공통 UI, Windows·Mac 호스트, 테스트·빌드 스크립트와 직접 작성한 문서에 [OSI 승인 MIT](https://opensource.org/license/mit)를 적용하는 것입니다. 저작권·허가 고지를 보존하면서 상업 이용과 재배포도 허용하는 조건입니다. 상업적 이용 허용과 별도 상용 라이선스를 병행하는 방식은 구분해야 합니다. [재단 조건](https://signpath.org/terms)은 상용 이중 라이선스를 제한합니다.

### 권리자 확인표

| 확인 내용 | 현재 상태 |
| --- | --- |
| 공개 가능한 실제 명의와 저작권 연도, 소유 주체가 개인·법인 중 누구인지 | 미확정. GitHub 명의나 브랜드명으로 채우지 않음 |
| 작성자 표기와 실제 기여자의 대응, 고용·외주·양도·재사용 코드의 라이선스와 동의 | 서면 근거 필요 |
| 소스 공개·수정·재배포 허용, 상용 이중 라이선스 및 독점 모듈 유무 | 권리자 확인 필요 |
| 아이콘·로고·문서 그림·번역·데이터의 별도 권리와 상표 사용 범위 | 출처별 확정 필요 |
| MIT 또는 다른 OSI 승인 조건의 최종 채택과 발효 범위 | 결정 전 |

승인 후에만 공식 원문의 연도·권리자 자리를 실제 값으로 채워 루트 `LICENSE`에 추가합니다. README에 범위와 예외를 연결하고, 확정한 자체 파일에만 `SPDX-License-Identifier: MIT`를 적용합니다. 정식 Windows EXE와 Mac 앱 내부에서도 전문을 읽을 수 있게 패키징·고지 UI와 아래 검증 목록을 함께 갱신합니다. 외부 원문, 상표와 플러그인 자체 조건을 일괄 변경하지 않습니다. 미해결 코드나 자산은 권한을 확보하거나 교체한 뒤 새 빌드에서 재검증합니다.

## 실제 Windows 구성

[내장 목록](evidence/windows-0.2.1-26.json)에 각 파일의 원본 경로, 크기, SHA-256을 기록했습니다. [포장 코드](../../tools/windows-assets.cjs)와 독립적으로 EXE 속 압축 리소스 **22개**를 읽어 원본과 대조했습니다. 네이티브 실행 코드와 Windows 리소스는 별도입니다.

| 구성 | 확인한 근거와 남은 조치 |
| --- | --- |
| 자체 UI 8개, 앱 구성 1개, 고지 1개 | HTML·CSS·JS 8개, .NET 구성 파일과 `NOTICES.md`입니다. 소스와 자체 문서의 라이선스를 위 절차로 확정합니다. Windows C# 코드, 버전·매니페스트, Mac Swift·Dock 플러그인에도 적용 범위를 확인합니다. |
| 로고 SVG 2개 | tripper, flipper는 기존 고지에 자체 원본으로 표시됩니다. 원본 제작·재배포 권리와 상표 조건을 기록합니다. Windows [Sky Bloom](../../tools/icon/README.md) ICO는 PE 네이티브 리소스입니다. 제작용 하늘·유리 이미지, Mac Icon Composer·ICNS 및 양쪽 안내 PNG의 출처와 수정 권한도 별도 확인합니다. |
| 글꼴 2개와 고지 1개 | [LINE Seed KR](https://seed.line.me/index_kr.html) Regular·Bold WOFF2의 Version 1.000과 저작권 표기 © LY Corporation이 동봉한 OFL과 맞습니다. [SIL OFL 1.1](https://opensource.org/license/ofl-1-1) 원문과 저작권을 보존합니다. 단독 판매 제한, 수정 시 예약 이름·동일 조건을 확인합니다. 배포 원본과 변환 이력도 남깁니다. |
| 카탈로그 2개 | `assets/catalog.js`의 2026-12-16 레지스트리 713건과 추가 릴리스 자료, `catalog-ko.js`의 한국어 요약 713건입니다. 아래 데이터 검토를 적용합니다. |
| WebView2 SDK 3개 DLL과 고지 2개 | NuGet 1.0.4402.50의 Core·WinForms·x64 Loader, `LICENSE.txt`와 `NOTICE.txt`입니다. 원본 ZIP 엔트리·캐시·EXE 내장본이 일치합니다. DLL 3개의 Microsoft 서명은 Windows에서 유효했습니다. 매니저 자체는 미서명입니다. |

Windows 설정 → 정보 → 앱과 글꼴 라이선스 전문에서 고지를 읽을 수 있습니다. Mac 번들에는 같은 웹 자산과 글꼴, 자체 앱·Dock 코드 및 아이콘이 들어갑니다. Mac 배포 ZIP의 고지와 안내 PNG는 유지합니다. Windows용 Foundation 인증서의 검토 범위는 매니저 EXE 한 개로 한정합니다.

## WebView2와 시스템 라이브러리

1. [SDK 패키지](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50)의 [LICENSE.txt](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50/License)는 [BSD 3-Clause](https://opensource.org/license/bsd-3-clause) 형태입니다. 소스와 바이너리 재배포 시 원 저작권, 조건, 면책 고지를 보존하고 무단 추천·보증 표현을 쓰지 않습니다. 원문 `NOTICE.txt`에 Antlr3.Runtime 3.5.2-rc1 및 StringTemplate4 4.0.9-rc1의 BSD 고지가 있어 번역·수정하지 않고 함께 제공합니다. 별도 DLL로 포장하지 않습니다.
2. 사용자 PC가 제공하는 [WebView2 Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)과 Windows API, .NET Framework 4.8, Mac의 시스템 프레임워크는 매니저에 동봉하지 않습니다. 반면 `Microsoft.Web.WebView2.Core.dll`, `Microsoft.Web.WebView2.WinForms.dll` 및 `WebView2Loader.dll`은 실제로 EXE에 들어갑니다.
3. [재단 조건](https://signpath.org/terms)이 참고하는 [GPLv3 제1조](https://opensource.org/license/gpl-3-0)는 주요 구성요소의 통상적인 포장에 속하되 그 자체의 일부는 아닌지, 해당 구성요소와의 동작 또는 공개 소스 구현이 있는 표준 인터페이스 구현만 위한 것인지 함께 봅니다. 이는 예외 판단의 참고 기준입니다. 매니저의 제안 라이선스를 GPL로 바꾸는 조항이 아닙니다.
4. DLL별로 해당 버전의 공개 소스와 빌드 대응, 허가 범위, SDK와 시스템 구성요소의 구분을 확인하고 [재단에 문의](APPLICATION.md)합니다. 서명과 재배포 문구만으로 소스 공개나 예외 인정을 확정할 수 없습니다. 예외 또는 적격성을 입증하지 못하면 동봉 DLL을 요구하지 않는 자체 네이티브 UI나, 종속성까지 확인한 OSI 구성으로 대체합니다. 정적 링크나 별도 다운로드로 심사 요건을 피하지 않습니다. 구조를 유지해야 한다면 무료 프로그램 외의 자체 인증서 방식도 검토합니다.

## 데이터, 도구와 외부 프로그램

- [Open Audio Stack Registry](https://github.com/open-audio-stack/open-audio-stack-registry/blob/main/LICENSE)는 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 데이터입니다. CC0를 소프트웨어의 OSI 승인 증거로 사용하지 않습니다. 사용한 스냅샷의 원본 커밋·귀속, 한국어 소개의 작성 및 번역 권한, 등록 자료의 예외를 확인합니다. 데이터에 대한 재단 판단이 필요합니다. 각 항목의 라이선스 필드는 해당 플러그인의 조건입니다.
- [Dexed](https://github.com/asb2m10/dexed/releases) 1.1.1과 [Surge XT](https://github.com/surge-synthesizer/releases-xt/releases) 1.3.4의 별도 릴리스 설명 원문이 들어 있습니다. GitHub에서 읽을 수 있다는 사정만으로 전재 허가를 가정하지 않습니다. 권한을 증명할 수 없으면 원문을 빼고 버전·날짜·직접 작성한 사실 요약과 원문 링크만 남깁니다. 갱신 후 저장되는 내용에도 같은 기준을 적용합니다.
- `native/windows/KnownModules.cs`에 비교용 파일명·길이·해시가 있고, flipper 0.9.0 Beta의 URL과 검증 값도 코드에 있습니다. 이들은 비교 정보입니다. 플러그인 실행 파일·오디오·제3자 설치 프로그램·스크린샷은 동봉하지 않습니다. 사용자가 받는 개별 플러그인은 배포자의 별도 조건을 따릅니다. 관계 프로젝트인 flipper에도 매니저의 서명이나 라이선스를 확대 적용하지 않습니다.
- [빌드](../../tools/build-windows.ps1)에 사용하는 .NET SDK/Roslyn, `Microsoft.NETFramework.ReferenceAssemblies.net48` 1.0.3의 참조 DLL 12개, Node.js, Xcode와 CI 도구는 실행 파일로 재배포하지 않습니다. 추출된 12개 참조도 고정한 NuGet 파일과 대조했습니다. [아이콘 도구](../../tools/icon/package-lock.json)의 pngjs 7.0.0(MIT), [안내 그림 도구](../../tools/windows-start/package-lock.json)의 @napi-rs/canvas 0.1.100(MIT), qrcode 1.5.4(MIT), jsQR 1.4.0(Apache-2.0) 및 전이 패키지의 잠금 파일에는 MIT, ISC, Apache-2.0 표시가 있습니다. 네이티브 종속성을 포함한 도구를 별도로 배포할 때는 전체 고지를 다시 검토합니다.
- CI 오디오 시험용 도구·호스트·샘플, 테스트 대상 플러그인과 제작 리소스 원본은 서명 대상에서 제외합니다. 대상이 늘거나 버전이 달라지면 고지와 권리 검토를 다시 수행하고 검증기의 명시적 목록을 갱신합니다.
