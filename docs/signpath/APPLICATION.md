# Foundation review worksheet

**Internal draft for the maintainer to review. No application or inquiry has been sent.** Consult the [current terms](https://signpath.org/terms) and [application page](https://signpath.org/apply) again before using this worksheet. The items here are project notes, not a copy of a submission form.

## Project description for review

[tripper plugin manager](https://github.com/arcadiatripper/tripper-plugin-manager) is a Korean and English desktop catalog, local inventory and download manager for audio plug-ins. The Windows portable build runs as a standard user. It compares local plug-in metadata, checks public catalogs and release information, and downloads chosen releases. It can install or update the reviewed Windows x64 flipper 0.9.0 Beta VST3 bundle with user approval and Windows elevation when required. Other plug-in installers require a separate user action. Manager updates check a signed notice and a file digest. The update notice is authenticated separately from Windows publisher signing.

The proposed signing scope is one project-built Windows x64 portable EXE with product name `tripper plugin manager`. The embedded WebView2 SDK DLLs keep Microsoft's existing signatures. We would exclude upstream binaries from any new signing operation. No plug-in binary, plug-in installer or audio sample is shipped in the EXE. We seek a decision on component eligibility before using this configuration.

## Evidence available for discussion

- [Review source](https://github.com/arcadiatripper/tripper-plugin-manager/commit/cd504c15289f3cb4db8b4a66e38a0605ea0a1472) · [Hosted Windows build](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51244503709) · [Archive and EXE match](evidence/github-run-51244503709.json) · [Component inventory](evidence/windows-0.2.1-26.json).
- [Windows testing, including limitations](../WINDOWS-PORTABLE.ko.md) · [License and component review](LICENSE-REVIEW.ko.md) · [Proposed approval policy](CODE-SIGNING.md) · [Privacy and removal draft](PRIVACY.md).
- [Public evidence as measured](evidence/demand-2026-12-23.json). At that snapshot the public Windows packages were ZIPs. The hosted artifact is a review build. A release of the intended single EXE and its public use must be documented separately.

## Questions to resolve with the Foundation

1. The pinned [Microsoft.Web.WebView2 1.0.4402.50 package](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50/License) has a three-clause BSD-style license and a third-party notice. We embed the unchanged Microsoft-signed `Microsoft.Web.WebView2.Core.dll`, `Microsoft.Web.WebView2.WinForms.dll` and x64 `WebView2Loader.dll`. What corresponding-source evidence is needed for **each** file? Are any of these files eligible as system libraries? The separately installed Evergreen Runtime and .NET Framework 4.8 are external dependencies.
2. Can the package include OFL 1.1 fonts, CC0 registry metadata, authored local summaries, factual module fingerprints and original artwork under the documented terms? What evidence is required for data, trademark use and build-only tools? We will resolve or remove unlicensed release-note text before applying.
3. Does the Foundation expect a pre-network choice for scheduled public metadata requests by this portable application? Automatic release checks can occur on first launch. A separate explicit opt-in governs sending an optional report to Google Forms. Would a first-launch policy and a persistent manual-only option before any scheduled request meet the conditions?
4. Does the opt-in download and narrowly scoped elevated installation of a separately published, affiliated flipper VST3 require any further review or scope constraints? The manager does not request signatures for downloaded plug-ins or third-party installers.
5. Can the team use a GitHub-hosted manual workflow with an artifact containing the EXE and its unsigned checksum for transport, explicitly selecting only the EXE for signing? How should the final artifact and roles be configured if one maintainer performs more than one function? Is there any further evidence of public release, control or usage that reviewers would like?

## Fill with confirmed public facts before submission

| Item | Status at preparation |
| --- | --- |
| Eligible license, rights holders and third-party permissions | Open. MIT proposed for manager-owned code only. |
| Public portable download, exact version/build, dated checksum and release notes | Open. Replace review references with the approved public evidence. |
| Maintainers, team links, authority, MFA and human approval records | Open. Confirm privately and publish approved roles only. |
| Homepage, release and download links to the policy, privacy choices and removal | Open. Check both locales against the shipped version. |
| New, successful hosted build and direct artifact identity | Open for the final source. Revalidate the published bytes and record the exact workflow revision. |
| Public use, maintenance, independent reviews, issues and contributions | [Refresh measurements](DEMAND.ko.md). Include only real, attributable evidence, even when a category is empty. |
| Application owner and decision | Pending owner authorization. No registration, token, signing or submission in this preparation. |

Do not paste secrets, private correspondence, reporter data or authentication evidence into public documents. Resolve open rights issues with the owners before representing the project as eligible.
