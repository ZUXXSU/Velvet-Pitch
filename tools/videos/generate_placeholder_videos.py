#!/usr/bin/env python3
import importlib.util
import math
import random
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
FFMPEG = shutil.which("ffmpeg") or "/Volumes/KRYPTIX/opt/homebrew/bin/ffmpeg"
FLUTTER_DIR = ROOT / "velvet_pitch_app" / "assets" / "videos"
WEB_DIRS = [
    ROOT / "frontend" / "apps" / "brand" / "public" / "videos",
    ROOT / "frontend" / "apps" / "admin" / "public" / "videos",
]
FPS = 24

spec = importlib.util.spec_from_file_location("gp", ROOT / "tools" / "images" / "generate_placeholders.py")
gp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gp)
hx = gp.hx

LIGHT = {"stops": [(0.0, hx("FFB3D1")), (0.45, hx("FFDDEB")), (1.0, hx("EFE2FF"))],
         "glows": [hx("FF5FA2"), hx("B79CFF"), hx("F2C46D")], "ga": 0.34, "spark": (255, 255, 255), "gold": hx("F2C46D")}
DARK = {"stops": [(0.0, hx("2B0E24")), (0.45, hx("1B0D26")), (1.0, hx("140B2A"))],
        "glows": [hx("FF5FA2"), hx("6B4FD0"), hx("F7D488")], "ga": 0.26, "spark": (255, 208, 230), "gold": hx("F7D488")}

SLOTS = [
    {"id": "landingHeroLoop", "path": "marketing/landing_hero_loop", "w": 1920, "h": 1080, "dur": 8, "kind": "loop", "dark": False, "rw": 640},
    {"id": "landingHeroLoopDark", "path": "marketing/landing_hero_loop_dark", "w": 1920, "h": 1080, "dur": 8, "kind": "loop", "dark": True, "rw": 640},
    {"id": "landingHowItWorks", "path": "marketing/how_it_works", "w": 1920, "h": 1080, "dur": 34, "kind": "how", "dark": False, "rw": 480},
    {"id": "authBrandLoop", "path": "auth/brand_loop", "w": 1200, "h": 1600, "dur": 6, "kind": "loop", "dark": False, "rw": 360},
    {"id": "authBrandLoopDark", "path": "auth/brand_loop_dark", "w": 1200, "h": 1600, "dur": 6, "kind": "loop", "dark": True, "rw": 360},
    {"id": "adminLoginLoop", "path": "auth/admin_login_loop", "w": 1920, "h": 1080, "dur": 8, "kind": "loop", "dark": False, "rw": 640},
    {"id": "adminLoginLoopDark", "path": "auth/admin_login_loop_dark", "w": 1920, "h": 1080, "dur": 8, "kind": "loop", "dark": True, "rw": 640},
    {"id": "creatorIntro", "path": "onboarding/creator_intro", "w": 1080, "h": 1920, "dur": 12, "kind": "intro", "dark": False, "rw": 324, "tint": 0},
    {"id": "brandIntro", "path": "onboarding/brand_intro", "w": 1080, "h": 1920, "dur": 12, "kind": "intro", "dark": False, "rw": 324, "tint": 1},
    {"id": "splashLogoReveal", "path": "brand/splash_logo_reveal", "w": 1290, "h": 2796, "dur": 3, "kind": "splash", "dark": False, "rw": 430},
    {"id": "splashLogoRevealDark", "path": "brand/splash_logo_reveal_dark", "w": 1290, "h": 2796, "dur": 3, "kind": "splash", "dark": True, "rw": 430},
    {"id": "payoutCelebration", "path": "illustrations/payout_celebration", "w": 800, "h": 800, "dur": 3, "kind": "payout", "dark": False, "rw": 400, "alpha": True},
]


def even(n):
    return int(n) // 2 * 2


