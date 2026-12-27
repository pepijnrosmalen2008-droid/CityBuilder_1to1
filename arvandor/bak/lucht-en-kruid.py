"""Wolkenkaart uit een Poly Haven-lucht (CC0) en een atlas met graan-, gras-, bloem- en rietpollen uit ambientCG Foliage001 (CC0).
Gebruik: python3 bak/lucht-en-kruid.py <werkmap>"""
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
if len(sys.argv) < 3 or 'lucht' in sys.argv[2]:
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
if len(sys.argv) < 3 or 'kruid' in sys.argv[2]:
    F = f'{W}/acg/Foliage001/Foliage001_1K-JPG_'; k = Image.open(F + 'Color.jpg').convert('RGB'); o = Image.open(F + 'Opacity.jpg').convert('L'); kk = k.copy(); kk.putalpha(o)
    sprieten = []
    m = np.asarray(o) > 128; kol = m.any(0); s = None
    for x in range(1025):
        v = x < 1024 and kol[x]
        if v and s is None: s = x
        if not v and s is not None:
            if x - s > 12: sub = m[:, s:x]; ys = np.where(sub.any(1))[0]; sprieten.append(kk.crop((s, ys[0], x, ys[-1])))
            s = None
    print(len(sprieten), 'sprieten'); rng = np.random.default_rng(3); V = 1024; at = Image.new('RGBA', (V * 2, V * 2), (0, 0, 0, 0))
    def tint(im, kl, f):
        a = np.asarray(im, np.float32) / 255; g = a[..., :3].mean(-1, keepdims=True); a = np.concatenate([np.clip(g / .3 * (np.array(kl) / 255) * f, 0, 1), a[..., 3:]], -1); return Image.fromarray((a * 255).astype(np.uint8), 'RGBA')
    def pol(q, n, hoog, spreid, kl, kop=None, breed=1.0):
        vak = Image.new('RGBA', (V, V), (0, 0, 0, 0)); d = ImageDraw.Draw(vak)
        for i in range(n):
            sp = sprieten[rng.integers(0, len(sprieten))]; h = int(V * hoog * rng.uniform(.62, 1)); b = max(5, int(sp.width * h / sp.height * breed)); hk = rng.normal(0, 13) ; f = rng.uniform(.6, 1.15)
            t = tint(sp.resize((b, h), Image.LANCZOS), kl, f).rotate(hk, expand=True, resample=Image.BICUBIC); x = V / 2 + rng.uniform(-1, 1) * spreid * V / 2 + np.sin(np.radians(-hk)) * h / 2; vak.alpha_composite(t, (int(np.clip(x - t.width / 2, 0, V - t.width - 1)), max(0, V - t.height + 6)) if t.width < V else (0, 0))
            tx, ty = x + np.sin(np.radians(-hk)) * h * .48, V - np.cos(np.radians(hk)) * h
            if kop: kop(d, float(np.clip(tx, 30, V - 30)), max(20., ty), np.radians(-hk), f)
        at.paste(vak, ((q & 1) * V, (q >> 1) * V))
    def aar(d, x, y, a, f):
        for j in range(16):
            for s in (-1, 1): cx, cy = x + np.sin(a) * -j * 8 + s * 7 * np.cos(a), y + np.cos(a) * j * 8; c = (int(214 * f * .95), int(172 * f * .95), int(92 * f)); d.ellipse([cx - 7, cy - 9, cx + 7, cy + 9], fill=c + (255,)); d.line([cx, cy, cx + s * 14 + np.sin(a) * 30, cy - 46], fill=c + (255,), width=2)
    def bloem(d, x, y, a, f):
        c = [(214, 190, 70), (196, 70, 60), (150, 130, 200), (232, 228, 214)][rng.integers(0, 4)]
        if rng.random() < .5: [d.ellipse([x + 9 * np.cos(t) - 7, y + 9 * np.sin(t) - 7, x + 9 * np.cos(t) + 7, y + 9 * np.sin(t) + 7], fill=c + (255,)) for t in np.linspace(0, 6.28, 7)]; d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(120, 96, 40, 255))
    pol(0, 74, .93, .8, (176, 144, 78), aar, .75); pol(1, 90, .8, .7, (84, 104, 44), None, 1.0); pol(2, 80, .72, .72, (90, 108, 48), bloem, .9); pol(3, 60, .8, .8, (86, 112, 50), None, 2.0)
    a = np.asarray(at, np.float32); al = a[..., 3:] / 255; donker = np.linspace(1, .42, V)[:, None]; donker = np.concatenate([donker, donker]); a[..., :3] *= donker[..., None]
    # Kleur uitsmeren achter de alfa.
    rgb = Image.fromarray(np.where(al > .02, a[..., :3], 0).astype(np.uint8)); w_ = Image.fromarray((al[..., 0] > .02).astype(np.uint8) * 255); br, bw = [np.asarray(q.filter(ImageFilter.GaussianBlur(14)), np.float32) for q in (rgb, w_)]
    vul = br / np.maximum(bw[..., None] / 255, .02); a[..., :3] = np.where(al > .5, a[..., :3], np.clip(vul, 0, 255)); Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').resize((1024, 1024), Image.LANCZOS).save(f'{W}/lagen2/kruid-k.png')
    n = np.zeros((1024, 1024, 4), np.uint8); n[...] = (128, 200, 220, 235); Image.fromarray(n, 'RGBA').save(f'{W}/lagen2/kruid-n.png')
