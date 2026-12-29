"""
Texturen bakken voor Arvandor (offline; de uitkomst staat in public/bak/tex).

Bronnen: CC0-fotoscans van Poly Haven en ambientCG (zie BRONNEN.md), plus twee zelf getekende
atlassen (ramen/deuren en stoffen). Elke laag wordt op het palet van het spel gebracht: vaste
gemiddelde kleur en verzadiging, zodat steen, hout, daken en grond samen onder hetzelfde licht
kloppen. Occlusie zit in de kleur gebakken; de normaalkaart bewaart alleen X en Y.

Gebruik: python3 bak/texturen.py <werkmap>   → schrijft <werkmap>/lagen/NN-naam-{k,n}.png (1024)
Daarna:  node bak/ktx.mjs <werkmap>          → KTX2 (ETC1S) in 1024 en 512
"""
import sys, os, io, json, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W = sys.argv[1]; N = 1024
os.makedirs(f'{W}/bron', exist_ok=True); os.makedirs(f'{W}/lagen', exist_ok=True)

# naam, bron, gemiddelde kleur (sRGB 0-255), verzadiging, contrast, normaalsterkte
LAGEN = [
  ('leien',     'ph:roof_slates_02',            (104,  92,  80), 0.80, 1.15, 1.0),
  ('pannen',    'ph:roof_tiles_14',             (104,  80,  62), 0.90, 1.05, 1.0),
  ('rood',      'ph:clay_roof_tiles_03',        (124,  80,  62), 0.62, 1.25, 1.2),
  ('lei',       'ph:roof_slates_03',            ( 84,  90, 100), 0.80, 1.20, 1.0),
  ('riet',      'ph:reed_roof_04',              (130, 110,  78), 0.75, 1.15, 1.2),
  ('breuk',     'ph:castle_wall_slates',        (138, 128, 113), 0.75, 1.05, 1.0),
  ('blok',      'ph:white_sandstone_blocks_02', (152, 143, 127), 0.80, 1.20, 1.2),
  ('veld',      'ph:castle_wall_varriation',    (112, 107,  95), 0.75, 1.05, 1.0),
  ('baksteen',  'ph:castle_brick_02_red',       (122,  90,  76), 0.50, 1.05, 1.1),
  ('pleister',  'ph:clay_plaster',              (188, 174, 148), 0.60, 1.10, 1.0),
  ('balk',      'ph:rough_wood',                ( 78,  62,  48), 0.90, 1.10, 1.0),
  ('plank',     'ph:old_planks_02',             (104,  86,  68), 0.90, 1.10, 1.0),
  ('plankgrijs','ph:brown_planks_03',           ( 98,  92,  84), 0.80, 1.10, 1.0),
  ('schors',    'ph:bark_brown_02',             ( 82,  70,  56), 0.80, 1.05, 1.0),
  ('ramen',     'eigen:ramen', None, 1, 1, 1),
  ('stof',      'eigen:stof',  None, 1, 1, 1),
  ('gras',      'acg:Grass004',                 ( 88, 100,  46), 0.85, 0.95, 0.9),
  ('weide',     'acg:Ground037',                (116, 112,  64), 0.85, 1.00, 1.0),
  ('bos',       'ph:leaves_forest_ground',      ( 82,  73,  49), 0.48, 0.95, 1.0),
  ('aarde',     'ph:dirt',                      (112,  94,  70), 0.85, 1.30, 1.2),
  ('rots',      'ph:rock_face_03',              (124, 114, 100), 0.55, 1.15, 1.2),
  ('kassei',    'ph:cobblestone_05',            (112, 105,  94), 0.70, 1.15, 1.2),
  ('akker',     'ph:farm_soil',                 ( 88,  68,  48), 0.90, 1.00, 1.0),
  ('grind',     'ph:rocky_trail',               (136, 122, 100), 0.75, 1.00, 1.0),
  ('vakwerk',   'eigen:vakwerk', None, 1, 1, 1),
  ('ver',       'eigen:ver', None, 1, 1, 1),
  ('kiezel',    'ph:ganges_river_pebbles',      (120, 112,  98), 0.70, 1.00, 1.1),
]

