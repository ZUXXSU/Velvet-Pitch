import json
import re
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / "tools" / "fonts" / "GreatVibes-Regular.ttf"
LOGO = ROOT / "branding" / "logo_vector.svg"
OUT = ROOT / "branding" / "splash_paths.json"
TEXT = "Velvet Pitch"


def glyph_paths(text):
    font = TTFont(str(FONT))
    cmap = font.getBestCmap()
    gs = font.getGlyphSet()
    upm = font["head"].unitsPerEm
    hmtx = font["hmtx"]
    x = 0
    glyphs = []
    ymin, ymax = 10**9, -(10**9)
    for ch in text:
        name = cmap.get(ord(ch))
        adv = hmtx[name][0]
        if ch == " ":
            x += adv
            continue
        pen = SVGPathPen(gs)
        tpen = TransformPen(pen, (1, 0, 0, -1, x, 0))
        gs[name].draw(tpen)
        d = pen.getCommands()
        bpen = BoundsPen(gs)
        tb = TransformPen(bpen, (1, 0, 0, -1, x, 0))
        gs[name].draw(tb)
        bx0, by0, bx1, by1 = bpen.bounds
        ymin = min(ymin, by0)
        ymax = max(ymax, by1)
        glyphs.append({"char": ch, "d": d, "x": x, "advance": adv, "bounds": [bx0, by0, bx1, by1]})
        x += adv
    return {"unitsPerEm": upm, "width": x, "yMin": ymin, "yMax": ymax, "glyphs": glyphs}


def logo_paths():
    svg = LOGO.read_text()
    ds = re.findall(r'<path fill="#000000" d="([^"]+)"', svg)
    return {"viewBox": [0, 0, 1500, 1500], "star": ds[0].strip(), "v": ds[1].strip()}


data = {"text": TEXT, "font": "GreatVibes", "wordmark": glyph_paths(TEXT), "logo": logo_paths()}
OUT.write_text(json.dumps(data, separators=(",", ":")))
print("glyphs:", [g["char"] for g in data["wordmark"]["glyphs"]], "width", data["wordmark"]["width"], "y", data["wordmark"]["yMin"], data["wordmark"]["yMax"], "bytes", OUT.stat().st_size)
