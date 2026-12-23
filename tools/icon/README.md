# Sky Bloom · tripper

Windows 0.2.1 개발 빌드에는 **Sky Bloom 투명 유리** 아이콘을 사용합니다. 가운데는 배경이 그대로 비치며, 위쪽에는 하늘의 반사광이, 아래쪽에는 흰 구름이 남습니다. 글자와 도트는 모두 뺐습니다. 앱 안에 보이는 tripper 로고는 그대로입니다. 실행 파일은 `native/windows/Tripper.ico`를 포함하므로 일반 Windows 빌드에서 그림을 다시 만들 필요가 없습니다.

## 다시 만들기

저장소 또는 아이콘 소스 ZIP의 최상위 폴더에서 Node.js 20 이상을 사용하세요. 원본 제작과 재현 시험에는 Node.js 24.19.0과 pngjs 7.0.0을 사용했습니다. PowerShell에서 스크립트 실행이 제한되면 `npm.cmd`를 사용하세요.

```sh
npm ci --prefix tools/icon --ignore-scripts
npm run proof --prefix tools/icon
npm run export --prefix tools/icon
npm test --prefix tools/icon
```

- `proof`는 현재 디자인과 보관한 디자인의 PNG를 `previews/sky-glass` 아래 각 디자인 폴더에 만듭니다. 현재 디자인만 보려면 `node tools/icon/generate.cjs proof sky-bloom`을 실행하세요.
- `export`는 기본 디자인인 `sky-bloom`의 2048px 원본, 크기별 PNG, `Tripper.ico`, `Tripper.icns`, `Tripper.iconset`을 `previews/sky-glass/sky-bloom`에 만듭니다.
- `test`는 저장된 Windows ICO와 `tools/icon/Sky-Bloom-2048.png`를 새로 렌더링한 결과와 픽셀 단위로 대조합니다. 모서리와 중앙의 투명도, 흰색 바탕에서 작은 아이콘의 윤곽, 어두운 바탕에서 구름과 하늘빛 대비, ICNS 안의 10개 이미지와 이전 도트 버전도 검사합니다.
- 출력은 미리보기 폴더에만 기록됩니다. 새 디자인을 반영할 때는 미리보기를 검토한 후 ICO와 2048px 원본을 각각 위 두 경로에 복사하고 테스트를 다시 실행하세요.

## 유리와 굴절선

`sky.png`와 `crystal.png`는 이 아이콘을 위해 만든 하늘 및 유리 반사 텍스처입니다. 두 텍스처의 원본을 포함했으므로 다시 생성할 때 이미지 생성 서비스에 연결할 필요가 없습니다.

크기별로 새로 렌더링합니다. 옅은 하늘색 굴절선이 흰색 테두리 바로 안쪽을 따라갑니다. 16·20px는 굴절선이 두 픽셀에 걸쳐 보이는 점을 보정하고, 24px는 한 픽셀에 빛이 모이는 점을 반영합니다. 이후에는 보정 강도를 점차 줄여 48px 이상에서는 원래 유리의 반사만 남깁니다. 굴절선은 색만 바꾸며 투명도에는 영향을 주지 않습니다.

이전 디자인은 `node tools/icon/generate.cjs export sky-bloom-dots`로 별도 생성할 수 있습니다. 이 버전은 `assets/tripper.svg`의 첫 글자와 노란 점, 배경의 음각 도트를 사용합니다. 초기 시안인 Clear Sky Glass, Crystal Aero, Soft Frutiger Aero는 각각 `A`, `B`, `C`로 지정합니다.

## Windows에서 검증하기

전체 앱 저장소의 PowerShell에서 실행하세요.

```powershell
.\tools\build-windows.ps1 -IconTest
.\tests\windows-icons.ps1 -AppFolder build/windows -ProofDirectory build/icon-proof
```

첫 명령은 빌드 후 100~400% 배율을 25% 단위로 바꾸는 메시지를 시험 창에 보냅니다. 실제 디스플레이 설정은 그대로 둡니다. 두 번째 명령은 빌드 결과나 ZIP을 푼 폴더를 대상으로 실행할 수 있습니다. 선택한 폴더의 실행 파일을 시험 모드로 열므로 직접 만든 빌드를 사용하세요. `-ProofDirectory`를 주면 Windows에서 읽은 아이콘을 위에서 아래 순서로 저장합니다. 각 파일은 행 패딩이 없는 32비트 BGRA입니다.