class Scene:
    def __init__(self, slot):
        self.slot = slot
        self.pal = DARK if slot["dark"] else LIGHT
        self.rw = even(slot["rw"])
        self.rh = even(round(self.rw * slot["h"] / slot["w"]))
        self.dur = slot["dur"]
        rng = random.Random(sum(map(ord, slot["id"])))
        n = 46 if self.rw >= 400 else 30
        self.parts = [
            {"x": rng.random(), "y": rng.random(), "k": rng.choice([1, 1, 2]), "ph": rng.random() * 6.283,
             "r": rng.uniform(0.004, 0.011), "tw": rng.choice([1, 2, 3]), "star": rng.random() < 0.4, "sway": rng.uniform(0.008, 0.03)}
            for _ in range(n)
        ]
        ys, xs = np.mgrid[0:self.rh, 0:self.rw].astype(np.float32)
        self.xs = xs / self.rw
        self.ys = ys / self.rh
        stops = self.pal["stops"]
        pos = [s[0] for s in stops]
        self.base = np.stack([np.interp(self.ys[:, 0], pos, [s[1][c] for s in stops]) for c in range(3)], axis=1)[:, None, :].repeat(self.rw, axis=1).astype(np.float32)
        self.extra = self.build_extra()

    def build_extra(self):
        k = self.slot["kind"]
        if k == "splash":
            s = self.rw
            mark = gp.logo_mark(self.slot["dark"], int(s * 0.34))
            c0, c1 = (hx("FFFFFF"), hx("FFC2DD")) if self.slot["dark"] else (gp.BERRY, gp.HOT)
            wm = gp.wordmark(int(s * 0.86), int(s * 0.86 / 4), c0, c1)
            return {"mark": mark, "wm": wm}
        return {}

    def glow_layer(self, t, tint=0, boost=1.0):
        out = self.base.copy()
        T = self.dur
        w = 6.283185 * t / T
        gl = self.pal["glows"]
        centers = [
            (0.22 + 0.12 * math.cos(w), 0.18 + 0.08 * math.sin(w), 0.55, gl[(0 + tint) % 3]),
            (0.78 + 0.1 * math.sin(w + 1.0), 0.78 + 0.1 * math.cos(w + 1.0), 0.5, gl[(1 + tint) % 3]),
            (0.5 + 0.2 * math.cos(2 * w), 0.5 + 0.15 * math.sin(2 * w), 0.38, gl[(2 + tint) % 3]),
        ]
        aspect = self.rh / self.rw
        for cx, cy, r, col in centers:
            d2 = ((self.xs - cx) ** 2) + (((self.ys - cy) * aspect) ** 2)
            a = (np.exp(-d2 / (2 * (r * 0.5) ** 2)) * self.pal["ga"] * boost)[:, :, None]
            out = out * (1 - a) + np.array(col, dtype=np.float32) * a
        return out

    def particles(self, t, mult=1.0):
        W, H = self.rw, self.rh
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        T = self.dur
        sp = self.pal["spark"]
        for p in self.parts:
            y = (p["y"] - p["k"] * t / T) % 1.0
            x = (p["x"] + p["sway"] * math.sin(6.283185 * t / T + p["ph"])) % 1.0
            tw = 0.5 + 0.5 * math.sin(6.283185 * p["tw"] * t / T + p["ph"])
            a = int(255 * (0.25 + 0.75 * tw) * mult)
            if a <= 0:
                continue
            cx, cy = x * W, y * H
            r = max(1.0, p["r"] * min(W, H) * (1.0 + 0.4 * tw)) * (2.2 if p["star"] else 1.0)
            col = (self.pal["gold"] if p["star"] and p["tw"] == 3 else sp) + (a,)
            if p["star"]:
                q = r * 0.22
                d.polygon([(cx, cy - r), (cx + q, cy - q), (cx + r, cy), (cx + q, cy + q), (cx, cy + r), (cx - q, cy + q), (cx - r, cy), (cx - q, cy - q)], fill=col)
            else:
                d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col)
        return layer

    def compose(self, arr, layers):
        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
        for l in layers:
            img.alpha_composite(l)
        return img

    def frame(self, t):
        k = self.slot["kind"]
        if k == "loop":
            return self.compose(self.glow_layer(t), [self.particles(t)])
        if k == "intro":
            tint = self.slot["tint"]
            arr = self.glow_layer(t, tint, 1.2)
            layers = [self.particles(t)]
            ov = Image.new("RGBA", (self.rw, self.rh), (0, 0, 0, 0))
            s = self.rw * 0.5
            pulse = 1 + 0.06 * math.sin(6.283185 * t / self.dur * 2)
            gp.stamp(ov, self.rw / 2, self.rh * 0.46, s * pulse, "heart" if tint == 0 else "card", gp.ROSE if tint == 0 else gp.LAV, shadow=(hx("B3125F"), 0.25))
            layers.append(ov)
            return self.compose(arr, layers)
        if k == "how":
            idx = min(3, int(t / (self.dur / 4)))
            local = (t - idx * self.dur / 4) / (self.dur / 4)
            arr = self.glow_layer(t, idx)
            ov = Image.new("RGBA", (self.rw, self.rh), (0, 0, 0, 0))
            kinds = ["card", "heart", "check", "circle"]
            pairs = [gp.ROSE, gp.PINK, gp.LAV, gp.GOLD]
            grow = min(1.0, local * 4)
            ease = 1 - (1 - grow) ** 3
            s = self.rh * 0.34 * (0.6 + 0.4 * ease) * (1 + 0.03 * math.sin(6.283185 * local * 3))
            gp.stamp(ov, self.rw / 2, self.rh * 0.46, s, kinds[idx], pairs[idx], a=ease, shadow=(hx("B3125F"), 0.22))
            d = ImageDraw.Draw(ov)
            pw, ph, gap = self.rw * 0.07, self.rh * 0.016, self.rw * 0.02
            x0 = self.rw / 2 - (4 * pw + 3 * gap) / 2
            y0 = self.rh * 0.82
            for i in range(4):
                col = hx("D6277F") + (255,) if i == idx else (255, 255, 255, 150)
                d.rounded_rectangle((x0 + i * (pw + gap), y0, x0 + i * (pw + gap) + pw, y0 + ph), radius=ph / 2, fill=col)
            return self.compose(arr, [self.particles(t), ov])
        if k == "splash":
            tc = min(t, 2.5)
            arr = self.glow_layer(tc * 0 + 0.0, 0, 1.0)
            ov = Image.new("RGBA", (self.rw, self.rh), (0, 0, 0, 0))
            mark = self.extra["mark"]
            wm = self.extra["wm"]
            p1 = min(1.0, tc / 1.0)
            e1 = 1 - (1 - p1) ** 3
            ms = max(2, int(mark.size[0] * (0.7 + 0.3 * e1)))
            m2 = mark.resize((ms, ms), Image.LANCZOS)
            m2.putalpha(m2.getchannel("A").point(lambda v: int(v * e1)))
            my = int(self.rh * 0.40)
            ov.alpha_composite(m2, (int(self.rw / 2 - ms / 2), int(my - ms / 2)))
            p2 = min(1.0, max(0.0, (tc - 0.8) / 1.4))
            e2 = 1 - (1 - p2) ** 2
            cw = int(wm.size[0] * e2)
            if cw > 0:
                crop = wm.crop((0, 0, cw, wm.size[1]))
                ov.alpha_composite(crop, (int(self.rw / 2 - wm.size[0] / 2), int(self.rh * 0.40 + mark.size[0] * 0.62)))
            sp = self.particles(tc, 1.0)
            burst = Image.new("RGBA", (self.rw, self.rh), (0, 0, 0, 0))
            if 0.9 < tc < 2.5:
                bt = (tc - 0.9) / 1.6
                wy = self.rh * 0.40 + mark.size[0] * 0.62 + wm.size[1] / 2
                for j in range(7):
                    ang = j * 0.9 + 0.3
                    dist = self.rw * (0.1 + 0.28 * bt) * (0.6 + 0.1 * j % 5)
                    a = int(255 * (1 - bt))
                    gp.stamp(burst, self.rw / 2 + math.cos(ang) * dist * 1.3, wy + math.sin(ang) * dist * 0.5, self.rw * 0.05, "sparkle", gp.GOLD, a=a / 255, shine=False)
            return self.compose(arr, [sp, ov, burst])
        if k == "payout":
            ov = Image.new("RGBA", (self.rw, self.rh), (0, 0, 0, 0))
            pulse = 1 + 0.08 * math.sin(6.283185 * t / self.dur * 3)
            gp.stamp(ov, self.rw / 2, self.rh / 2, self.rw * 0.42 * pulse, "heart", gp.ROSE, shadow=(hx("B3125F"), 0.25))
            gp.stamp(ov, self.rw / 2 + self.rw * 0.22, self.rh * 0.3, self.rw * 0.14, "sparkle", gp.GOLD, shine=False)
            lay = self.particles(t)
            ov.alpha_composite(lay)
            return ov
        raise ValueError(k)


