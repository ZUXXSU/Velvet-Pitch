import re
import sys
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[2]
SKIP = {"node_modules", ".git", ".local", "build", ".dart_tool", "Pods", ".next", "out", "dist", "coverage"}
LINK = re.compile(r"(?<!\!)\[[^\]]*\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
FENCE = re.compile(r"^\s*```")


def md_files():
    for p in ROOT.rglob("*.md"):
        if any(part in SKIP for part in p.relative_to(ROOT).parts):
            continue
        yield p


def anchors(path):
    out = set()
    for line in path.read_text().splitlines():
        m = re.match(r"^#{1,6}\s+(.*?)\s*#*$", line)
        if m:
            t = re.sub(r"[`*_]", "", m.group(1)).strip().lower()
            t = re.sub(r"[^\w\s-]", "", t)
            out.add(re.sub(r"\s", "-", t))
    return out


broken = []
count = 0
for f in sorted(md_files()):
    fenced = False
    for n, line in enumerate(f.read_text().splitlines(), 1):
        if FENCE.match(line):
            fenced = not fenced
            continue
        if fenced:
            continue
        for m in LINK.finditer(re.sub(r"`[^`]*`", "", line)):
            target = m.group(1)
            if re.match(r"^[a-z][a-z0-9+.-]*:", target):
                continue
            count += 1
            path, _, frag = target.partition("#")
            dest = f if not path else (f.parent / unquote(path)).resolve()
            if not dest.exists():
                broken.append(f"{f.relative_to(ROOT)}:{n}: {target}")
            elif frag and dest.suffix == ".md" and frag.lower() not in anchors(dest):
                broken.append(f"{f.relative_to(ROOT)}:{n}: {target} (anchor)")

print(f"links checked: {count}")
print(f"broken: {len(broken)}")
for b in broken:
    print(f"  {b}")
sys.exit(1 if broken else 0)
