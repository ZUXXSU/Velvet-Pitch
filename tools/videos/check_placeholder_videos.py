#!/usr/bin/env python3
import importlib.util
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FFPROBE = shutil.which("ffprobe") or "/Volumes/KRYPTIX/opt/homebrew/bin/ffprobe"
spec = importlib.util.spec_from_file_location("gv", ROOT / "tools" / "videos" / "generate_placeholder_videos.py")
gv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gv)

LOCATIONS = [gv.FLUTTER_DIR] + gv.WEB_DIRS
MAX_BYTES = 2 * 1024 * 1024
EXPECTED = {".mp4": "h264", ".webm": "vp9"}


def probe(path):
    out = subprocess.run([FFPROBE, "-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries",
                          "stream=codec_name,width,height,r_frame_rate,nb_read_frames,pix_fmt:format=duration", "-of", "json", str(path)],
                         capture_output=True, text=True).stdout
    j = json.loads(out)
    s = j["streams"][0]
    num, den = s["r_frame_rate"].split("/")
    return s["codec_name"], int(s["width"]), int(s["height"]), float(num) / float(den), int(s["nb_read_frames"]) / (float(num) / float(den)), s["pix_fmt"]


def main():
    bad = 0
    rows = []
    for slot in gv.SLOTS:
        for ext in (".mp4", ".webm"):
            for loc in LOCATIONS:
                p = loc / Path(slot["path"]).with_suffix(ext)
                if not p.exists():
                    rows.append((slot["id"], ext, loc.parts[-4] if "frontend" in str(loc) else "flutter", "MISSING", "", "", "", "", "FAIL"))
                    bad += 1
                    continue
                codec, w, h, fps, dur, pix = probe(p)
                size = p.stat().st_size
                ok = codec == EXPECTED[ext] and (w, h) == (slot["w"], slot["h"]) and abs(dur - slot["dur"]) < 0.1 and abs(fps - 24) < 0.01 and size < MAX_BYTES
                bad += 0 if ok else 1
                where = "flutter" if loc == gv.FLUTTER_DIR else loc.parts[-3]
                rows.append((slot["id"], ext, where, codec, f"{w}x{h}", f"{dur:.2f}s", f"{fps:.0f}", f"{size // 1024}KB", "ok" if ok else "FAIL"))
    head = ("id", "ext", "where", "codec", "res", "dur", "fps", "size", "status")
    widths = [max(len(str(r[i])) for r in rows + [head]) for i in range(len(head))]
    for r in [head] + rows:
        print("  ".join(str(c).ljust(widths[i]) for i, c in enumerate(r)))
    print(f"{len(rows)} files checked, {bad} failed")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
