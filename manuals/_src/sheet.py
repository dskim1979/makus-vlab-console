import sys, glob
from PIL import Image
src, out, start, cnt = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
fs = sorted(glob.glob(src + '/s*.png'))[start:start + cnt]
W, H, C = 960, 540, 2
rows = (len(fs) + C - 1) // C
sh = Image.new('RGB', (W * C, H * rows), 'white')
for i, f in enumerate(fs):
    im = Image.open(f).resize((W, H))
    sh.paste(im, ((i % C) * W, (i // C) * H))
sh.save(out)