def haal(url, pad):
    if os.path.exists(pad) and os.path.getsize(pad) > 1000: return pad
    r = urllib.request.Request(url, headers={'User-Agent': 'arvandor-texturenbak/1.0'})
    data = urllib.request.urlopen(r, timeout=90).read()
    open(pad, 'wb').write(data); return pad

# Bovenrand met nok eruit snijden (deel van de hoogte); de naad valt op een rij en krijgt een korte overvloeiing.
SNIJ = {'lei': .095, 'riet': .16}
def snijd(a, f):
    t = int(N * f); d = 26 if f < .12 else 150; b = a[t:].copy()
    w = np.linspace(0, 1, d)[:, None, None] if a.ndim == 3 else np.linspace(0, 1, d)[:, None]
    b[-d:] = b[-d:] * (1 - w) + a[t - d:t] * w
    kan = [Image.fromarray(b[..., i]) for i in range(b.shape[2])] if b.ndim == 3 else [Image.fromarray(b)]
    uit = [np.asarray(x.resize((N, N), Image.BICUBIC), np.float32) for x in kan]
    return np.stack(uit, -1) if b.ndim == 3 else uit[0]

def bron(naam):
    """Geeft (kleur, normaal, occlusie) als float-arrays 1024x1024."""
    soort, id_ = naam.split(':')
    if soort == 'ph':
        lijst = f'{W}/bron/{id_}.json'
        haal(f'https://api.polyhaven.com/files/{id_}', lijst)
        d = json.load(open(lijst))
        def f(*namen):
            for nm in namen:
                if nm in d: return haal(d[nm]['1k']['jpg']['url'], f'{W}/bron/{id_}_{nm}.jpg')
            return None
        k = f('Diffuse', 'diffuse', 'col_01', 'Color', 'coll1'); n = f('nor_gl'); a = f('AO', 'ao')
        if k is None: raise SystemExit(f'{id_}: geen kleurkaart in {list(d)}')
    else:
        import zipfile
        z = haal(f'https://ambientcg.com/get?file={id_}_1K-JPG.zip', f'{W}/bron/{id_}.zip')
        zf = zipfile.ZipFile(z)
        def g(s):
            m = [x for x in zf.namelist() if x.endswith(f'_{s}.jpg')]
            return io.BytesIO(zf.read(m[0])) if m else None
        k, n, a = g('Color'), g('NormalGL'), g('AmbientOcclusion')
    laad = lambda x, m: np.asarray(Image.open(x).convert(m).resize((N, N), Image.LANCZOS), np.float32) / 255
    return laad(k, 'RGB'), laad(n, 'RGB'), (laad(a, 'L') if a is not None else np.ones((N, N), np.float32))

lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)

