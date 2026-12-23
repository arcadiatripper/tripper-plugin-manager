"""Create a separate manual download. Older in-app updaters reject PNG entries."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import sys

source = Path(sys.argv[1])
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
guide = Path(__file__).resolve().parents[1] / 'docs' / '00-Windows-Start-KO.png'
target = out / (source.stem + '-Manual-KO.zip')
root = source.stem + '/'
with ZipFile(source) as original:
    files = original.namelist()
    if root+'START.md' not in files or root+'tripper plugin manager.exe' not in files:
        raise ValueError('Expected the original Windows manager ZIP')
    with ZipFile(target, 'w', ZIP_DEFLATED) as manual:
        manual.write(guide,root+guide.name)
        for name in files:
            if name != root+'START.md':
                manual.writestr(name,original.read(name))
    with ZipFile(target) as check:
        assert check.testzip() is None and len(check.namelist()) == len(files)
        assert check.read(root+guide.name) == guide.read_bytes()
        for name in files:
            if name != root+'START.md':
                assert check.read(name) == original.read(name)
digest = sha256(target.read_bytes()).hexdigest()
target.with_suffix('.sha256').write_text(f'{digest}  {target.name}\n',encoding='ascii')
print('PASS', target, len(files)-1, 'unchanged files plus PNG')
