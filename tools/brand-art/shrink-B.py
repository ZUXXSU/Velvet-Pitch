import os
import sys
from PIL import Image

limit = 560 * 1024
for f in sys.argv[1:]:
    if os.path.getsize(f) <= limit:
        continue
    im = Image.open(f).convert('RGB')
    q = im.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    q.save(f, optimize=True)
