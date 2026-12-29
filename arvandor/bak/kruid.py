"""Atlas met staand graan, hoog weidegras, bloemenweide en riet. Elke plant wordt spriet voor spriet getekend, van achter naar
voren, op vier keer de eindmaat. Gebruik: python3 bak/kruid.py <werkmap>  → lagen2/kruid-{k,n}.png"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W = sys.argv[1]; V, SS = 512, 4; rng = np.random.default_rng(12)
U = rng.uniform
class Vak:
    def __init__(s, b, h): s.b, s.h, s.im = b, h, Image.new('RGBA', (V * SS, V * SS), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im)
    def px(s, p): return (p[0] / s.b + .5) * V * SS, (1 - p[1] / s.h) * V * SS
    def strook(s, P, br, kl, licht=1., rond=.28):
        """Lint langs punten P (m) met breedte br(t) en kleur kl(t); de ene helft ligt in het licht."""
        P = np.asarray(P, float); n = len(P); T = np.gradient(P, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); N = np.stack([-T[:, 1], T[:, 0]], 1); t = np.linspace(0, 1, n); B = np.array([br(x) for x in t]) / 2
        for i in range(n - 1):
            c = np.array(kl(t[i])) * licht
            for a, b, f in ((-1, -.2, 1 - rond), (-.2, .35, 1), (.35, 1, 1 + rond * .7)):
                q = [P[i] + N[i] * B[i] * a, P[i] + N[i] * B[i] * b, P[i + 1] + N[i + 1] * B[i + 1] * b, P[i + 1] + N[i + 1] * B[i + 1] * a]; s.d.polygon([s.px(x) for x in q], fill=tuple(int(np.clip(v * f, 0, 255)) for v in c) + (255,))
    def ovaal(s, p, a, b, hoek, kl):
        w = np.linspace(0, 2 * np.pi, 14); c, q = np.cos(hoek), np.sin(hoek); s.d.polygon([s.px((p[0] + np.cos(x) * a * c - np.sin(x) * b * q, p[1] + np.cos(x) * a * q + np.sin(x) * b * c)) for x in w], fill=tuple(int(np.clip(v, 0, 255)) for v in kl) + (255,))
    def klaar(s): return s.im.resize((V, V), Image.LANCZOS)
def boog(x, h, hel, door, n=12, y0=-.02):
    """Halm vanaf x: helling hel, daarbovenop doorbuigen."""
    t = np.linspace(0, 1, n); return np.stack([x + hel * h * t + door * h * t ** 2.6, y0 + h * t * (1 - .18 * abs(door) * t ** 2)], 1)
def meng(a, b): a, b = np.array(a, float), np.array(b, float); return lambda t: a + (b - a) * t
plek = lambda b: float(np.clip(rng.normal(0, .3), -.8, .8)) * b / 2 if U() < .5 else U(-.78, .78) * b / 2

def graan():
    v = Vak(1.5, 1.2); n = 128
    for i in range(n):
        z = i / n; l = .5 + .55 * z; x = plek(v.b) * .92; h = U(.74, .98); hel = rng.normal(0, .05) + x * .12; door = rng.normal(0, .07); P = boog(x, h, hel, door); g = U(.86, 1.1)
        v.strook(P, lambda t: .0082 - .003 * t, meng((132 * g, 112 * g, 62 * g), (196 * g, 164 * g, 94 * g)), l * .95)
        for q in range(rng.integers(1, 3)): # dor blad dat van de halm valt
            t0 = U(.25, .72); p = P[int(t0 * 11)]; r = rng.choice([-1, 1]); L = U(.14, .26); t = np.linspace(0, 1, 8); v.strook(np.stack([p[0] + r * L * t * U(.35, .7), p[1] + L * (.95 * t - U(.5, 1.2) * t ** 2.4)], 1), lambda t: .013 * (1 - t) ** .6 * min(1, t * 6 + .3), meng((168 * g, 138 * g, 78 * g), (188 * g, 156 * g, 92 * g)), l)
        # Aar: korrels om en om langs een licht gebogen spil, met naalden.
        e, r = P[-1], P[-1] - P[-2]; a = np.arctan2(r[1], r[0]) + rng.normal(0, .1); L = U(.095, .13); krom = rng.normal(0, .5) - .4 * np.sign(hel + door)
        for k in range(11):
            f = k / 10; b = a + krom * f * .6; m = e + np.array([np.cos(b), np.sin(b)]) * L * f; d = .0105 * (1 - .45 * abs(f - .35) * 1.4)
            for s in (-1, 1):
                na = b + s * .33; q = m + np.array([-np.sin(b), np.cos(b)]) * s * d * .75; s2 = 1.06 if s > 0 else .8; v.d.line([v.px(q), v.px(q + np.array([np.cos(na), np.sin(na)]) * U(.05, .085))], fill=tuple(int(c * l * g) for c in (206, 172, 104)) + (255,), width=2)
                v.ovaal(q, .0115, .0062, na, np.array((214, 174, 98)) * l * g * s2 * U(.88, 1.1))
    return v.klaar()
def gras():
    v = Vak(1.2, .9); n = 210
    for i in range(n):
        z = i / n; l = .5 + .55 * z; x = plek(v.b); pluim = U() < .2; h = U(.6, .84) if pluim else U(.26, .66); hel = rng.normal(0, .16) + x * .25; door = rng.normal(0, .3) + x * .3; P = boog(x, h, hel, door * (.5 if pluim else 1)); g = U(.82, 1.12); dor = U() < .14
        A, B = ((60, 78, 30), (118, 138, 58)) if not dor else ((104, 92, 48), (170, 148, 88))
        if not pluim: v.strook(P, lambda t, w=U(.0065, .0125): w * (1 - t) ** .7, meng(np.array(A) * g, np.array(B) * g), l); continue
        v.strook(P, lambda t: .0046, meng((78 * g, 92 * g, 38 * g), (150 * g, 142 * g, 82 * g)), l); a = np.arctan2(*(P[-1] - P[-2])[::-1])
        for k in range(46): f = U() ** .8; m = P[-1] - (P[-1] - P[-4]) * f * 1.05; s = U(-1, 1); q = m + np.array([-np.sin(a), np.cos(a)]) * s * .017 * (1.15 - abs(f - .5)); v.ovaal(q, .0062, .0026, a + s * .6, np.array((158, 138, 92)) * l * g * U(.75, 1.15))
    return v.klaar()
def bloem():
    v = Vak(1.2, .75); n = 190; kop = []
    for i in range(n):
        z = i / n; l = .5 + .55 * z; x = plek(v.b); b = i % 5 == 0; h = U(.36, .64) if b else U(.16, .46); hel = rng.normal(0, .12) + x * .12; door = rng.normal(0, .15 if b else .3); P = boog(x, h, hel, door); g = U(.82, 1.12)
        v.strook(P, (lambda t: .005) if b else (lambda t, w=U(.0065, .0125): w * (1 - t) ** .7), meng((58 * g, 78 * g, 30 * g), (108 * g, 132 * g, 54 * g)), l)
        if b: # margriet, iets naar ons toe gekanteld; de kleur van de blaadjes kiest de videokaart
            p = P[-1]; R = U(.017, .027); kn = U(.4, .95); a0 = U(0, 1); hh = rng.normal(0, .3)
            for k in range(13): w = a0 + k / 13 * 2 * np.pi; r = np.array([np.cos(w), np.sin(w) * kn]); c, s = np.cos(hh), np.sin(hh); r = np.array([r[0] * c - r[1] * s, r[0] * s + r[1] * c]); v.ovaal(p + r * R * .62, R * .46, R * .2, np.arctan2(r[1], r[0]), np.array((236, 236, 232)) * (.62 + .4 * l) * U(.88, 1.03))
            v.ovaal(p, R * .3, R * .3 * kn, hh, np.array((222, 172, 40)) * (.62 + .4 * l))
    return v.klaar()
def riet():
    v = Vak(1.7, 2.5); n = 58
    for i in range(n):
        z = i / n; l = .48 + .57 * z; x = plek(v.b) * .92; h = U(1.35, 2.2); hel = rng.normal(0, .045) + x * .05; door = rng.normal(0, .07); P = boog(x, h, hel, door, 16); g = U(.84, 1.12); dor = U() < .25; A, B = ((88, 98, 50), (132, 134, 74)) if not dor else ((140, 120, 76), (178, 154, 100))
        v.strook(P, lambda t: .016 - .008 * t, meng(np.array(A) * g, np.array(B) * g), l)
        for q in range(rng.integers(5, 9)):
            t0 = U(.18, .92); p = P[int(t0 * 15)]; r = rng.choice([-1, 1]); L = U(.3, .56); t = np.linspace(0, 1, 12); hoek = U(.8, 1.36); zak = U(.15, .85); v.strook(np.stack([p[0] + r * L * np.cos(hoek) * t * (1 + .35 * t), p[1] + L * (np.sin(hoek) * t - zak * t ** 2.2)], 1), lambda t: .032 * (1 - t) ** .75 * min(1, t * 5 + .35), meng(np.array(A) * g * .95, np.array(B) * g * 1.02), l * U(.85, 1.08))
        if U() < .72:
            e, kant = P[-1], np.sign(rng.normal(0, 1) + .8); H = U(.17, .28)
            for k in range(70): f = U(); m = e + np.array([door * .1 * f, -H * .25 + H * f]); L = U(.03, .085) * (1.15 - f); a = np.pi / 2 - kant * U(.15, 1.5) * (1 - f * .4); q = m + np.array([np.cos(a), np.sin(a)]) * L; q[1] -= L * .35; v.d.line([v.px(m), v.px(q)], fill=tuple(int(c * l * g * U(.8, 1.15)) for c in (124, 98, 78)) + (255,), width=5)
    return v.klaar()
at = Image.new('RGBA', (V * 2, V * 2)); [at.paste(f(), ((q & 1) * V, (q >> 1) * V)) for q, f in enumerate((graan, gras, bloem, riet))]
a = np.asarray(at, np.float32).copy(); al = a[..., 3] / 255; donker = np.interp(np.linspace(1, 0, V), [0, .35, 1], [.38, .78, 1.02]); a[..., :3] *= np.concatenate([donker, donker])[:, None, None]
# Kleur uitsmeren achter de dekking, per vak.
rgb = np.where(al[..., None] > .3, a[..., :3], 0); w = (al > .3).astype(np.float32); vol = rgb.copy(); vw = w.copy()
for r in (2, 6, 18, 60):
    q = np.stack([np.asarray(Image.fromarray(np.clip(vol[..., i], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) for i in range(3)], -1); bw = np.asarray(Image.fromarray((vw * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255; nw = (vw < .02) & (bw > .02); vol[nw] = q[nw] / bw[nw][..., None]; vw[nw] = 1
a[..., :3] = vol; Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').save(f'{W}/lagen2/kruid-k.png')
n = np.zeros((V * 2, V * 2, 4), np.uint8); n[...] = (128, 200, 220, 235); Image.fromarray(n, 'RGBA').save(f'{W}/lagen2/kruid-n.png')
