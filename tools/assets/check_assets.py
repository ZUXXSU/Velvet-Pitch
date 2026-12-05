import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
IMG_LOCS = [
    ROOT / "velvet_pitch_app/assets/images",
    ROOT / "frontend/apps/brand/public/images",
    ROOT / "frontend/apps/admin/public/images",
]
VID_LOCS = [
    ROOT / "velvet_pitch_app/assets/videos",
    ROOT / "frontend/apps/brand/public/videos",
    ROOT / "frontend/apps/admin/public/videos",
]
FONT_LOCS = [
    ROOT / "velvet_pitch_app/assets/fonts",
    ROOT / "frontend/apps/brand/public/fonts",
    ROOT / "frontend/apps/admin/public/fonts",
    ROOT / "frontend/packages/theme/fonts",
    ROOT / "tools/fonts",
    ROOT / "backend/templates/fonts",
]
FONT_FILES = ["GreatVibes-Regular.ttf", "OFL-GreatVibes.txt"]
IMG_BUDGET = 4 * 1024 * 1024
VID_BUDGET = 25 * 1024 * 1024
FONT_BUDGET = 1024 * 1024

failures = []
rows = []


def fail(msg):
    failures.append(msg)


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def files_under(base):
    return sorted(
        str(p.relative_to(base))
        for p in base.rglob("*")
        if p.is_file() and p.name != ".DS_Store"
    )


def dart_ids(path, base):
    text = path.read_text()
    out = {}
    for m in re.finditer(r"static const String (\w+) = '\$_base/([^']+)';", text):
        out[m.group(1)] = m.group(2)
    return out


def ts_images(path):
    text = path.read_text()
    body = text.split("export const images = {", 1)[1].split("} as const;", 1)[0]
    return {m.group(1): m.group(2) for m in re.finditer(r"(\w+): '/images/([^']+)'", body)}


def ts_videos(path):
    text = path.read_text()
    return {
        m.group(1): m.group(2)
        for m in re.finditer(r"(\w+): v\('([^']+)'", text)
    }


def doc_images():
    out = {}
    for line in (ROOT / "docs/IMAGES.md").read_text().splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) == 4 and re.match(r"^\d+×\d+$", cells[3]):
            w, h = cells[3].split("×")
            out[cells[0]] = (cells[1], int(w), int(h))
    return out


def doc_videos():
    out = {}
    for line in (ROOT / "docs/MEDIA.md").read_text().splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) == 5 and cells[1].startswith("videos/") and re.match(r"^\d+×\d+$", cells[3]):
            w, h = cells[3].split("×")
            out[cells[0]] = (cells[1].split(" ")[0][len("videos/"):].rsplit(".", 1)[0], int(w), int(h))
    return out


def probe(path):
    try:
        r = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
             "stream=width,height", "-of", "json", str(path)],
            capture_output=True, text=True, check=True,
        )
        s = json.loads(r.stdout)["streams"][0]
        return s["width"], s["height"]
    except Exception:
        return None


dart_img = dart_ids(ROOT / "velvet_pitch_app/lib/shared/assets/app_images.dart", "")
ts_img = ts_images(ROOT / "frontend/packages/ui/src/images.ts")
dart_vid_all = dart_ids(ROOT / "velvet_pitch_app/lib/shared/assets/app_videos.dart", "")
ts_vid = ts_videos(ROOT / "frontend/packages/ui/src/videos.ts")
dart_vid = {k: v.rsplit(".", 1)[0] for k, v in dart_vid_all.items()}

if dart_img != ts_img:
    for k in sorted(set(dart_img) | set(ts_img)):
        if dart_img.get(k) != ts_img.get(k):
            fail(f"image constant mismatch {k}: dart={dart_img.get(k)} ts={ts_img.get(k)}")
if dart_vid != ts_vid:
    for k in sorted(set(dart_vid) | set(ts_vid)):
        if dart_vid.get(k) != ts_vid.get(k):
            fail(f"video constant mismatch {k}: dart={dart_vid.get(k)} ts={ts_vid.get(k)}")

spec_i = doc_images()
spec_v = doc_videos()

