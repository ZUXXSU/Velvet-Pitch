#!/usr/bin/env python3
import io
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / "tools" / "fonts"
BRAND_FONT_PATH = FONTS / "GreatVibes-Regular.ttf"
LABEL_FONT_PATH = FONTS / "Figtree.ttf"
APP = ROOT / "velvet_pitch_app"
FLUTTER_DIR = APP / "assets" / "images"
WEB_PUBLIC = [
    ROOT / "frontend" / "apps" / "brand" / "public",
    ROOT / "frontend" / "apps" / "admin" / "public",
]


def hx(s):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


LIGHT = {
    "stops": [(0.0, hx("FFB3D1")), (0.45, hx("FFDDEB")), (1.0, hx("EFE2FF"))],
    "glow": hx("FF5FA2"), "glowA": 0.30, "glow2": hx("B79CFF"),
    "card": hx("FFFFFF"), "cardA": 0.78, "edge": hx("FFFFFF"), "edgeA": 0.8,
    "shadow": hx("FF4D9D"), "shadowA": 0.28,
    "label": hx("7E5C70"), "ink": hx("3A0F2E"), "glitter": hx("FFFFFF"),
    "line": hx("F3D3E3"),
}
DARK = {
    "stops": [(0.0, hx("2B0E24")), (0.45, hx("1B0D26")), (1.0, hx("140B2A"))],
    "glow": hx("FF5FA2"), "glowA": 0.22, "glow2": hx("6B4FD0"),
    "card": hx("2E1830"), "cardA": 0.85, "edge": hx("FFFFFF"), "edgeA": 0.16,
    "shadow": hx("000000"), "shadowA": 0.5,
    "label": hx("C9A9BB"), "ink": hx("FFE9F3"), "glitter": hx("FFD0E6"),
    "line": hx("4A2C48"),
}

PINK = (hx("FF8DC2"), hx("E8398A"))
ROSE = (hx("FFB3D1"), hx("FF4D9D"))
DEEP = (hx("FF4D9D"), hx("B3125F"))
LAV = (hx("E3D6FF"), hx("A98BFF"))
GOLD = (hx("FFE9B0"), hx("F2B24D"))
WHITE = (hx("FFFFFF"), hx("FFE0EE"))
BERRY = hx("B3125F")
HOT = hx("FF4D9D")
MARK_TOP, MARK_BOTTOM = hx("FF4D9D"), hx("D6277F")

CAT_TINT = {
    "fashion": hx("FF4D9D"), "beauty": hx("FF8DC2"), "tech": hx("8FA8FF"),
    "food": hx("FFAE8A"), "fitness": hx("6FD9B0"), "travel": hx("86C5FF"),
    "gaming": hx("A98BFF"), "finance": hx("5FCFA0"), "parenting": hx("F7D488"),
    "automotive": hx("9AA3D0"), "lifestyle": hx("FF7DB8"), "education": hx("B79CFF"),
    "accent": hx("FF4D9D"), "secondary": hx("B79CFF"),
}

CATS = ["fashion", "beauty", "tech", "food", "fitness", "travel", "gaming",
        "finance", "parenting", "automotive", "lifestyle", "education"]
TEMPLATES = ["minimal", "bold", "editorial", "grid", "split"]
EMPTY = ["emptyCampaigns", "emptyApplications", "emptyApplicants", "emptyNotifications",
         "emptyPayouts", "emptyInvoices", "emptyPortfolio", "emptySearch",
         "errorGeneric", "offline"]
ILLUS = ["kycShield", "payoutSuccess", "applySuccess", "creditsCoins",
         "socialConnect", "hashtagIntel"]


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t + 0.5) for i in range(3))


def snake(s):
    return "".join("_" + c.lower() if c.isupper() else c for c in s).lstrip("_")


def gradient_array(W, H, stops):
    ys = np.linspace(0, 1, H)[:, None]
    out = np.zeros((H, 1, 3), dtype=np.float32)
    for i in range(len(stops) - 1):
        t0, c0 = stops[i]
        t1, c1 = stops[i + 1]
        m = (ys >= t0) & (ys <= t1) if i == 0 else (ys > t0) & (ys <= t1)
        k = np.clip((ys - t0) / max(1e-6, t1 - t0), 0, 1)
        col = np.array(c0, dtype=np.float32) + (np.array(c1, dtype=np.float32) - np.array(c0, dtype=np.float32)) * k
        out[:, 0, :] = np.where(m, col, out[:, 0, :])
    return np.repeat(out, W, axis=1)


def radial(W, H, cx, cy, r, col, a):
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2) / r
    al = np.clip(1 - d, 0, 1) ** 2 * a
    return al, np.array(col, dtype=np.float32)


def base_bg(W, H, pal):
    arr = gradient_array(W, H, pal["stops"])
    for cx, cy, r, col, a in (
        (W * 0.1, H * 0.06, max(W, H) * 0.6, pal["glow"], pal["glowA"]),
        (W * 0.95, H * 0.96, max(W, H) * 0.45, pal["glow2"], 0.28),
    ):
        al, c = radial(W, H, cx, cy, r, col, a)
        arr = arr * (1 - al[..., None]) + c * al[..., None]
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    return img


