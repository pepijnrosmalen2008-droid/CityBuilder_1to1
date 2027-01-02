import { Eenheid, Troepen, deel, dodelijk, eenheid, isStuk, nogOver, ruimNodig, ruimVan, smeedVal, troepBij, troepLijst, troepMaal, troepNet, troepTel, waarde } from '../core/eenheden';
import { opLijn } from '../core/continent';
import { clamp } from '../core/math';
import { hash01 } from '../core/rng';
import type { Kamp, Leger, Oorlog, Strijd } from './oorlog';
import type { Rijk } from './rijk';

// ════════════════════════════════════════════════════════════════════════════════════
// TREFFENS: een slag in het open veld of op zee, live in de wereld.
// De legers lopen zelf naar elkaar toe. Schutters blijven op afstand, ruiters zijn het eerst bij de vijand
// en iedere telling vallen er mannen, met dezelfde getallen als de snelle berekening in core/eenheden.
// De uitslag staat dus niet vast: onderweg kun je een doel aanwijzen, een groep omleiden zodat hij in de
// flank valt, hulp sturen of je losmaken. Wie te veel verliest of de moed kwijt is, slaat op de vlucht.
// ════════════════════════════════════════════════════════════════════════════════════

/** Stand van een treffen; kant 0 valt aan, kant 1 wordt aangevallen. */
export interface Veldslag { /** Rondes sinds het begin. */ n: number; /** Rondes zonder dat er iemand viel. */ stil: number; x: number; z: number; moreel: [number, number]; kracht: [number, number]; dek: [number, number]; /** Alles wat ooit meedeed, en wat er uit het gevecht wegkwam. */ begin: [Troepen, Troepen]; weg: [Troepen, Troepen]; /** Hoeveel moed elke kant over heeft: bij nul slaat zij op de vlucht. */ stand: [number, number]; /** Kans van de aanvaller toen het begon. */ kans: number; /** Het garnizoen dat naar buiten kwam: welk leger dat is en met hoeveel. */ poort?: { id: number; kant: 0 | 1; begin: Troepen } }
/** Een leger dat vecht: waar het nu is, en wat het doet. */
export interface Vecht { x: number; z: number; rot: number; vx: number; vz: number; t: number; begin: Troepen; kop: number; /** Afstand tot de dichtstbijzijnde vijand. */ af: number; /** Aangewezen vijand. */ doel?: number; /** Op weg naar deze plek. */ naar?: [number, number]; /** Houdt deze plek vast. */ houd?: true; /** Nog op mars naar het slagveld: van, naar en hoever. */ mars?: { a: [number, number]; b: [number, number]; d: number }; /** In de flank aangevallen. */ flank?: true; /** Joeg achter de vijand aan en blijft na de slag staan waar hij is. */ blijf?: true; /** Kwam uit de poort en gaat daar weer naar binnen. */ poort?: true }

/** Zoveel rondes van de berekening per telling van een seconde. */
const TEMPO = .45, NAAST = 6.5, SCHOT = 50, ZEE = 74;
/** Zo ver reikt een soort die niet schiet: ruiters stormen al van verder in. */
const reik = (e: Eenheid) => { const i = eenheid(e); return i.schot ? i.schot.bereik : i.zee ? 96 : i.klasse === 'ruiter' ? 58 : 24; };
const kop = (t: Troepen, zee: boolean) => troepLijst(t).reduce((s, [e, n]) => s + (!!eenheid(e).zee === zee ? n * eenheid(e).man * waarde(eenheid(e)) : 0), 0);
/** Wat een leger liever niet van dichtbij doet: bestaat het vooral uit schutters, dan houdt het afstand. */
const schiet = (t: Troepen) => { let s = 0, n = 0; for (const [e, k] of troepLijst(t)) { const i = eenheid(e), m = k * i.man; n += m; if (i.schot) s += m; } return n > 0 && s / n > .55; };

