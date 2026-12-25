# Packs the Poly Haven woods the way the shaders read them: python wood.py <folder with the 1k jpgs> <transitions folder>
import sys, numpy as np
from PIL import Image, ImageOps
src, out = sys.argv[1], sys.argv[2]
img = lambda n: Image.open(f"{src}/{n}.jpg").convert("RGB")
d = np.asarray(img("black_painted_planks_diff")).astype(np.float32) / 255; l = (d * [.3, .59, .11]).sum(2); n = np.asarray(img("black_painted_planks_nor_gl")).astype(np.float32) / 255
print(l.min(), l.mean(), l.max(), np.percentile(l, [1, 50, 99]))
o = np.stack([np.clip(l / np.percentile(l, 99.7), 0, 1), n[..., 0], n[..., 1]], 2)       # red: paint tone, green and blue: surface slope
Image.fromarray((o * 255 + .5).astype(np.uint8)).save(f"{out}/turntable/mat/floor.jpg", quality=84, subsampling=0)
w = ImageOps.autocontrast(img("oak_veneer_01_diff").convert("L"), cutoff=1).crop((0, 0, 512, 1024)).resize((256, 1024)); w.save(f"{out}/slot/mat/grain.jpg", quality=86)