def diag_gradient(S, c0, c1):
    ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
    t = ((xs + ys) / (2 * (S - 1)))[..., None]
    arr = np.array(c0, dtype=np.float32) * (1 - t) + np.array(c1, dtype=np.float32) * t
    return Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")


def vgrad_tile(w, h, c0, c1):
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    arr = np.array(c0, dtype=np.float32) * (1 - t) + np.array(c1, dtype=np.float32) * t
    arr = np.repeat(arr, w, axis=1)
    return Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")


def put(img, tile, x, y):
    x, y = int(round(x)), int(round(y))
    W, H = img.size
    tw, th = tile.size
    sx0, sy0 = max(0, -x), max(0, -y)
    sx1, sy1 = min(tw, W - x), min(th, H - y)
    if sx1 <= sx0 or sy1 <= sy0:
        return
    img.alpha_composite(tile.crop((sx0, sy0, sx1, sy1)), (x + sx0, y + sy0))


def pts_heart(S, n=90):
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x = 16 * math.sin(t) ** 3
        y = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        out.append((S * (0.5 + x / 38), S * (0.5 + (y + 1.5) / 38)))
    return out


def ellipse_pts(cx, cy, rx, ry, rot, n=48):
    c, s = math.cos(rot), math.sin(rot)
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x, y = rx * math.cos(t), ry * math.sin(t)
        out.append((cx + x * c - y * s, cy + x * s + y * c))
    return out


def m_heart(d, S):
    d.polygon(pts_heart(S), fill=255)


def m_sparkle(d, S):
    r, ri = S * 0.48, S * 0.07
    pts = []
    for i in range(8):
        a = math.pi / 4 * i - math.pi / 2
        rr = r if i % 2 == 0 else ri
        pts.append((S / 2 + rr * math.cos(a), S / 2 + rr * math.sin(a)))
    d.polygon(pts, fill=255)


def m_bow(d, S):
    d.polygon(ellipse_pts(S * 0.27, S * 0.46, S * 0.24, S * 0.17, -0.35), fill=255)
    d.polygon(ellipse_pts(S * 0.73, S * 0.46, S * 0.24, S * 0.17, 0.35), fill=255)
    d.polygon([(S * 0.45, S * 0.5), (S * 0.3, S * 0.9), (S * 0.43, S * 0.82), (S * 0.5, S * 0.95), (S * 0.52, S * 0.55)], fill=255)
    d.polygon([(S * 0.55, S * 0.5), (S * 0.7, S * 0.9), (S * 0.57, S * 0.82), (S * 0.5, S * 0.95), (S * 0.48, S * 0.55)], fill=255)
    d.ellipse((S * 0.4, S * 0.36, S * 0.6, S * 0.58), fill=255)


def m_circle(d, S):
    d.ellipse((S * 0.06, S * 0.06, S * 0.94, S * 0.94), fill=255)


def m_ring(d, S):
    d.ellipse((S * 0.06, S * 0.06, S * 0.94, S * 0.94), outline=255, width=int(S * 0.13))


def m_shield(d, S):
    d.polygon([(S * 0.5, S * 0.04), (S * 0.9, S * 0.2), (S * 0.86, S * 0.55), (S * 0.5, S * 0.96), (S * 0.14, S * 0.55), (S * 0.1, S * 0.2)], fill=255)
    d.ellipse((S * 0.1, S * 0.06, S * 0.5, S * 0.34), fill=255)
    d.ellipse((S * 0.5, S * 0.06, S * 0.9, S * 0.34), fill=255)


def m_bell(d, S):
    d.pieslice((S * 0.16, S * 0.1, S * 0.84, S * 0.78), 180, 360, fill=255)
    d.rounded_rectangle((S * 0.16, S * 0.43, S * 0.84, S * 0.78), S * 0.04, fill=255)
    d.rounded_rectangle((S * 0.08, S * 0.7, S * 0.92, S * 0.82), S * 0.06, fill=255)
    d.ellipse((S * 0.4, S * 0.78, S * 0.6, S * 0.96), fill=255)
    d.ellipse((S * 0.44, S * 0.02, S * 0.56, S * 0.14), fill=255)


def m_card(d, S):
    d.rounded_rectangle((S * 0.08, S * 0.12, S * 0.92, S * 0.88), S * 0.1, fill=255)


def m_line(d, S):
    d.rounded_rectangle((S * 0.05, S * 0.44, S * 0.95, S * 0.56), S * 0.06, fill=255)


def m_magnifier(d, S):
    d.ellipse((S * 0.06, S * 0.06, S * 0.66, S * 0.66), outline=255, width=int(S * 0.1))
    d.line([(S * 0.58, S * 0.58), (S * 0.9, S * 0.9)], fill=255, width=int(S * 0.13))
    d.ellipse((S * 0.8, S * 0.8, S * 0.97, S * 0.97), fill=255)


def m_cloud(d, S):
    d.ellipse((S * 0.08, S * 0.4, S * 0.4, S * 0.78), fill=255)
    d.ellipse((S * 0.24, S * 0.2, S * 0.62, S * 0.7), fill=255)
    d.ellipse((S * 0.5, S * 0.32, S * 0.92, S * 0.78), fill=255)
    d.rounded_rectangle((S * 0.2, S * 0.5, S * 0.8, S * 0.78), S * 0.1, fill=255)


