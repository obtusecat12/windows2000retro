"""Rebuild packed Blender projects with the Python 3 standard library."""
from pathlib import Path
from hashlib import sha256
import json
import tempfile

ROOT = Path(__file__).resolve().parent
PARTS = ROOT / "Blender-Parts"

def digest(path):
    with path.open("rb") as src:
        h = sha256()
        for block in iter(lambda: src.read(1024 * 1024), b""):
            h.update(block)
        return h.hexdigest()

def restore(item):
    path = (ROOT / item["file"]).resolve()
    if ROOT not in path.parents or path.suffix != ".blend":
        raise ValueError("Invalid Blender path")
    if path.exists():
        if digest(path) != item["sha256"]:
            raise FileExistsError(f"Existing file differs. Move it aside first: {path}")
        print("Already verified", path.name)
        return
    path.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        temp = Path(out.name)
    try:
        with temp.open("wb") as out:
            for part, offset, length in item["blocks"]:
                with (PARTS / f"data-{int(part):03d}.bin").open("rb") as src:
                    src.seek(offset)
                    data = src.read(length)
                    if len(data) != length:
                        raise ValueError("Incomplete data part")
                    out.write(data)
        if digest(temp) != item["sha256"]:
            raise ValueError(f"SHA-256 mismatch for {path.name}. Check your download.")
        if path.exists():
            raise FileExistsError(path)
        temp.rename(path)
        print("Restored and verified", path.name)
    finally:
        if temp.exists():
            temp.unlink()

if __name__ == "__main__":
    for item in json.loads((PARTS / "projects.json").read_text(encoding="utf-8")):
        restore(item)
