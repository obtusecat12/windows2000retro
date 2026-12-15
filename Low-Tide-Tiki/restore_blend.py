"""Join Low Tide Tiki Blender projects. Run with Python 3.8+ from any directory."""
from hashlib import sha256
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
PROJECTS = [
    ('02-Food/Blender/Low-Tide-Food.blend', 2, '3e37e6426570b2b971d6affef65dce9d0cfc3dda0f709fa1167b395ea3e94529'),
    ('03-Small-Props/Blender/Low-Tide-Small-Props.blend', 3, 'f61ce03a7c66489fe48b8a2cfe5a53d1f9310d55d1008f84bf205fc3e6df83a2'),
    ('05-Showcase/Blender/lounge.blend', 4, '6dd962df2092ec0d2f85553d1f7e4d1ea4e47c17a671bb9d83d7b6176705ddb0'),
    ('05-Showcase/Blender/service.blend', 2, 'c17af6c0e814a83b0c9a713a30e8bbaf2bb1e049b772cf05c22d1d57c8a4c9a0'),
    ('05-Showcase/Blender/terrace.blend', 2, 'fd95729ee099a0a880ed598f9ec938a991cee12fa053cd46e39e511bbf11e3a6'),
]


def restore(name, count, digest):
    dest = ROOT / name
    if dest.exists():
        if sha256(dest.read_bytes()).hexdigest() != digest:
            raise ValueError("Existing file differs. Move it aside to restore the original")
        print("Verified", name)
        return
    data = b"".join(Path(f"{dest}.{n:03}").read_bytes() for n in range(1, count + 1))
    if sha256(data).hexdigest() != digest:
        raise ValueError("Checksum mismatch. Download all the parts again")
    with dest.open("xb") as output:
        output.write(data)
    print("Restored", name)


if __name__ == "__main__":
    failed = False
    for project in PROJECTS:
        try:
            restore(*project)
        except (OSError, ValueError) as error:
            print(project[0], error, file=sys.stderr)
            failed = True
    sys.exit(int(failed))
