"""Read-only catalog acceptance on a fresh GitHub-hosted Windows runner.
The manager downloads and inventories. Only the test hosts process audio.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

if sys.platform != "win32" or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted":
    raise SystemExit("This check runs only in a disposable hosted Windows job.")

lab = Path(tempfile.mkdtemp(prefix="tpm-", dir=os.environ["RUNNER_TEMP"])).resolve()
client = Path("build/audio/client.exe").resolve(strict=True)
render = Path(__file__).with_name("render.py").resolve(strict=True)
packages = json.loads(Path("build/audio/packages.json").read_text(encoding="utf-8"))
helpers = {
    "innoextract": ("UserUnknownFactor/innoextract_win/releases/download/670/innoextract670.zip",
                    "79b69b9b1fcd98f42ccd4b245efdf6a03bcfb674ba6af482f5a46891c9ed4d14"),
    "lessmsi": ("activescott/lessmsi/releases/download/v2.12.14/lessmsi-v2.12.14.zip",
                "450e99a0b081f12385a4543fbb3a59a2410822fee88979a7f59ced2cf52f823e"),
    "pluginval": ("Tracktion/pluginval/releases/download/v1.0.4/pluginval_Windows.zip",
                  "c08e61ce3b96db41636f8ec7e76f4c7e2c13ebdac7fa1b5a1f52b4f32ec715ab"),
    "clap-validator": ("free-audio/clap-validator/releases/download/0.4.1/clap-validator-0.4.1-127-g152b982-windows.zip",
                       "d935c3af0a45c3911ea2e900f4aa5d6709dac82bb485f0c4ce28648ab2cd0c10")
}


def clean(text):
    return re.sub(r"\s+", " ", str(text)).replace("::", " ").replace(str(lab), "<lab>").strip()[-380:]


def execute(command, timeout=80):
    result = subprocess.run(command, cwd=lab, timeout=timeout, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            encoding="utf-8-sig", errors="replace", stdin=subprocess.DEVNULL)
    if result.returncode != 0:
        raise ValueError(f"{Path(command[0]).name} exit {result.returncode} {clean(result.stdout)}")
    return result.stdout


def verify(file, digest):
    with file.open("rb") as handle:
        if hashlib.file_digest(handle, "sha256").hexdigest() != digest:
            raise ValueError("hash mismatch")


def module_binary(path):
    # Pedalboard on Windows needs the actual module inside a VST3 bundle.
    if path.is_dir():
        path = path / "Contents" / "x86_64-win" / path.name
    path = path.resolve(strict=True)
    if not path.is_relative_to(lab) or not path.is_file():
        raise ValueError("unexpected module path")
    return path


def unzip(file, target):
    with zipfile.ZipFile(file) as z:
        if len(z.infolist()) > 8000 or sum(i.file_size for i in z.infolist()) > 900_000_000:
            raise ValueError("unexpected archive size")
        for item in z.infolist():
            name = item.filename
            if ":" in name or not (target / name).resolve().is_relative_to(target):
                raise ValueError("unexpected archive path")
        z.extractall(target)


def helper(name):
    url, digest = helpers[name]
    file = lab / (name + ".zip")
    execute(["curl.exe", "-fsSL", "--retry", "2", "https://github.com/" + url, "-o", file])
    verify(file, digest)
    unzip(file, lab / name)
    return (lab / name / (name + ".exe")).resolve(strict=True)


def extract(file, target):
    target.mkdir()
    if file.suffix.lower() == ".zip":
        unzip(file, target)
        # The pinned OS-251 ZIP contains an Inno installer, not a bare module.
        if file.name == "OS-251-Windows.zip":
            extract(target / "OS-251-Windows.exe", target / "payload")
    elif file.suffix.lower() == ".msi":
        execute([tools["lessmsi"], "x", file, str(target) + "\\"])
    elif file.suffix.lower() == ".exe":
        execute([tools["innoextract"], "--extract", "--silent", "--output-dir", target, file])
    else:
        raise ValueError("unsupported archive")


def software_renderer():
    # Package a second copy of the host using Mesa's local Windows CI distribution.
    # This is a temporary test directory. No system or plug-in folders are changed.
    base = "https://github.com/pal1000/mesa-dist-win/releases/download/26.3.2/"
    archive = lab / "mesa.7z"
    execute(["curl.exe", "-fsSL", "--retry", "2", base + "mesa3d-26.3.2-release-msvc.7z", "-o", archive], timeout=135)
    verify(archive, "c84f03ab5732298821e9d72c9d459f5301a1f1a98ce9a195f0e5fabfc8056d08")
    dest = lab / "mesa"
    execute(["7z.exe", "x", str(archive), "-o" + str(dest), "x64/*"])
    gl = (dest / "x64" / "opengl32.dll").resolve(strict=True)
    if not gl.is_relative_to(dest) or not gl.is_file():
        raise ValueError("Missing Windows x64 software renderer")
    host = gl.parent / "pluginval.exe"
    shutil.copy2(tools["pluginval"], host)
    print("READY local Mesa Windows x64 software rendering for comparison", flush=True)
    return host


def observe_editor(path, software=False):
    env = os.environ.copy()
    if software:
        env.update(GALLIUM_DRIVER="llvmpipe", LIBGL_ALWAYS_SOFTWARE="true")
    args = [mesa_host if software else tools["pluginval"], "--strictness-level", "4",
            "--sample-rates", "44100,48000", "--block-sizes", "64,512",
            "--timeout-ms", "20000", "--random-seed", "23", "--verbose"]
    args.extend(["--validate", path])
    try:
        proc = subprocess.run(args, cwd=lab, env=env, timeout=65, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                              encoding="utf-8-sig", errors="replace", stdin=subprocess.DEVNULL)
        log, status = proc.stdout, proc.returncode
    except subprocess.TimeoutExpired as exc:
        log, status = (exc.stdout or b"").decode("utf8", errors="replace"), -1
    log = re.sub(r"\x1b\[[0-9;]*m", "", log)
    lo = log.lower()
    attempts = re.findall(r"Starting tests in: pluginval / (.{1,75}?)\.\.\.", log)
    opened = {phase: ("time taken to open editor (" + phase + "):" in lo) for phase in ("cold", "warm")}
    during = "completed tests in pluginval / open editor whilst processing" in lo and all(opened.values())
    flags = {
        "graphics": ["glactivetexture != nullptr", "failed to create nanovg", "opengl error", "failed to initialize gl"],
        "gpu": ["no suitable adapter", "no compatible adapter", "no adapters", "failed to request adapter",
                "failed to find an appropriate adapter", "failed to create a renderer", "missing features"],
        "timeout": ["timeout after"],
        "layout": ["unable to restore default layout"],
        "panic": ["panicked at", "non-unwinding panic", "aborting."],
        "unload": ["asked to delete component while"],
        "editor": ["unable to create editor"],
    }
    codes = [name for name, terms in flags.items() if any(term in lo for term in terms)]
    if status == -1 and "timeout" not in codes:
        codes.append("timeout")
    last = re.sub(r"[^a-zA-Z0-9 ._-]", "", attempts[-1])[:60] if attempts else ""
    result = {"level":4, "gui":True, "renderer":"mesa" if software else "default",
              "exit":status, "ok":status==0 and "SUCCESS" in log,
              **opened, "during":during, "last":last, "events":codes}
    print("OBSERVE", path.name, json.dumps(result), flush=True)
    return result


def process_module(path):
    if path.suffix.lower() == ".clap":
        output = execute([tools["clap-validator"], "validate", "--include", "process-audio-basic", path], timeout=60)
        log = re.sub(r"\x1b\[[0-9;]*m", "", output)
        if not re.search(r"[1-9]\d* passed, 0 failed, \d+ warnings?, 0 skipped", log, re.I):
            raise ValueError("CLAP processing unconfirmed " + clean(log))
        return {"kind": "CLAP", "summary":clean(log).split("└──")[-1].strip()}
    log = execute([tools["pluginval"], "--strictness-level", "3", "--skip-gui-tests",
                   "--sample-rates", "44100,48000", "--block-sizes", "64,512",
                   "--random-seed", "23", "--verbose", "--validate", path], timeout=55)
    if "audio processing" not in log.lower() or "SUCCESS" not in log:
        raise ValueError("No successful pluginval audio test " + clean(log))
    host = {"kind": "pluginval", "audio": True, "warnings": sorted(set(clean(line) for line in log.splitlines()
                                                                    if "warning:" in line.lower()))[:6]}
    # Observe each module with both renderers on the same host and the same bytes.
    host["observations"] = [observe_editor(path), observe_editor(path, True)]
    if path.suffix.lower() == ".dll":
        return host
    output = execute([sys.executable, "-I", render, module_binary(path)], timeout=40)
    results = [json.loads(line[13:]) for line in output.splitlines() if line.startswith("AUDIO_RESULT ")]
    if len(results) != 1:
        raise ValueError("No VST3 result " + clean(output))
    return dict(results[0], secondHost=host)


tools = {name: helper(name) for name in helpers}
mesa_host = software_renderer()
rows = []
for p in packages:
    key = p["key"]
    row = {"key":key, "id":p["id"], "product":p["product"], "version":p["version"], "bytes":p["size"], "archiveHash":p["hash"], "modules":[]}
    rows.append(row)
    try:
        dest = lab / key
        result = execute([client, "get", p["url"], str(p["size"]), p["hash"], dest], timeout=150)
        if not json.loads(result)["marked"]:
            raise ValueError("missing internet marker")
        asset = dest / p["name"]
        verify(asset, p["hash"])
        row["verified"] = True
        target = dest / "plug-ins"
        extract(asset, target)
        if key == "os251":
            dlls = [f for f in target.rglob("*.dll") if f.is_file()]
            if dlls or len(list(target.rglob("*.vst3"))) != 1:
                raise ValueError("OS-251 installer contents changed")
            print("PASS OS-251 Windows 1.3.0 contains VST3 and no VST2 DLL", flush=True)
        scan = json.loads(execute([client, "scan", target]))
        row["warnings"] = scan["warnings"]
        for item in scan["items"]:
            if item["format"] not in ("VST3","CLAP","VST"):
                continue
            module = {k:item.get(k) for k in ["name", "format", "author", "version","packageId","packageVersion"]}
            row["modules"].append(module)
            file = Path(item["path"]).resolve(strict=True)
            if not file.is_relative_to(target) or file.suffix.lower() not in (".vst3", ".clap", ".dll"):
                raise ValueError("wrong module path")
            if item["format"] not in p["formats"]:
                raise ValueError("unexpected format in this package")
            module["path"] = file.relative_to(target).as_posix()
            module["directory"] = file.is_dir()
            binary = module_binary(file)
            module["length"] = binary.stat().st_size
            with binary.open("rb") as handle:
                module["sha256"] = hashlib.file_digest(handle, "sha256").hexdigest()
            info = file / "Contents" / "Resources" / "moduleinfo.json"
            if info.is_file() and info.stat().st_size < 512000:
                text = info.read_text(encoding="utf-8-sig", errors="replace")
                for field in ("Version","Vendor"):
                    match = re.search(r'"'+field+r'"\s*:\s*"([^"\n]{1,120})"', text)
                    if match:
                        module["bundle"+field] = match.group(1)
        if not row["modules"] or set(p["formats"]).intersection({"VST3","CLAP","VST"}) != {m["format"] for m in row["modules"]}:
            raise ValueError("scanned and advertised VST2, VST3 or CLAP formats disagree")
        print("STAGED",key,",".join(x["name"] for x in row["modules"]),flush=True)
    except Exception as error:
        row["error"] = clean(error)
        print("STAGE ERROR",key,row["error"],flush=True)

# Never run a downloaded installer. Use a new process for each verified audio module.
for row in rows:
    if row.get("error"):
        continue
    for module in row["modules"]:
        path = lab / row["key"] / "plug-ins" / module.pop("path")
        try:
            verify(module_binary(path), module["sha256"])
            result = process_module(path)
            module["result"] = result
            peaks = [r["peak"] for r in result.get("runs",[])]
            print("PROCESSED",row["key"],module["name"],module["format"],module["version"],result["kind"],peaks,flush=True)
        except Exception as error:
            module["error"] = clean(error)
            print("HOST ERROR",row["key"],module["name"],module["error"],flush=True)

out = Path("build/audio/results.json")
out.write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding="utf-8")
count = sum(row.get("verified",False) for row in rows)
processed = sum("result" in m for row in rows for m in row["modules"])
total = sum(len(row["modules"]) for row in rows)
print(f"RESULT {count}/{len(rows)} verified downloads, {processed}/{total} processed modules")
checked = [m.get("result",{}) for row in rows for m in row["modules"] if m["format"] != "CLAP"]
editors = [r.get("secondHost",r).get("observations",[]) for r in checked]
if len(editors) != 32 or any(len(e)!=2 for e in editors):
    raise SystemExit("Incomplete editor observation matrix")
print("EDITOR OBSERVATIONS",len(checked),"VST2 and VST3 modules",
      {mode:sum(bool(e[0].get(mode)) for e in editors) for mode in ("cold","warm","during","ok")})
print("EDITOR EXCEPTIONS",sum(not e[0]["ok"] or not e[0]["during"] for e in editors))
for i,label in enumerate(["default","mesa"]):
    print("EDITOR RENDERER",label,
          {mode:sum(bool(e[i].get(mode)) for e in editors) for mode in ("cold","warm","during","ok")},
          "graphics diagnostics",sum("graphics" in e[i]["events"] for e in editors))
if count != len(rows) or processed != total or any(r.get("error") for r in rows):
    raise SystemExit(1)