export class Treffens {
  constructor(private o: Oorlog, private r: Rijk) {}
  private get v() { return this.r.v; } /** Wie er won, voor het beeld; wordt niet bewaard. */ readonly zeges: number[][] = [];
  /** Het treffen waar dit leger in staat, of null. */
  van(l: Leger): Strijd | null { return l.slag ? this.o.strijden.find(s => s.veld && (s.a.legers.includes(l.id) || s.v.legers.includes(l.id))) ?? null : null; }
  kant(s: Strijd, l: Leger): 0 | 1 { return s.a.legers.includes(l.id) ? 0 : 1; }
  /** Wordt dit in de wereld uitgevochten, of is het een gevecht om een stad of een strand? */
  live(s: Strijd) { return s.soort === 'zee' || (s.soort === 'veld' && (s.uitval || !!s.open)); }
  private legers(k: Kamp) { return k.legers.map(id => this.o.legers.find(l => l.id === id)).filter((l): l is Leger => !!l?.slag); }
  /** Man aan elke kant die nu nog vecht. */
  man(s: Strijd): [number, number] { return [s.a, s.v].map(k => this.legers(k).reduce((n, l) => n + troepTel(l.troep), 0)) as [number, number]; }
  /** Gevallen aan elke kant. */
  gevallen(s: Strijd): [number, number] { const m = this.man(s), T = s.veld!; return [0, 1].map(i => Math.max(0, troepTel(T.begin[i]) - troepTel(T.weg[i]) - m[i])) as [number, number]; }

  // ─── Begin ───
  begin(s: Strijd) {
    const o = this.o, zee = s.soort === 'zee', p = this.r.prov[s.prov], [a, b] = o.krachten(s, false, true), T: Veldslag = s.veld = { n: 0, stil: 0, x: 0, z: 0, moreel: [a.moreel, b.moreel], kracht: [s.verrast ? o.laag(s.a.huis).kracht : 1, 1], dek: [a.dek, b.dek], begin: [{}, {}], weg: [{}, {}], stand: [1, 1], kans: o.kans(s) };
    for (const [i, k] of [s.a, s.v].entries()) if (k.garnizoen) { k.garnizoen = false; const t = deel(o.garnizoenVan(p), false); if (troepTel(t) < 1) continue; const E = this.leden([s.a, s.v][1 - i])[0], e = E ? this.v.plek(E) : { x: p.x, z: p.y }, u = this.poort(p.id, e), l = o.nieuw(k.huis, p.id, false, t, k.huis ? `Garnizoen van ${p.naam}` : 'De wacht'); l.erv = k.huis ? 22 : o.wacht.erv ?? 10; l.moreel = T.moreel[i]; l.hier = [u.x, u.z]; k.legers.push(l.id); T.poort = { id: l.id, kant: i as 0 | 1, begin: { ...t } }; this.zet(s, i as 0 | 1, l, { ...u, rot: Math.atan2(e.x - u.x, e.z - u.z) }); l.slag!.poort = true; }
    for (const [i, k] of [s.a, s.v].entries()) for (const l of this.leden(k)) if (!l.slag) this.zet(s, i as 0 | 1, l);
    // Wie ver weg is, trekt er eerst over de weg of het water heen. Wie een stad belegert, wacht in zijn kamp.
    const A = this.legers(s.a), V = this.legers(s.v); for (const [L, E] of [[A, V], [V, A]] as const) for (const l of L) { const q = E.map(e => ({ e, d: Math.hypot(e.slag!.x - l.slag!.x, e.slag!.z - l.slag!.z) })).sort((m, n) => m.d - n.d)[0]; if (!q) continue; l.slag!.af = q.d; if (q.d > (zee ? 420 : 170) && !l.beleg && (L === A || zee)) l.slag!.mars = { a: [Math.round(l.slag!.x), Math.round(l.slag!.z)], b: [Math.round(q.e.slag!.x), Math.round(q.e.slag!.z)], d: 0 }; } this.midden(s);
  }
  private leden(k: Kamp) { return k.legers.map(id => this.o.legers.find(l => l.id === id)).filter((l): l is Leger => !!l); }
  /** De poort van een stad die het dichtst bij deze plek ligt, net buiten de muur. */
  private poort(prov: number, e: { x: number; z: number }) { const p = this.r.prov[prov], P = this.r.bl.delen(p).filter(d => d.soort === 'poort').map(d => ({ d, a: Math.hypot(d.x - e.x, d.z - e.z) })).sort((m, n) => m.a - n.a)[0]?.d, q = P ?? this.v.zetel(prov) ?? e, L = Math.hypot(e.x - q.x, e.z - q.z) || 1, f = Math.min(24, L * .4); return { x: Math.round(q.x + (e.x - q.x) / L * f), z: Math.round(q.z + (e.z - q.z) / L * f) }; }
  private zet(s: Strijd, kant: 0 | 1, l: Leger, hier?: { x: number; z: number; rot: number }) { const p = hier ?? this.v.plek(l), zee = s.soort === 'zee'; l.keer = undefined; l.slag = { x: p.x, z: p.z, rot: p.rot, vx: 0, vz: 0, t: this.r.w.tel, begin: { ...l.troep }, kop: kop(l.troep, zee), af: 999, ...(l.jacht !== undefined || l.slag?.blijf ? { blijf: true as const } : {}) }; l.jacht = l.bij = undefined; troepBij(s.veld!.begin[kant], l.troep); }
  /** Een leger komt zijn vrienden te hulp. */
  help(s: Strijd, kant: 0 | 1, l: Leger) { const k = kant ? s.v : s.a; if (k.legers.includes(l.id)) return; l.beleg = kant === 1 && s.v.legers.some(id => this.o.legers.find(q => q.id === id)?.beleg) ? l.beleg : null; k.legers.push(l.id); this.zet(s, kant, l); if (s.wij >= 0) { const wij = l.huis === 0; this.r.w.meld(wij ? 'goed' : 'let', 'leger', wij ? `${l.naam} mengt zich in de slag` : `Hulp voor ${this.o.huis(l.huis).naam}`, `${Math.round(troepTel(l.troep))} man erbij.`, this.v.plek(l)); } this.r.versie++; }

