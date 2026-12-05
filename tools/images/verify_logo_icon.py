#!/usr/bin/env python3
from pathlib import Path

import json

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "velvet_pitch_app"
FB = APP / "assets" / "images" / "brand"
RES = APP / "android" / "app" / "src" / "main" / "res"
IOS = APP / "ios" / "Runner" / "Assets.xcassets" / "AppIcon.appiconset"
MAC = APP / "macos" / "Runner" / "Assets.xcassets" / "AppIcon.appiconset"
PUBS = [ROOT / "frontend" / "apps" / "brand" / "public", ROOT / "frontend" / "apps" / "admin" / "public"]

CFG = json.loads((ROOT / "branding" / "logo_colors.json").read_text())


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


BGC, VC, SC = rgb(CFG["background"]), rgb(CFG["glyph"]), rgb(CFG["star"])


def lum(c):
    f = lambda v: (v / 255 / 12.92) if v / 255 <= 0.03928 else (((v / 255) + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def ratio(a, b):
    x, y = sorted((lum(a), lum(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


checks = []


def add(path, size, alpha):
    checks.append((Path(path), size, alpha))


for d in [FB] + [p / "images" / "brand" for p in PUBS]:
    add(d / "logo_mark.png", (1024, 1024), "corners")
    add(d / "logo_mark_dark.png", (1024, 1024), "corners")
    add(d / "logo_v.png", (1024, 1024), "transparent")
    add(d / "app_icon_1024.png", (1024, 1024), "opaque")
    add(d / "app_icon_background_1024.png", (1024, 1024), "opaque")
    add(d / "app_icon_foreground_1024.png", (1024, 1024), "transparent")
    add(d / "app_icon_monochrome_1024.png", (1024, 1024), "transparent")
    add(d / "og_image.png", (1200, 630), "opaque")
    for n in ("logo_v.svg", "logo_mark.svg"):
        add(d / n, None, None)
for dn, leg, ad in (("mdpi", 48, 108), ("hdpi", 72, 162), ("xhdpi", 96, 216), ("xxhdpi", 144, 324), ("xxxhdpi", 192, 432)):
    o = RES / f"mipmap-{dn}"
    add(o / "ic_launcher.png", (leg, leg), "corners")
    add(o / "ic_launcher_round.png", (leg, leg), "corners")
    for n in ("foreground", "monochrome"):
        add(o / f"ic_launcher_{n}.png", (ad, ad), "transparent")
    add(o / "ic_launcher_background.png", (ad, ad), "opaque")
add(RES / "mipmap-anydpi-v26" / "ic_launcher.xml", None, None)
add(RES / "mipmap-anydpi-v26" / "ic_launcher_round.xml", None, None)
for f in sorted(IOS.glob("Icon-App-*.png")):
    px = int(round(float(f.name.split("-")[2].split("x")[0]) * float(f.name.split("@")[1][0])))
    add(f, (px, px), "opaque")
for px in (16, 32, 64, 128, 256, 512, 1024):
    add(MAC / f"app_icon_{px}.png", (px, px), "corners")
add(APP / "web" / "favicon.png", (32, 32), "corners")
for n, px in (("Icon-192", 192), ("Icon-512", 512), ("Icon-maskable-192", 192), ("Icon-maskable-512", 512)):
    add(APP / "web" / "icons" / f"{n}.png", (px, px), "opaque")
for p in PUBS:
    add(p / "favicon.png", (32, 32), "corners")
    add(p / "favicon.ico", None, None)
    add(p / "icon-192.png", (192, 192), "corners")
    add(p / "icon-512.png", (512, 512), "corners")
    add(p / "icon-maskable-512.png", (512, 512), "opaque")
    add(p / "apple-touch-icon.png", (180, 180), "opaque")
    add(p / "icon.svg", None, None)
    add(p / "safari-pinned-tab.svg", None, None)

bad = 0
print(f"{'file':<90}{'size':<12}{'alpha':<12}ok")
for path, size, alpha in checks:
    rel = str(path.relative_to(ROOT))
    if not path.exists():
        print(f"{rel:<90}MISSING")
        bad += 1
        continue
    if size is None:
        print(f"{rel:<90}{'-':<12}{'-':<12}ok")
        continue
    img = Image.open(path)
    a = img.convert("RGBA").getchannel("A")
    corner = a.getpixel((0, 0))
    mn = a.getextrema()[0]
    if alpha == "opaque":
        ok = mn == 255 and img.mode in ("RGB", "RGBA")
    elif alpha == "corners":
        ok = corner == 0
    else:
        ok = mn == 0
    ok = ok and img.size == size
    bad += not ok
    print(f"{rel:<90}{str(img.size):<12}{alpha:<12}{'ok' if ok else 'FAIL'}")
def extra(label, ok):
    global bad
    bad += not ok
    print(f"{label:<90}{'ok' if ok else 'FAIL'}")


mk = Image.open(FB / "logo_mark.png").convert("RGBA")
extra("logo_mark background is #FF40FF", mk.getpixel((300, 512)) == BGC + (255,))
lv = Image.open(FB / "logo_v.png").convert("RGBA").getchannel("A")
extra("logo_v has star (top-right ink)", lv.crop((620, 300, 760, 440)).getextrema()[1] > 200)
extra("logo_v ink width about 58 percent", 0.55 < (lv.getbbox()[2] - lv.getbbox()[0]) / 1024 < 0.61)
fg = Image.open(FB / "app_icon_foreground_1024.png").convert("RGBA").getchannel("A").getbbox()
extra("adaptive foreground inside 66 percent safe circle", all(abs(c - 512) <= 512 * 0.66 for c in fg))
mono = Image.open(FB / "app_icon_monochrome_1024.png").convert("RGBA").crop((600, 250, 760, 420))
extra("monochrome layer includes star", mono.getchannel("A").getextrema()[1] > 200)
for p in PUBS:
    ico = Image.open(p / "favicon.ico")
    extra(f"{p.name} favicon.ico has 16/32/48", ico.ico.sizes() == {(16, 16), (32, 32), (48, 48)})
def near(px, ref, tol):
    return all(abs(int(px[i]) - ref[i]) <= tol for i in range(3))


def colour_checks(label, img, probes):
    arr = np.asarray(img.convert("RGBA")).astype(int)
    opaque = arr[..., 3] == 255
    white = opaque & (abs(arr[..., :3] - np.array(VC)) <= 2).all(-1)
    star = opaque & (abs(arr[..., :3] - np.array(SC)) <= 4).all(-1)
    bgm = opaque & (abs(arr[..., :3] - np.array(BGC)) <= 2).all(-1)
    extra(f"{label} V pixels white", white.sum() > 20000)
    extra(f"{label} star pixels star colour", star.sum() > 800)
    extra(f"{label} disc flat background", all(near(img.convert("RGBA").getpixel(pt), BGC, 2) for pt in probes) and bgm.sum() > 100000)
    ys, xs = np.where(star)
    extra(f"{label} star sits upper-right of V", xs.mean() > 512 and ys.mean() < 400)


extra(f"V on background contrast {ratio(VC, BGC):.2f}:1 >= 4.5", ratio(VC, BGC) >= 4.5)
extra(f"star on background contrast {ratio(SC, BGC):.2f}:1 >= 3", ratio(SC, BGC) >= 3)
colour_checks("logo_mark 1024", mk, [(300, 512), (512, 130), (800, 800), (200, 300), (700, 900)])
colour_checks("app_icon 1024", Image.open(FB / "app_icon_1024.png"), [(20, 20), (1000, 20), (20, 1000), (1000, 1000), (512, 990)])
for p in PUBS:
    fav = Image.open(p / "favicon.ico")
    extra(f"{p.name} logo_v has star colour at 48", (lambda a: ((abs(a[..., :3] - np.array(SC)) <= 40).all(-1)).sum() > 3)(np.asarray(Image.open(p / "images" / "brand" / "logo_v.png").convert("RGBA").resize((48, 48))).astype(int)))
adaptive_bg = Image.open(FB / "app_icon_background_1024.png").convert("RGB")
extra("adaptive background flat background", adaptive_bg.getextrema() == tuple((c, c) for c in BGC))
print("files", len(checks), "failures", bad)

tiles = [
    ("mark", FB / "logo_mark.png", None),
    ("mark dark", FB / "logo_mark_dark.png", "dark"),
    ("app icon", FB / "app_icon_1024.png", None),
    ("adaptive", None, "adaptive"),
    ("favicon32 x6", PUBS[0] / "favicon.png", "fav"),
    ("apple-touch", PUBS[0] / "apple-touch-icon.png", None),
    ("mono", FB / "app_icon_monochrome_1024.png", "mono"),
]
T = 300
sheet = Image.new("RGB", (T * 4, T * 2 + 330), (240, 240, 240))
for i, (label, path, mode) in enumerate(tiles):
    x, y = (i % 4) * T, (i // 4) * T
    cell = Image.new("RGBA", (T, T), (255, 255, 255, 255))
    if mode == "dark":
        cell = Image.new("RGBA", (T, T), (27, 13, 38, 255))
    if mode == "adaptive":
        bg = Image.open(FB / "app_icon_background_1024.png").convert("RGBA").resize((T, T))
        fg = Image.open(FB / "app_icon_foreground_1024.png").convert("RGBA").resize((T, T))
        bg.alpha_composite(fg)
        cell = bg
    elif mode == "fav":
        f = Image.open(path).convert("RGBA").resize((192, 192), Image.NEAREST)
        cell.alpha_composite(f, (54, 54))
    else:
        im = Image.open(path).convert("RGBA").resize((T - 20, T - 20), Image.LANCZOS)
        if mode == "mono":
            cell = Image.new("RGBA", (T, T), (255, 220, 235, 255))
        cell.alpha_composite(im, (10, 10))
    sheet.paste(cell.convert("RGB"), (x, y))
og = Image.open(FB / "og_image.png").convert("RGB").resize((600, 315))
sheet.paste(og, (0, T * 2 + 5))
sheet.save(Path("/private/tmp/claude-501/-Volumes-KRYPTIX-test2-Horus-Collab/69d21e39-4fb9-4dae-8822-0b7ca3c58c7d/scratchpad/montage.png"))
