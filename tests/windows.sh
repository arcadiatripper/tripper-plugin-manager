#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mode="${1:-}"
node tests/update-fixtures.cjs
if [ "$mode" = "--live" ]; then node tests/beta-files.cjs; fi
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1 DOTNET_CLI_HOME="$PWD/build/tmp" DOTNET_NOLOGO=1
if [ -f "build/tmp/.dotnet/dotnet" ]; then dotnet="build/tmp/.dotnet/dotnet";else dotnet=$(command -v dotnet);fi
csc=$("$dotnet" --list-sdks | tail -1 | sed -E 's/^([^ ]+) \[(.*)\]$/\2\/\1\/Roslyn\/bincore\/csc.dll/')
ref=$(dirname "$(dirname "$(dirname "$(dirname "$(dirname "$csc")")")")")/packs/Microsoft.NETCore.App.Ref
set --
for dll in "$ref"/10.*/ref/net10.0/*.dll; do set -- "$@" "/r:$dll"; done
"$dotnet" "$csc" /nologo /noconfig /nostdlib /deterministic /optimize+ /target:winexe /out:"build/updates-test/tripper plugin manager.exe" "$@" tests/NextManager.cs
"$dotnet" "$csc" /nologo /noconfig /nostdlib /deterministic /optimize+ /warnaserror+ \
 /define:NET8_0_OR_GREATER /target:exe /out:build/win-tests.dll "$@" native/windows/Inventory.cs native/windows/KnownModules.cs native/windows/Transfer.cs native/windows/Report.cs native/windows/ManagerUpdate.cs native/windows/ManagerInstall.cs tests/Windows.cs
echo '{"runtimeOptions":{"tfm":"net10.0","framework":{"name":"Microsoft.NETCore.App","version":"10.0.0"}}}' > build/win-tests.runtimeconfig.json
"$dotnet" build/win-tests.dll "$mode"
