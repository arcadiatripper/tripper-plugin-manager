# Windows 산출물 출처와 서명 전후 확인

이 절차는 파일을 검사하고 로컬 기록을 만듭니다. SignPath 요청, 서비스 가입, GitHub 게시, 공식 공지 변경을 수행하지 않습니다. [일반 릴리스 절차](../RELEASING.md)와 [수동 승인 기록](CODE-SIGNING.md#release-record)을 함께 사용합니다.

## 실제로 확인한 검토본

| 항목 | 2026-12-23 UTC 확인값 |
| --- | --- |
| 공개 소스 | [cd504c15289f3cb4db8b4a66e38a0605ea0a1472](https://github.com/arcadiatripper/tripper-plugin-manager/tree/cd504c15289f3cb4db8b4a66e38a0605ea0a1472) |
| 빌드 | [Windows manager 51244503709](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51244503709) · 1차 실행 · [windows 작업](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51244503709/job/158288688487) · GitHub Actions, windows-2022 |
| 전송용 ZIP | [manager-windows 17624473832](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51244503709/artifacts/17624473832) · 2,153,694바이트 · `0eeaacfe41b241c23c8aa1e184c340206b3c980167a509b4cc8271709ffeb970` |
| Windows EXE | `tripper-plugin-manager-0.2.1-Windows-x64.exe` · 2,250,752바이트 · `7d75d3269482280cfde61687934804a3675947566add914552a7a19790502583` |
| 속성 | `tripper plugin manager`, `ProductVersion = FileVersion = 0.2.1.26`, x64 GUI, 회사명 `tripper`, 원본 파일명 `tripper plugin manager.exe` |
| Mac 대조본 | [Intel에서 빌드한 Universal ZIP](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51245689872) · 7,295,091바이트 · `282da0e00d5badf73ef293f62072cc33b012ef45b08e23534fade52650977f19` |

[GitHub 기록](evidence/github-run-51244503709.json)은 REST 메타데이터와 다운로드한 전송 ZIP 및 EXE의 실제 대조 결과입니다. GitHub의 표시 만료일은 2027-03-23 UTC입니다. 만료되면 새 빌드로 다시 확인합니다. [EXE 기록](evidence/windows-0.2.1-26.json)은 위 소스의 빌드 입력과 같음을 확인한 별도 Windows 작업 트리에서 생성했습니다. `review_checkout`은 검증 당시의 HEAD이고, 추가된 검사 도구 자체의 해시는 `review_tools`에 있습니다. 로컬 실행이므로 `github_actions`가 비어 있습니다. 환경 정보와 컴파일러 해시는 검사 PC 기준입니다.

두 기록은 당시의 검토 근거입니다. 재단의 출처 인증, 신청 승인, Windows 코드 서명은 아직 없습니다. 빌드 26의 공개 Actions 실행은 새 심사 단계 추가 전입니다. 새 워크플로는 로컬에서 구성과 명령을 확인했으며 이후 실제 검토할 소스에서 새로 수동 실행해야 합니다.

## 새 빌드에서 수행할 검사

1. [Windows 워크플로](../../.github/workflows/windows.yml)를 정확한 검토 브랜치에서 수동 실행합니다. `plug_ins=off`, `package_sha256`는 비워 둡니다. 검토한 커밋과 실행 화면의 head SHA, 워크플로 SHA, 변경 내역과 테스트 결과를 대조합니다. 과거 또는 타인의 성공 기록을 재사용하지 않습니다.
2. `windows` 작업은 공개 저장소, GitHub 호스팅 Windows 실행기, 읽기 전용 저장소 권한을 사용합니다. 빌드 경로의 액션은 [전체 커밋으로 고정](https://docs.github.com/en/actions/reference/security/secure-use)했습니다. Node 24.19.0, .NET SDK 10.0.401을 요청하고 실제 사용한 SDK와 컴파일러도 기록합니다. Windows 이미지, 사전 설치 SDK, WebView2 런타임과 네트워크 응답은 바뀔 수 있어 매번 동일한 바이트를 보장하지 않습니다.
3. 매니저 빌드·실행·업데이트·카탈로그·안내 이미지 검증 후 `manager-windows`에 EXE와 단일 체크섬 파일만 보관합니다. `manager-windows-evidence`에 `windows-review.json`과 `windows-upload.json`을 따로 둡니다. 한국어 안내 PNG는 별도입니다. flipper·catalog 오디오 시험 작업은 다른 입력으로 실행되며 서명 대상 파일을 생성하지 않습니다.
4. 원본 GitHub 아티팩트 ID와 [REST 다이제스트](https://docs.github.com/en/rest/actions/artifacts), 모든 선행 작업의 호스팅 환경과 해당 시도에서 업로드된 시각을 확인합니다. 이후 실제 연동 시에도 [GitHub 출처 검증](https://docs.signpath.io/trusted-build-systems/github)을 서비스 측에서 강제해야 합니다. 사용자가 만든 JSON만 신뢰하지 않습니다.

### 로컬 대조

Windows x64, PowerShell 7.4 이상, 전체 Git 이력, Node.js, .NET 10 SDK와 프로젝트 [빌드 준비](../../README.md#build-and-check)가 필요합니다. GitHub 원본을 다시 받을 때만 읽기 권한이 있는 기존 GitHub CLI 세션을 사용합니다. 명령은 저장소 최상위에서 실행합니다. 출력 JSON은 항상 비어 있는 새 경로를 지정하세요.

```powershell
# Repository evidence only. No network.
node tests/signpath.cjs

# Use a clean release checkout and an empty destination for a new candidate.
./tools/build-windows.ps1 -UpdateTest -IconTest
$line = ./tools/package-windows.ps1 -Destination release/review
$line | Set-Content release/review/SHA256SUMS.txt -Encoding ascii
./tools/signpath/verify-windows.ps1 -UnsignedDirectory release/review -Report build/review.json
./tests/signpath-negative.ps1 -UnsignedDirectory release/review
node tests/signpath.cjs build/review.json
```

[검사 도구](../../tools/signpath/verify-windows.ps1)는 원본 EXE 해시·미서명 상태, 파일명·버전, [PE 구조와 내장물](../../tools/signpath/Review.cs), NuGet 캐시와 Microsoft DLL 서명을 검사합니다. 대상 EXE나 DLL을 실행하지 않습니다. 시험에서는 잘못된 체크섬, 중복 행, 다른 원본의 승인, 미서명 파일을 서명 완료로 지정한 경우를 모두 거부했습니다. PowerShell에서 폴더를 이동한 뒤에도 해당 폴더의 기존 보고서 덮어쓰기를 거부하는지 확인했습니다.

아래는 **과거 검토본 재확인** 예시입니다. 검토본 EXE와 `SHA256SUMS.txt`가 `release/review`에 있어야 합니다. 실제 새 빌드에서는 해당 빌드의 커밋과 실행 ID로 둘 다 바꿉니다. GitHub API에서 해당 아티팩트를 다시 받아 ZIP 전체 해시와 내부 파일을 비교합니다.

```powershell
$source = 'cd504c15289f3cb4db8b4a66e38a0605ea0a1472'
$run = '51244503709'
./tools/signpath/verify-origin.ps1 -RunId $run -SourceCommit $source -UnsignedDirectory release/review -Report build/origin.json
```

`release/pair`에는 검증한 Mac ZIP, Windows EXE, 두 파일의 `SHA256SUMS.txt`만 둡니다. 같은 폴더에서 계산해 그대로 믿지 말고 별도로 검증한 Mac SHA-256을 입력합니다. 다음은 빌드 26의 **미서명 리허설** 전용입니다.

```powershell
$mac = '282da0e00d5badf73ef293f62072cc33b012ef45b08e23534fade52650977f19'
node tools/signpath/check-pair.cjs --unsigned-rehearsal release/pair docs/signpath/evidence/github-run-51244503709.json docs/signpath/evidence/windows-0.2.1-26.json $mac
./tests/published-windows.ps1 -Candidate release/pair
```

해당 조합으로 파일 일치와 업데이트 시험을 통과했습니다. 서명 완료 모드에 미서명 기록을 넣거나 Mac 해시를 틀리게 넣으면 거부됐습니다.

## 승인 후에만 필요한 절차

**아래는 향후 실행 예시입니다.** 운영자가 [재단 조건](https://signpath.org/terms)을 충족하고 서비스를 승인받은 경우에만 진행합니다. 이번 작업에서는 서명 요청과 실제 서명본의 성공 경로를 실행하지 않았습니다.

1. [파일 제한 설정](https://docs.signpath.io/artifact-configuration/reference)에서 매니저 EXE 한 개, 정확한 제품명, 각 제품·파일 버전, 회사명과 원본 파일명을 제한합니다. 매 빌드의 버전 일치, 저장소·브랜치·워크플로·아티팩트 허용 목록과 GitHub 호스팅 출처를 강제합니다. 내장 DLL은 재서명하지 않습니다.
2. 승인자는 커밋과 빌드에서 원본까지 [기록 양식](CODE-SIGNING.md#release-record)을 확인하고 요청별로 직접 승인합니다. 서명 서비스에서 받은 산출물은 원본과 다른 폴더에 보관합니다. 원본 해시와 예상 인증서 SHA-256 지문은 독립적으로 확인한 승인 기록에서 가져옵니다. 인증서 갱신 때도 새 지문을 재승인합니다.
3. 아래 변수에는 검토한 새 커밋, 해당 실행의 미서명 해시, 승인한 인증서 **공개 지문**, 반환된 EXE 경로와 별도로 확인한 Mac 해시를 사용합니다. 개인 키나 인증 토큰은 사용하지 않습니다.

```powershell
$check = @{
  SourceCommit = $approvedCommit
  UnsignedDirectory = 'release/review'
  ApprovedUnsignedSha256 = $approvedUnsignedHash
  ApprovedSignerSha256 = $approvedPublicCertificateFingerprint
  SignedFile = $returnedExe
  Report = 'build/signed-review.json'
}
./tools/signpath/verify-windows.ps1 @check
signtool verify /pa /all /v /tw $returnedExe
if ($LASTEXITCODE -ne 0) { throw 'Review all signature and timestamp results.' }
```

4. [Windows 서명 검사](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/get-authenticodesignature)로 내장 Authenticode 상태·승인 지문·타임스탬프 인증서를 검사하고 원본 PE 섹션과 모든 내장물을 비교합니다. Windows SDK의 [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool)에서 각 서명, 신뢰 체인과 타임스탬프를 검토합니다. 불일치·경고·만료나 폐기 상태를 확인할 수 없는 경우 중단합니다. 결과의 `image.sha256`, `image.bytes`는 반환된 파일의 값입니다.
5. 최종 두 파일의 해시로 `SHA256SUMS.txt`를 새로 만듭니다. 검증한 최종 파일만 다시 검사하고 실행, 설치, 업데이트, 취소, 복구를 재시험합니다. 아래 비교 도구는 먼저 생성한 검증 기록과 파일을 대조하므로 출처·서명 검사 단계를 생략할 수 없습니다.

```powershell
node tools/signpath/check-pair.cjs --signed release/pair build/origin.json build/signed-review.json $approvedMacHash
if ($LASTEXITCODE -ne 0) { throw 'Stop before release review.' }
./tests/published-windows.ps1 -Candidate release/pair
```

6. 별도 공개 승인 후에만 [릴리스 절차](../RELEASING.md)에 따라 빌드별 고정 해시를 남기고 최종 파일을 게시합니다. 다시 받은 실제 파일의 해시·서명·업데이트 경로를 대조합니다. Mac의 `node tools/announce-update.cjs --check`로 공개 파일과 승인 해시, 기존 공지 순서를 확인합니다. 공식 공지 서명에는 별도 권한이 필요합니다. Windows 필드는 **최종 EXE**의 크기와 SHA-256을 사용합니다. CI 전송 ZIP이나 서명 전 해시가 들어가면 안 됩니다.