def m_hash(d, S):
    w = int(S * 0.11)
    d.line([(S * 0.38, S * 0.14), (S * 0.3, S * 0.86)], fill=255, width=w)
    d.line([(S * 0.7, S * 0.14), (S * 0.62, S * 0.86)], fill=255, width=w)
    d.line([(S * 0.14, S * 0.38), (S * 0.88, S * 0.38)], fill=255, width=w)
    d.line([(S * 0.12, S * 0.64), (S * 0.86, S * 0.64)], fill=255, width=w)


def m_check(d, S):
    w = int(S * 0.15)
    d.line([(S * 0.2, S * 0.54), (S * 0.42, S * 0.74), (S * 0.82, S * 0.28)], fill=255, width=w, joint="curve")
    for p in ((0.2, 0.54), (0.82, 0.28)):
        d.ellipse((S * p[0] - w / 2, S * p[1] - w / 2, S * p[0] + w / 2, S * p[1] + w / 2), fill=255)


def m_cross(d, S):
    w = int(S * 0.15)
    d.line([(S * 0.22, S * 0.22), (S * 0.78, S * 0.78)], fill=255, width=w)
    d.line([(S * 0.78, S * 0.22), (S * 0.22, S * 0.78)], fill=255, width=w)
    for p in ((0.22, 0.22), (0.78, 0.78), (0.78, 0.22), (0.22, 0.78)):
        d.ellipse((S * p[0] - w / 2, S * p[1] - w / 2, S * p[0] + w / 2, S * p[1] + w / 2), fill=255)


def m_link(d, S):
    w = int(S * 0.1)
    d.ellipse((S * 0.04, S * 0.26, S * 0.58, S * 0.74), outline=255, width=w)
    d.ellipse((S * 0.42, S * 0.26, S * 0.96, S * 0.74), outline=255, width=w)


MASKS = {
    "heart": m_heart, "sparkle": m_sparkle, "bow": m_bow, "circle": m_circle, "ring": m_ring,
    "shield": m_shield, "bell": m_bell, "card": m_card, "line": m_line, "magnifier": m_magnifier,
    "cloud": m_cloud, "hash": m_hash, "check": m_check, "cross": m_cross, "link": m_link,
}


def make_mask(kind, t, rot=0, ss=3):
    S = t * ss
    m = Image.new("L", (S, S), 0)
    MASKS[kind](ImageDraw.Draw(m), S)
    if rot:
        m = m.rotate(rot, resample=Image.BICUBIC)
    return m.resize((t, t), Image.LANCZOS)


def stamp(img, cx, cy, s, kind, pair, a=1.0, rot=0, shadow=None, shine=True):
    t = max(8, int(s))
    pad = int(t * 0.4)
    T = t + pad * 2
    mask = make_mask(kind, t, rot)
    tile = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    if shadow:
        sh = Image.new("L", (T, T), 0)
        sh.paste(mask, (pad, pad + int(t * 0.05)))
        sh = sh.filter(ImageFilter.GaussianBlur(t * 0.06))
        sh = sh.point(lambda v: int(v * shadow[1]))
        sc = Image.new("RGBA", (T, T), shadow[0] + (255,))
        sc.putalpha(sh)
        tile.alpha_composite(sc)
    fill = vgrad_tile(t, t, pair[0], pair[1])
    if shine:
        hl = Image.new("L", (t, t), 0)
        ImageDraw.Draw(hl).ellipse((t * 0.12, t * 0.06, t * 0.62, t * 0.4), fill=110)
        hl = hl.filter(ImageFilter.GaussianBlur(t * 0.07))
        white = Image.new("RGBA", (t, t), (255, 255, 255, 255))
        white.putalpha(hl)
        fill.alpha_composite(white)
    al = mask.point(lambda v: int(v * a))
    fill.putalpha(al)
    tile.alpha_composite(fill, (pad, pad))
    put(img, tile, cx - T / 2, cy - T / 2)


def glitter(img, rng, n, pal, region=None, maxr=None):
    W, H = img.size
    x0, y0, x1, y1 = region or (0, 0, W, H)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    m = min(W, H)
    mr = maxr or max(2.0, m * 0.0045)
    for _ in range(n):
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        r = rng.uniform(mr * 0.3, mr)
        col = pal["glitter"] if rng.random() < 0.7 else hx("F7D488")
        d.ellipse((x - r, y - r, x + r, y + r), fill=col + (int(rng.uniform(70, 210)),))
    img.alpha_composite(ov)


def ornaments(img, rng, pal, n=7, avoid=None):
    W, H = img.size
    m = min(W, H)
    kinds = [("sparkle", GOLD), ("heart", ROSE), ("sparkle", WHITE), ("heart", LAV), ("bow", PINK), ("sparkle", ROSE)]
    placed = 0
    tries = 0
    while placed < n and tries < 200:
        tries += 1
        x, y = rng.uniform(0.04, 0.96) * W, rng.uniform(0.04, 0.96) * H
        if avoid and avoid[0] - m * 0.05 < x < avoid[2] + m * 0.05 and avoid[1] - m * 0.05 < y < avoid[3] + m * 0.05:
            continue
        kind, pair = kinds[placed % len(kinds)]
        s = m * rng.uniform(0.04, 0.09) * (1.5 if kind == "bow" else 1)
        stamp(img, x, y, s, kind, pair, a=0.9 if not pal is DARK else 0.7, rot=rng.uniform(-18, 18) if kind != "sparkle" else 0, shine=kind != "sparkle")
        placed += 1