  // ─── Bevelen midden in het gevecht ───
  /** Wijst een vijand in deze slag aan. */
  richt(l: Leger, d: Leger): string | null { const s = this.van(l); if (!s || !d.slag || this.kant(s, l) === this.kant(s, d) || this.van(d) !== s) return 'Dat leger staat niet in deze slag'; const q = l.slag!; q.doel = d.id; q.naar = undefined; q.houd = undefined; q.mars = undefined; this.r.versie++; return null; }
  /** Verplaatst een groep binnen het slagveld. Geeft false als de plek te ver weg ligt: dan maakt hij zich los. */
  schuif(l: Leger, x: number, z: number): boolean { const s = this.van(l), q = l.slag; if (!s || !q) return false; const R = l.vloot ? 420 : 190, bij = [...this.legers(s.a), ...this.legers(s.v)].some(k => k !== l && Math.hypot(k.slag!.x - x, k.slag!.z - z) < R) || Math.hypot(s.veld!.x - x, s.veld!.z - z) < R; if (!bij) return false; q.naar = [Math.round(x), Math.round(z)]; q.houd = undefined; q.mars = undefined; this.r.versie++; return true; }
  /** Blijft staan en vecht met wie er komt. */
  houd(l: Leger) { const q = l.slag; if (!q) return; q.naar = q.mars = q.doel = undefined; q.houd = true; this.r.versie++; }
  /** Stormt weer gewoon op de dichtstbijzijnde vijand af. */
  vrij(l: Leger) { const q = l.slag; if (!q) return; q.naar = q.doel = q.houd = undefined; this.r.versie++; }
  /** Maakt zich los uit het gevecht. Wie al slaags is, laat daarbij mannen achter, zeker als de vijand ruiters heeft. */
  los(l: Leger) {
    const s = this.van(l), q = l.slag; if (!s || !q) { l.slag = undefined; return; } const T = s.veld!, kant = this.kant(s, l), E = this.legers(kant ? s.a : s.v), man = E.reduce((n, e) => n + troepTel(e.troep), 0) || 1, paard = E.reduce((n, e) => n + troepLijst(e.troep).reduce((k, [u, m]) => k + (eenheid(u).klasse === 'ruiter' ? m : 0), 0), 0) / man, f = q.af < (l.vloot ? 110 : 40) ? .05 + .13 * paard : q.af < 110 ? .02 : 0;
    for (const [e, n] of troepLijst(l.troep)) if (!isStuk(e)) l.troep[e] = n * (1 - f); l.moreel = Math.max(15, l.moreel - (f ? 9 : 4)); l.vlug = this.r.w.tel + 90; const k = kant ? s.v : s.a; k.legers = k.legers.filter(id => id !== l.id); this.klaar(l, .06, T, kant); this.r.versie++;
  }
  /** Zet losse mannen uit een leger als eigen groep in dezelfde slag. */
  deelt(l: Leger, w: Leger, t: Troepen) { const s = this.van(l), q = l.slag; if (!s || !q) return; const zee = s.soort === 'zee', f = (e: Eenheid) => { const heel = (l.troep[e] ?? 0) + (t[e] ?? 0); return heel > 0 ? (t[e] ?? 0) / heel : 0; }, b: Troepen = {}; for (const [e, n] of troepLijst(q.begin)) { const d = n * f(e); if (d > 0) { b[e] = d; q.begin[e] = n - d; } } const k0 = kop(b, zee); w.slag = { ...q, x: w.post?.[0] ?? q.x, z: w.post?.[1] ?? q.z, vx: 0, vz: 0, begin: b, kop: k0, doel: q.doel, naar: undefined, mars: undefined, houd: q.houd, poort: undefined }; q.kop = Math.max(.01, q.kop - k0); (this.kant(s, l) ? s.v : s.a).legers.push(w.id); }

