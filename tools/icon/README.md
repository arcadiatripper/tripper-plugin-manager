# Sky Bloom · tripper

Windows 0.2.1 개발 빌드의 아이콘은 **Sky Bloom**입니다. 맑은 하늘과 흰 구름이 비치는 유리 표면에 파란색 도트로 소문자 t를 표현했습니다. 실행 파일은 `native/windows/Tripper.ico`를 포함하므로 일반 Windows 빌드에서 그림을 다시 만들 필요가 없습니다.

## 다시 만들기

저장소 또는 아이콘 소스 ZIP의 최상위 폴더에서 Node.js 20 이상을 사용하세요. 원본 제작과 재현 시험에는 Node.js 24.19.0과 pngjs 7.0.0을 사용했습니다. PowerShell에서 스크립트 실행이 제한되면 `npm.cmd`를 사용하세요.

```sh
npm ci --prefix tools/icon --ignore-scripts
npm run proof --prefix tools/icon
npm run export --prefix tools/icon
npm test --prefix tools/icon
```

- `proof`는 현재 디자인과 기존 세 가지 디자인의 PNG를 `previews/sky-glass` 아래 각 디자인 폴더에 만듭니다. 현재 디자인만 보려면 `node tools/icon/generate.cjs proof sky-bloom`을 실행하세요.
- `export`는 기본 디자인인 `sky-bloom`의 2048px 원본, 크기별 PNG, `Tripper.ico`, `Tripper.iconset`을 `previews/sky-glass/sky-bloom`에 만듭니다. 초기 디자인은 `node tools/icon/generate.cjs export B`처럼 따로 지정할 수 있습니다. 초기 세트의 A는 Clear Sky Glass, B는 Crystal Aero, C는 Soft Frutiger Aero입니다. Sky Bloom을 내보낼 때는 기본값을 사용하거나 `sky-bloom`을 지정하세요.
- `test`는 저장된 Windows ICO와 `tools/icon/Sky-Bloom-2048.png`를 새로 렌더링한 결과와 픽셀 단위로 대조합니다. 투명한 모서리, 파란색 소문자 t, 노란 도트, 비활성 도트의 대비와 어두운 작업표시줄에서 보이는 흰색 및 하늘색 면적도 확인합니다.
- 출력은 미리보기 폴더에만 기록됩니다. 새 디자인을 반영할 때는 미리보기를 검토한 후 ICO와 2048px 원본을 각각 위 두 경로에 복사하고 테스트를 다시 실행하세요.

## 원본과 도트

`sky.png`와 `crystal.png`는 이 아이콘을 위해 만든 하늘 및 유리 반사 텍스처입니다. 두 텍스처의 원본을 포함했으므로 다시 생성할 때 이미지 생성 서비스에 연결할 필요가 없습니다.

`render.cjs`는 `assets/tripper.svg`의 첫 글자에서 원 중심과 활성 상태를 읽습니다. 다섯 열과 아홉 행 중 글자가 있는 일곱 행을 가운데 맞추고 마지막 도트에 노란색을 적용합니다. 글자 바깥에도 같은 간격으로 음각을 그립니다. 가장자리에서는 굴절에 맞춰 점이 흐려집니다.

각 해상도에서 렌더링을 새로 합니다. 작은 크기에서는 도트 간격과 반지름을 조절하고 유리의 눈부심을 줄입니다. 16px에서는 한 칸이 2px이고 활성 도트 중심이 픽셀 중앙에 놓입니다. 24px와 36px에서는 픽셀 경계에 걸치는 배경 도트의 반지름을 키웠습니다. 모든 크기에서 배경 도트를 그립니다.

## Windows에서 검증하기

전체 앱 저장소의 PowerShell에서 실행하세요.

```powershell
.\tools\build-windows.ps1 -IconTest
.\tests\windows-icons.ps1 -AppFolder build/windows -ProofDirectory build/icon-proof
```

첫 명령은 빌드 후 100~400% 배율을 25% 단위로 바꾸는 메시지를 시험 창에 보냅니다. 실제 디스플레이 설정은 그대로 둡니다. 두 번째 명령은 빌드 결과나 ZIP을 푼 폴더를 대상으로 실행할 수 있습니다. 선택한 폴더의 실행 파일을 시험 모드로 열므로 직접 만든 빌드를 사용하세요. `-ProofDirectory`를 주면 Windows에서 읽은 아이콘을 위에서 아래 순서로 저장합니다. 각 파일은 행 패딩이 없는 32비트 BGRA입니다.

[Microsoft의 Windows 아이콘 크기 표](https://learn.microsoft.com/en-us/windows/apps/design/iconography/app-icon-construction)를 기준으로 16·24·32px에 13단계 배율을 적용하고 큰 아이콘을 더해 중복을 뺀 33개 크기를 포함합니다. 창이 생성되거나 배율이 바뀌면 실행 파일의 리소스에서 작은 아이콘과 큰 아이콘을 따로 읽습니다. 탐색기와 임시 바로가기는 Windows 셸을 통해 검사합니다. 이 앱은 ZIP으로 제공하며 별도 설치 프로그램을 만들지 않습니다.

## Mac에서 ICNS 만들기

Sky Bloom 소스 ZIP에는 `Tripper.iconset`이 포함돼 있습니다. 저장소만 있는 경우 먼저 `export`를 실행하세요. 16·32·128·256·512pt의 기본 이미지와 각 2배 이미지까지 총 10개입니다. Mac에서 [Apple의 iconutil](https://developer.apple.com/library/archive/documentation/GraphicsAnimation/Conceptual/HighResolutionOSX/Optimizing/Optimizing.html)을 사용해 미리보기용 파일을 만들 수 있습니다.

```sh
iconutil -c icns -o previews/sky-glass/sky-bloom/Tripper.icns previews/sky-glass/sky-bloom/Tripper.iconset
```

이 과정은 기존 `native/mac/Tripper.icns`를 변경하지 않습니다. macOS 앱에 반영할 때는 Finder와 Dock에서 결과를 먼저 확인하세요.