for k, p in sorted(ts_img.items()):
    spec = spec_i.get(k)
    if not spec:
        fail(f"image {k} missing in docs/IMAGES.md index")
        continue
    if spec[0] != p:
        fail(f"image {k} path differs from docs: {p} vs {spec[0]}")
    digests = set()
    dims = set()
    for loc in IMG_LOCS:
        f = loc / p
        if not f.exists():
            fail(f"missing {f}")
            continue
        digests.add(sha(f))
        if f.stat().st_size > IMG_BUDGET:
            fail(f"over budget {f}")
        with Image.open(f) as im:
            dims.add(im.size)
    want = (spec[1], spec[2])
    ok = dims == {want} and len(digests) == 1
    if dims != {want}:
        fail(f"image {k} size {sorted(dims)} want {want}")
    if len(digests) > 1:
        fail(f"image {k} checksum differs across locations")
    rows.append(("image", k, p, f"{want[0]}x{want[1]}", "ok" if ok else "FAIL"))

for k, p in sorted(ts_vid.items()):
    spec = spec_v.get(k)
    if not spec:
        fail(f"video {k} missing in docs/MEDIA.md index")
        continue
    if spec[0] != p:
        fail(f"video {k} path differs from docs: {p} vs {spec[0]}")
    ok = True
    for ext in ("mp4", "webm"):
        digests = set()
        for loc in VID_LOCS:
            f = loc / f"{p}.{ext}"
            if not f.exists():
                fail(f"missing {f}")
                ok = False
                continue
            digests.add(sha(f))
            if f.stat().st_size > VID_BUDGET:
                fail(f"over budget {f}")
                ok = False
        if len(digests) > 1:
            fail(f"video {k}.{ext} checksum differs across locations")
            ok = False
        f0 = VID_LOCS[0] / f"{p}.{ext}"
        if f0.exists():
            d = probe(f0)
            if d is not None and d != (spec[1], spec[2]):
                fail(f"video {k}.{ext} size {d} want {(spec[1], spec[2])}")
                ok = False
    rows.append(("video", k, p, f"{spec[1]}x{spec[2]}", "ok" if ok else "FAIL"))

for name in FONT_FILES:
    digests = set()
    for loc in FONT_LOCS:
        f = loc / name
        if not f.exists():
            fail(f"missing {f}")
            continue
        digests.add(sha(f))
        if f.stat().st_size > FONT_BUDGET:
            fail(f"over budget {f}")
    if len(digests) > 1:
        fail(f"font file {name} checksum differs across locations")
    rows.append(("font", name, f"{len(FONT_LOCS)} locations", "-", "ok" if len(digests) == 1 else "FAIL"))

sets = [set(files_under(l)) for l in IMG_LOCS]
if not all(s == sets[0] for s in sets):
    fail("image folders are not identical sets")
vsets = [set(files_under(l)) for l in VID_LOCS]
if not all(s == vsets[0] for s in vsets):
    fail("video folders are not identical sets")

referenced = set(ts_img.values())
orphans = sorted(f for f in sets[0] if f not in referenced)
referenced_v = {f"{p}.{e}" for p in ts_vid.values() for e in ("mp4", "webm")}
orphans_v = sorted(f for f in vsets[0] if f not in referenced_v)

pub = (ROOT / "velvet_pitch_app/pubspec.yaml").read_text()
declared = set(re.findall(r"^\s+- (assets/(?:images|videos)/[^\s]+/)\s*$", pub, re.M))
for rel in sets[0]:
    d = "assets/images/" + rel.rsplit("/", 1)[0] + "/"
    if d not in declared:
        fail(f"pubspec does not declare {d}")
for rel in vsets[0]:
    d = "assets/videos/" + rel.rsplit("/", 1)[0] + "/"
    if d not in declared:
        fail(f"pubspec does not declare {d}")
if "assets/fonts/GreatVibes-Regular.ttf" not in pub:
    fail("pubspec does not declare GreatVibes font")
for app in ("brand", "admin"):
    for sub in ("images", "videos", "fonts"):
        if not (ROOT / f"frontend/apps/{app}/public/{sub}").is_dir():
            fail(f"missing public/{sub} in {app}")

w = max(len(r[1]) for r in rows)
print(f"{'kind':6} {'id':{w}} {'path':58} {'size':10} status")
for r in rows:
    print(f"{r[0]:6} {r[1]:{w}} {r[2]:58} {r[3]:10} {r[4]}")
print()
print(f"images referenced: {len(ts_img)}  on disk per location: {len(sets[0])}")
print(f"videos referenced: {len(ts_vid)} slots ({len(ts_vid) * 2} files)  on disk per location: {len(vsets[0])}")
print(f"orphan images ({len(orphans)}):")
for o in orphans:
    print(f"  {o}")
print(f"orphan videos ({len(orphans_v)}):")
for o in orphans_v:
    print(f"  {o}")
print()
print(f"failures: {len(failures)}")
for f in failures:
    print(f"  {f}")
sys.exit(1 if failures else 0)
