#!/usr/bin/env python3
import base64
import importlib.util
import io
import json
import re
from pathlib import Path

import cairosvg
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
COLORS = ROOT / "branding" / "logo_colors.json"
SOURCE = ROOT / "branding" / "logo_vector.svg"
APP = ROOT / "velvet_pitch_app"
FLUTTER_BRAND = APP / "assets" / "images" / "brand"
WEB_PUBLIC = [ROOT / "frontend" / "apps" / "brand" / "public", ROOT / "frontend" / "apps" / "admin" / "public"]
BRAND_DIRS = [FLUTTER_BRAND] + [p / "images" / "brand" for p in WEB_PUBLIC]
PLUGIN_ASSET = ROOT / "plugin" / "shared" / "src" / "logo-data.ts"

V_FRAC = 0.58


def hex_rgb(value, label):
    if not isinstance(value, str) or not re.fullmatch(r"#[0-9A-Fa-f]{6}", value):
        raise SystemExit(f"logo_colors.json: missing or malformed colour {label}")
    return tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))


def load_icon():
    cfg = json.loads(COLORS.read_text())
    bg = hex_rgb(cfg.get("background"), "background")
    v_col = hex_rgb(cfg.get("glyph"), "glyph")
    star_col = hex_rgb(cfg.get("star"), "star")
    ring = hex_rgb(cfg.get("dark", {}).get("ring"), "dark.ring")
    mono = hex_rgb(cfg.get("mono"), "mono")
    theme = cfg.get("themeColor") or "#%02X%02X%02X" % bg
    raw = SOURCE.read_text()
    paths = re.findall(r'<path fill="#000000" d="([^"]+)"', raw)
    paths = [p for p in paths if "fill-rule" not in p]
    return bg, v_col, star_col, ring, mono, theme.upper(), paths


BG, V_COL, STAR_COL, RING_COL, MONO_COL, THEME_HEX, PATHS = load_icon()
BG_HEX = "#%02X%02X%02X" % BG
V_HEX = "#%02X%02X%02X" % V_COL
STAR_HEX = "#%02X%02X%02X" % STAR_COL
PATH_V, PATH_STAR = PATHS[1], PATHS[0]


def glyph_paths(fill, star=True, star_fill=None):
    out = f'<path fill="{fill}" d="{PATH_V}"/>'
    if star:
        out += f'<path fill="{star_fill or fill}" d="{PATH_STAR}"/>'
    return out


def svg_doc(view, fill, extra="", star=True, star_fill=None):
    x, y, w, h = view
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x:.2f} {y:.2f} {w:.2f} {h:.2f}" width="{w:.0f}" height="{h:.0f}">'
        f'{extra}{glyph_paths(fill, star, star_fill)}</svg>'
    )


def measure(star=True):
    s = 4
    full = (0, 0, 1500, 1500)
    png = cairosvg.svg2png(bytestring=svg_doc(full, "#000", "", star).encode(), output_width=1500 * s, output_height=1500 * s)
    a = np.asarray(Image.open(io.BytesIO(png)).convert("RGBA"))[..., 3]
    ys, xs = np.where(a > 8)
    x0, x1, y0, y1 = xs.min() / s, (xs.max() + 1) / s, ys.min() / s, (ys.max() + 1) / s
    return (x0, y0, x1 - x0, y1 - y0)


BBOX = measure()
BBOX_V = measure(False)
ASPECT = BBOX[3] / BBOX[2]


def v_image(width, color=V_COL, star=True, star_color=STAR_COL):
    box = BBOX if star else BBOX_V
    height = max(1, int(round(width * box[3] / box[2])))
    fill = "#%02X%02X%02X" % color
    star_fill = "#%02X%02X%02X" % star_color
    png = cairosvg.svg2png(bytestring=svg_doc(box, fill, "", star, star_fill).encode(), output_width=int(width), output_height=height)
    return Image.open(io.BytesIO(png)).convert("RGBA")