def kbps_budget(dur):
    return int(min(1200, 12000 / dur))


def start(cmd):
    return subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)


def encoder_cmds(slot, scene, mp4, webm):
    w, h, dur = slot["w"], slot["h"], slot["dur"]
    kb = kbps_budget(dur)
    alpha = slot.get("alpha", False)
    src = ["-f", "rawvideo", "-pix_fmt", "rgba" if alpha else "rgb24", "-s", f"{scene.rw}x{scene.rh}", "-r", str(FPS), "-i", "-"]
    vf = f"scale={w}:{h}:flags=bicubic"
    mp4_cmd = [FFMPEG, "-y", "-loglevel", "error", *src, "-an", "-vf", vf + ",format=yuv420p", "-c:v", "libx264", "-preset", "slow",
               "-crf", "30", "-maxrate", f"{kb}k", "-bufsize", f"{kb * 2}k", "-profile:v", "high", "-r", str(FPS),
               "-movflags", "+faststart", str(mp4)]
    pf = "yuva420p" if alpha else "yuv420p"
    webm_cmd = [FFMPEG, "-y", "-loglevel", "error", *src, "-an", "-vf", vf + f",format={pf}", "-c:v", "libvpx-vp9", "-pix_fmt", pf,
                "-crf", "36", "-b:v", f"{int(kb * 0.9)}k", "-deadline", "good", "-cpu-used", "5", "-row-mt", "1",
                "-auto-alt-ref", "0", "-r", str(FPS), str(webm)]
    return mp4_cmd, webm_cmd


