"""Knipt de geluiden van het spel uit vrije opnamen (CC0, Joseph Sardin, BigSoundBank.com).

    python3 bak/geluid.py <map met de opnamen> public/geluid

De opnamen heten naar hun nummer op de site (3590.mp3). Een lus is periodiek gemaakt en staat met een stukje
extra aan weerskanten in het bestand; het spel herhaalt precies L seconden, dus de stilte die mp3 toevoegt hoor je niet.
"""
import json, os, subprocess, sys
import numpy as np

SR = 24000
MARGE = .15  # seconden herhaling voor en na een lus


def lees(nr):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{BRON}/{nr}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32).astype(np.float64)


def band(x, laag=0, hoog=1e9):
    """Houdt alleen wat tussen twee hoogtes ligt, met zachte flanken."""
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); g = np.ones(len(f))
    if laag: g /= np.sqrt(1 + (laag / np.maximum(f, 1e-3)) ** 6)
    if hoog < SR / 2: g /= np.sqrt(1 + (f / hoog) ** 6)
    return np.fft.irfft(F * g, len(x))


def rek(x, v):
    """Speelt v keer zo snel af (en dus hoger)."""
    return np.interp(np.arange(0, len(x) - 1, v), np.arange(len(x)), x)


def stuk(x, a, b, uit=.06, inn=.004):
    q = x[int(a * SR):int(b * SR)].copy(); n, m = int(inn * SR), int(uit * SR)
    q[:n] *= np.linspace(0, 1, n); q[-m:] *= np.linspace(1, 0, m) ** 1.5
    return q


def lus(x, a, L, over=1.2):
    """Maakt een stuk van L seconden dat naadloos in zichzelf overloopt."""
    n, o, i = int(L * SR), int(over * SR), int(a * SR); q = x[i:i + n + o].copy(); t = np.linspace(0, np.pi / 2, o)
    q[:o] = q[:o] * np.sin(t) + q[n:n + o] * np.cos(t); return q[:n]


def vlak(x, doel, wind=.4, sterk=.6):
    """Trekt te harde en te zachte stukken naar elkaar toe, zodat een lus niet pompt."""
    n = int(wind * SR); e = np.sqrt(np.convolve(np.r_[x[-n:], x, x[:n]] ** 2, np.ones(n) / n, 'same')[n:-n] + 1e-9); return x * (e.mean() / e) ** sterk


def slagen(x, n, min_los=.5, lengte=1.1, voor=.006):
    """De n schoonste losse slagen: hard, met daarna de langste rust."""
    w = int(.005 * SR); e = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same')); d = np.maximum(0, e[w:] - e[:-w]); kandidaten = []; q = d.copy(); drempel = d.max() * .18
    while len(kandidaten) < 60:
        i = int(q.argmax())
        if q[i] < drempel: break
        kandidaten.append(i); q[max(0, i - int(.07 * SR)):i + int(.07 * SR)] = 0
    K = sorted(kandidaten); uit = []
    for a, b in zip(K, K[1:] + [len(x)]):
        if b - a > min_los * SR: uit.append((d[a], a, min(b - int(.02 * SR), a + int(lengte * SR), len(x))))
    uit = sorted(sorted(uit, reverse=True)[:n], key=lambda t: t[1]); return [stuk(x, max(0, a / SR - voor), b / SR, uit=min(.25, (b - a) / SR * .5), inn=.002) for _, a, b in uit]


def hard(x, rms=None, piek=None):
    if rms: x = x * (10 ** (rms / 20) / np.sqrt((x ** 2).mean()))
    m = np.abs(x).max(); p = piek or .97
    if piek or m > p:
        x = x * p / m if piek else np.tanh(x / p * 1.0) * p
    return x


UIT = {}
def schrijf(naam, x, lus_=False, kbps=40):
    y = np.r_[x[-int(MARGE * SR):], x, x[:int(MARGE * SR)]] if lus_ else x
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', f'{DOEL}/{naam}.mp3'], input=y.astype(np.float32).tobytes(), check=True)
    UIT[naam] = round(len(x) / SR, 4) if lus_ else 0


