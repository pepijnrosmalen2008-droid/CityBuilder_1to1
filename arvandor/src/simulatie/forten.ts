import { berekenSlag, deel, samenstel, troepMaal, troepNet, troepTel } from '../core/eenheden';
import type { Gebouw } from '../core/gebouwen';
import { opLijn } from '../core/continent';
import { HALF } from '../core/kaart';
import { V2, clamp } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { KRACHT, TUIG } from './beleg';
import type { Leger } from './oorlog';
import type { Provincie, Rijk } from './rijk';

// ════════════════════════════════════════════════════════════════════════════════════
// FORTEN: sterke plekken in het open veld
// Een fort staat waar jij het neerzet: bij een brug, op een pas, langs de weg naar de grens. Een vijandelijk leger dat
// erlangs wil, moet het eerst bestormen, stukschieten of uithongeren, of er met verlies langs glippen zonder dat er nog
// wagens achteraan komen. Zo koopt een handvol soldaten tijd voor een heel leger. De andere vorsten bouwen ze ook.
// Een fort hoort bij het land: wie de provincie heeft, heeft het fort.
// ════════════════════════════════════════════════════════════════════════════════════

/** Dagen, kosten en prijs van een fort voor de andere vorsten. */
export const FORTPRIJS = 420;
/** Dagen om ladders te timmeren en de gracht te vullen. */ export const LADDERS = 12;
const RUIM = 420, HP = 1700, BROOD = 3;
/** Wat we van een fort bijhouden, naast het gebouw zelf. */
export interface Fort { id: number; huis: number; /** Man op de wallen. */ wacht: number; /** Maanden eten. */ brood: number }
export interface Post { g: Gebouw; f: Fort; huis: number }