def glass_card(img, box, pal, r=None):
    x0, y0, x1, y1 = box
    m = min(x1 - x0, y1 - y0)
    r = r or m * 0.1
    pad = int(m * 0.2)
    reg = (int(x0) - pad, int(y0) - pad, int(x1) + pad, int(y1) + pad)
    rw, rh = reg[2] - reg[0], reg[3] - reg[1]
    sh = Image.new("L", (rw, rh), 0)
    ImageDraw.Draw(sh).rounded_rectangle((pad, pad + m * 0.04, rw - pad, rh - pad + m * 0.04), r, fill=255)
    sh = sh.filter(ImageFilter.GaussianBlur(m * 0.05)).point(lambda v: int(v * pal["shadowA"]))
    sc = Image.new("RGBA", (rw, rh), pal["shadow"] + (255,))
    sc.putalpha(sh)
    put(img, sc, reg[0], reg[1])
    ss = 2
    cw, ch = int(x1 - x0), int(y1 - y0)
    layer = Image.new("RGBA", (cw * ss, ch * ss), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.rounded_rectangle((0, 0, cw * ss - 1, ch * ss - 1), r * ss, fill=pal["card"] + (int(255 * pal["cardA"]),))
    ld.rounded_rectangle((0, 0, cw * ss - 1, ch * ss - 1), r * ss, outline=pal["edge"] + (int(255 * pal["edgeA"]),), width=max(2, int(m * 0.004 * ss)))
    put(img, layer.resize((cw, ch), Image.LANCZOS), x0, y0)


def card_box(W, H):
    if W > H * 1.3:
        ch = H * 0.64
        cw = min(W * 0.64, ch * 1.6)
    elif H > W * 1.3:
        cw = W * 0.76
        ch = min(H * 0.6, cw * 1.25)
    else:
        cw, ch = W * 0.7, H * 0.7
    x0, y0 = (W - cw) / 2, (H - ch) / 2
    return x0, y0, x0 + cw, y0 + ch


def mountain_scene(img, box, tint, pal):
    x0, y0, x1, y1 = [int(v) for v in box]
    w, h = x1 - x0, y1 - y0
    ss = 2
    sc = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    top, bot = lerp(tint, (255, 255, 255), 0.55), tint
    sc = vgrad_tile(w * ss, h * ss, top, bot)
    d = ImageDraw.Draw(sc)
    W2, H2 = w * ss, h * ss
    d.ellipse((W2 * 0.64, H2 * 0.14, W2 * 0.84, H2 * 0.14 + W2 * 0.2), fill=(255, 255, 255, 235))
    d.polygon([(0, H2), (W2 * 0.3, H2 * 0.5), (W2 * 0.55, H2)], fill=(255, 255, 255, 150))
    d.polygon([(W2 * 0.3, H2), (W2 * 0.62, H2 * 0.42), (W2, H2)], fill=(255, 255, 255, 215))
    mask = Image.new("L", (W2, H2), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, W2 - 1, H2 - 1), min(w, h) * 0.07 * ss, fill=255)
    sc.putalpha(mask)
    put(img, sc.resize((w, h), Image.LANCZOS), x0, y0)


