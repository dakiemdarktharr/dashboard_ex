"""python tools/sheet.py out.png height a.jpg b.jpg ...  lays frames side by side"""
import sys, glob
from PIL import Image
h = int(sys.argv[2]); ims = [Image.open(p).convert('RGB') for a in sys.argv[3:] for p in sorted(glob.glob(a))]
ims = [i.resize((max(1, round(i.width * h / i.height)), h)) for i in ims]
w = max(i.width for i in ims) + 8
cols = max(1, 2000 // w)
o = Image.new('RGB', (cols * w, -(-len(ims) // cols) * (h + 8)), '#777')
for k, i in enumerate(ims): o.paste(i, (k % cols * w, k // cols * (h + 8)))
o.save(sys.argv[1])