def main():
    # ─── Lussen ───
    a, b = lees('3094'), lees('3515')  # Twee groepen door elkaar en een derde, iets lager: geroezemoes zonder verstaanbare woorden.
    m = lus(a, 24, 12) + lus(b, 44, 12) * 1.6 + lus(rek(a, .88), 48, 12) * .8; schrijf('markt', hard(vlak(band(m, 130, 6500), 0), rms=-21), True)
    a = lees('3542'); m = lus(a, 100, 10) + lus(a, 58, 10) * .9 + lus(rek(a, .9), 30, 10) * .8; schrijf('herberg', hard(vlak(band(m, 120, 4200), 0), rms=-21), True)
    a = lees('3385'); m = lus(a, 78, 9) + lus(rek(a, .84), 96, 9) + lus(rek(a, .93), 112, 9); schrijf('oproer', hard(vlak(band(m, 160, 4800), 0), rms=-20), True)
    m = lus(lees('0740'), 88, 10); m /= np.sqrt((m ** 2).mean()); q = lus(lees('1019'), 27, 10); q /= np.sqrt((q ** 2).mean()); schrijf('regen', hard(band(m + q * .6, 220), rms=-22), True, 48)
    schrijf('rivier', hard(lus(band(lees('0864'), 150), 20, 8), rms=-22), True)
    schrijf('zee', hard(lus(band(lees('0265'), 90), 4, 17, 2.5), rms=-20), True)
    schrijf('wind', hard(vlak(lus(band(lees('0904'), 60, 5000), 60, 12, 2), 0, 1.5, .5), rms=-22), True)
    schrijf('vogels', hard(vlak(lus(band(lees('0999'), 1400), 98, 15), 0, 2, .5), rms=-23), True, 48)
    schrijf('krekels', hard(lus(band(lees('1880'), 2200), 100, 6), rms=-24), True)
    schrijf('vuur', hard(lus(band(lees('2855'), 70), 40, 9), rms=-26), True, 48)
    a = lees('1316'); schrijf('kar', hard(vlak(lus(rek(band(a, 60, 5200), .72), 7, 6), 0, .5, .6), rms=-21), True)
    a = lees('3310'); schrijf('stoom', hard(lus(rek(band(a, 40, 5000), .62), 4, 6), rms=-20), True)
    schrijf('luiden', hard(lus(band(lees('0829'), 120), 14, 10, 2), rms=-20), True, 48)
    a = lees('0611'); schrijf('galop', hard(lus(a, 1.2, 6.4, .5), rms=-21), True)
    # ─── Losse geluiden ───
    def reeks(naam, L, piek=.9, **k):
        for i, x in enumerate(L): schrijf(f'{naam}{i + 1}', hard(x, piek=piek), **k)
    aam = slagen(lees('3590'), 4, .8, 1.3); reeks('aambeeld', aam, .8, kbps=48)
    reeks('kling', [stuk(rek(band(x, 1300), v), .0, .34, uit=.3) for x, v in zip(aam, (1.5, 1.28, 1.8))], .8, kbps=48)
    reeks('hoef', slagen(lees('0496'), 4, .2, .3), .9)
    reeks('hoefzand', slagen(lees('0610'), 3, .22, .3), .9)
    reeks('bijl', slagen(lees('0536'), 3, .9, 1.2)); reeks('hamer', slagen(lees('0005'), 4, .4, .6)); reeks('pijl', slagen(lees('0548'), 2, .1, .3))
    a = lees('0559'); reeks('zaag', [stuk(a, 2.05, 6.1, .2), stuk(a, 6.2, 9.9, .2)], .7)
    a = lees('3446'); schrijf('klok', hard(stuk(a, .06, 6.6, 2.5), piek=.9), kbps=48)
    reeks('hinnik', [stuk(lees('0284'), 0, 1.6, .2), stuk(lees('1541'), .05, 1.13, .2)], .7); schrijf('snuif', hard(stuk(lees('0286'), .1, .85, .2), piek=.6))
    reeks('haan', [stuk(lees('0104'), 1.5, 3.95, .2), stuk(lees('0283'), .02, 2.25, .15)], .6)
    reeks('schaap', [stuk(lees(n), .02, .9, .15) for n in ('2343', '2345', '2348')], .6); reeks('koe', [stuk(lees(n), .22, 2.55, .3, .08) for n in ('2383', '2384')], .6)
    a = lees('0282'); reeks('kip', [stuk(a, .2, 2.3, .3, .02), stuk(a, 9.15, 11.2, .3, .02)], .5)
    a = lees('1764'); reeks('uil', [stuk(a, .05, 2, .6), stuk(a, 4.4, 7.4, .6)], .6)
    a = band(lees('2573'), 500); reeks('meeuw', [stuk(a, 20.0, 23.4, .4, .05), stuk(a, 33.6, 36.4, .4, .05)], .6)
    a = lees('3464'); reeks('kraai', [stuk(a, 0, 1.75, .2, .02), stuk(a, 4.5, 6.9, .2, .02)], .5)
    a = lees('2954'); b = lees('2352'); reeks('hond', [stuk(a, 2.38, 3.9, .6), stuk(b, 1.45, 2.35, .3, .03)], .6)
    reeks('donder', [stuk(lees('2718'), .2, 11, 5, .05), stuk(lees('3115'), .35, 9, 4, .01)], .95)
    a = lees('0236'); b = lees('0019'); x = np.zeros(int(4.2 * SR))
    for v, t, g in ((.8, 0, 1), (.7, .25, .8), (.9, .5, .6)): q = rek(a[:int(2.7 * SR)], v); q = q[:len(x) - int(t * SR)]; x[int(t * SR):int(t * SR) + len(q)] += q * g
    k = stuk(b, 8, 12.2, 2, .6); schrijf('juich', hard(stuk(x + k[:len(x)] * .5, 0, 4.2, 1.6, .05), piek=.85))
    a = lees('0538'); schrijf('poort', hard(stuk(rek(a, .8), 27.0, 30.4, .6, .05), piek=.8)); a = lees('0539'); reeks('kraak', [stuk(rek(a, .55), 23.6, 26.4, .8, .1), stuk(rek(a, .55), 28.4, 30.8, .8, .1)], .5)
    a, b = lees('1808'), band(lees('3115'), 0, 900); x = np.zeros(int(3 * SR)); q = stuk(b, .95, 3.95, 2.2, .003); x[:len(q)] += q[:len(x)]; x[:len(a)] += a * 1.2; schrijf('kanon', hard(x, piek=.95)); schrijf('boog', hard(stuk(lees('0549'), .09, .36, .08), piek=.6))
    json.dump(UIT, open(f'{DOEL}/geluid.json', 'w'), separators=(',', ':')); tot = sum(os.path.getsize(f'{DOEL}/{f}') for f in os.listdir(DOEL)); print(len(UIT), 'geluiden', round(tot / 1024), 'KB'); print(UIT)


BRON, DOEL = sys.argv[1], sys.argv[2]; os.makedirs(DOEL, exist_ok=True); main()
