import sys, os
import Quartz
from CoreFoundation import CFURLCreateFromFileSystemRepresentation, kCFAllocatorDefault
from PIL import Image

src, outdir, name = sys.argv[1], sys.argv[2], sys.argv[3]
scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1.4
url = CFURLCreateFromFileSystemRepresentation(kCFAllocatorDefault, src.encode(), len(src.encode()), False)
doc = Quartz.CGPDFDocumentCreateWithURL(url)
n = Quartz.CGPDFDocumentGetNumberOfPages(doc)
paths = []
for i in range(1, n + 1):
    page = Quartz.CGPDFDocumentGetPage(doc, i)
    box = Quartz.CGPDFPageGetBoxRect(page, Quartz.kCGPDFMediaBox)
    w, h = int(box.size.width * scale), int(box.size.height * scale)
    cs = Quartz.CGColorSpaceCreateDeviceRGB()
    ctx = Quartz.CGBitmapContextCreate(None, w, h, 8, 0, cs, Quartz.kCGImageAlphaPremultipliedLast)
    Quartz.CGContextSetRGBFillColor(ctx, 1, 1, 1, 1)
    Quartz.CGContextFillRect(ctx, Quartz.CGRectMake(0, 0, w, h))
    Quartz.CGContextScaleCTM(ctx, scale, scale)
    Quartz.CGContextDrawPDFPage(ctx, page)
    data = Quartz.CGBitmapContextGetData(ctx)
    bpr = Quartz.CGBitmapContextGetBytesPerRow(ctx)
    img = Image.frombuffer('RGBA', (w, h), bytes(data.as_buffer(bpr * h)) if hasattr(data, 'as_buffer') else data, 'raw', 'RGBA', bpr, 1).convert('RGB')
    p = os.path.join(outdir, f'{name}-p{i}.png')
    img.save(p)
    paths.append(p)
thumbs = [Image.open(p) for p in paths]
tw = 420
thumbs = [t.resize((tw, int(t.height * tw / t.width))) for t in thumbs]
cols = min(4, len(thumbs))
rows = (len(thumbs) + cols - 1) // cols
rh = max(t.height for t in thumbs)
sheet = Image.new('RGB', (cols * (tw + 12) + 12, rows * (rh + 12) + 12), (90, 90, 90))
for k, t in enumerate(thumbs):
    sheet.paste(t, (12 + (k % cols) * (tw + 12), 12 + (k // cols) * (rh + 12)))
sheet.save(os.path.join(outdir, f'{name}-sheet.png'))
print(n)