  // ─── Per telling ───
  stap() {
    const o = this.o, tel = this.r.w.tel; for (const s of [...o.strijden]) if (!s.gaande && this.live(s)) { if (!s.veld) this.begin(s); this.vecht(s); } for (const l of [...o.legers]) if (l.slag && !this.van(l)) { /* vrede gesloten, of de slag verviel */ const q = l.slag; this.klaar(l, .22); if (o.legers.includes(l)) this.verder(l, q); } if (tel % 30 === 0) this.toeloop();
  }
  /** Legers in de buurt van een treffen blijven niet toekijken. */
  private toeloop() { const o = this.o, bezet = o.bezet(); for (const s of o.strijden) { const T = s.veld; if (!T) continue; const V = s.soort === 'zee', R = V ? 420 : 200; for (const l of o.legers) { if (l.vloot !== V || bezet.has(l.id) || l.rust > 0 || l.speur || (l.vlug ?? 0) > this.r.w.tel || l.houding === 'mijd' || (l.huis !== s.a.huis && l.huis !== s.v.huis) || this.r.z.spion(l)) continue; const k: 0 | 1 = l.huis === s.a.huis ? 0 : 1, E = [...this.legers(s.a), ...this.legers(s.v)], p = this.v.plek(l); if (l.beleg && !(k ? s.v : s.a).legers.some(id => o.legers.find(q => q.id === id)?.beleg)) continue; if (E.some(e => Math.hypot(e.slag!.x - p.x, e.slag!.z - p.z) < (e.huis === l.huis ? R : R * .7))) { this.help(s, k, l); bezet.add(l.id); } } } }
  private midden(s: Strijd) { const T = s.veld!, L = [...this.legers(s.a), ...this.legers(s.v)], D = L.filter(l => l.slag!.af < 180), Q = D.length ? D : L; if (!Q.length) return; T.x = Q.reduce((n, l) => n + l.slag!.x, 0) / Q.length; T.z = Q.reduce((n, l) => n + l.slag!.z, 0) / Q.length; }
  /** Snelheid in het gevecht, in meters per seconde. */
  private loop(l: Leger, ver: boolean) { if (l.vloot) return ver ? this.v.tempo(l) : 7.5; const T = troepLijst(l.troep), n = T.length ? Math.min(...T.filter(([e]) => T.length === 1 || eenheid(e).klasse !== 'tuig').map(([e]) => eenheid(e).snel), 9) : 4; return ver ? Math.max(n, this.v.tempo(l)) : Math.max(2, n); }
  private beweeg(s: Strijd, K: [Leger[], Leger[]]) {
    const zee = s.soort === 'zee', tel = this.r.w.tel; for (const L of K) for (const l of L) { const q = l.slag!; q.x += q.vx; q.z += q.vz; q.vx = q.vz = 0; q.t = tel; }
    for (const k of [0, 1] as const) for (const l of K[k]) {
      const q = l.slag!, E = K[1 - k]; let naast: Leger | null = null, d = 1e9; for (const e of E) { const a = Math.hypot(e.slag!.x - q.x, e.slag!.z - q.z); if (a < d) { d = a; naast = e; } } q.af = d; if (!naast) continue; const doel = q.doel !== undefined ? E.find(e => e.id === q.doel) ?? null : null; if (!doel) q.doel = undefined; const t = doel ?? naast, tx = t.slag!.x - q.x, tz = t.slag!.z - q.z, D = Math.hypot(tx, tz) || 1; let vx = 0, vz = 0;
      if (q.mars) { if (d < (zee ? 300 : 150)) q.mars = undefined; else { const P = this.v.tussen({ x: q.mars.a[0], z: q.mars.a[1] }, { x: q.mars.b[0], z: q.mars.b[1] }, l.vloot); q.mars.d += this.loop(l, true); const n = opLijn(P, Math.min(P.L, q.mars.d)); vx = n.x - q.x; vz = n.z - q.z; q.rot = n.rot; if (q.mars.d >= P.L) q.mars = undefined; } }
      if (!q.mars && !vx && !vz) { const v = this.loop(l, d > 130); if (q.naar) { const nx = q.naar[0] - q.x, nz = q.naar[1] - q.z, N = Math.hypot(nx, nz); if (N < 4) { q.naar = undefined; q.houd = true; } else { const f = Math.min(v, N) / N; vx = nx * f; vz = nz * f; q.rot = Math.atan2(nx, nz); } } else { const wil = zee ? ZEE : schiet(l.troep) && !(doel && d < 20) ? SCHOT : NAAST; if (D > wil + 1.5 && !(q.houd && D > 34) && !(l.beleg && k && d > 150)) { const f = Math.min(v, D - wil) / D; vx = tx * f; vz = tz * f; } else if (!zee && wil === SCHOT && d < SCHOT * .5 && d > 20 && !q.houd) { const f = -v * .5 / D; vx = tx * f; vz = tz * f; } q.rot = Math.atan2(tx, tz); } }
      /* vrienden lopen elkaar niet onder de voet */ for (const e of K[k]) if (e !== l && !q.mars) { const ax = q.x - e.slag!.x, az = q.z - e.slag!.z, a = Math.hypot(ax, az), ruim = zee ? 90 : clamp((this.o.breedte(l) + this.o.breedte(e)) * .3, 7, 26); if (a < ruim) { const h = a > .5 ? Math.atan2(ax, az) : hash01(l.id, e.id) * 6.28, f = Math.min(zee ? 5 : 2.4, (ruim - a) * .5); vx += Math.sin(h) * f; vz += Math.cos(h) * f; } } if ((vx || vz) && !q.mars && this.v.dicht(q.x + vx, q.z + vz, l.vloot) && !this.v.dicht(q.x, q.z, l.vloot)) { /* langs de muur of de oever schuiven */ const r = Math.hypot(vx, vz), h = Math.atan2(vx, vz); vx = vz = 0; for (const g of [.7, -.7, 1.4, -1.4]) { const a = Math.sin(h + g) * r, b = Math.cos(h + g) * r; if (!this.v.dicht(q.x + a, q.z + b, l.vloot)) { vx = a; vz = b; break; } } } q.vx = +vx.toFixed(3); q.vz = +vz.toFixed(3); q.x = +q.x.toFixed(2); q.z = +q.z.toFixed(2); q.rot = +q.rot.toFixed(3);
    }
  }
  /** Wie aan boord was van een gezonken schip, gaat mee ten onder. */
  private zink(l: Leger) { const nodig = ruimNodig(l.troep), ruim = ruimVan(l.troep); if (nodig > ruim) l.troep = troepBij(troepMaal(deel(l.troep, false), ruim / nodig), deel(l.troep, true)); }
  private vecht(s: Strijd) {
    const o = this.o, T = s.veld!, zee = s.soort === 'zee', K = [this.legers(s.a), this.legers(s.v)] as [Leger[], Leger[]]; if (!K[0].length || !K[1].length) { this.einde(s, K[0].length > 0); return; } this.beweeg(s, K); this.midden(s); const tx = Math.hypot; let raak = false; T.n++;
    // In de flank: twee groepen die van verschillende kanten op dezelfde vijand inhakken.
    for (const k of [0, 1] as const) for (const h of K[k]) { const A = zee ? [] : K[1 - k].filter(g => tx(g.slag!.x - h.slag!.x, g.slag!.z - h.slag!.z) < 30).map(g => Math.atan2(g.slag!.x - h.slag!.x, g.slag!.z - h.slag!.z)); h.slag!.flank = A.some(a => A.some(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 1.35)) || undefined; }
    /* hoogte, bos en water tussen de twee groepen */ const vg = this.r.vg, G = new Map<Leger, number>(); if (!zee) for (const L of K) for (const l of L) G.set(l, vg.bos(l.slag!)); const dood = new Map<Leger, Troepen>(); for (const k of [0, 1] as const) {
      const v = K[1 - k], smid = this.r.k.smeedwerk((k ? s.v : s.a).huis), sm = this.r.k.smeedwerk((k ? s.a : s.v).huis), slaags = K[k].filter(l => l.slag!.af < 30), eigen = slaags.reduce((n, l) => n + troepLijst(l.troep).reduce((m, [e, c]) => m + (eenheid(e).schot || eenheid(e).zee ? 0 : c * eenheid(e).man), 0), 0) || 1; for (const g of K[k]) {
        const q = g.slag!, mult = o.mult(g.huis) * o.factor(g) * T.kracht[k] * (.6 + T.moreel[k] / 200) * (q.naar && !zee ? .35 : 1); for (const [e, n] of troepLijst(g.troep)) {
          const x = eenheid(e); if (!!x.zee !== zee) continue; const R = reik(e), dicht = (h: Leger) => tx(h.slag!.x - q.x, h.slag!.z - q.z) <= R, D = q.doel !== undefined ? v.filter(h => h.id === q.doel && dicht(h)) : [], W = D.length ? D : v.filter(dicht); if (!W.length) continue; const tot = W.reduce((m, h) => m + troepLijst(h.troep).reduce((c, [f, a]) => c + (!!eenheid(f).zee === zee ? a * eenheid(f).man : 0), 0), 0) || 1, ver = x.schot ? zee || q.af > 26 ? 1 : .7 : zee ? .82 : .82 * clamp((tot / eigen) ** .5, .5, 1), ruis = .75 + hash01(s.id, T.n, g.id * 31 + x.hp + x.val * 7) * .5;
          for (const h of W) { const u = dood.get(h) ?? {}, hier = zee ? 1 : vg.klap(x, vg.hoog(q, h.slag!), !x.schot && tx(h.slag!.x - q.x, h.slag!.z - q.z) > 9 && vg.water(q, h.slag!), G.get(g)!, G.get(h)!); dood.set(h, u); for (const [f, a] of troepLijst(h.troep)) { const y = eenheid(f); if (!!y.zee !== zee) continue; u[f] = (u[f] ?? 0) + n * a * y.man / tot * dodelijk(x, y) * hier * ver * mult * smeedVal(smid, x) * (h.slag!.flank && !x.schot ? 1.22 : 1) * ruis * TEMPO / (T.dek[1 - k] * (sm?.dek ?? 1)); } } raak = true; if (x.zee && x.val >= 300) g.troep[e] = n * .9 ** TEMPO; /* een brander brandt maar een keer */
        } } }
    for (const [h, u] of dood) for (const [e, n] of troepLijst(u)) { const v = Math.max(0, (h.troep[e] ?? 0) - n); if (v < .05 || (isStuk(e) && !nogOver(e, v))) delete h.troep[e]; else h.troep[e] = v; } if (zee) for (const h of dood.keys()) this.zink(h); T.stil = raak ? 0 : T.stil + 1;
    const r = K.map(L => L.reduce((n, l) => n + kop(l.troep, zee), 0) / Math.max(.01, L.reduce((n, l) => n + l.slag!.kop, 0))), g = T.moreel.map(m => .36 - clamp(m, 0, 100) * .0016); T.stand = [0, 1].map(i => +clamp((r[i] - g[i]) / (1 - g[i]), 0, 1).toFixed(3)) as [number, number]; for (const L of K) for (const l of L) if (troepTel(l.troep) < .5) { const k = this.kant(s, l), m = k ? s.v : s.a; m.legers = m.legers.filter(id => id !== l.id); this.klaar(l, 0, T, k); o.verwijder(l); }
    if (T.stand[0] <= 0 || T.stand[1] <= 0) this.einde(s, r[0] / g[0] >= r[1] / g[1]); else if (T.stil > 260 || T.n > 900) this.einde(s, false); if (T.n % 5 === 0) o.tel();
  }