[Microsoft의 Windows 아이콘 크기 표](https://learn.microsoft.com/en-us/windows/apps/design/iconography/app-icon-construction)를 기준으로 16·24·32px에 13단계 배율을 적용하고 큰 아이콘을 더해 중복을 뺀 33개 크기를 포함합니다. 창이 생성되거나 배율이 바뀌면 실행 파일의 리소스에서 작은 아이콘과 큰 아이콘을 따로 읽습니다. 탐색기와 임시 바로가기는 Windows 셸을 통해 검사합니다. 이 앱은 ZIP으로 제공하며 별도 설치 프로그램을 만들지 않습니다.

## Mac용 아이콘 확인

`export`는 16·32·128·256·512pt의 기본 이미지와 각 2배 이미지 총 10개를 `Tripper.iconset`과 `Tripper.icns`에 담습니다. Mac에서 [Apple의 iconutil](https://developer.apple.com/library/archive/documentation/GraphicsAnimation/Conceptual/HighResolutionOSX/Optimizing/Optimizing.html)로 호환성을 검토할 때는 별도 임시 폴더에 풀어 확인하세요.

```sh
art=previews/sky-glass/sky-bloom
trial=$(mktemp -d)
iconutil -c iconset -o "$trial/Tripper.iconset" "$art/Tripper.icns"
iconutil -c icns -o "$trial/Tripper.icns" "$art/Tripper.iconset"
```

이 과정은 `native/mac/Tripper.icns`를 변경하지 않습니다. Mac 앱을 시험할 때는 별도 작업 복사본의 해당 경로에 새 ICNS를 넣고 빌드한 후 Finder와 Dock에서 밝고 어두운 배경을 모두 확인하세요.

## Mac 전용 Sky Bloom

Mac에서는 Xcode 26의 Icon Composer 문서 `native/mac/Tripper.icon`을 사용합니다. 하늘과 구름의 반사광은 기존 Sky Bloom 렌더러에서 가져옵니다. 시스템이 바깥 모양을 자르므로 레이어는 캔버스 폭의 100.5%까지 채웁니다. 투명 ICNS는 1024px 기준 824px 안에 유리를 그리고 그림자를 별도로 굽지 않습니다.

```sh
npm ci --prefix tools/icon --ignore-scripts
node tools/icon/mac.cjs --write
node tools/icon/mac.cjs
npm test --prefix tools/icon
TPM_SIGN_IDENTITY='' sh tools/build-mac.sh
```

기존 export 명령은 비교용 ICNS도 만듭니다. Mac 앱 소스의 전용 ICNS와 Sky.png는 mac.cjs로만 갱신하세요. 빌드에는 Xcode 26 이상이 필요합니다. 시스템 기본 아이콘은 밝은 하늘색과 어두운 하늘색을 사용하며 뒤의 바탕화면이 투과되지 않습니다. macOS 26 이상에서는 실행 중 NSDockTile.contentView가 투명 ICNS를 직접 그립니다. Finder에서는 기본 아이콘을 사용합니다. Dock에 고정한 앱이 종료되면 TripperDock.docktileplugin이 담고 있는 동일한 ICNS를 그립니다. 실행 파일에 `--test --dock-preview`를 지정하면 기본 검사 후 15초 동안 Dock 표시를 확인할 수 있습니다.

Finder 사용자 지정 아이콘은 시험용 복사본에만 적용하세요. 사용자 지정 데이터가 있는 앱은 codesign --verify --deep --strict 검사에 실패합니다. 배포 ZIP에는 빌드 스크립트로 만든 원본 앱만 사용하세요.

### Dock 고정 상태 검증

1. 빌드 후 `codesign --verify --deep --strict --verbose=2 "tripper plugin manager.app"`으로 앱과 내장 플러그인을 확인합니다.
2. 검토 앱을 실행하고 Dock의 옵션에서 ‘Dock에 유지’를 선택한 다음 앱을 완전히 종료합니다.
3. 실행 표시 점이 사라지고 매니저 프로세스가 종료된 상태에서 서로 다른 색의 창을 Dock 뒤에 놓아 중앙이 배경을 투과하는지 확인합니다. Finder 아이콘과 Dock의 실행 중 아이콘만으로는 종료 상태의 플러그인을 검증할 수 없습니다.
4. 재실행과 종료 후에도 표시가 유지되는지 확인하고 시험을 위해 고정한 항목만 해제합니다. 검토용 임시 서명 검사는 Developer ID 서명이나 공증을 확인하지 않습니다.
