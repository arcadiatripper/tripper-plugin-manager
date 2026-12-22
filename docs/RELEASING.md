# Manager release checks

Manager updates have their own signed release record. The flipper beta files and the third-party catalog cannot trigger a manager update.

1. Choose a three-component version and a strictly increasing internal build (1–65534). The version must never decrease. Keep the two native ManagerUpdate files, Mac bundle metadata, Windows AssemblyVersion and AssemblyFileVersion, core.js, User-Agent, package checks, fixtures and download links consistent. A release with the same version must still use a higher build to be offered.
2. Build the two desktop packages. Run the native tests and check the Windows handoff in an isolated folder. Keep the application, notices and quick start guide in a single top-level directory named after the ZIP. Use regular files, no links or extra hidden files. Use the same platform suffixes as this release. Keep the executable names and bundle identifier unchanged.
3. For the two final ZIPs run `node tools/sign-update.cjs /private/path/key.pem /path/to/zips VERSION BUILD /temporary/manager-update.json`. The private P-256 key must be stored separately, outside the checkout. Only the public key belongs in source. Check that the signed lengths and SHA-256 values match the ZIPs. Keep the previous record available for recovery.
4. Upload the exact tested files and SHA256SUMS.txt to the official release. Fetch both packages back and verify the contents before publishing manager-update.json at the root of main. Confirm that both desktop hosts accept the published record. A separate Windows approval prompt or a macOS launch restriction can still apply. Never remove operating system security markings.
5. The app requests the signed record on the chosen schedule or when asked. A user must confirm replacement. Test failure and cancellation on disposable copies. Keep a link to the official downloads for computers where the app cannot be replaced in place.

The signed UTF-8 payload is `tripper-manager-v1|VERSION|BUILD|MAC_BYTES|MAC_SHA256|WIN_BYTES|WIN_SHA256`. It contains no URLs or commands. The JSON envelope holds the payload as `release` and the Base64-encoded P-256/SHA-256 signature in IEEE P1363 format as `signature`. A lost key requires manual redistribution with a new trust anchor.

## Publishing the announcement from the signing Mac

For 0.2.1, preserve the [build 22 digests](../tools/releases/0.2.1-22.sha256). Before announcing build 24, check that `tools/releases/0.2.1-24.sha256` and [the selected release](../tools/releases/0.2.1.sha256) both describe the same two archives at the public v0.2.1 URLs. The signing helper checks these pins on disk against the public bytes. Never sign an old ZIP as a newer build. The manager uses the exact public tag, including for GitHub pre-releases. The GitHub release and the signed in-app notice are separate. The previous record stays in place until signing succeeds. A manual 0.2.1 installation can safely read that older announcement.

Use a current checkout of `main`, Node.js 20 or later and GitHub CLI signed in to the release repository. Run the first two commands to verify both published downloads and the existing announcement. Run the final command when ready to announce the update. Replace the example path with the existing owner-only P-256 key file outside the repository. Keep private keys off GitHub and out of chat.

```sh
git pull --ff-only
node tools/announce-update.cjs --check
node tools/announce-update.cjs --publish "/private/path/key.pem"
```

The helper downloads both ZIPs and SHA256SUMS.txt, matches them to the checked-in hashes, verifies the previous record and runs the existing local signer. It updates only `manager-update.json` on main, then reads it back. A changed record or a build conflict stops publication. A repeat of the same release is a no-op. Public caches may take a few minutes to refresh.

On Windows 0.2.0 the affected TLS defaults can prevent retrieval of the announcement itself. The old updater can also fail to save files deep in a directory tree. Extract the entire Windows ZIP into a new folder directly under Downloads for a manual upgrade. To test the notice on a disposable 0.2.0 copy, close the running manager and copy the 0.2.1 `tripper plugin manager.exe.config` beside the old executable in a short test path. Check under **Settings → Updates** and confirm that the offered version and download size match before accepting. Keep Windows launch confirmation enabled.

## Checking the previous clients after signing

After the public cache refreshes, run these optional checks from the updated repository. They start the two read-only GitHub Actions workflows on GitHub-hosted machines. No signing key is needed on either runner.

```sh
gh workflow run windows.yml --ref main -f package_sha256="$(awk '/Windows-x64.zip$/ {print $1}' tools/releases/0.2.1.sha256)"
gh workflow run mac.yml --ref main -f package_sha256="$(awk '/macOS-universal.zip$/ {print $1}' tools/releases/0.2.1.sha256)"
```

The exchange steps compile the updater from the commit that announced 0.2.0 and check both public ZIPs in temporary directories. After signing, look for **PASS production notice for 0.2.1** on both platforms. Before signing or while a cache still serves 0.2.0, the log explicitly says **using test-only notice**. That path uses a temporary key and also verifies that the production key rejects the test notice. A passing trial alone does not confirm delivery of the real announcement. The app launch prompts on personal devices still need separate interactive checks.

The Mac published-package job also downloads flipper, Dexed and Surge XT (about 487 MB total) to temporary storage. It verifies each file without opening it. The last step still requires an online catalog refresh. If a shared runner hits a GitHub API limit, check the quota diagnostic and wait for the reset before retrying that check. The transfer and rollback results are logged separately.

## Packaging and testing

For a local 0.2.1 trial, keep both ZIPs and SHA256SUMS.txt for build 22 in `release`. Put the tested build 24 files in `release/build-24`. Pin the tested pairs in the candidate checkout first. These commands check the candidate with the original 0.2.0 and 0.2.1 updaters in temporary folders.

```powershell
./tests/published-windows.ps1 -Candidate release/build-24
./tests/published-windows.ps1 -Candidate release/build-24 -Previous release
./tests/published-windows.ps1 -Candidate release/build-24 -Previous release/build-23
./tests/on-windows.ps1 -Release release/build-24 -Live
```

The first three trials use temporary test signatures and simulate cancelling the final launch. The third is optional and requires the build 23 test archives. They compare every installed runtime file and verify rollback. The last command starts a separate copy in test mode. These checks never approve an operating system prompt or change an existing installation.

Run `./tools/build-windows.ps1 -Test -UpdateTest` followed by `./tools/package-windows.ps1 -Destination release/build-24` in PowerShell 7. Use a new directory per build to retain old ZIPs. The archive uses the flat list of entries expected by the previous Windows updater. The Mac manager workflow builds and checks a Universal ZIP. Use the optional `intel=true` workflow input for Intel hardware. Pin the verified final SHA256SUMS.txt in both `tools/releases/VERSION-BUILD.sha256` and `tools/releases/VERSION.sha256` before announcing a release. Run each platform workflow with its `package_sha256` input to exercise the actual published archives. Use `node tests/announcement.cjs` for local checks that do not publish anything.