export class Forten {
  private M = new Map<number, Fort>(); private rng: Rng; private v = -1; private G: Gebouw[] = []; private gemeld = new Map<string, number>(); versie = 0;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x77f3); }
  private get w() { return this.r.w; }
  private get o() { return this.r.o; }

  // ─── Wat er staat ───
  /** Alle forten die af zijn, van wie dan ook. */
  alle(): Post[] { const w = this.w; if (this.v !== w.versie) { this.v = w.versie; this.G = [...w.gebouwen.values()].filter(g => g.type === 'fort'); for (const id of this.M.keys()) if (!this.G.some(g => g.id === id)) this.M.delete(id); } const uit: Post[] = []; for (const g of this.G) { if (g.staat !== 'klaar' && !(g.staat === 'bezet' && g.voortgang >= 1)) continue; const huis = this.heer(g); let f = this.M.get(g.id); if (!f) this.M.set(g.id, f = { id: g.id, huis, wacht: Math.round(this.max(huis) * .6), brood: BROOD }); uit.push({ g, f, huis }); } return uit; }
  van(id: number) { return this.alle().find(q => q.g.id === id) ?? null; }
  /** Van wie de grond is waar het op staat. */ heer(g: V2) { return this.r.prov[this.r.v.C.provincie(g.x, g.z)]?.eigenaar ?? -1; }
  prov(g: V2): Provincie | undefined { return this.r.prov[this.r.v.C.provincie(g.x, g.z)]; }
  /** Zoveel man past erin; elk tijdperk bouwt groter. */ max(huis: number) { return Math.round((45 + 14 * this.r.b.eeuw(Math.max(0, huis))) * this.r.af.fort(Math.max(0, huis))); }
  /** Tot hier durft niemand eromheen te lopen. */ bereik(huis: number) { return 250 + 38 * this.r.b.eeuw(Math.max(0, huis)); }
  heel(g: Gebouw) { return clamp(1 - (g.schade ?? 0), 0, 1); }
  /** Houdt dit fort nog iemand tegen? */ staat(q: Post) { return q.f.wacht >= 6 && this.heel(q.g) > .04; }
  troep(q: Post) { return samenstel(q.f.wacht, this.r.huizen[Math.max(0, q.huis)].aard, this.r.b.eeuw(Math.max(0, q.huis)), { garnizoen: true, eigen: this.r.af.soort(q.huis) }); }
  /** Legers die dit fort omsingelen. */ omheen(id: number) { return this.o.legers.filter(l => l.voor?.f === id); }
  private vijandig(l: Leger, q: Post) { return this.o.isVijand(l.huis, q.huis); }

  // ─── Een leger komt eraan ───
  /** Houdt een fort dit leger tegen op weg naar zijn doel? Alleen wie dichterbij komt, wordt opgehouden. */
  stuit(l: Leger, alleen = 0): Post | null {
    if (l.vloot || l.beleg || this.r.z.spion(l)) return null; const m = this.r.v.mars(l); if (!m) return null; const p = opLijn(m.l, m.d), n = opLijn(m.l, m.d + 40); for (const q of this.alle()) { if ((alleen && q.g.id !== alleen) || l.langs?.includes(q.g.id) || !this.vijandig(l, q) || !this.staat(q)) continue; const d = Math.hypot(q.g.x - p.x, q.g.z - p.z); if (d < this.bereik(q.huis) && Math.hypot(q.g.x - n.x, q.g.z - n.z) < d - 4) return q; } return null;
  }
  /** Staat dit leger stil voor een fort? Dan loopt het niet verder. */
  houdt(l: Leger): boolean {
    if (l.voor) { if (this.stuit(l, l.voor.f)) return true; l.voor = undefined; return false; } if ((this.w.tel + l.id * 10) % 30 >= 10) return false; const q = this.stuit(l); if (!q) return false; l.voor = { f: q.g.id, dagen: 0 }; this.r.sp.stuitte(l.huis, q); this.r.versie++; const sl = `${l.id}|${q.g.id}`, laatst = this.gemeld.get(sl) ?? -1e9; this.gemeld.set(sl, this.w.tel); if (this.w.tel - laatst < 700) return true; if (this.gemeld.size > 60) this.gemeld.delete(this.gemeld.keys().next().value!); const p = this.prov(q.g)!, h = this.r.huizen[l.huis];
    if (!l.huis) { this.w.meld('let', 'fort', `Een fort in ${p.naam} verspert de weg`, `${Math.round(q.f.wacht)} man op de wallen. Bestorm het, schiet het stuk, honger het uit of glip er langs.`, q.g); this.w.gebeurtenissen.push({ soort: 'oorlog' }); } else if (!q.huis) this.w.meld('gevaar', 'fort', `Ons fort in ${p.naam} houdt stand`, `${h.naam} staat er met ${Math.round(troepTel(l.troep))} man voor en komt niet verder. Dat geeft ons tijd.`, q.g); return true;
  }
  /** Kans dat een bestorming nu lukt. */
  kans(l: Leger, q: Post) { const [a, v] = this.krachten(l, q); return berekenSlag(a, v, null).kans; }
  private krachten(l: Leger, q: Post) { const o = this.o, e = this.r.b.eeuw(Math.max(0, q.huis)); return [{ troep: deel(l.troep, false), moreel: l.moreel, mult: o.mult(l.huis) * o.factor(l), smid: this.r.k.smeedwerk(l.huis), dek: 1 }, { troep: this.troep(q), moreel: 80, mult: o.mult(q.huis), smid: this.r.k.smeedwerk(q.huis), dek: (1.25 + (2.6 + e * .22) * this.heel(q.g)) * (1 + .6 * this.klim(l) * this.heel(q.g)) }] as const; }
  /** 1: net aangekomen en nog zonder ladders, 0: alles staat klaar voor de bestorming. */ klim(l: Leger) { return clamp(1 - (l.voor?.dagen ?? 0) / LADDERS, 0, 1); }
  /** Schade per dag, van tuig en van mannen met schoppen. */
  sloop(L: Leger[], huis: number) { let n = 0; for (const l of L) { for (const e of TUIG) n += (l.troep[e] ?? 0) * KRACHT[e][1]; n += Math.min(260, troepTel(deel(l.troep, false))) * .03; } return n / (HP * (1 + .3 * this.r.b.eeuw(Math.max(0, huis)))); }
  /** Wat er nog te verwachten valt: dagen tot het in puin ligt, en tot het eten op is. */
  vooruit(q: Post) { const L = this.omheen(q.g.id), s = this.sloop(L, q.huis); return { puin: s > 0 ? Math.ceil(this.heel(q.g) / s) : null, honger: Math.ceil(q.f.brood * 30 + 25), man: Math.round(q.f.wacht) }; }

  bestorm(l: Leger): string | null {
    const q = l.voor && this.van(l.voor.f); if (!q) return 'Dit leger staat niet voor een fort'; const [a, v] = this.krachten(l, q), u = berekenSlag(a, v, this.rng), n0 = troepTel(l.troep), p = this.prov(q.g)!; const rest = u.rest[0]; for (const e of TUIG) if (l.troep[e]) rest[e] = l.troep[e]; l.troep = troepNet(rest); const weg = Math.round(n0 - troepTel(l.troep)); q.f.wacht = Math.round(troepTel(u.rest[1])); this.r.versie++;
    if (u.winnaar === 0) { this.val(q, l, 'bestormd'); if (!l.huis) this.w.meld('goed', 'fort', `Het fort in ${p.naam} is van ons`, `De bestorming kostte ${weg} man. De weg is vrij.`, q.g); return null; }
    l.moreel = Math.max(10, l.moreel - 14); if (!l.huis) this.w.meld('let', 'fort', 'De bestorming is afgeslagen', `${weg} man verloren. Op de wallen staan er nog ${q.f.wacht}.`, q.g); else if (!q.huis) this.w.meld('goed', 'fort', `Ons fort in ${p.naam} slaat een bestorming af`, `${this.r.huizen[l.huis].naam} verliest ${weg} man.`, q.g); if (troepTel(l.troep) < 12) this.o.verwijder(l); return null;
  }
  /** Er langs glippen: dat kost mannen, en er komt geen wagen meer achteraan zolang het fort er staat. */
  glip(l: Leger): string | null { const q = l.voor && this.van(l.voor.f); if (!q) return 'Dit leger staat niet voor een fort'; const f = this.glipverlies(l, q), n = Math.round(troepTel(l.troep) * f); l.troep = troepNet(troepMaal(l.troep, 1 - f)); l.moreel = Math.max(10, l.moreel - 6); (l.langs ??= []).push(q.g.id); l.voor = undefined; this.r.versie++; if (!l.huis) this.w.meld('info', 'fort', `${l.naam} glipt erlangs`, `${n} man geraakt vanaf de wallen. Zolang het fort er staat, komen er geen wagens achter ons aan.`, q.g); return null; }
  glipverlies(l: Leger, q: Post) { return clamp(q.f.wacht * (.32 + .06 * this.r.b.eeuw(Math.max(0, q.huis))) / Math.max(40, troepTel(l.troep)), .015, .22); }
  /** Zit er een vijandelijk fort tussen dit leger en huis? */
  afgesneden(l: Leger) { return !!l.langs?.length && this.alle().some(q => l.langs!.includes(q.g.id) && this.vijandig(l, q) && this.staat(q)); }
  /** Het fort valt: de wallen worden geslecht. */
  private val(q: Post, l: Leger, hoe: 'bestormd' | 'uitgehongerd' | 'stukgeschoten') { const p = this.prov(q.g)!, h = this.r.huizen; q.g.schade = Math.max(.9, q.g.schade ?? 0); q.f.wacht = 0; q.f.brood = 0; for (const k of this.omheen(q.g.id)) { k.voor = undefined; k.moreel = Math.min(100, k.moreel + 5); } this.o.score(l.huis, q.huis, 4); this.o.noteer('fort', `${h[l.huis].naam}: fort in ${p.naam} ${hoe}`); if (!q.huis) this.w.meld('gevaar', 'fort', `Ons fort in ${p.naam} is gevallen`, `${hoe === 'uitgehongerd' ? 'Het eten was op.' : hoe === 'bestormd' ? 'Ze kwamen over de wal.' : 'Er stond geen muur meer overeind.'} De weg naar de stad ligt open.`, q.g); this.w.versie++; this.versie++; this.r.versie++; }

  // ─── De klok ───
  /** Elke dag: schieten, graven en honger lijden. */
  stap() {
    if (this.w.tel % 10) return; const A = this.alle(); for (const q of A) { if (q.f.huis !== q.huis) { this.wisselt(q); continue; } const L = this.omheen(q.g.id); if (!L.length) continue; if (!this.staat(q)) { for (const l of L) l.voor = undefined; continue; }
      const s = this.sloop(L, q.huis), schiet = L.some(l => TUIG.some(e => e !== 'ram' && (l.troep[e] ?? 0) > 0)), voor = this.heel(q.g); q.g.schade = clamp((q.g.schade ?? 0) + s, 0, 1); if (Math.floor(voor * 5) !== Math.floor(this.heel(q.g) * 5)) this.w.versie++; q.f.brood = Math.max(0, q.f.brood - 1 / 30); if (schiet) q.f.wacht *= .992; if (!q.f.brood) q.f.wacht *= .94;
      const raak = q.f.wacht * .011 * (.4 + .6 * this.heel(q.g)) * (1 + .15 * this.r.b.eeuw(Math.max(0, q.huis))), tot = L.reduce((n, l) => n + troepTel(l.troep), 0); for (const l of L) { l.voor!.dagen++; if (tot > 14) { const f = clamp(raak / tot, 0, .04); for (const e in l.troep) if (!(TUIG as readonly string[]).includes(e)) l.troep[e as 'speer']! *= 1 - f; } }
      if (!this.staat(q)) { this.val(q, L[0], this.heel(q.g) <= .04 ? 'stukgeschoten' : 'uitgehongerd'); if (!L[0].huis) this.w.meld('goed', 'fort', 'Het fort geeft zich over', `De weg door ${this.prov(q.g)!.naam} is vrij.`, q.g); continue; } for (const l of L) if (l.huis && l.voor && l.voor.dagen % 4 === 3) this.beslis(l, q); }
  }
  /** Een andere vorst voor een fort: bestormen als het kan, erlangs als er haast is, en anders graven. */
  private beslis(l: Leger, q: Post) { const k = this.kans(l, q), d = l.voor!.dagen, tuig = TUIG.some(e => (l.troep[e] ?? 0) > 0), g = this.rng.next(), S = this.r.sp, om = S.list(l.huis).om; /* wie wel eens een kaart bekijkt, trekt eromheen als dat niet te ver is */ if (om && d < 9 && !(tuig && k > .8)) { const u = S.omweg(l); if (u && (u.g.langer < om || u.meter < 700 * om) && !S.omtrek(l)) return; } if (d >= LADDERS * .8 && k > (tuig && this.heel(q.g) > .45 ? .9 : .74)) { this.bestorm(l); return; } const n = troepTel(l.troep); if (n < q.f.wacht * 2.2 || l.moreel < 28 || d > 70) { l.voor = undefined; this.o.naarHuis(l); return; } if (!tuig && d > 10 && this.glipverlies(l, q) < .1 && g < .35) this.glip(l); }
  /** Het land kreeg een andere heer, en het fort dus ook. */
  private wisselt(q: Post) { const was = q.f.huis; q.f.huis = q.huis; q.f.wacht = Math.min(q.f.wacht, 12); for (const l of this.omheen(q.g.id)) l.voor = undefined; const p = this.prov(q.g)!; if (!q.huis) this.w.meld('goed', 'fort', `Het fort in ${p.naam} hoort nu bij ons`, 'Er trekt een nieuwe wacht in.', q.g); else if (!was) this.w.meld('gevaar', 'fort', `Ons fort in ${p.naam} is kwijt`, `${this.r.huizen[q.huis].naam} zet er een eigen wacht in.`, q.g); this.versie++; this.w.versie++; }
  maand() {
    const { o, r, w } = this, A = this.alle(); for (const q of A) { if (this.omheen(q.g.id).length || (this.prov(q.g) && o.belegeraars(this.prov(q.g)!).length) || o.legers.some(l => !l.vloot && this.vijandig(l, q) && (() => { const p = r.v.plek(l); return Math.hypot(p.x - q.g.x, p.z - q.g.z) < 900; })())) continue; const m = this.max(q.huis); q.f.wacht = Math.min(m, q.f.wacht + 12); q.f.brood = BROOD; const s = q.g.schade ?? 0; if (s > 0) { const stuk = Math.min(.2, s); if (!q.huis) { const nee = w.heeft(26, { steen: 6 }); if (nee) continue; w.betaal('Bouw', 26, { steen: 6 }); } q.g.schade = s - stuk < .01 ? undefined : s - stuk; w.versie++; } }
    /* langs-lijstjes van wie weer thuis is */ for (const l of o.legers) if (l.langs && r.prov[l.prov]?.eigenaar === l.huis && !l.pad.length) l.langs = undefined; for (const h of r.vorsten()) this.plan(h.id);
  }

  // ─── Andere vorsten bouwen ───
  /** Een vorst met geld zet een fort langs de weg waar hij gevaar verwacht. */
  private plan(h: number) { const { r, o } = this, H = r.huizen[h], A = this.alle().filter(q => q.huis === h), L = r.landen(h); if (H.opstand || !L.length || (H.goud ?? 0) < FORTPRIJS * 1.25 || A.length >= (H.aard === 'krijgshaftig' ? 4 : 3) || A.length >= L.length || this.rng.next() > (H.aard === 'krijgshaftig' ? .3 : o.vijanden(h).length ? .26 : .12)) return; const K = this.kandidaten(h, A); for (const k of K.slice(0, 3)) if (this.bouw(k.p, k.b)) { H.goud! -= FORTPRIJS; if (!k.b.eigenaar) this.w.meld('info', 'fort', `${H.naam} bouwt een fort`, `Aan de grens in ${k.p.naam}. Wie daar langs wil, moet eerst langs hun kanonnen of hun bogen.`); return; } }
  private kandidaten(h: number, A: Post[]) { const { r, o } = this, K: { p: Provincie; b: Provincie; s: number }[] = []; for (const p of r.landen(h)) { if (A.some(q => this.prov(q.g) === p) || o.belegeraars(p).length) continue; for (const b of p.buren) { const B = r.prov[b]; if (B.zee || B.eigenaar === h || B.eigenaar < 0 || o.isVriend(h, B.eigenaar)) continue; K.push({ p, b: B, s: (o.isVijand(h, B.eigenaar) ? 3 : 0) + (p.id === r.huizen[h].hoofd ? 1 : 0) + (B.eigenaar ? 0 : .6) + hash01(p.id * 31 + b, this.w.seed, 5) }); } } return K.sort((a, b) => b.s - a.s); }
  /** Een plek langs de weg die een leger uit b naar de stad van p neemt, een eindje achter de grens. */
  plek(p: Provincie, b: Provincie): (V2 & { rot: number }) | null {
    const v = this.r.v, C = v.C, z = v.zetel(p.id); if (!v.zetel(b.id) && b.id !== C.thuis) return null; const W = v.tussen(v.plaats(b, { huis: b.eigenaar, vloot: false }, false, 0), v.plaats(p, { huis: b.eigenaar, vloot: false }, true, 0), false); let g = -1; for (let d = W.L; d >= 0; d -= 30) { const q = opLijn(W, d); if (C.provincie(q.x, q.z) !== p.id) { g = d; break; } } if (g < 0) return null; const s = 1;
    for (const af of [150, 210, 280, 360, 450]) for (const zij of [52, -52, 74, -74]) { const q = opLijn(W, clamp(g + s * af, 0, W.L)), x = q.x + Math.cos(q.rot) * zij, y = q.z - Math.sin(q.rot) * zij, rot = Math.atan2(q.x - x, q.z - y); if (C.provincie(x, y) !== p.id || (z && Math.hypot(z.x - x, z.z - y) < z.r + 210) || Math.max(Math.abs(x), Math.abs(y)) < HALF + 30 || !this.past(x, y, rot)) continue; return { x, z: y, rot }; } return null;
  }
  private past(x: number, z: number, rot: number) { const w = this.w, K = this.r.v.C.kaart, m = w.maten('fort'), q = { x, z, rot, ...m }; let lo = 1e9, hi = -1e9; for (const ex of [-.5, 0, .5]) for (const ez of [-.5, 0, .5]) { const h = K.hoogte(x + Math.cos(rot) * ex * m.b + Math.sin(rot) * ez * m.d, z - Math.sin(rot) * ex * m.b + Math.cos(rot) * ez * m.d); lo = Math.min(lo, h); hi = Math.max(hi, h); } return lo > 1.6 && hi - lo < 6 && !w.botst(q) && w.kavels.wegVrij(q) && !w.akkerRaakt(q) && !w.buurland?.raakt(q) && !this.G.some(g => Math.hypot(g.x - x, g.z - z) < RUIM); }
  bouw(p: Provincie, b: Provincie): Gebouw | null { this.alle(); const q = this.plek(p, b); if (!q) return null; const g = this.w.zet('fort', q.x, q.z, q.rot, 0, 1); if (p.eigenaar) g.staat = 'bezet'; this.w.kavels.ruim(this.w.blok(g)); return g; }
  /** In een oud rijk staan er al een paar. */
  begin(showcase: boolean) { if (!showcase) return; for (const h of this.r.vorsten()) if (h.aard === 'krijgshaftig' || hash01(h.id, this.w.seed, 9) < .45) { const K = this.kandidaten(h.id, []); for (const k of K.slice(0, 3)) if (this.bouw(k.p, k.b)) break; } }

  naarJson() { return [...this.M.values()].map(f => [f.id, f.huis, Math.round(f.wacht * 10) / 10, +f.brood.toFixed(2)]); }
  vanJson(j: ReturnType<Forten['naarJson']> | undefined) { this.M.clear(); this.v = -1; for (const [id, huis, wacht, brood] of j ?? []) this.M.set(id, { id, huis, wacht, brood }); }
}