def opslaan(i, naam, kleur, nor):
    Image.fromarray((np.clip(kleur, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{W}/lagen/{i:02d}-{naam}-k.png')
    # X in RGB, Y in alfa: ETC1S comprimeert die twee los van elkaar (geen kruisruis).
    x, y = nor[..., 0], nor[..., 1]
    rgba = np.stack([x, x, x, y], -1)
    Image.fromarray((np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{W}/lagen/{i:02d}-{naam}-n.png')

def vlak_maken(k, sterkte=.65):
    """Grote helderheidsverschillen dempen, anders zie je de herhaling van ver."""
    im = Image.fromarray((np.clip(k, 0, 1) * 255).astype(np.uint8))
    t = Image.new('RGB', (N * 3, N * 3)); [t.paste(im, (a * N, b * N)) for a in range(3) for b in range(3)]
    laag = np.asarray(t.resize((192 * 3, 192 * 3), Image.BOX).filter(ImageFilter.GaussianBlur(26)).crop((192, 192, 384, 384)).resize((N, N), Image.BICUBIC), np.float32) / 255
    return k * (1 - sterkte + sterkte * k.mean((0, 1)) / np.maximum(laag, .02))

def bewerk(i):
    naam, br, doel, sat, con, ns = LAGEN[i]
    k, n, a = bron(br)
    if naam in SNIJ: k, n, a = (snijd(x, SNIJ[naam]) for x in (k, n, a))
    k = vlak_maken(k)
    if naam == 'riet': r = k.mean((1, 2)); r = np.convolve(np.concatenate([r, r, r]), np.ones(41) / 41, 'same')[N:2 * N]; k = k * (r.mean() / r)[:, None, None]  # geen banen: elke rij even licht
    if naam == 'baksteen': m = k.max(-1, keepdims=True); t = m.mean() * 1.35; k = np.where(m > t, k * (t + (m - t) * .3) / np.maximum(m, .01), k)  # witte stenen vallen op in de herhaling
    k = lin(k) * (0.35 + 0.65 * a[..., None])
    grijs = (k * [.2126, .7152, .0722]).sum(-1, keepdims=True)
    k = grijs + (k - grijs) * sat
    # Contrast rond het gemiddelde (in log), dan naar de doelkleur schalen.
    m = np.maximum(k, 1e-4); lg = np.log(m); k = np.exp(lg.mean((0, 1)) + (lg - lg.mean((0, 1))) * con)
    doelL = lin(np.array(doel, np.float32) / 255)
    k = k * (0.25 * doelL.mean() / k.mean() + 0.75 * doelL / k.mean((0, 1)))
    # Zachte schouder, zodat uitschieters niet uitbijten.
    k = np.where(k > .5, .5 + (k - .5) / (1 + (k - .5) * 1.6), k)
    v = n * 2 - 1; v[..., :2] *= ns; v /= np.linalg.norm(v, axis=-1, keepdims=True)
    opslaan(i, naam, srgb(k), v * .5 + .5)
    return naam

# ─── Eigen atlassen ───────────────────────────────────────────────────────────────────────
rng = np.random.default_rng(7)
def ruis(schaal, f=N):
    r = rng.random((max(2, f // schaal), max(2, f // schaal))).astype(np.float32)
    return np.asarray(Image.fromarray((r * 255).astype(np.uint8)).resize((f, f), Image.BICUBIC), np.float32) / 255

def hoogte_naar_normaal(h, s):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * s
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5

def ramen():
    """
    4 x 4 vakken van 256: glas is het enige met meer blauw dan rood; daaraan herkent de shader
    het glas (spiegeling overdag, kaarslicht 's nachts).
    rij 0: ruitjesraam, kruisraam, luiken open, luiken dicht
    rij 1: gotisch raam, roosvenster, schietgat, winkelopening
    rij 2: plankendeur, deur met beslag, poortdeuren, valhek
    rij 3: uithangbord, kratkop, wagenwiel, hek/trellis
    """
    S = 4; V = 256 * S
    k = Image.new('RGB', (V * 4, V * 4), (70, 56, 44)); h = Image.new('L', (V * 4, V * 4), 128)
    dk, dh = ImageDraw.Draw(k), ImageDraw.Draw(h)
    HOUT, DHOUT, STEEN, LOOD = (84, 66, 50), (58, 45, 34), (150, 141, 126), (62, 58, 54)
    def glas(): b = rng.integers(0, 26); return (34 + b // 2, 44 + b, 58 + int(b * 1.3))
    def R(vx, vy, x0, y0, x1, y1, c, hh): 
        o = (vx * V, vy * V); q = [o[0] + x0 * V, o[1] + y0 * V, o[0] + x1 * V, o[1] + y1 * V]
        dk.rectangle(q, fill=c); dh.rectangle(q, fill=hh)
    def P(vx, vy, pts, c, hh):
        q = [(vx * V + x * V, vy * V + y * V) for x, y in pts]; dk.polygon(q, fill=c); dh.polygon(q, fill=hh)
    def L(vx, vy, a, b, w, c, hh):
        q = [(vx * V + a[0] * V, vy * V + a[1] * V), (vx * V + b[0] * V, vy * V + b[1] * V)]
        dk.line(q, fill=c, width=int(w * V)); dh.line(q, fill=hh, width=int(w * V))
    def E(vx, vy, cx, cy, r, c, hh, w=None):
        q = [vx * V + (cx - r) * V, vy * V + (cy - r) * V, vx * V + (cx + r) * V, vy * V + (cy + r) * V]
        if w: dk.ellipse(q, outline=c, width=int(w * V)); dh.ellipse(q, outline=hh, width=int(w * V))
        else: dk.ellipse(q, fill=c); dh.ellipse(q, fill=hh)
    def ruit(vx, vy, x0, y0, x1, y1, n=5):
        # Glas-in-lood in ruitvorm: elk ruitje een eigen tint.
        R(vx, vy, x0, y0, x1, y1, glas(), 60)
        d = (x1 - x0) / n
        for i in range(-n * 2, n * 3):
            for j in range(0, int((y1 - y0) / d) + 2):
                cx, cy = x0 + i * d + (j % 2) * d / 2, y0 + j * d / 2
                pts = [(cx, cy - d / 2), (cx + d / 2, cy), (cx, cy + d / 2), (cx - d / 2, cy)]
                if all(x0 <= x <= x1 and y0 <= y <= y1 for x, y in pts): P(vx, vy, pts, glas(), 60 + int(rng.integers(0, 10)))
        for i in range(-n * 3, n * 3):
            for s in (1, -1):
                pts = []
                for t in np.linspace(0, y1 - y0, 40):
                    x = x0 + i * d + s * t; pts.append((x, y0 + t))
                seg = [p for p in pts if x0 <= p[0] <= x1]
                if len(seg) > 1: L(vx, vy, seg[0], seg[-1], .006, LOOD, 90)
    def planken(vx, vy, x0, y0, x1, y1, n, c, hh=140):
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            f = .82 + .36 * rng.random(); R(vx, vy, a, y0, b - .008, y1, tuple(int(q * f) for q in c), hh); R(vx, vy, b - .008, y0, b, y1, (26, 20, 15), 70)
    # rij 0
    R(0, 0, .06, .04, .94, .96, HOUT, 190); ruit(0, 0, .13, .1, .47, .9, 4); ruit(0, 0, .53, .1, .87, .9, 4)
    R(1, 0, .04, .03, .96, .97, STEEN, 200); 
    for x0, x1 in ((.12, .46), (.54, .88)):
        for y0, y1 in ((.1, .4), (.48, .9)):
            R(1, 0, x0, y0, x1, y1, glas(), 60)
            for a in np.linspace(x0, x1, 5): L(1, 0, (a, y0), (a, y1), .008, LOOD, 95)
            for b in np.linspace(y0, y1, 5): L(1, 0, (x0, b), (x1, b), .008, LOOD, 95)
    planken(2, 0, 0, .06, .24, .94, 3, (74, 82, 66), 200); planken(2, 0, .76, .06, 1, .94, 3, (74, 82, 66), 200)
    R(2, 0, .25, .05, .75, .95, HOUT, 180); ruit(2, 0, .3, .11, .7, .89, 4); L(2, 0, (.5, .1), (.5, .9), .02, HOUT, 175)
    planken(3, 0, .06, .05, .94, .95, 7, (82, 72, 58), 170)
    for y in (.2, .8): R(3, 0, .06, y - .03, .94, y + .03, DHOUT, 210)
    # rij 1
    def boog(vx, vy, cx, b, y0, y1, c, hh):
        pts = [(cx - b, y1)]
        for t in np.linspace(0, 1, 14): pts.append((cx - b + b * (1 - np.cos(t * np.pi / 2)), y0 + (.34) * (1 - np.sin(t * np.pi / 2) ** .9)))
        for t in np.linspace(1, 0, 14): pts.append((cx + b - b * (1 - np.cos(t * np.pi / 2)), y0 + (.34) * (1 - np.sin(t * np.pi / 2) ** .9)))
        pts.append((cx + b, y1)); P(vx, vy, pts, c, hh)
    boog(0, 1, .5, .46, .02, .98, STEEN, 210); boog(0, 1, .5, .37, .1, .92, glas(), 60)
    for i in range(120):
        x, y = .15 + .7 * rng.random(), .2 + .7 * rng.random(); c = [(46, 60, 96), (70, 40, 92), (40, 78, 92), (54, 66, 110)][rng.integers(0, 4)]
        if abs(x - .5) < .33: P(0, 1, [(x, y - .035), (x + .03, y), (x, y + .035), (x - .03, y)], c, 62)
    for x in (.32, .5, .68): L(0, 1, (x, .3), (x, .93), .028, STEEN, 180)
    E(0, 1, .5, .27, .1, STEEN, 180, .025)
    for y in (.5, .7): L(0, 1, (.14, y), (.86, y), .012, LOOD, 100)
    R(1, 1, 0, 0, 1, 1, STEEN, 150); E(1, 1, .5, .5, .47, (166, 156, 140), 215); E(1, 1, .5, .5, .4, glas(), 60)
    for i in range(160):
        a, r = rng.random() * 6.283, .1 + .28 * rng.random(); c = [(46, 60, 106), (78, 40, 98), (40, 78, 92)][rng.integers(0, 3)]
        E(1, 1, .5 + np.cos(a) * r, .5 + np.sin(a) * r, .022, c, 62)
    for i in range(12): a = i / 12 * 6.283; L(1, 1, (.5, .5), (.5 + .42 * np.cos(a), .5 + .42 * np.sin(a)), .022, STEEN, 185)
    E(1, 1, .5, .5, .11, STEEN, 185, .03); E(1, 1, .5, .5, .26, STEEN, 185, .022)
    R(2, 1, 0, 0, 1, 1, STEEN, 170); R(2, 1, .3, .06, .7, .94, (128, 119, 106), 130); R(2, 1, .43, .12, .57, .88, (14, 13, 12), 20); R(2, 1, .34, .46, .66, .54, (14, 13, 12), 20)
    R(3, 1, 0, 0, 1, 1, DHOUT, 200); R(3, 1, .05, .05, .95, .95, (22, 18, 15), 30)
    for i in range(40): x, y = .1 + .8 * rng.random(), .5 + .4 * rng.random(); E(3, 1, x, y, .02 + .03 * rng.random(), [(92, 58, 34), (110, 84, 40), (66, 72, 40), (86, 44, 36)][rng.integers(0, 4)], 60)
    R(3, 1, .05, .5, .95, .53, HOUT, 90)
    # rij 2
    planken(0, 2, .06, .03, .94, 1, 6, (92, 70, 50)); [R(0, 2, .06, y, .94, y + .05, DHOUT, 175) for y in (.18, .78)]; E(0, 2, .82, .52, .035, (40, 38, 36), 215)
    R(1, 2, 0, 0, 1, 1, STEEN, 200); planken(1, 2, .1, .08, .9, 1, 6, (78, 56, 40)); 
    for y in (.24, .56, .86):
        R(1, 2, .1, y - .02, .8, y + .02, (44, 42, 40), 200)
        for x in np.linspace(.16, .76, 7): E(1, 2, x, y, .014, (70, 67, 63), 235)
    E(1, 2, .8, .55, .05, (60, 56, 50), 225, .016)
    planken(2, 2, 0, 0, 1, 1, 12, (80, 60, 44))
    for y in (.12, .37, .62, .87):
        R(2, 2, 0, y - .025, 1, y + .025, (48, 45, 42), 205)
        for x in np.linspace(.04, .96, 13): E(2, 2, x, y, .013, (78, 74, 68), 240)
    R(2, 2, .494, 0, .506, 1, (16, 13, 11), 30)
    R(3, 2, 0, 0, 1, 1, (18, 16, 14), 20)
    for i in range(7): R(3, 2, i / 7 + .045, 0, i / 7 + .1, 1, (66, 62, 57), 190)
    for i in range(6): R(3, 2, 0, i / 6 + .055, 1, i / 6 + .1, (72, 68, 62), 210)
    # rij 3
    R(0, 3, .02, .1, .98, .9, DHOUT, 200); R(0, 3, .07, .16, .93, .84, (146, 118, 72), 170); E(0, 3, .5, .5, .22, (96, 40, 32), 190); E(0, 3, .5, .5, .13, (190, 158, 84), 205)
    planken(1, 3, 0, 0, 1, 1, 5, (112, 90, 64)); [R(1, 3, a, 0, a + .1, 1, (92, 72, 50), 190) for a in (0, .9)]; [R(1, 3, 0, a, 1, a + .1, (92, 72, 50), 190) for a in (0, .9)]; L(1, 3, (.06, .94), (.94, .06), .09, (88, 69, 48), 185)
    R(2, 3, 0, 0, 1, 1, (30, 25, 20), 30); E(2, 3, .5, .5, .48, HOUT, 200, .1); E(2, 3, .5, .5, .12, HOUT, 215)
    for i in range(10): a = i / 10 * 6.283; L(2, 3, (.5, .5), (.5 + .42 * np.cos(a), .5 + .42 * np.sin(a)), .045, HOUT, 190)
    planken(3, 3, 0, 0, 1, 1, 9, (90, 76, 58), 150)
    k = np.asarray(k.resize((N, N), Image.LANCZOS), np.float32) / 255
    hh = np.asarray(h.filter(ImageFilter.GaussianBlur(3)).resize((N, N), Image.LANCZOS), np.float32) / 255
    vuil = .78 + .3 * ruis(6) + .12 * ruis(40)
    glasm = (k[..., 2] > k[..., 0] + .02)[..., None]
    # Schaduw in de diepte (occlusie uit het hoogteverschil met de omgeving).
    omg = np.asarray(Image.fromarray((hh * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), np.float32) / 255
    occ = np.clip(1 - (omg - hh) * 1.5, .35, 1.05)
    k = np.where(glasm, k * occ[..., None], k * (vuil * occ)[..., None])
    return k, hoogte_naar_normaal(hh + .015 * ruis(3), 5)

def stof():
    """8 x 8 vakken van 128. Rij 0-1: markiezen en doeken (2 vakken breed); rest effen kleuren met weefsel."""
    k = np.zeros((N, N, 3), np.float32); c = N // 8
    def vul(x, y, b, h, kl): k[y * c:(y + h) * c, x * c:(x + b) * c] = np.array(kl, np.float32) / 255
    streep = [((150, 58, 46), (206, 194, 168)), ((52, 74, 108), (204, 194, 170)), ((74, 92, 58), (204, 196, 168)), ((186, 172, 142), (206, 196, 170))]
    for i, (a, b) in enumerate(streep):
        for s in range(8): vul(i * 2, 0, 2, 2, a) if s == 0 else None
        for s in range(8):
            x0 = i * 2 * c + s * (2 * c // 8); k[0:2 * c, x0:x0 + 2 * c // 8] = np.array(a if s % 2 else b, np.float32) / 255
    effen = [
      (208, 164, 132), (168, 118, 86), (120, 78, 52), (62, 44, 32), (150, 116, 70), (92, 88, 84), (226, 218, 202), (236, 232, 224),
      (242, 242, 240), (222, 222, 220), (196, 196, 194), (160, 160, 158), (120, 120, 118), (84, 84, 82), (52, 50, 48), (28, 27, 26),
      (126, 34, 32), (36, 62, 112), (196, 152, 60), (60, 84, 52), (88, 52, 92), (170, 88, 40), (64, 96, 104), (112, 84, 58),
      (118, 120, 126), (164, 166, 172), (74, 76, 82), (140, 104, 52), (204, 176, 98), (178, 148, 84), (96, 112, 54), (62, 78, 40),
      (120, 44, 40), (148, 74, 48), (96, 60, 44), (188, 172, 140), (150, 134, 104), (108, 96, 76), (206, 120, 52), (138, 152, 80),
      (220, 206, 170), (70, 54, 40), (100, 78, 56), (134, 108, 78), (54, 60, 66), (86, 96, 104), (180, 60, 44), (230, 196, 110)]
    for i, e in enumerate(effen): vul(i % 8, 2 + i // 8, 1, 1, e)
    yy, xx = np.mgrid[0:N, 0:N]
    weef = .5 + .25 * np.sin(xx * np.pi / 2) + .25 * np.sin(yy * np.pi / 2)
    k *= (.86 + .1 * weef + .12 * ruis(5) + .06 * ruis(32))[..., None]
    return k, hoogte_naar_normaal(weef * .25 + ruis(4) * .2, 1.2)

def lees(i):
    n = LAGEN[i][0]; k = np.asarray(Image.open(f'{W}/lagen/{i:02d}-{n}-k.png').convert('RGB'), np.float32) / 255
    a = np.asarray(Image.open(f'{W}/lagen/{i:02d}-{n}-n.png'), np.float32) / 255
    return k, np.stack([a[..., 0], a[..., 3]], -1)
def nr(naam): return [x[0] for x in LAGEN].index(naam)

def vakwerk():
    """4 vakken van 1,5 m breed en 2 verdiepingen van 2,8 m: pleister tussen eiken balken (herhaalt zich)."""
    pk, pn = lees(nr('pleister')); bk, bn = lees(nr('balk'))
    m = Image.new('L', (N, N), 0); hoek = Image.new('F', (N, N), 0); d = ImageDraw.Draw(m); dh = ImageDraw.Draw(hoek)
    sx, sy = N / 6.0, N / 5.6; id_ = [0]
    def balk(x0, y0, x1, y1, b):
        a = np.arctan2((y1 - y0), (x1 - x0)); L = np.hypot(x1 - x0, y1 - y0); nx, ny = -np.sin(a) * b / 2, np.cos(a) * b / 2; id_[0] += 1
        for ox in (-6, 0, 6):
            for oy in (-5.6, 0, 5.6):
                q = [((x + ox) * sx, N - (y + oy) * sy) for x, y in ((x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny))]
                d.polygon(q, fill=255); dh.polygon(q, fill=float(a + id_[0] * 10))
    for v in range(2):
        y = v * 2.8
        soorten = ['kruis', 'leeg', 'K', 'leeg'] if v == 0 else ['leeg', 'V', 'leeg', 'schuin']
        for i, so in enumerate(soorten):
            x = i * 1.5
            if so == 'kruis': balk(x, y + .1, x + 1.5, y + 2.7, .15); balk(x + 1.5, y + .1, x, y + 2.7, .15)
            if so == 'K': balk(x + .05, y + 1.35, x + 1.45, y + 2.65, .15); balk(x + .05, y + 1.35, x + 1.45, y + .15, .15)
            if so == 'V': balk(x, y + .1, x + .75, y + 1.3, .14); balk(x + 1.5, y + .1, x + .75, y + 1.3, .14)
            if so == 'schuin': balk(x, y + .1, x + 1.5, y + 2.65, .16)
            balk(x, y + 1.35, x + 1.5, y + 1.35, .13)
            balk(x, y, x, y + 2.8, .19)
        balk(0, y + .1, 6, y + .1, .22); balk(0, y + 2.68, 6, y + 2.68, .2)
    ruw = np.asarray(m.filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
    kr = ruis(24) * 6 - 3; yy, xx = np.mgrid[0:N, 0:N]
    M = np.clip((ruw - .5) * 3 + .5, 0, 1)
    ang = np.asarray(hoek, np.float32)
    # Balktextuur draaien zodat de nerf met elke balk meeloopt.
    a = np.mod(ang, 10); a = np.where(a > 5, a - 10, a); ii = np.floor(ang / 10)
    u = xx / sx; v = (N - yy) / sy
    langs = u * np.cos(a) + v * np.sin(a); dwars = -u * np.sin(a) + v * np.cos(a)
    tx = np.mod((dwars * 1.1 + ii * .37) * N, N - 1).astype(int); ty = np.mod((langs * .45 + ii * .21) * N, N - 1).astype(int)
    hk, hn = bk[ty, tx], bn[ty, tx]
    # Occlusie op het pleister vlak naast de balken, en een lichte verkleuring.
    zacht = np.asarray(Image.fromarray((M * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), np.float32) / 255
    rand = np.asarray(Image.fromarray((M * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.5)), np.float32) / 255
    p2 = pk * (1 - .5 * zacht)[..., None]
    k = p2 * (1 - M[..., None]) + hk * 1.02 * (.8 + .2 * np.clip((M - rand) * 0 + rand, 0, 1))[..., None] * M[..., None]
    h = rand; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.4; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 2.4
    nx = (pn[..., 0] * 2 - 1) * (1 - M) + (hn[..., 0] * 2 - 1) * M * .6 - gx; ny = (pn[..., 1] * 2 - 1) * (1 - M) + (hn[..., 1] * 2 - 1) * M * .6 - gy
    n = np.stack([nx, ny, np.ones_like(nx) * .9], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return k, n * .5 + .5

def ver():
    """2 x 2 gevels voor huizen ver weg (elk vak = hele gevel van 3 ramen breed en 2 hoog): vakwerk, breuksteen, baksteen, planken."""
    rk, rn = lees(nr('ramen')); H = N // 2; k = np.zeros((N, N, 3), np.float32); nn = np.zeros((N, N, 2), np.float32) + .5
    pil = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    for q, (basis, raam, deur, f) in enumerate([('vakwerk', (0, 0), (0, 2), 1), ('breuk', (1, 0), (1, 2), 2), ('baksteen', (1, 0), (1, 2), 2.6), ('plank', (3, 0), (0, 2), 2.4)]):
        bk, bn = lees(nr(basis)); 
        if f == 1: b = pil(bk).resize((H, H), Image.LANCZOS)
        else:
            t = int(H / f); kl = pil(bk).resize((t, t), Image.LANCZOS); b = Image.new('RGB', (H, H)); [b.paste(kl, (x, y)) for x in range(0, H, t) for y in range(0, H, t)]
        V = N // 4
        for rij in range(2):
            for kol in range(3):
                cel = deur if (rij == 1 and kol == 1) else raam
                w, h = int(H * .15), int(H * (.3 if cel == deur else .2)); c = pil(rk[cel[1] * V:(cel[1] + 1) * V, cel[0] * V:(cel[0] + 1) * V]).resize((w, h), Image.LANCZOS)
                x = int(H * (kol + .5) / 3 - w / 2); y = int(H * (.14 if rij == 0 else .62)) if cel != deur else H - h; b.paste(c, (x, y))
        a = np.asarray(b, np.float32) / 255; yy = np.linspace(0, 1, H)[:, None, None]
        a = a * (1 - .35 * np.clip((.1 - yy) / .1, 0, 1)) * (1 - .3 * np.clip((yy - .9) / .1, 0, 1))
        k[(q >> 1) * H:((q >> 1) + 1) * H, (q & 1) * H:((q & 1) + 1) * H] = a
    return k, np.concatenate([nn, np.ones((N, N, 1), np.float32)], -1)

if __name__ == '__main__':
    wie = [int(x) for x in sys.argv[2].split(',')] if len(sys.argv) > 2 else range(len(LAGEN))
    foto = [i for i in wie if not LAGEN[i][1].startswith('eigen')]
    with cf.ThreadPoolExecutor(6) as ex:
        for n in ex.map(bewerk, foto): print('klaar', n, flush=True)
    for i in wie:
        if LAGEN[i][1] == 'eigen:ramen': opslaan(i, 'ramen', *ramen())
        if LAGEN[i][1] == 'eigen:stof': opslaan(i, 'stof', *stof())
        if LAGEN[i][1] == 'eigen:vakwerk': opslaan(i, 'vakwerk', *vakwerk())
        if LAGEN[i][1] == 'eigen:ver': opslaan(i, 'ver', *ver())