def v_canvas(S, width_frac, color=V_COL, star=True, star_color=STAR_COL):
    ss = 2
    big = S * ss
    v = v_image(big * width_frac, color, star, star_color)
    out = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    out.alpha_composite(v, ((big - v.size[0]) // 2, (big - v.size[1]) // 2))
    return out.resize((S, S), Image.LANCZOS)


def solid(S, color=None):
    return Image.new("RGBA", (S, S), (color or BG) + (255,))


def disc_mask(S, diameter_frac):
    ss = 4
    m = Image.new("L", (S * ss, S * ss), 0)
    pad = S * ss * (1 - diameter_frac) / 2
    ImageDraw.Draw(m).ellipse((pad, pad, S * ss - pad - 1, S * ss - pad - 1), fill=255)
    return m.resize((S, S), Image.LANCZOS)


def rounded_mask(S, frac):
    ss = 4
    m = Image.new("L", (S * ss, S * ss), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, S * ss - 1, S * ss - 1), S * ss * frac, fill=255)
    return m.resize((S, S), Image.LANCZOS)


def logo_mark(S=1024, dark=False, star=True):
    diameter = 0.88
    base = solid(S)
    base.putalpha(disc_mask(S, diameter))
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    if dark:
        halo = Image.new("L", (S, S), 0)
        pad = S * (1 - diameter) / 2
        ImageDraw.Draw(halo).ellipse((pad, pad, S - pad, S - pad), fill=110)
        halo = halo.filter(ImageFilter.GaussianBlur(S * 0.025))
        glow = Image.new("RGBA", (S, S), RING_COL + (255,))
        glow.putalpha(halo)
        out.alpha_composite(glow)
    out.alpha_composite(base)
    if dark:
        ring = Image.new("L", (S * 4, S * 4), 0)
        d = ImageDraw.Draw(ring)
        pad = S * 4 * (1 - diameter) / 2
        w = S * 4 * 0.02
        d.ellipse((pad, pad, S * 4 - pad, S * 4 - pad), outline=255, width=int(w))
        ring = ring.resize((S, S), Image.LANCZOS)
        rc = Image.new("RGBA", (S, S), RING_COL + (255,))
        rc.putalpha(ring)
        out.alpha_composite(rc)
    out.alpha_composite(v_canvas(S, V_FRAC * diameter, star=star))
    return out


def app_icon(S=1024):
    img = solid(S)
    img.alpha_composite(v_canvas(S, V_FRAC))
    return img.convert("RGB")


def safe_width(S, zone=0.62):
    diag_per_w = (1 + ASPECT ** 2) ** 0.5
    return zone / diag_per_w


def adaptive_foreground(S=1024, color=V_COL, star_color=STAR_COL):
    return v_canvas(S, safe_width(S), color, True, star_color)


def save(path, img, size=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    if size and img.size != (size, size):
        img = img.resize((size, size), Image.LANCZOS)
    img.save(path, format="PNG", optimize=True)


def save_brand(name, img, size=None):
    for d in BRAND_DIRS:
        save(d / name, img, size)


def clean_svgs():
    white = svg_doc(BBOX, V_HEX, "", True, STAR_HEX)
    pinned = svg_doc(BBOX, "#%02X%02X%02X" % MONO_COL)
    pad = 0.0
    side = max(BBOX[2], BBOX[3]) / (V_FRAC * 0.88)
    cx, cy = BBOX[0] + BBOX[2] / 2, BBOX[1] + BBOX[3] / 2
    view = (cx - side / 2, cy - side / 2, side, side)
    r = side * 0.44
    circle = f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}" fill="{BG_HEX}"/>'
    icon_svg = svg_doc(view, V_HEX, circle, True, STAR_HEX)
    return white, pinned, icon_svg


def write_text(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


def android(app, fg, bg, mono):
    res = APP / "android" / "app" / "src" / "main" / "res"
    for d, legacy, adaptive in (("mdpi", 48, 108), ("hdpi", 72, 162), ("xhdpi", 96, 216), ("xxhdpi", 144, 324), ("xxxhdpi", 192, 432)):
        out = res / f"mipmap-{d}"
        small = app.convert("RGBA").resize((legacy, legacy), Image.LANCZOS)
        sq = small.copy()
        sq.putalpha(rounded_mask(legacy, 0.22))
        rd = small.copy()
        rd.putalpha(disc_mask(legacy, 1.0))
        save(out / "ic_launcher.png", sq)
        save(out / "ic_launcher_round.png", rd)
        save(out / "ic_launcher_foreground.png", fg, adaptive)
        save(out / "ic_launcher_background.png", bg, adaptive)
        save(out / "ic_launcher_monochrome.png", mono, adaptive)
    xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@mipmap/ic_launcher_background"/>\n'
        '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
        '    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>\n'
        '</adaptive-icon>\n'
    )
    for n in ("ic_launcher.xml", "ic_launcher_round.xml"):
        write_text(res / "mipmap-anydpi-v26" / n, xml)


def ios(app):
    d = APP / "ios" / "Runner" / "Assets.xcassets" / "AppIcon.appiconset"
    specs = [
        ("iphone", "20x20", "2x", 40), ("iphone", "20x20", "3x", 60),
        ("iphone", "29x29", "2x", 58), ("iphone", "29x29", "3x", 87),
        ("iphone", "40x40", "2x", 80), ("iphone", "40x40", "3x", 120),
        ("iphone", "60x60", "2x", 120), ("iphone", "60x60", "3x", 180),
        ("ipad", "20x20", "1x", 20), ("ipad", "20x20", "2x", 40),
        ("ipad", "29x29", "1x", 29), ("ipad", "29x29", "2x", 58),
        ("ipad", "40x40", "1x", 40), ("ipad", "40x40", "2x", 80),
        ("ipad", "76x76", "1x", 76), ("ipad", "76x76", "2x", 152),
        ("ipad", "83.5x83.5", "2x", 167),
        ("ios-marketing", "1024x1024", "1x", 1024),
    ]
    images = []
    for idiom, size, scale, px in specs:
        name = f"Icon-App-{size}@{scale}.png"
        save(d / name, app.convert("RGB").resize((px, px), Image.LANCZOS) if px != 1024 else app.convert("RGB"))
        images.append({"size": size, "idiom": idiom, "filename": name, "scale": scale})
    write_text(d / "Contents.json", json.dumps({"images": images, "info": {"version": 1, "author": "xcode"}}, indent=2) + "\n")


def macos(app):
    d = APP / "macos" / "Runner" / "Assets.xcassets" / "AppIcon.appiconset"
    if not d.exists():
        return
    for px in (16, 32, 64, 128, 256, 512, 1024):
        img = app.convert("RGBA").resize((px, px), Image.LANCZOS)
        img.putalpha(rounded_mask(px, 0.22))
        save(d / f"app_icon_{px}.png", img)


def flutter_web(app, mark):
    web = APP / "web"
    if not web.exists():
        return
    save(web / "favicon.png", logo_mark(1024, star=False), 32)
    save(web / "icons" / "Icon-192.png", app.convert("RGB"), 192)
    save(web / "icons" / "Icon-512.png", app.convert("RGB"), 512)
    mk = maskable(1024)
    save(web / "icons" / "Icon-maskable-192.png", mk, 192)
    save(web / "icons" / "Icon-maskable-512.png", mk, 512)
    mf = web / "manifest.json"
    data = json.loads(mf.read_text())
    data["theme_color"] = THEME_HEX
    mf.write_text(json.dumps(data, indent=4, ensure_ascii=False) + "\n")


def maskable(S):
    img = solid(S)
    img.alpha_composite(v_canvas(S, safe_width(S, 0.58)))
    return img.convert("RGB")


def build_ico(full):
    import struct
    small = logo_mark(1024, star=False)
    entries = []
    for px, src in ((16, small), (32, small), (48, full)):
        b = io.BytesIO()
        src.resize((px, px), Image.LANCZOS).save(b, format="PNG", optimize=True)
        entries.append((px, b.getvalue()))
    head = struct.pack("<HHH", 0, 1, len(entries))
    offset = 6 + 16 * len(entries)
    dirs, blobs = b"", b""
    for px, data in entries:
        dirs += struct.pack("<BBBBHHII", px, px, 0, 0, 1, 32, len(data), offset + len(blobs))
        blobs += data
    return head + dirs + blobs


def next_apps(app, mark, svgs):
    white, pinned, icon_svg = svgs
    ico = io.BytesIO(build_ico(mark))
    for pub in WEB_PUBLIC:
        pub.mkdir(parents=True, exist_ok=True)
        (pub / "favicon.ico").write_bytes(ico.getvalue())
        save(pub / "favicon.png", logo_mark(1024, star=False), 32)
        save(pub / "icon-192.png", mark, 192)
        save(pub / "icon-512.png", mark, 512)
        save(pub / "icon-maskable-512.png", maskable(1024), 512)
        save(pub / "apple-touch-icon.png", app.convert("RGB"), 180)
        write_text(pub / "icon.svg", icon_svg)
        write_text(pub / "safari-pinned-tab.svg", pinned)


def embed_data(mark):
    small = mark.resize((128, 128), Image.LANCZOS)
    buf = io.BytesIO()
    small.save(buf, format="PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode()
    uri = "data:image/png;base64," + b64
    write_text(PLUGIN_ASSET, f"export const LOGO_MARK_DATA_URI = '{uri}';\n")


def og_image():
    spec = importlib.util.spec_from_file_location("gp", ROOT / "tools" / "images" / "generate_placeholders.py")
    gp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gp)
    item = next(i for i in gp.manifest() if i[1] == "brand/og_image.png")
    img, _ = gp.render(item)
    gp.write(item[1], img)


def main():
    mark = logo_mark(1024)
    mark_dark = logo_mark(1024, dark=True)
    v_only = v_canvas(1024, V_FRAC)
    app = app_icon(1024)
    fg = adaptive_foreground(1024)
    bg = solid(1024).convert("RGB")
    mono = adaptive_foreground(1024, MONO_COL, MONO_COL)
    svgs = clean_svgs()

    save_brand("logo_mark.png", mark)
    save_brand("logo_mark_dark.png", mark_dark)
    save_brand("logo_v.png", v_only)
    for d in BRAND_DIRS:
        write_text(d / "logo_v.svg", svgs[0])
        write_text(d / "logo_mark.svg", svgs[2])
    save_brand("app_icon_1024.png", app)
    save_brand("app_icon_foreground_1024.png", fg)
    save_brand("app_icon_background_1024.png", bg)
    save_brand("app_icon_monochrome_1024.png", mono)

    android(app, fg, bg, mono)
    ios(app)
    macos(app)
    flutter_web(app, mark)
    next_apps(app, mark, svgs)
    embed_data(mark)
    og_image()
    print("logo assets rendered from", SOURCE)


if __name__ == "__main__":
    main()