  // ─── Einde ───
  /** Telt de gewonden terug en maakt de rekening op voor één leger. */
  private klaar(l: Leger, terug: number, T?: Veldslag, kant?: 0 | 1): Troepen {
    const q = l.slag; l.slag = undefined; if (!q) return {}; const heel = this.r.a.leger(l).heel * (terug > .1 ? 1 : .45); for (const [e, n0] of troepLijst(q.begin)) { const n = l.troep[e] ?? 0, k = Math.max(0, n0 - n); l.troep[e] = isStuk(e) ? nogOver(e, n) : n + k * (terug + (1 - terug) * heel); } troepNet(l.troep); if (l.vloot) this.zink(l); const uit = { ...l.troep }; if (T && kant !== undefined) troepBij(T.weg[kant], uit);
    if (q.poort) { /* terug door de poort: wat er over is, staat weer op de muur */ const p = this.r.prov[l.prov]; this.o.poortTerug(p, l.huis, q.begin, l.troep); this.o.verwijder(l); } return uit;
  }
  /** Waar een leger na de slag verder gaat: door met zijn mars, blijven staan, of terug naar zijn plek. */
  verder(l: Leger, q: Vecht) { const x = Math.round(q.x), z = Math.round(q.z); if (l.keer) return; if (l.pad.length) { l.start = [x, z]; l.t = 0; return; } if (q.blijf && !l.beleg) { const n = this.v.vrij(x, z, l.vloot), g = n ? this.v.gebied(n.x, n.z, l.vloot) : -1; if (n && g >= 0) { l.prov = g; l.post = [Math.round(n.x), Math.round(n.z), q.rot]; l.hier = [l.post[0], l.post[1]]; this.o.loopNaar(l, x, z); return; } } this.o.loopNaar(l, x, z); }
  private einde(s: Strijd, aWint: boolean) {
    const o = this.o, T = s.veld!, L = [this.legers(s.a), this.legers(s.v)], S = new Map<Leger, Vecht>(), wij = s.wij < 0 ? null : s.wij as 0 | 1, P = T.poort; for (const k of [0, 1] as const) for (const l of L[k]) { S.set(l, l.slag!); l.start = undefined; const q = l.slag!; this.klaar(l, aWint === (k === 0) ? .22 : .06, T, k); if (o.legers.includes(l) && !l.pad.length) l.hier = [Math.round(q.x), Math.round(q.z)]; if (o.legers.includes(l)) l.slag = q; }
    if (P) { const k = P.kant ? s.v : s.a; k.garnizoen = true; k.legers = k.legers.filter(id => id !== P.id); } for (const t of T.weg) troepNet(t); s.plek = { x: Math.round(T.x), z: Math.round(T.z) }; s.veld = undefined; const dood = wij === null ? 0 : troepTel(T.begin[wij]) - troepTel(T.weg[wij]); o.afgelopen(s, aWint, T.begin.map(t => troepNet({ ...t })) as [Troepen, Troepen], T.weg, Math.max(0, dood));
    this.zeges.push(L[aWint ? 0 : 1].map(l => l.id)); for (const [l, q] of S) if (o.legers.includes(l) && l.slag === q) { l.slag = undefined; this.verder(l, q); } this.r.versie++;
  }
  /** Breekt het gevecht in de wereld af om het ergens anders voort te zetten: op het slagveld met eigen bevel, of in één klap. */
  stop(s: Strijd) { const T = s.veld; if (!T) return; for (const k of [0, 1] as const) for (const l of this.legers(k ? s.v : s.a)) { const q = l.slag!; this.klaar(l, 0); if (this.o.legers.includes(l)) this.verder(l, q); } if (T.poort) { const k = T.poort.kant ? s.v : s.a; k.garnizoen = true; k.legers = k.legers.filter(id => id !== T.poort!.id); } s.veld = undefined; }
}
