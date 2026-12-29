"""Eén laag van de natuurreeks: kleur met dekking, en normaal (X in RGB, Y in alfa). Gebruik: python3 -I natuur-tex.py <kleur> <normaal> <alfa|-> <uit>"""
import sys
import numpy as np
from PIL import Image, ImageFilter
kl, no, al, uit = sys.argv[1:5]; N = 1024
k = np.asarray(Image.open(kl).convert('RGB').resize((N, N), Image.LANCZOS), np.float32)
if al == '-': a = np.full((N, N), 255, np.float32)
else:
    a = np.asarray(Image.open(al)); a = a[..., 0] if a.ndim == 3 else a; a = a.astype(np.float32) / (65535 if a.max() > 255 else 255) * 255; a = np.asarray(Image.fromarray(a.astype(np.uint8)).resize((N, N), Image.LANCZOS), np.float32)
    # Kleur uitsmeren achter de dekking: geen donkere of lichte randjes op afstand.
    m = (a > 110).astype(np.float32); c = k * m[..., None]; w = m.copy(); vol = c.copy(); vw = w.copy()
    for r in (3, 9, 27, 81):
        b = np.stack([np.asarray(Image.fromarray(np.clip(vol[..., i], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) for i in range(3)], -1); bw = np.asarray(Image.fromarray((vw * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
        nieuw = (vw < .02) & (bw > .012); vol[nieuw] = b[nieuw] / bw[nieuw][..., None]; vw[nieuw] = 1
    k = np.where((a > 110)[..., None], k, vol)
Image.fromarray(np.dstack([np.clip(k, 0, 255), a]).astype(np.uint8), 'RGBA').save(uit + '-k.png')
n = np.asarray(Image.open(no).convert('RGB').resize((N, N), Image.LANCZOS)); Image.fromarray(np.dstack([n[..., 0]] * 3 + [n[..., 1]]), 'RGBA').save(uit + '-n.png')
