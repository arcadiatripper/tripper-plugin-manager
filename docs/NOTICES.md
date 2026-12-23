# tripper plugin manager 0.2.1 · 출처와 배포 정보

## 앱과 브랜드

tripper 및 flipper 워드마크는 tripper의 원본 SVG입니다. 목록의 악기·이펙트·샘플러 등 유형별 그림과 앱 아이콘은 이 앱에서 만든 그래픽입니다. 목록에 보이는 다른 제품명과 상표는 각 제작자에게 속합니다.

## 공개 목록

- [Open Audio Stack Registry](https://github.com/open-audio-stack/open-audio-stack-registry)의 공개 플러그인 메타데이터를 기기에 맞게 요약해 저장합니다. [저장소 라이선스](https://github.com/open-audio-stack/open-audio-stack-registry/blob/main/LICENSE)는 CC0 1.0입니다. [데이터 형식](https://github.com/open-audio-stack/open-audio-stack-registry/blob/main/specification.md) 문서는 별도입니다.
- [Surge XT](https://github.com/surge-synthesizer/releases-xt/releases)와 [Dexed](https://github.com/asb2m10/dexed/releases)는 각 제작자의 GitHub Releases 정보도 사용합니다. 짧은 원문 변경 내역과 해당 버전의 원본 링크는 제품 상세에서 확인할 수 있습니다. flipper 0.9.0 Beta의 공식 다운로드 주소와 크기, SHA-256이 앱에 포함됩니다. 첫 정식판 확인은 별도로 선택할 수 있습니다.
- 한국어 소개는 공개 목록의 원문과 분류를 바탕으로 이 앱에서 별도로 작성한 요약입니다. 개별 제작사의 공식 번역으로 표시하지 않습니다. 상세 화면에서 원문을 함께 볼 수 있습니다.
- 개별 플러그인의 라이선스는 각 프로젝트가 정합니다. 등록 이미지는 외부 링크입니다. 매니저 배포물에는 외부 플러그인이나 설치 프로그램, 음원, 스크린샷을 포함하지 않습니다. Open Audio Stack, GitHub 및 플러그인 제작사가 이 매니저를 공식 지원한다는 의미는 없습니다.

## 글꼴과 실행 환경

- LINE Seed KR, © LY Corporation, SIL Open Font License 1.1. Mac은 `assets/OFL.txt`, Windows는 설정 → 정보 → 앱과 글꼴 라이선스 전문에서 확인할 수 있습니다. [글꼴 홈페이지](https://seed.line.me/)
- Mac 버전은 시스템 AppKit, WebKit, Foundation과 CryptoKit을 사용합니다.
- Windows 버전에는 [Microsoft.Web.WebView2 1.0.4402.50](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50)의 Core 및 WinForms 라이브러리와 x64 WebView2Loader가 포함됩니다. 위 설정 화면에서 WebView2 License와 WebView2 Notice 탭을 열어 전문을 읽을 수 있습니다. [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)은 시스템 구성 요소입니다.
- Windows 버전은 [시험한 공개 배포본](https://github.com/arcadiatripper/tripper-plugin-manager/blob/4a434367aef8edf6179092afe8db39a894ead57c/tests/audio/pins.json)에 포함된 모듈의 파일명, 크기, SHA-256을 기기 안에서 대조합니다. 설치 파일과 모듈, 각각의 경로와 해시를 외부로 전송하지 않습니다.

## English

The app includes LINE Seed KR under SIL OFL 1.1. Catalog data comes from Open Audio Stack Registry under CC0 1.0. Plugin names and trademarks belong to their respective owners. Individual plugins retain their own terms. The desktop app does not bundle third-party audio plugins, installers, recordings or screenshots.

On Windows the manager compares filenames, lengths and SHA-256 digests against a set of known public modules. All comparisons happen on the device. The app does not upload installed files, paths or module digests.

The Windows package includes Microsoft's WebView2 Core and WinForms libraries and the x64 loader. Read the embedded WebView2 License and WebView2 Notice under Settings → About → App and font license texts. Neither the registry nor the plugin publishers are represented as endorsing this application.
