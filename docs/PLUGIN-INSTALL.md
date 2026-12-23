# Windows VST3 installation

## Scope

The first reviewed package is [flipper 0.9.0 Beta for Windows x64](https://github.com/arcadiatripper/flipper-sampler/releases/tag/v0.9.0-beta). For the user-facing instructions see [Getting started](START.md). On macOS and for third-party products, downloads retain the existing manual workflow.

## From selection to rescan

1. The scanner reports the current state of the system VST3 bundle. The UI checks its product, version, URL, architecture, format, size and SHA-256 against the catalog. It disables automatic installation if another VST3 copy was found. The supported choices are a new installation, an upgrade, and an explicitly confirmed switch from a different build of the same version. A newer version is left alone.
2. The desktop app checks the publisher's [release list](https://api.github.com/repos/arcadiatripper/flipper-sampler/releases?per_page=20), downloads the pinned ZIP into a temporary directory, verifies the archive, and reads the exact five bundle files. All destination names come from the native recipe. The ZIP's outer folder, README and root license copies stay out of the VST3 directory.
3. The main app runs as the invoking user. It tests directory rights with file handles, checks for active file users with [Restart Manager](https://learn.microsoft.com/en-us/windows/win32/api/restartmanager/nf-restartmanager-rmgetlist), and never shuts down a host. If needed, Windows [requests elevation](https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-shellexecutew) once for a separate process of the same executable. That mode starts before the GUI and accepts only a reviewed product, an operation ID, and the expected bundle state. It reads the bytes from a session-local memory mapping and checks them again. The manager updater has a different entry point.
4. The worker stages the bundle on the destination volume, flushes and marks the files, then verifies them. It checks the destination again immediately before replacement. The [system VST3 location](https://steinbergmedia.github.io/vst3_dev_portal/pages/Technical+Documentation/Locations+Format/Plugin+Locations.html) comes from the 64-bit Common Program Files folder. The standard target is `C:\Program Files\Common Files\VST3\flipper.vst3`. Unrecognized content, links, and conflicting changes stop the operation.
5. A replacement first renames the old bundle to `Common Files\tripper\Plugin Backups\flipper\<operation>\flipper.vst3`. The old files stay there after success. On a failed exchange the worker attempts to restore the original bundle and checks its fingerprint. If another file or a lock prevents restoration, keep the backup and inspect the destination before retrying. Abrupt termination between renames can require manual recovery. No user presets or settings are removed.
6. Only the main process rescans the library. Installing the bundle and confirming it in the inventory are separate checks. If the latter fails, rescan before deciding whether any further action is needed.

## Reproduce the checks

Run from a standard user account on Windows x64 with WebView2 and the .NET 10 SDK. Supply a local copy of the exact published Windows ZIP.

```powershell
.\tools\build-windows.ps1 -Test -UpdateTest -IconTest -PluginArchive 'C:\path\flipper-0.9.0-beta-Windows-x64.zip' -PluginLiveTest
```

- `-PluginArchive` checks the actual ZIP, installation, upgrade, recovery, in-use files, stale results and the worker handoff under `build/plugin-tests`. Earlier and newer version fixtures contain metadata only.
- `-PluginLiveTest` launches a separate WebView2 test build with redirected scan and installation paths. It exercises cancellation, locked files, retries and real downloads. A third run uses a two-file copy of the freshly installed bundle. It simulates declining and then accepting the app's same-version confirmation. All three runs stop if Windows elevation would be required. Screenshots and logs are under `build/plugin-tests/live-*`.
- `-BuildConsentTest` only compiles the interactive consent probe. Run that probe separately, once with `approve` or `cancel` as the expected response and the local ZIP path as the second argument. The person at the PC chooses in the Windows dialog. The probe verifies the administrator token and package in memory without installing anything.
- The shipped manager contains none of the alternate roots or test entry points for these exercises. Its regular `--test` mode can scan the machine and cannot install a plug-in.

## Reviewing a future package

Review the official source and release assets, expected bundle layout, identity metadata and licensing first. Record the exact archive size and SHA-256, every allowed path, every file size and digest, and the supported platform. Keep the catalog and scanner in sync. Review version comparisons, eligibility, rollback and manual fallback in both languages. Extend the native product selection and the UI capability check together, then repeat the isolated installation and audio host checks. A new release or catalog entry alone cannot authorize a new package.
