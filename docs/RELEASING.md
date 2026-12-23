# Manager release checks

The first public portable Windows build is 0.2.1 build 26. The [build inputs](https://github.com/arcadiatripper/tripper-plugin-manager/tree/99e3efef375d9e68dd4dadce184738d5a8f20553), [Windows run](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51275264308) and [Mac run](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51275259629) identify its exact source. The version tag predates this maintenance build. Use the build-specific pins to verify the assets. Publishing a release and signing its in-app announcement are separate operations.

Build 27 adds the macOS flipper installer. The [Windows build](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51291443128) used `30b2fb7`. The [Intel and Apple Silicon build](https://github.com/arcadiatripper/tripper-plugin-manager/actions/runs/51293032866) used `6270d54`, which only splits a Swift test expression. See `tools/releases/0.2.1-27.sha256` for the verified release pair.

## Windows publisher signing status

The [Code signing policy](signpath/CODE-SIGNING.md) is a draft. No SignPath application or Windows signing step is active. Before a future request, complete the [rights and operator checklist](signpath/README.ko.md) and verify the [GitHub origin and exact files](signpath/VERIFICATION.ko.md). After any Windows signing step, retest the returned EXE and recompute both its size and digest before approving the pair. The Mac update announcement requires separate authorization.

## Build the pair

Keep the public three-part version and increasing build number consistent across core.js, both ManagerUpdate files, both native binaries, the Mac bundle, fixtures, guides and workflows. The build must increase even if the version is unchanged. Obtain release approval before publishing files or changing the signed record.

- macOS keeps `tripper-plugin-manager-VERSION-macOS-universal.zip`. The Mac workflow builds both architectures, checks the extracted application and retains its own Korean startup guide and notices.
- Windows uses `tripper-plugin-manager-VERSION-Windows-x64.exe`. The button should serve this file directly. The separate guide [00-Windows-Start-KO.png](00-Windows-Start-KO.png) goes beside the button on the website. A ZIP wrapper used to transport a CI artifact is never the Windows release file. The archived `tools/windows-guide.py` and `tools/legacy` apply only to older ZIP builds.
- The first move from a Windows ZIP client is manual. Close the previous manager, put the EXE in a different location and open it. Repoint shortcuts. Announcements cannot change the older client's hard-coded ZIP URL. Keep this warning on download pages and in release notes. No change is needed to the Mac URL.

Run these checks in PowerShell 7 from the repo. Use a new output directory each time.

```powershell
node tests/core.cjs
node tests/announcement.cjs
node tests/beta-files.cjs
./tools/build-windows.ps1 -PortableTest -IconTest -UpdateTest
dotnet run --project tests/TransferChecks.csproj -c Release -- --idle --live
$line = ./tools/package-windows.ps1 -Destination release/review
$line | Set-Content release/review/SHA256SUMS.txt -Encoding ascii
./tests/on-windows.ps1 -Release release/review -Live -Restricted
```

Run `-InteractiveUpdate` twice with a person at the computer, once declining launch and once accepting it if the source is trusted. Check that the original filename, Internet mark, settings and neighboring files survive. A successful handoff waits for the new WebView before deleting the backup. A cancelled handoff restores the original executable. Its locked helper is reclaimed on the next launch. If recovery encounters a changed or locked destination, keep the backup path reported by the app. Never remove Internet marks or change system policy to make these checks pass.

Use the [Windows plug-in checklist](PLUGIN-INSTALL.md) separately. Neither the flipper beta nor the catalog can update the manager. macOS uses `sh tests/mac.sh` and the Universal Mac workflow. Run the optional Intel check when an Intel host is available.

## Rehearse locally

Put the exact final Mac ZIP, Windows EXE and a combined ASCII `SHA256SUMS.txt` with two lines in a new folder. Each line is a lowercase SHA-256 digest, two spaces, and the basename. Run `./tests/published-windows.ps1 -Candidate release/pair`. This validates only the local pair with an ephemeral notice and a simulated earlier portable client. It does not test a public update or authorize publication.

## Only after release approval

1. Freeze both final, tested files. If packaging or code signing changes a byte, repeat validation and compute the hashes on the final bytes. Keep previous release files and checksums available for recovery. Record the new two-line checksum list as both `tools/releases/VERSION-BUILD.sha256` and `tools/releases/VERSION.sha256`. Do not modify historic build-specific pins.
2. Publish the exact tested assets and `SHA256SUMS.txt` to the approved version tag. Download them again. Run each workflow with its `package_sha256` input set to that platform's expected digest. Windows tests the portable updater under a disposable previous build number. macOS checks the legacy updater. A test-only notice is possible while the actual notice still describes an older release.
3. On the signing Mac, use the approved source revision with Node.js 20+ and GitHub CLI. Run `node tools/announce-update.cjs --check` to compare the public pair against the pinned release, verify the current announcement and check ordering. This reads public data only. The production signing key stays outside the checkout with owner-only permissions.
4. Only after explicit authorization to announce, run `node tools/announce-update.cjs --publish "/private/path/key.pem"`. This invokes `tools/sign-update.cjs` locally and conditionally updates only `manager-update.json` on main. Never share a private key in chat or CI. A changed record, mismatched hashes, duplicate release or build conflict stops the write.
5. Repeat the published checks until the exact production announcement is observed. A trial notice or cached previous announcement does not establish delivery. Verify the actual offer and restart on both systems. Publish the direct EXE link, first-run guide, update instructions and manual migration note together.

The signed UTF-8 payload remains `tripper-manager-v1|VERSION|BUILD|MAC_BYTES|MAC_SHA256|WIN_BYTES|WIN_SHA256`. The final two fields are the length and digest of the EXE. There are no commands or URLs in the signed payload. Its JSON envelope holds `release` and a Base64 P-256/SHA-256 signature in IEEE P1363 format as `signature`. This authenticates the update record independently of the operating system's executable-signing mechanism.