def template_glyph(img, box, pal, name):
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    pad = w * 0.08
    ix0, iy0, ix1, iy1 = x0 + pad, y0 + pad, x1 - pad, y1 - pad
    d = ImageDraw.Draw(img, "RGBA")
    pk = ROSE[1] + (255,)
    soft = lerp(ROSE[0], (255, 255, 255), 0.4) + (255,)
    lav = LAV[0] + (255,)
    line = pal["line"] + (255,)
    iw = ix1 - ix0
    if name == "minimal":
        d.rounded_rectangle((ix0, iy0, ix0 + iw * 0.4, iy0 + h * 0.035), 8, fill=pk)
        for i in range(5):
            d.rounded_rectangle((ix0, iy0 + h * (0.1 + i * 0.06), ix1 - iw * (0.1 + 0.08 * (i % 3)), iy0 + h * (0.12 + i * 0.06)), 6, fill=line)
        mountain_scene(img, (ix0, iy0 + h * 0.46, ix1, iy1), CAT_TINT["beauty"], pal)
    elif name == "bold":
        d.rounded_rectangle((ix0, iy0, ix1, iy0 + h * 0.5), w * 0.05, fill=pk)
        stamp(img, ix0 + iw * 0.5, iy0 + h * 0.25, iw * 0.34, "heart", WHITE, shadow=(hx("B3125F"), 0.3))
        for i in range(3):
            d.rounded_rectangle((ix0, iy0 + h * (0.56 + i * 0.075), ix1 - iw * 0.15 * i, iy0 + h * (0.59 + i * 0.075)), 8, fill=line)
    elif name == "editorial":
        mountain_scene(img, (ix0, iy0, ix0 + iw * 0.55, iy1), CAT_TINT["lifestyle"], pal)
        for i in range(8):
            d.rounded_rectangle((ix0 + iw * 0.62, iy0 + h * (0.04 + i * 0.07), ix1, iy0 + h * (0.06 + i * 0.07)), 6, fill=line if i else pk)
    elif name == "grid":
        gap = iw * 0.04
        cw = (iw - gap) / 2
        ch = (iy1 - iy0 - gap) / 2
        tints = ["beauty", "education", "lifestyle", "tech"]
        for i in range(4):
            cx0 = ix0 + (i % 2) * (cw + gap)
            cy0 = iy0 + (i // 2) * (ch + gap)
            mountain_scene(img, (cx0, cy0, cx0 + cw, cy0 + ch), CAT_TINT[tints[i]], pal)
    else:
        mid = (ix0 + ix1) / 2
        d.rounded_rectangle((ix0, iy0, mid - 6, iy1), w * 0.05, fill=soft)
        stamp(img, (ix0 + mid) / 2, (iy0 + iy1) / 2, iw * 0.3, "bow", ROSE, shadow=(hx("B3125F"), 0.25))
        for i in range(7):
            d.rounded_rectangle((mid + 12, iy0 + h * (0.05 + i * 0.075), ix1 - (iw * 0.12 if i % 2 else 0), iy0 + h * (0.07 + i * 0.075)), 6, fill=line if i else pk)
        d.rounded_rectangle((mid + 12, iy1 - h * 0.1, ix1, iy1), 18, fill=lav)


def avatar_glyph(img, pal):
    W, H = img.size
    cx, cy = W / 2, H / 2
    R = W * 0.36
    ss = 3
    S = int(R * 2 + W * 0.06)
    ring = diag_gradient(S * ss, hx("FF4D9D"), hx("F2C46D"))
    mask = Image.new("L", (S * ss, S * ss), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, S * ss - 1, S * ss - 1), fill=255)
    ring.putalpha(mask)
    put(img, ring.resize((S, S), Image.LANCZOS), cx - S / 2, cy - S / 2)
    inner = int(R * 2 - W * 0.02)
    ins = vgrad_tile(inner * ss, inner * ss, hx("FFE3EF"), hx("FFB3D1"))
    d = ImageDraw.Draw(ins)
    A = inner * ss
    d.ellipse((A * 0.32, A * 0.2, A * 0.68, A * 0.56), fill=(255, 255, 255, 245))
    d.ellipse((A * 0.12, A * 0.6, A * 0.88, A * 1.3), fill=(255, 255, 255, 245))
    m2 = Image.new("L", (A, A), 0)
    ImageDraw.Draw(m2).ellipse((0, 0, A - 1, A - 1), fill=255)
    ins.putalpha(m2)
    put(img, ins.resize((inner, inner), Image.LANCZOS), cx - inner / 2, cy - inner / 2)
    stamp(img, cx + R * 0.78, cy - R * 0.78, W * 0.1, "sparkle", GOLD, shine=False)


CLAY = {
    "emptyCampaigns": [("bow", 0, 0.02, 0.5, ROSE), ("heart", -0.3, -0.26, 0.15, LAV), ("sparkle", 0.3, -0.25, 0.14, GOLD)],
    "emptyApplications": [("card", 0, 0, 0.5, WHITE), ("heart", 0.0, -0.02, 0.2, PINK), ("sparkle", 0.3, -0.28, 0.13, GOLD)],
    "emptyApplicants": [("circle", 0, -0.12, 0.28, LAV), ("heart", 0, 0.2, 0.3, PINK), ("sparkle", 0.3, -0.28, 0.12, GOLD)],
    "emptyNotifications": [("bell", 0, 0, 0.46, PINK), ("sparkle", 0.28, -0.28, 0.14, GOLD), ("heart", -0.3, 0.2, 0.12, LAV)],
    "emptyPayouts": [("circle", -0.1, 0.08, 0.38, GOLD), ("circle", 0.16, 0.14, 0.28, GOLD), ("heart", 0.0, -0.22, 0.18, PINK)],
    "emptyInvoices": [("card", 0, 0, 0.5, WHITE), ("line", 0, -0.12, 0.3, ROSE), ("line", 0, 0.0, 0.3, LAV), ("line", 0, 0.12, 0.2, ROSE), ("sparkle", 0.3, -0.28, 0.13, GOLD)],
    "emptyPortfolio": [("card", 0, 0, 0.5, LAV), ("heart", 0, 0, 0.22, WHITE), ("sparkle", 0.28, -0.3, 0.14, GOLD), ("sparkle", -0.3, 0.26, 0.1, ROSE)],
    "emptySearch": [("magnifier", 0, 0, 0.5, LAV), ("sparkle", 0.28, -0.28, 0.14, GOLD), ("heart", -0.3, 0.22, 0.12, PINK)],
    "errorGeneric": [("heart", 0, 0, 0.5, DEEP), ("cross", 0, 0.02, 0.18, WHITE), ("sparkle", 0.3, -0.28, 0.12, GOLD)],
    "offline": [("cloud", 0, 0, 0.5, LAV), ("cross", 0.02, 0.04, 0.16, WHITE), ("sparkle", 0.3, -0.26, 0.12, GOLD)],
    "kycShield": [("shield", 0, 0, 0.5, ROSE), ("check", 0, 0.02, 0.22, WHITE), ("sparkle", 0.3, -0.28, 0.13, GOLD)],
    "payoutSuccess": [("circle", 0, 0, 0.46, GOLD), ("check", 0, 0, 0.22, WHITE), ("sparkle", 0.3, -0.28, 0.14, ROSE), ("heart", -0.3, 0.24, 0.12, PINK)],
    "applySuccess": [("heart", 0, 0, 0.5, PINK), ("check", 0, 0.0, 0.2, WHITE), ("sparkle", 0.3, -0.28, 0.14, GOLD)],
    "creditsCoins": [("circle", -0.14, 0.14, 0.3, GOLD), ("circle", 0.14, 0.12, 0.3, GOLD), ("circle", 0, -0.08, 0.34, GOLD), ("sparkle", 0.0, -0.08, 0.14, WHITE), ("heart", 0.3, -0.3, 0.12, PINK)],
    "socialConnect": [("link", 0, 0, 0.52, ROSE), ("heart", 0, 0, 0.14, WHITE), ("sparkle", 0.3, -0.26, 0.12, GOLD)],
    "hashtagIntel": [("hash", 0, 0, 0.46, PINK), ("sparkle", 0.28, -0.28, 0.14, GOLD), ("heart", -0.3, 0.24, 0.12, LAV)],
}


