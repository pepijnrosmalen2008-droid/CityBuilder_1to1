import { AMBTEN, Ambt } from '../core/ambten';
import { Eenheid, OPLEIDING, OPLEIDINGEN, Opleiding, Troepen, eenheid, isStuk, lesTempo, troepLijst, troepTel } from '../core/eenheden';
import { Gebouw, STANDEN, info } from '../core/gebouwen';
import { Rng, hash01 } from '../core/rng';
import type { Leger } from './oorlog';
import type { Rijk } from './rijk';
import { ROUW } from './dienst';

// ════════════════════════════════════════════════════════════════════════════════════
// LEERPLAATS: elk gebouw leidt zelf op, en wie er leert is een echte inwoner
// Een rekruut verlaat zijn werk, loopt elke dag naar het gebouw en woont thuis tot hij klaar is. Daarna trekt hij
// naar het verzamelpunt van dat gebouw: het garnizoen, een plek in het land, een leger of een vloot.
// Zijn gezin krijgt een deel van zijn soldij, rouwt als hij sneuvelt en krijgt hem terug als hij afzwaait.
// ════════════════════════════════════════════════════════════════════════════════════

/** Eén opdracht in de rij van één gebouw. */
export interface Opdracht { id: number; /** Het gebouw. */ b: number; e?: Eenheid; ambt?: Ambt; /** Nog te gaan, en hoeveel er besteld waren. */ n: number; van: number; t: number; /** Inwoners die nu leren; null als ze van buiten de stad komen. */ wie: number[] | null; /** Klaar, maar nog niet uitgerukt. */ uit: number; /** Bestemd voor dit leger. */ voor?: number }
/** Zoveel man verzamelen zich bij de deur voor ze samen vertrekken. */
const GROEP = 30;