def build(slot, outdir):
    scene = Scene(slot)
    rel = Path(slot["path"])
    mp4 = outdir / rel.with_suffix(".mp4")
    webm = outdir / rel.with_suffix(".webm")
    mp4.parent.mkdir(parents=True, exist_ok=True)
    mp4_cmd, webm_cmd = encoder_cmds(slot, scene, mp4, webm)
    pm, pw = start(mp4_cmd), start(webm_cmd)
    alpha = slot.get("alpha", False)
    bg = np.array(hx("FFD9EA"), dtype=np.float32)
    n = slot["dur"] * FPS
    for i in range(n):
        img = scene.frame(i / FPS)
        a = np.asarray(img, dtype=np.uint8)
        if alpha:
            al = a[:, :, 3:4].astype(np.float32) / 255
            rgb = (a[:, :, :3] * al + bg * (1 - al)).astype(np.uint8)
            pm.stdin.write(np.concatenate([rgb, np.full_like(a[:, :, 3:4], 255)], axis=2).tobytes())
            pw.stdin.write(a.tobytes())
        else:
            pm.stdin.write(a[:, :, :3].tobytes())
            pw.stdin.write(a[:, :, :3].tobytes())
    for p in (pm, pw):
        p.stdin.close()
        p.wait()
    return mp4, webm


def main():
    only = set(sys.argv[1:])
    for slot in SLOTS:
        if only and slot["id"] not in only:
            continue
        mp4, webm = build(slot, FLUTTER_DIR)
        rel = Path(slot["path"])
        for d in WEB_DIRS:
            for f in (mp4, webm):
                t = d / rel.with_suffix(f.suffix)
                t.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(f, t)
        print(f"{slot['id']}: {mp4.stat().st_size // 1024}KB mp4, {webm.stat().st_size // 1024}KB webm", flush=True)


if __name__ == "__main__":
    main()
