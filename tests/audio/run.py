"""Read-only catalog acceptance on a fresh GitHub-hosted Windows runner.
The manager downloads and inventories. Only the test hosts process audio.
"""
import hashlib
import json
import os
from pathlib import Path
import re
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
                  "c08e61ce3b96db41636f8ec7e76f4c7e2c13ebdac7fa1b5a1f52b4f32ec715ab")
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


def process_module(path):
    log = execute([tools["pluginval"], "--strictness-level", "3", "--skip-gui-tests",
                   "--sample-rates", "44100,48000", "--block-sizes", "64,512",
                   "--random-seed", "23", "--verbose", "--validate", path], timeout=55)
    if "audio processing" not in log.lower():
        raise ValueError("No audio test record " + clean(log))
    return {"kind":"pluginval", "audio":True, "summary":clean(log)}


tools = {name: helper(name) for name in helpers}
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
        scan = json.loads(execute([client, "scan", target]))
        row["warnings"] = scan["warnings"]
        for item in scan["items"]:
            if item["format"] not in ("VST3","VST"):
                continue
            module = {k:item.get(k) for k in ["name", "format", "author", "version","packageId","packageVersion"]}
            row["modules"].append(module)
            file = Path(item["path"]).resolve(strict=True)
            if not file.is_relative_to(target) or file.suffix.lower() not in (".vst3", ".dll"):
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
        if not row["modules"]:
            raise ValueError("no VST3/VST2 inventory entries")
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
if count != len(rows) or processed != total or any(r.get("error") for r in rows):
    raise SystemExit(1)
