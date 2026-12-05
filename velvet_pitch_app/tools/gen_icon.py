#!/usr/bin/env python3
from PIL import Image, ImageDraw, ImageFont
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'android', 'app', 'src', 'main', 'res')

DENSITIES = [
    ('mipmap-mdpi', 48),
    ('mipmap-hdpi', 72),
    ('mipmap-xhdpi', 96),
    ('mipmap-xxhdpi', 144),
    ('mipmap-xxxhdpi', 192),
]

PRIMARY = (124, 58, 237, 255)
SECONDARY = (224, 184, 74, 255)
BG = (11, 11, 16, 255)

def gradient_bg(size):
    img = Image.new('RGBA', (size, size), BG)
    d = ImageDraw.Draw(img)
    for i in range(size):
        t = i / size
        r = int(PRIMARY[0] * (1 - t) + SECONDARY[0] * t)
        g = int(PRIMARY[1] * (1 - t) + SECONDARY[1] * t)
        b = int(PRIMARY[2] * (1 - t) + SECONDARY[2] * t)
        d.line([(0, i), (size, i)], fill=(r, g, b, 255))
    return img

def make_launcher(size):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    grad = gradient_bg(size)
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size, size], radius=int(size * 0.24), fill=255)
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)
    fsize = int(size * 0.62)
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', fsize)
    except Exception:
        font = ImageFont.load_default()
    text = 'H'
    bbox = d.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    d.text(((size - tw) / 2 - bbox[0], (size - th) / 2 - bbox[1] - int(size * 0.03)), text, font=font, fill=(255, 255, 255, 255))
    return img

def make_foreground(size):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    fsize = int(size * 0.42)
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', fsize)
    except Exception:
        font = ImageFont.load_default()
    text = 'H'
    bbox = d.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    d.text(((size - tw) / 2 - bbox[0], (size - th) / 2 - bbox[1] - int(size * 0.02)), text, font=font, fill=(255, 255, 255, 255))
    return img

def make_background(size):
    return gradient_bg(size)

def main():
    for folder, px in DENSITIES:
        d = os.path.join(OUT, folder)
        os.makedirs(d, exist_ok=True)
        launcher = make_launcher(px)
        launcher.save(os.path.join(d, 'ic_launcher.png'))
        round_mask = Image.new('L', (px, px), 0)
        ImageDraw.Draw(round_mask).ellipse([0, 0, px, px], fill=255)
        round_img = Image.new('RGBA', (px, px), (0, 0, 0, 0))
        round_img.paste(gradient_bg(px), (0, 0), round_mask)
        rd = ImageDraw.Draw(round_img)
        fsize = int(px * 0.55)
        try:
            font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', fsize)
        except Exception:
            font = ImageFont.load_default()
        bbox = rd.textbbox((0, 0), 'H', font=font)
        tw = bbox[2] - bbox[0]; th = bbox[3] - bbox[1]
        rd.text(((px - tw) / 2 - bbox[0], (px - th) / 2 - bbox[1] - int(px * 0.03)), 'H', font=font, fill=(255, 255, 255, 255))
        round_img.save(os.path.join(d, 'ic_launcher_round.png'))
        adaptive_size = int(px * 108 / 48)
        fg = make_foreground(adaptive_size)
        fg.save(os.path.join(d, 'ic_launcher_foreground.png'))
        bg = make_background(adaptive_size)
        bg.save(os.path.join(d, 'ic_launcher_background.png'))
        print(f'wrote {folder} @ {px}px')

if __name__ == '__main__':
    main()