def clay_scene(img, iid, pal):
    W, H = img.size
    s = min(W, H)
    ga, gc = radial(W, H, W / 2, H / 2, s * 0.48, pal["glow"], 0.35 if pal is LIGHT else 0.25)
    arr = np.zeros((H, W, 4), dtype=np.uint8)
    arr[..., :3] = gc.astype(np.uint8)
    arr[..., 3] = (ga * 255).astype(np.uint8)
    img.alpha_composite(Image.fromarray(arr, "RGBA"))
    for kind, dx, dy, k, pair in CLAY[iid]:
        stamp(img, W / 2 + dx * s, H / 2 + dy * s, k * s, kind, pair, shadow=(hx("B3125F"), 0.28), shine=kind not in ("line", "check", "cross"))
    glitter(img, random.Random(sum(map(ord, iid))), 22, pal, (s * 0.1, s * 0.1, s * 0.9, s * 0.9), s * 0.007)


def label_text(img, text, pal):
    W, H = img.size
    size = max(12, int(min(W, H) * 0.026))
    font = ImageFont.truetype(str(LABEL_FONT_PATH), size)
    d = ImageDraw.Draw(img)
    tw = d.textlength(text, font=font)
    d.text(((W - tw) / 2, H - size * 2.4), text, fill=pal["label"] + (210,), font=font)


def brand_font(size):
    return ImageFont.truetype(str(BRAND_FONT_PATH), int(size))


def logo_mark(dark=False, S=1024):
    name = "logo_mark_dark.png" if dark else "logo_mark.png"
    img = Image.open(FLUTTER_DIR / "brand" / name).convert("RGBA")
    return img.resize((S, S), Image.LANCZOS) if img.size != (S, S) else img


def ImageChops_multiply(a, b):
    return Image.fromarray((np.asarray(a, dtype=np.float32) * np.asarray(b, dtype=np.float32) / 255).astype(np.uint8), "L")


def wordmark(W, H, c0, c1):
    S = 300.0
    for _ in range(3):
        fv, fp = brand_font(S), brand_font(S * 1.1)
        gap = S * 0.2
        wv, wp = fv.getlength("Velvet"), fp.getlength("Pitch")
        total = wv + gap + wp
        bv, bp = fv.getbbox("Velvet", anchor="ls"), fp.getbbox("Pitch", anchor="ls")
        top, bot = min(bv[1], bp[1]), max(bv[3], bp[3])
        k = min(W * 0.86 / total, H * 0.8 / (bot - top))
        S *= k
    fv, fp = brand_font(S), brand_font(S * 1.1)
    gap = S * 0.2
    wv, wp = fv.getlength("Velvet"), fp.getlength("Pitch")
    total = wv + gap + wp
    bv, bp = fv.getbbox("Velvet", anchor="ls"), fp.getbbox("Pitch", anchor="ls")
    top, bot = min(bv[1], bp[1]), max(bv[3], bp[3])
    x = (W - total) / 2 - 0.02 * W
    base = (H - (bot - top)) / 2 - top
    mask = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(mask)
    d.text((x, base), "Velvet", font=fv, fill=255, anchor="ls")
    d.text((x + wv + gap, base), "Pitch", font=fp, fill=255, anchor="ls")
    xs = np.linspace(0, 1, W, dtype=np.float32)[None, :, None]
    arr = np.array(c0, dtype=np.float32) * (1 - xs) + np.array(c1, dtype=np.float32) * xs
    arr = np.repeat(arr, H, axis=0)
    fill = Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")
    fill.putalpha(mask)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.alpha_composite(fill)
    sx = x + total + H * 0.02
    stamp(out, min(W - H * 0.1, sx + H * 0.08), (H - (bot - top)) / 2 + H * 0.06, H * 0.16, "sparkle", GOLD, shine=False)
    return fit_padded(out, W, H)


