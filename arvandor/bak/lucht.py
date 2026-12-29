"""Wolkenkaart uit een Poly Haven-lucht (CC0). Graan, gras, bloemen en riet maakt bak/kruid.py.
Gebruik: python3 bak/lucht.py <werkmap>"""
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
W = sys.argv[1]
def hdr(p):
    f = open(p, 'rb'); 
    while f.readline().strip(): pass
    _, h, _, w = f.readline().split(); h, w = int(h), int(w); d = np.frombuffer(f.read(), np.uint8); o = 0; uit = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        o += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[o]); o += 1
                if n > 128: uit[y, x:x + n - 128, c] = d[o]; o += 1; x += n - 128
                else: uit[y, x:x + n, c] = d[o:o + n]; o += n; x += n
    return uit[..., :3].astype(np.float32) * (2.0 ** (uit[..., 3:].astype(np.float32) - 136))
im = hdr(f'{W}/lucht/k48.hdr'); h, w, _ = im.shape; b = im[:h // 2]                 # bovenste helft
r, g, bl = b[..., 0], b[..., 1], b[..., 2]; L = b.mean(-1)
verh = r / np.maximum(bl, 1e-4)                                                       # blauwe lucht: laag, wolk: ~1
hoogte = np.linspace(1, 0, h // 2)[:, None]; basis = np.quantile(verh, .12, axis=1)[:, None]
basis = np.convolve(np.pad(basis[:, 0], 9, 'edge'), np.ones(19) / 19, 'valid')[:, None]
dicht = np.clip((verh - basis * 1.12) / np.maximum(.95 - basis, .12) * 1.25, 0, 1)
# Zon en gloed eruit: daar is alles wit.
zy, zx = np.unravel_index(np.argmax(L), L.shape); yy, xx = np.mgrid[0:h // 2, 0:w]; dx = np.minimum(abs(xx - zx), w - abs(xx - zx)); z = np.hypot(dx * np.sin(np.pi * yy / h + .2), yy - zy)
dicht *= np.clip((z - 30) / 90, 0, 1); lic = np.clip(L / np.quantile(L[dicht > .5], .93), 0, 1.15) ** .8
dicht *= np.clip(hoogte * 14, 0, 1); print('zon op', zx, zy, 'dekking', dicht.mean())
# Licht in RGB, dichtheid in alfa; 2048 x 512, bovenrand = zenit.
a = np.stack([lic / 1.15] * 3 + [dicht], -1); Image.fromarray((a * 255).astype(np.uint8), 'RGBA').resize((2048, 512), Image.LANCZOS).save(f'{W}/lagen2/wolken.png')