export class Leerplaats {
  rijen: Opdracht[] = []; /** Hoeveel mensen uit elk huis in dienst zijn. */ dienst = new Map<number, number>(); /** Gezinnen in de rouw, en sinds wanneer. */ rouw = new Map<number, number>(); private volg = 1; private rng: Rng; private V = -1; private M = new Map<Opleiding, Gebouw[]>(); private beeldV = '';
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x51e7); r.w.dienst = this.dienst; r.w.rouw = this.rouw; }
  private get w() { return this.r.w; }
  private get o() { return this.r.o; }

  // ─── Waar en hoe snel ───
  /** Gebouwen waar je deze opleiding kunt volgen. */
  plekken(g: Opleiding): Gebouw[] { if (this.V !== this.w.versie) { this.V = this.w.versie; this.M.clear(); for (const o of OPLEIDINGEN) this.M.set(o, []); for (const q of this.w.gebouwen.values()) for (const o of OPLEIDINGEN) if (OPLEIDING[o].in.includes(q.type)) this.M.get(o)!.push(q); } return this.M.get(g)!.filter(q => q.staat === 'klaar'); }
  rij(b: number) { return this.rijen.filter(q => q.b === b); }
  tempo(g: Gebouw) { return lesTempo(g) * this.w.mult.les; }
  duurVan(q: Opdracht) { return q.ambt ? AMBTEN[q.ambt].duur : eenheid(q.e!).duur; }
  /** Tellen tot deze opdracht klaar is als hij aan de beurt is. */
  duur(q: Opdracht) { const g = this.w.gebouwen.get(q.b); return g ? Math.max(0, q.n * this.duurVan(q) - q.t) / this.tempo(g) : 0; }
  /** Tellen tot de rij van dit gebouw leeg is. */
  wacht(b: number) { let s = 0; for (const q of this.rijen) if (q.b === b) s += this.duur(q); return s; }
  inOpleiding() { let s = 0; for (const q of this.rijen) if (q.e) s += (q.n + q.uit) * eenheid(q.e).man; return s; }
  /** Provincie waar dit gebouw staat. */
  prov(g: Gebouw) { return this.r.prov[this.r.v.C.provincie(g.x, g.z)] ?? this.r.thuis; }
  naam(q: Opdracht) { return q.ambt ? AMBTEN[q.ambt].naam : eenheid(q.e!).naam; }

  // ─── Mensen kiezen ───
  /** Zoveel inwoners vraagt deze bestelling. Schepen en tuig huren de helft van hun bemanning elders. */
  koppen(e: Eenheid, n: number) { return Math.ceil(n * eenheid(e).man * (isStuk(e) ? .5 : 1)); }
  /** Eerst wie geen werk heeft, dan de gewone werkman, en de boeren pas als het niet anders kan. */
  private kies(n: number): number[] { const w = this.w, B = w.burgers, L: number[][] = [[], [], []]; for (let i = 1; i <= B.top && L[0].length < n; i++) { if (!B.huis[i] || B.les[i] || B.ziek[i] || !B.kanWerken(i) || B.maand[i] < 192 || B.maand[i] >= 540) continue; const o = B.werk[i] ? w.gebouwen.get(B.werk[i]) : null; L[!o ? 0 : info(o.type).groep === 'voedsel' ? 2 : 1].push(i); } return [...L[0], ...L[1], ...L[2]].slice(0, n); }
  /** De knapste kop die in dit ambt wil: wie naar school ging heeft een streepje voor. */
  private kiesKnap(a: Ambt) { const B = this.w.burgers, min = AMBTEN[a].kennis; let best = 0, s = -1; for (let i = 1; i <= B.top; i++) { if (!B.huis[i] || B.les[i] || B.ziek[i] || B.maand[i] < 228 || B.maand[i] >= 540 || B.geleerd[i] < min) continue; const v = B.geleerd[i] + hash01(i, 71) * 20 + (B.werk[i] ? 0 : 6) - Math.max(0, B.maand[i] / 12 - 30) * 1.6; if (v > s) { s = v; best = i; } } return best; }

  // ─── Bestellen ───
  /** Wat één stuk kost, met wat ons volk eraf krijgt. */
  prijs(e: Eenheid) { const E = eenheid(e), f = this.r.af.prijs(e); return { goud: E.goud * f, mat: f === 1 ? E.mat : Object.fromEntries(Object.entries(E.mat).map(([k, v]) => [k, v! * f])) as typeof E.mat }; }
  /** Leidt mensen op in een bepaald gebouw. Zonder gebouw worden ze verdeeld over de kortste rijen. */
  werf(e: Eenheid, n: number, b = 0, voor?: number): string | null {
    const w = this.w, r = this.r, E = eenheid(e), f0 = this.o.mag(e); if (f0) return f0; const P = this.plekken(E.gebouw).filter(g => !b || g.id === b); if (!P.length) return 'Dit gebouw kan nu niemand opleiden'; if (this.o.soldaten() + this.inOpleiding() + n * E.man > w.stat.soldatenCap) return 'Geen plaats: bouw een kazerne, stal of schietbaan, of breid de burcht uit'; const K = this.prijs(e), mat = Object.fromEntries(Object.entries(K.mat).map(([k, v]) => [k, v! * n])), f = w.heeft(K.goud * n, mat); if (f) return f;
    const W = P.map(g => ({ g, t: this.wacht(g.id), s: this.tempo(g), n: 0 })), stap = isStuk(e) ? 1 : 10; for (let over = n; over > 0;) { const k = Math.min(stap, over); let q = W[0]; for (const c of W) if (c.t + k * E.duur / c.s < q.t + k * E.duur / q.s - .01) q = c; q.t += k * E.duur / q.s; q.n += k; over -= k; }
    const D = W.filter(q => q.n).map(q => ({ ...q, p: this.prov(q.g) })), stad = D.filter(q => q.p === r.thuis).reduce((s, q) => s + this.koppen(e, q.n), 0), L = this.kies(stad); if (L.length < stad || stad > w.stat.bewoners * .4) return 'Te weinig weerbare mensen in de stad'; for (const q of D) if (q.p !== r.thuis && this.koppen(e, q.n) > q.p.bevolking * .15) return `Te weinig weerbare mensen in ${q.p.naam}`;
    w.betaal('Werving', K.goud * n, mat); for (const q of D) { const k = this.koppen(e, q.n), hier = q.p === r.thuis; if (!hier) q.p.bevolking -= k; this.zet({ id: this.volg++, b: q.g.id, e, n: q.n, van: q.n, t: 0, wie: hier ? L.splice(0, k) : null, uit: 0, voor }); } w.cijfers(); r.versie++; return null;
  }
  /** Leidt één inwoner op tot priester, geleerde, aanvoerder en zo verder. */
  werfAmbt(a: Ambt, b: number): string | null { const f = this.magAmbt(a, b); if (f) return f; const A = AMBTEN[a], i = this.kiesKnap(a); if (!i) return A.kennis ? 'Niemand is geleerd genoeg: een school helpt' : 'Niemand is hier geschikt voor'; this.w.betaal('Ambten', A.goud, A.mat); this.zet({ id: this.volg++, b, ambt: a, n: 1, van: 1, t: 0, wie: [i], uit: 0 }); this.r.versie++; return null; }
  /** Waarom dit gebouw nu niemand in dit ambt kan opleiden, of null. */
  magAmbt(a: Ambt, b: number): string | null { const g = this.w.gebouwen.get(b), A = AMBTEN[a], n = g ? A.plaats[g.type] : 0; if (!g || !n || g.staat !== 'klaar') return 'Dat kan hier niet'; if (this.r.a.van(b, a).length + this.rijen.filter(q => q.b === b && q.ambt === a).length >= n) return n > 1 ? `Hier is plaats voor ${n}` : 'Hier is plaats voor één'; return this.w.heeft(A.goud, A.mat); }
  /** Sluit achteraan bij hetzelfde gebouw; dezelfde soort achter elkaar wordt één bestelling. */
  private zet(q: Opdracht) { const B = this.w.burgers, R = this.rij(q.b), l = R[R.length - 1], bij = l && q.e && l.e === q.e && l.voor === q.voor && !l.wie === !q.wie ? l : null; if (bij) { bij.n += q.n; bij.van += q.n; } const d = bij ?? q; for (const i of q.wie ?? []) { B.ontsla(i); B.les[i] = d.id; if (bij) bij.wie!.push(i); } if (!bij) this.rijen.push(q); this.lessen(); }
  /** Voor het straatbeeld en de panelen: wie leert wat, en waar. */
  private lessen() { const M = this.w.lessen; M.clear(); for (const q of this.rijen) M.set(q.id, { b: q.b, naam: this.naam(q).toLowerCase(), wie: q.wie ?? [] }); }
  annuleer(id: number) { const q = this.rijen.find(k => k.id === id); if (!q) return; const prijs = q.ambt ? AMBTEN[q.ambt].goud : eenheid(q.e!).goud; this.w.ontvang('Werving', Math.round(prijs * q.n * .75)); this.stop(q); }
  /** Haalt een opdracht uit de rij: wie al klaar is rukt uit, wie nog leert gaat naar huis. */
  private stop(q: Opdracht) { const B = this.w.burgers, g = this.w.gebouwen.get(q.b); for (const i of q.wie ?? []) if (B.les[i] === q.id) B.les[i] = 0; if (!q.wie && q.e && g) this.prov(g).bevolking += this.koppen(q.e, q.n); if (q.uit && q.e) { if (g) this.uitruk(g, q.e, q.uit, q.voor); else this.o.garnizoen[q.e] = (this.o.garnizoen[q.e] ?? 0) + q.uit; } this.rijen = this.rijen.filter(k => k !== q); this.lessen(); this.o.tel(); this.r.versie++; }
  /** Zet deze opdracht vooraan in de rij van zijn gebouw. */
  vooraan(id: number) { const q = this.rijen.find(k => k.id === id); if (q) this.rijen = [q, ...this.rijen.filter(k => k !== q)]; this.r.versie++; }

  // ─── De les ───
  oefen(dt: number) {
    const w = this.w, B = w.burgers, bezig = new Map<number, { n: number; soort: 'soldaat' | 'monnik' | 'man' }>(); for (const q of [...this.rijen]) {
      if (bezig.has(q.b)) continue; const g = w.gebouwen.get(q.b); if (!g) { this.verplaats(q); continue; } if (g.staat !== 'klaar') { bezig.set(q.b, { n: 0, soort: 'man' }); continue; } const E = q.e ? eenheid(q.e) : null, stuk = q.e ? isStuk(q.e) : false;
      if (q.wie) { q.wie = q.wie.filter(i => B.les[i] === q.id); const M = w.lessen.get(q.id); if (M) M.wie = q.wie; if (!stuk && q.wie.length < q.n) { q.n = q.wie.length; if (!q.n && !q.uit) { if (q.ambt) w.meld('let', AMBTEN[q.ambt].icoon, 'Leerling gestopt', `De opleiding tot ${this.naam(q).toLowerCase()} gaat niet door.`, g); this.stop(q); continue; } } }
      bezig.set(q.b, { n: Math.min(30, stuk ? 6 : q.n), soort: E ? q.e === 'monnik' ? 'monnik' : stuk ? 'man' : 'soldaat' : q.ambt === 'priester' || q.ambt === 'geleerde' || q.ambt === 'heelmeester' ? 'monnik' : 'man' }); const d = this.duurVan(q); q.t += dt * this.tempo(g); while (q.t >= d && q.n > 0) { q.t -= d; q.n--; if (q.ambt) { this.r.a.nieuw(q.ambt, q.wie![0], g); continue; } q.uit++; if (q.wie) for (const i of q.wie.splice(0, stuk ? Math.ceil(q.wie.length / (q.n + 1)) : 1)) this.neem(i); }
      const vrij = q.voor === undefined && g.punt === undefined && this.prov(g) === this.r.thuis; if (q.uit && (vrij || q.n <= 0 || q.uit * E!.man >= GROEP)) { this.uitruk(g, q.e!, q.uit, q.voor); q.uit = 0; } if (q.n > 0) continue; this.rijen = this.rijen.filter(k => k !== q); this.lessen(); this.r.versie++;
      if (q.e) { const E = eenheid(q.e); if (!E.zee && vrij) { w.rekruten.push({ van: q.b, n: q.van * E.man }); if (w.rekruten.length > 4) w.rekruten.shift(); } const waar = E.zee ? g.punt === undefined && q.voor === undefined ? 'Van stapel gelopen en klaar in de haven.' : 'Van stapel gelopen en onderweg.' : vrij ? 'Opgeleid en klaar in het garnizoen.' : 'Opgeleid en op weg.'; w.meld('info', `e-${q.e}`, `${isStuk(q.e) && q.van === 1 ? '' : `${q.van} × `}${E.naam}`, waar, g); this.o.tel(); }
    }
    const v = [...bezig].map(([b, q]) => `${b}:${Math.ceil(q.n / 5)}${q.soort}`).join(); w.oefent = bezig; if (v !== this.beeldV) { this.beeldV = v; w.oefenV++; }
  }
  /** Een inwoner wordt soldaat: hij verlaat het huis, maar het huis blijft van hem. */
  private neem(i: number) { const h = this.w.burgers.huis[i]; if (!h) return; this.dienst.set(h, (this.dienst.get(h) ?? 0) + 1); this.w.burgers.weg(i); }
  /** Het gebouw is weg: de les gaat verder in een ander, of stopt. */
  private verplaats(q: Opdracht) { const n = q.e ? this.plekken(eenheid(q.e).gebouw)[0] : undefined; if (n) { q.b = n.id; this.lessen(); } else this.annuleer(q.id); }

  // ─── Uitrukken ───
  /** Verse troepen gaan naar het verzamelpunt van hun gebouw, of naar het leger dat om ze vroeg. */
  private uitruk(g: Gebouw, e: Eenheid, n: number, voor?: number) {
    const o = this.o, E = eenheid(e), t: Troepen = { [e]: n }, garnizoen = () => { o.meng(o.wacht, troepTel(o.garnizoen), 5, n * E.man); o.garnizoen[e] = (o.garnizoen[e] ?? 0) + n; o.tel(); }, thuis = this.prov(g) === this.r.thuis; let doel: Leger | undefined; for (const id of [voor, typeof g.punt === 'number' ? g.punt : undefined]) if (id !== undefined && !doel) doel = o.legers.find(l => l.id === id && !l.huis); if (typeof g.punt === 'number' && !o.legers.some(l => l.id === g.punt)) g.punt = undefined;
    const plek = !doel && Array.isArray(g.punt) ? g.punt : null; if (thuis && !E.zee && this.r.beleg || !doel && !plek && (thuis || E.zee)) { garnizoen(); return; } const l = o.uitPlek(t, g.x, g.z, !!E.zee); if (!l) { garnizoen(); return; } if (doel) { if (o.voegBij(l, doel) && thuis) { o.verwijder(l); garnizoen(); } return; }
    const vorig = o.legers.find(q => q.id === g.groep && !q.huis && q.los && q.vloot === l.vloot), v = vorig && this.r.v.plek(vorig), P = plek ?? [Math.round(g.x), Math.round(g.z)]; if (vorig && v && Math.hypot((vorig.post?.[0] ?? v.x) - P[0], (vorig.post?.[1] ?? v.z) - P[1]) < 130 && vorig.jacht === undefined && !o.voegBij(l, vorig)) return; g.groep = l.id; if (plek) { const f = o.naar(l, plek[0], plek[1]); if (f) this.w.meld('let', 'vlag', 'Verzamelpunt niet te bereiken', `${l.naam}: ${f.toLowerCase()}. Ze wachten bij ${info(g.type).naam.toLowerCase()}.`, g); }
  }
  /** Waar de verse troepen van dit gebouw heen gaan. */
  zetPunt(g: Gebouw, p: [number, number] | number | null): string | null { if (p === null) { g.punt = undefined; this.r.versie++; return null; } if (typeof p === 'number') { if (!this.o.legers.some(l => l.id === p && !l.huis)) return 'Dat leger is er niet'; } else if (this.r.v.gebied(p[0], p[1], g.type === 'scheepswerf') < 0) return g.type === 'scheepswerf' ? 'Kies een plek op het water' : 'Daar kan niemand staan'; g.punt = typeof p === 'number' ? p : [Math.round(p[0]), Math.round(p[1])]; g.groep = undefined; this.r.versie++; return null; }

  // ─── Vanzelf doorgaan ───
  /** Houdt legers op sterkte en laat gebouwen doorwerken waar de speler dat vroeg. */
  ronde() {
    const w = this.w, o = this.o; for (const l of o.eigen()) { if (!l.peil || l.los) continue; const komt: Troepen = {}; for (const q of o.legers) if (!q.huis && q.bij === l.id) for (const [e, n] of troepLijst(q.troep)) komt[e] = (komt[e] ?? 0) + n; for (const q of this.rijen) if (q.voor === l.id && q.e) komt[q.e] = (komt[q.e] ?? 0) + q.n + q.uit;
      for (const [e, doel] of troepLijst(l.peil)) { let mis = Math.round(doel - (l.troep[e] ?? 0) - (komt[e] ?? 0)); const stuk = isStuk(e); if (mis < (stuk ? 1 : Math.max(5, doel * .05))) continue; const G = Math.floor(o.garnizoen[e] ?? 0), k = Math.min(mis, G); if (k >= (stuk ? 1 : 5) && !o.zendNa(l, e, k)) mis -= k; if (mis < (stuk ? 1 : 5)) continue; const n = stuk ? 1 : Math.min(30, Math.ceil(mis / 10) * 10); if (w.goud > eenheid(e).goud * n + 200) this.werf(e, n, 0, l.id); } }
    for (const g of w.gebouwen.values()) if (g.door && g.staat === 'klaar' && !this.rijen.some(q => q.b === g.id)) { const n = isStuk(g.door) ? 1 : 10; if (w.goud > eenheid(g.door).goud * n + 200) this.werf(g.door, n, g.id); }
  }

  // ─── Thuis ───
  /** Gesneuvelden komen uit echte huizen: daar wordt gerouwd. Geeft het aantal getroffen gezinnen. */
  gesneuveld(n: number) { this.r.tf.val(n); const S = [...this.dienst.values()].reduce((a, b) => a + b, 0); if (!S || n < .5) return 0; let k = Math.min(S, Math.round(n * Math.min(1, S / Math.max(1, this.o.soldaten() + n)))), L = [...this.dienst.keys()], huizen = 0; while (k > 0 && L.length) { const j = Math.floor(this.rng.next() * L.length), h = L[j], m = this.dienst.get(h)!; k--; if (!this.rouw.has(h)) huizen++; if (this.w.gebouwen.has(h)) this.rouw.set(h, this.w.tel); if (m > 1) this.dienst.set(h, m - 1); else { this.dienst.delete(h); L[j] = L[L.length - 1]; L.pop(); } } if (huizen > 4) this.w.meld('let', 'huis', `${huizen} gezinnen rouwen`, 'Hun zonen, vaders en broers komen niet meer thuis. Dat drukt de stemming in de stad, maandenlang.'); return huizen; }
  /** Laat soldaten uit het garnizoen afzwaaien: ze gaan terug naar hun huis en zoeken weer werk. */
  zwaaiAf(e: Eenheid, n: number): string | null {
    const o = this.o, w = this.w, B = w.burgers, r = this.rng; if (isStuk(e)) return 'Alleen soldaten kunnen naar huis'; n = Math.min(n, Math.floor(o.garnizoen[e] ?? 0)); if (n < 1) return 'Niemand van die soort in het garnizoen'; if (this.r.beleg) return 'Niet terwijl de vijand voor de poort staat'; const vrij = (h: number) => { const g = w.gebouwen.get(h); return !!g && g.type === 'huis' && g.staat === 'klaar' && (B.leden.get(h)?.length ?? 0) < STANDEN[g.stand].bewoners + 1; }, L = [...this.dienst.keys()]; let thuis = 0, weg = 0;
    for (let k = 0; k < n; k++) { let h = 0; while (L.length && !h) { const j = Math.floor(r.next() * L.length), c = L[j], m = this.dienst.get(c)!; if (m > 1) this.dienst.set(c, m - 1); else { this.dienst.delete(c); L[j] = L[L.length - 1]; L.pop(); } if (vrij(c)) h = c; else break; } for (let q = 0; q < 40 && !h; q++) { const g = w.lijstGebouwen[Math.floor(r.next() * w.lijstGebouwen.length)]; if (vrij(g.id)) h = g.id; } const i = h ? B.nieuw(h, 19 + r.next() * 18) : 0; if (i) { B.humeur[i] = 78; thuis++; } else weg++; }
    o.garnizoen[e]! -= n; if (o.garnizoen[e]! < .5) delete o.garnizoen[e]; o.tel(); w.cijfers(); this.r.versie++; w.meld('goed', 'huis', `${n} soldaten zwaaien af`, `${thuis} man is weer thuis en zoekt werk.${weg ? ` Voor ${weg} was geen huis: zij trekken verder.` : ''}`); return null;
  }
  maand() { for (const [h, t] of [...this.rouw]) if (this.w.tel - t > ROUW || !this.w.gebouwen.has(h)) this.rouw.delete(h); for (const h of [...this.dienst.keys()]) if (!this.w.gebouwen.has(h)) this.dienst.delete(h); let te = [...this.dienst.values()].reduce((a, b) => a + b, 0) - Math.ceil(this.o.soldaten() + this.r.a.eigen().length); for (const [h, n] of [...this.dienst]) { if (te <= 0) break; const k = Math.min(n, te); te -= k; if (n > k) this.dienst.set(h, n - k); else this.dienst.delete(h); } }

  naarJson() { return { rijen: this.rijen, volg: this.volg, dienst: [...this.dienst], rouw: [...this.rouw] }; }
  /** Oude spellen hadden één rij per soort en haalden hun rekruten meteen uit de stad. */
  vanJson(j: ReturnType<Leerplaats['naarJson']> | undefined, oud?: { g: Opleiding; e: Eenheid; n: number; van: number; t: number }[]) { this.dienst.clear(); this.rouw.clear(); this.rijen = []; if (j) { this.rijen = j.rijen; this.volg = j.volg; for (const [h, n] of j.dienst) this.dienst.set(h, n); for (const [h, n] of j.rouw) this.rouw.set(h, n); } else for (const q of oud ?? []) { const g = this.plekken(eenheid(q.e).gebouw)[0]; if (g) this.rijen.push({ id: this.volg++, b: g.id, e: q.e, n: q.n, van: q.van, t: q.t, wie: null, uit: 0 }); else this.o.garnizoen[q.e] = (this.o.garnizoen[q.e] ?? 0) + q.n; } this.lessen(); }
}
