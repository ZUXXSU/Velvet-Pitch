import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "branding" / "splash_paths.json"
OUT = ROOT / "velvet_pitch_app" / "lib" / "shared" / "splash" / "splash_paths.dart"

OPS = {"M": 0, "L": 1, "Q": 2, "C": 3, "Z": 4}
ARITY = {"M": 2, "L": 2, "Q": 4, "C": 6, "H": 1, "V": 1, "Z": 0}
TOKEN = re.compile(r"([MLQCHVZmlqchvz])|(-?\d*\.?\d+(?:[eE][-+]?\d+)?)")


def num(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s


def encode(d):
    toks = [(m.group(1), m.group(2)) for m in TOKEN.finditer(d)]
    out = []
    cmd = None
    nums = []
    cx = cy = sx = sy = 0.0
    groups = []
    for c, n in toks:
        if c:
            cmd = c
            if c in "Zz":
                groups.append(("Z", []))
            continue
        nums.append(float(n))
        if len(nums) == ARITY[cmd.upper()]:
            groups.append((cmd, nums))
            nums = []
            if cmd == "M":
                cmd = "L"
    pending_move = None
    for i, (c, a) in enumerate(groups):
        if c == "M":
            nxt = groups[i + 1][0] if i + 1 < len(groups) else None
            if nxt is None or nxt == "M":
                continue
            cx, cy = a
            sx, sy = cx, cy
            out += [OPS["M"], cx, cy]
        elif c == "L":
            cx, cy = a
            out += [OPS["L"], cx, cy]
        elif c == "H":
            cx = a[0]
            out += [OPS["L"], cx, cy]
        elif c == "V":
            cy = a[0]
            out += [OPS["L"], cx, cy]
        elif c == "Q":
            out += [OPS["Q"], *a]
            cx, cy = a[2], a[3]
        elif c == "C":
            out += [OPS["C"], *a]
            cx, cy = a[4], a[5]
        elif c == "Z":
            out += [OPS["Z"]]
            cx, cy = sx, sy
    return out


def fmt(vals, indent):
    items = [num(v) for v in vals]
    lines = []
    line = ""
    for it in items:
        piece = it + ", "
        if len(line) + len(piece) > 120:
            lines.append(line.rstrip())
            line = ""
        line += piece
    if line:
        lines.append(line.rstrip())
    pad = " " * indent
    return "\n".join(pad + l for l in lines)


def bounds_of(ops):
    xs, ys = [], []
    i = 0
    n = {0: 2, 1: 2, 2: 4, 3: 6, 4: 0}
    while i < len(ops):
        k = int(ops[i])
        pts = ops[i + 1 : i + 1 + n[k]]
        xs += pts[0::2]
        ys += pts[1::2]
        i += 1 + n[k]
    return [min(xs), min(ys), max(xs), max(ys)]


def main():
    data = json.loads(SRC.read_text())
    w = data["wordmark"]
    lines = [
        "import 'splash_path_data.dart';",
        "",
        "const List<double> kSplashLogoV = [",
        fmt(encode(data["logo"]["v"]), 2),
        "];",
        "",
        "const List<double> kSplashLogoStar = [",
        fmt(encode(data["logo"]["star"]), 2),
        "];",
        "",
        f"const double kSplashLogoBox = {num(data['logo']['viewBox'][2])};",
        f"const double kSplashWordmarkWidth = {num(w['width'])};",
        f"const double kSplashWordmarkYMin = {num(w['yMin'])};",
        f"const double kSplashWordmarkYMax = {num(w['yMax'])};",
        "",
        "const List<SplashGlyphData> kSplashGlyphs = [",
    ]
    for g in w["glyphs"]:
        ops = encode(g["d"])
        b = bounds_of(ops)
        lines.append("  SplashGlyphData(")
        lines.append(f"    char: '{g['char']}',")
        lines.append(f"    advance: {num(g['advance'])},")
        lines.append(f"    bounds: [{', '.join(num(v) for v in b)}],")
        lines.append("    ops: [")
        lines.append(fmt(ops, 6))
        lines.append("    ],")
        lines.append("  ),")
    lines.append("];")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines) + "\n")
    (OUT.parent / "splash_path_data.dart").write_text(
        "class SplashGlyphData {\n"
        "  final String char;\n"
        "  final double advance;\n"
        "  final List<double> bounds;\n"
        "  final List<double> ops;\n"
        "  const SplashGlyphData({required this.char, required this.advance, required this.bounds, required this.ops});\n"
        "}\n"
    )


main()