def fit_padded(img, W, H, pad=0.07):
    box = img.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if not box:
        return img
    crop = img.crop(box)
    k = min(W * (1 - 2 * pad) / crop.size[0], H * (1 - 2 * pad) / crop.size[1])
    crop = crop.resize((max(1, int(crop.size[0] * k)), max(1, int(crop.size[1] * k))), Image.LANCZOS)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.alpha_composite(crop, ((W - crop.size[0]) // 2, (H - crop.size[1]) // 2))
    return out


def rounded(img, frac):
    S = img.size[0]
    m = Image.new("L", (S * 2, S * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, S * 2 - 1, S * 2 - 1), S * 2 * frac, fill=255)
    out = img.convert("RGBA")
    out.putalpha(m.resize((S, S), Image.LANCZOS))
    return out


def circled(img):
    S = img.size[0]
    m = Image.new("L", (S * 2, S * 2), 0)
    ImageDraw.Draw(m).ellipse((0, 0, S * 2 - 1, S * 2 - 1), fill=255)
    out = img.convert("RGBA")
    out.putalpha(m.resize((S, S), Image.LANCZOS))
    return out


def png_bytes(img):
    b = io.BytesIO()
    img.save(b, format="PNG", optimize=True)
    return b.getvalue()


def save(path, img, size=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    if size:
        img = img.resize((size, size), Image.LANCZOS)
    path.write_bytes(png_bytes(img))


def write(rel, img):
    data = png_bytes(img)
    for t in [FLUTTER_DIR / rel] + [p / "images" / rel for p in WEB_PUBLIC]:
        t.parent.mkdir(parents=True, exist_ok=True)
        t.write_bytes(data)


POSTERS = [
    ("posterLandingHowItWorks", "marketing/poster_how_it_works.png", 1920, 1080, "bg", False, None),
    ("posterCreatorIntro", "onboarding/poster_creator_intro.png", 1080, 1920, "photo", False, "accent"),
    ("posterBrandIntro", "onboarding/poster_brand_intro.png", 1080, 1920, "photo", False, "secondary"),
]


def manifest():
    m = [
        ("logoMark", "brand/logo_mark.png", 1024, 1024, "logo", False, None),
        ("logoMarkDark", "brand/logo_mark_dark.png", 1024, 1024, "logo", True, None),
        ("logoWordmark", "brand/logo_wordmark.png", 1600, 400, "wordmark", False, None),
        ("logoWordmarkLight", "brand/logo_wordmark_light.png", 1600, 400, "wordmark", True, None),
        ("splashBg", "brand/splash_bg.png", 1290, 2796, "splash", False, None),
        ("splashBgDark", "brand/splash_bg_dark.png", 1290, 2796, "splash", True, None),
        ("ogImage", "brand/og_image.png", 1200, 630, "og", False, None),
    ]
    for i in (1, 2, 3):
        m.append((f"onboardCreator{i}", f"onboarding/creator_{i}.png", 1080, 1350, "photo", False, "accent"))
    for i in (1, 2, 3):
        m.append((f"onboardBrand{i}", f"onboarding/brand_{i}.png", 1080, 1350, "photo", False, "secondary"))
    m += [
        ("roleCreator", "onboarding/role_creator.png", 1200, 800, "photo", False, "accent"),
        ("roleBrand", "onboarding/role_brand.png", 1200, 800, "photo", False, "secondary"),
        ("authCreatorHero", "auth/creator_hero.png", 1600, 1200, "photo", False, "accent"),
        ("authBrandHero", "auth/brand_hero.png", 1600, 1200, "photo", False, "secondary"),
        ("webAuthPanel", "auth/web_auth_panel.png", 1200, 1600, "bg", False, None),
        ("webAuthPanelDark", "auth/web_auth_panel_dark.png", 1200, 1600, "bg", True, None),
        ("adminLoginBg", "auth/admin_login_bg.png", 1920, 1080, "bg", False, None),
        ("adminLoginBgDark", "auth/admin_login_bg_dark.png", 1920, 1080, "bg", True, None),
        ("webLandingHero", "marketing/landing_hero.png", 1920, 1080, "bg", False, None),
        ("webLandingHeroDark", "marketing/landing_hero_dark.png", 1920, 1080, "bg", True, None),
    ]
    for e in EMPTY:
        m.append((e, f"empty/{snake(e)}.png", 800, 800, "clay", False, None))
    for e in ILLUS:
        m.append((e, f"illustrations/{snake(e)}.png", 800, 800, "clay", False, None))
    m += [
        ("avatarCreatorDefault", "defaults/avatar_creator.png", 512, 512, "avatar", False, None),
        ("avatarBrandDefault", "defaults/logo_brand.png", 512, 512, "brand", False, None),
        ("coverCreatorDefault", "defaults/cover_creator.png", 1500, 500, "photo", False, "accent"),
    ]
    m += POSTERS
    for c in CATS:
        m.append(("coverCategory" + c.capitalize(), f"covers/{c}.png", 1600, 900, "photo", False, c))
    for t in TEMPLATES:
        m.append(("template" + t.capitalize(), f"templates/{t}.png", 900, 1200, "template", False, t))
    return m


def render(item):
    iid, _path, W, H, group, dark, extra = item
    pal = DARK if dark else LIGHT
    rng = random.Random(sum(map(ord, iid)))
    m = min(W, H)

    if group == "logo":
        return logo_mark(dark), False
    if group == "wordmark":
        c0, c1 = (hx("FFFFFF"), hx("FFC2DD")) if dark else (BERRY, HOT)
        return wordmark(W, H, c0, c1), False
    if group == "brand":
        img = base_bg(W, H, LIGHT)
        put(img, logo_mark(False, int(W * 0.8)), W * 0.1, H * 0.1)
        return img, True
    if group == "clay":
        img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        clay_scene(img, iid, LIGHT)
        label_text(img, iid, LIGHT)
        return img, False

    img = base_bg(W, H, pal)
    glitter(img, rng, int(W * H / 14000), pal)

    if group == "splash":
        bw, bh = W * 0.72, W * 0.24
        box = (W / 2 - bw / 2, H * 0.44 - bh / 2, W / 2 + bw / 2, H * 0.44 + bh / 2)
        glass_card(img, box, pal, bh / 2)
        ornaments(img, rng, pal, 9, avoid=box)
        stamp(img, W / 2, H * 0.44 + bh * 0.9, W * 0.07, "heart", ROSE, shadow=(hx("B3125F"), 0.25))
    elif group == "og":
        box = (W * 0.05, H * 0.1, W * 0.95, H * 0.9)
        glass_card(img, box, pal, H * 0.08)
        wm = wordmark(int(W * 0.7), int(W * 0.7 / 4), BERRY, HOT) if not dark else wordmark(int(W * 0.7), int(W * 0.7 / 4), hx("FFFFFF"), hx("FFC2DD"))
        mk = logo_mark(False, int(H * 0.34))
        put(img, mk, W / 2 - mk.size[0] / 2, H * 0.1 + H * 0.02)
        put(img, wm, W * 0.15, H * 0.64 - wm.size[1] / 2)
        ornaments(img, rng, pal, 6, avoid=box)
        stamp(img, W * 0.88, H * 0.2, H * 0.12, "sparkle", GOLD, shine=False)
        stamp(img, W * 0.12, H * 0.8, H * 0.1, "heart", ROSE, shadow=(hx("B3125F"), 0.25))
        return img.convert("RGB"), False
    elif group == "bg":
        box = card_box(W, H)
        glass_card(img, box, pal)
        ornaments(img, rng, pal, 8, avoid=box)
        cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        s = min(box[2] - box[0], box[3] - box[1])
        stamp(img, cx, cy, s * 0.3, "heart", ROSE, shadow=(hx("B3125F"), 0.28))
        stamp(img, cx + s * 0.22, cy - s * 0.2, s * 0.12, "sparkle", GOLD, shine=False)
    elif group == "photo":
        box = card_box(W, H)
        glass_card(img, box, pal)
        cw, ch = box[2] - box[0], box[3] - box[1]
        inner = (box[0] + cw * 0.12, box[1] + ch * 0.12, box[2] - cw * 0.12, box[3] - ch * 0.12)
        mountain_scene(img, inner, CAT_TINT.get(extra, CAT_TINT["accent"]), pal)
        s = min(cw, ch)
        stamp(img, inner[2], inner[1], s * 0.14, "sparkle", GOLD, shine=False)
        stamp(img, inner[0], inner[3], s * 0.12, "heart", ROSE, shadow=(hx("B3125F"), 0.28))
        ornaments(img, rng, pal, 5, avoid=box)
    elif group == "avatar":
        avatar_glyph(img, pal)
    elif group == "template":
        box = card_box(W, H)
        glass_card(img, box, pal)
        template_glyph(img, box, pal, extra)
    label_text(img, iid, pal)
    return img.convert("RGB"), False


def brand_only():
    keep = {"brand/logo_mark.png", "brand/logo_mark_dark.png", "brand/logo_wordmark.png", "brand/logo_wordmark_light.png"}
    items = [i for i in manifest() if i[1] in keep]
    for item in items:
        img, _ = render(item)
        write(item[1], img)
        print(item[1])
    print("done: brand logos")


def posters_only():
    for item in POSTERS:
        img, _ = render(item)
        write(item[1], img)
        print(item[1])


def og_only():
    for item in manifest():
        if item[1] == "brand/og_image.png":
            img, _ = render(item)
            write(item[1], img)
            print(item[1])


def main():
    import sys
    if "--og-only" in sys.argv:
        og_only()
        return
    if "--posters-only" in sys.argv:
        posters_only()
        return
    if "--brand-only" in sys.argv:
        brand_only()
        return
    items = manifest()
    for n, item in enumerate(items, 1):
        img, _ = render(item)
        write(item[1], img)
        print(f"[{n:02d}/{len(items)}] {item[1]} {item[2]}x{item[3]}")
    print(f"done: {len(items)} images x3 locations")


if __name__ == "__main__":
    main()
