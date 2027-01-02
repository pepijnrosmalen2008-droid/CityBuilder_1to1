import { deel, troepTel } from '../core/eenheden';
import { Gebouw, info } from '../core/gebouwen';
import { HALF } from '../core/kaart';
import { clamp } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { KRACHT, TUIG } from './beleg';
import type { Ring } from './beleg';
import { Brand, Door, Herstel } from './brand';
import { tel } from './bouwplan';
import type { Leger } from './oorlog';
import type { Provincie, Rijk } from './rijk';
import { MAAND } from './wereld';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// BRANDSCHATTEN: legers slopen en verbranden wat ze tegenkomen
// Een leger loopt naar een gebouw, haalt eruit wat waarde heeft, gooit er een fakkel in en gaat door naar het
// volgende. Hutten gaan zo; een kerk of een toren kost dagen hakken. Wat achter een muur staat is veilig tot er
// een gat in zit. Het levert goud en brood op, maar de mensen vergeten het niet, en een verbrande stad is na de
// verovering ook voor de winnaar niets waard. Voor iedereen gelden dezelfde regels.
// ════════════════════════════════════════════════════════════════════════════════════

/** Het gebouw waar een leger op afgaat. */
export interface Sloop { x: number; z: number; /** De speler wees het zelf aan. */ kies?: true }
/** Wat een leger op deze tocht aanrichtte. */
export interface Roof { n: number; huizen: number; goud: number; t: number; p: number }
/** Zo ver om zich heen zoekt een leger dat alles platbrandt, gemeten vanaf waar het begon. */
export const ROND = 290;
/** Zo dicht moeten de mannen erbij staan. */ const BIJ = 30;
/** Wie zo dichtbij staat, houdt blussers en bouwvakkers weg. */ export const DREIGING = 170;
const straal = (w: Wereld, g: Gebouw) => { const m = w.maten(g.type, g.model); return Math.max(m.b, m.d) / 2; };

export class Brandschat {
  private rng: Rng; private plekken: { x: number; z: number; huis: number }[] = []; /** Eigen houtje: wat de mensen in een streek zelf kunnen missen, per provincie hout en steen. */ private pot = new Map<number, [number, number]>(); /** Gebouwen die nu onder handen genomen worden, voor het beeld. */ werk: { g: Gebouw; w: Wereld; l: Leger }[] = []; /** Hoeveel er deze maand door ons toedoen brandde. */ private wreed = 0;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x3b0d); this.thuis(); }
  private get o() { return this.r.o; }
  private thuis() { const w = this.r.w; w.br.vijand = (x, z) => this.dreigt(0, x, z); }

  // ─── Herstel in andere steden ───
  /** Koppelt een stadje aan zijn streek: wie er dreigt, en waar de bouwstof vandaan komt. */
  koppel(w: Wereld, p: Provincie) { w.br.vijand = (x, z) => this.dreigt(p.eigenaar, x, z); w.br.bron = this.bron(p); }
  private van(p: Provincie) { let q = this.pot.get(p.id); if (!q) this.pot.set(p.id, q = [24, 14]); return q; }
  private bron(p: Provincie): Herstel {
    const v = () => this.r.h.h[p.id]?.v, over = (g: 'hout' | 'steen') => Math.max(0, (v()?.[g] ?? 0) - this.r.h.nodig(p)[g] * .4);
    return { ploegen: () => this.r.bl.van(p) ? 0 : 2 + Math.floor(this.r.b.huisTal(p) / 20), heeft: (h, s) => { const q = this.van(p); return q[0] + over('hout') >= h && q[1] + over('steen') >= s; },
      neem: (h, s) => { const q = this.van(p), V = v(); const k = Math.min(q[0], h), m = Math.min(q[1], s); q[0] -= k; q[1] -= m; if (V) { V.hout = Math.max(0, V.hout - (h - k)); V.steen = Math.max(0, V.steen - (s - m)); } },
      blus: () => clamp(.34 + .13 * tel(p.bouw ?? '', 'p') + .08 * tel(p.bouw ?? '', 't'), .2, 1), gevallen: (g, door) => this.gevallen(p, g, door) };
  }
  /** Wie zijn huis verliest slaapt bij de buren, of is weg. */
  private gevallen(p: Provincie, g: Gebouw, door: Door) { const L = this.r.lv.l[p.id]; if (g.type === 'huis') p.bevolking = Math.max(40, Math.round(p.bevolking - (3 + g.stand * 2) * (door === 'vuur' ? .5 : 1.4))); if (L) L.schade = Math.min(.9, L.schade + .004); if (door !== 'vuur') { p.onrust = Math.min(95, p.onrust + .35); p.welvaart = Math.max(.1, p.welvaart - .0016); } this.r.v.versie++; }
  /** Welk deel van de huizen, boerderijen en groeven nog overeind staat. */
  rest(p: Provincie) { const c = this.r.v?.brandstand(p.id); if (!c || !c.puin) return { plaats: 0, boer: 1, winning: 1 }; return { plaats: c.plaats, boer: clamp(1 - c.boeren / (tel(p.bouw ?? '', 'b') + 2), .1, 1), winning: clamp(1 - c.winning / Math.max(1, tel(p.bouw ?? '', 'd')), .1, 1) }; }

  // ─── Wie dreigt er ───
  /** Staat er hier een vijand van dit huis? */
  dreigt(huis: number, x: number, z: number, R = DREIGING) { for (const q of this.plekken) if ((q.x - x) ** 2 + (q.z - z) ** 2 < R * R && this.o.isVijand(huis, q.huis)) return true; return false; }

  // ─── Mag het, en hoe lang duurt het ───
  /** De provincie, de stad en het gebouw op deze plek. */
  op(x: number, z: number): { g: Gebouw; w: Wereld; p: Provincie } | null { const r = this.r, p = r.prov[r.v.C.provincie(x, z)]; if (!p || p.zee) return null; for (const w of [r.v.stad(p.id), r.w]) { if (!w) continue; let g = w.gebouwOp({ x, z }); if (!g) { let b = 9; for (const q of w.gebouwenBij(x, z, 9)) { const d = Math.hypot(q.x - x, q.z - z); if (d < b) { b = d; g = q; } } } if (g) return { g, w, p }; } return null; }
  /** Is er een weg naar binnen? */
  private open(p: Provincie) { const bl = this.r.bl; return !bl.ommuurd(p) || !!bl.van(p)?.binnen || bl.gaten(p) > 0; }
  /** Waarom dit leger dit gebouw niet kan slopen, of null. */
  mag(l: Leger, g: Gebouw, w: Wereld, p: Provincie): string | null {
    if (l.vloot) return 'Vanaf het water lukt dat niet: zet eerst soldaten aan land'; if (p.eigenaar === l.huis) return 'Dit is ons eigen land'; if (!this.o.isVijand(l.huis, p.eigenaar)) return `Vrede met ${this.r.huizen[Math.max(0, p.eigenaar)].naam}`; if (g.type === 'kasteel') return 'De burcht valt alleen bij een beleg'; if (g.type === 'fort') return 'Een fort vraagt om een beleg'; if (g.staat === 'puin') return 'Hier ligt al puin'; if (g.staat === 'bezet') return 'Dit is van onszelf: herover het land'; if (!Brand.kan(g)) return 'Daar valt niets aan te slopen'; if (!this.open(p) && w.binnenMuur(g)) return 'Dit staat achter de muur. Breek daar eerst een gat in'; return null;
  }
  /** Wat een leger per dag neerhaalt. */
  kracht(l: Leger) { const n = Math.min(180, troepTel(deel(l.troep, false))); let t = n * .3; for (const e of TUIG) t += (l.troep[e] ?? 0) * KRACHT[e][1] * .9; return t * (.6 + l.moreel / 250); }
  /** Hoeveel dagen het ongeveer kost tot het brandt of instort. */
  dagen(l: Leger, g: Gebouw, w: Wereld) { const v = w.br.vlambaar(g); return Math.max(1, Math.ceil((g.conditie - (v > .9 ? .86 : v > .45 ? .74 : v ? .5 : 0)) * Brand.taai(g) / Math.max(1, this.kracht(l)))); }

  // ─── Bevelen ───
  /** Stuurt een leger op een gebouw af. */
  stuur(l: Leger, x: number, z: number): string | null { const q = this.op(x, z); if (!q) return 'Daar staat niets'; const f = this.mag(l, q.g, q.w, q.p); if (f) return f; if (l.slag) return 'Dit leger vecht al'; if (l.beleg) { l.brand = true; return q.w.binnenMuur(q.g) && !this.r.bl.van(q.p)?.binnen && !this.r.bl.tuig([l]).katapult && !this.r.bl.tuig([l]).blijde && !this.r.bl.tuig([l]).bombarde ? 'De belegeraars steken de voorstad aan; over de muur kunnen ze niet' : null; } const e = this.loop(l, q.g, q.w); if (e) return e; l.sloop = { x: q.g.x, z: q.g.z, kies: true }; l.kern = undefined; return null; }
  /** Loop tot vlak voor het gebouw. */
  private loop(l: Leger, g: Gebouw, w: Wereld): string | null { const s = l.sloop, k = l.kern, f = this.loopt(l, g, w); l.sloop = s; l.kern = k; return f; }
  private loopt(l: Leger, g: Gebouw, w: Wereld): string | null { const h = this.r.v.plek(l), a = Math.atan2(h.x - g.x, h.z - g.z), R = straal(w, g); if (Math.hypot(h.x - g.x, h.z - g.z) < R + BIJ && !h.loopt) return null; for (const d of [0, .7, -.7, 1.5, -1.5, 3.1]) { const x = g.x + Math.sin(a + d) * (R + 15), z = g.z + Math.cos(a + d) * (R + 15); if (w.binnenMuur({ x, z }) && !w.binnenMuur(g)) continue; const f = this.o.naar(l, x, z, Math.atan2(g.x - x, g.z - z)); if (!f) { const q = l.post; if (q && Math.hypot(q[0] - g.x, q[1] - g.z) < R + 70) return null; } else if (d === 3.1) return f; } return null; }
  /** Houdt op met slopen; het leger blijft staan. */
  stop(l: Leger) { l.sloop = undefined; l.kern = undefined; this.klaar(l); }
  /** Zet het platbranden aan of uit. */
  zet(l: Leger, aan: boolean) { l.brand = aan || undefined; if (!aan) this.stop(l); this.r.versie++; }

  // ─── Het volgende doel ───
  /** Het gebouw dat hierna aan de beurt is: dichtbij, en liefst een huis of een boerderij. */
  kies(l: Leger, van: { x: number; z: number }, R = ROND): { g: Gebouw; w: Wereld; p: Provincie } | null {
    const r = this.r, h = r.v.plek(l); let b: { g: Gebouw; w: Wereld; p: Provincie } | null = null, bd = 1e9; const gezien = new Set<number>(); for (const [x, z] of [[van.x, van.z], [h.x, h.z]]) { const n = r.v.C.provincie(x, z), p = r.prov[n]; if (!p || p.zee || gezien.has(n) || !this.o.isVijand(l.huis, p.eigenaar)) continue; gezien.add(n); const S = r.v.stad(n); for (const w of S && S !== r.w ? [S, r.w] : [r.w]) for (const g of w.gebouwenBij(van.x, van.z, R)) { if (g.staat === 'puin' || g.staat === 'brand' || g.staat === 'bezet') continue; if (w === r.w && S !== r.w && r.v.C.provincie(g.x, g.z) !== n) continue; const d = Math.hypot(g.x - h.x, g.z - h.z) + Brand.taai(g) * .16 - (g.type === 'boerderij' ? 50 : 0); if (d < bd && !this.mag(l, g, w, p)) { bd = d; b = { g, w, p }; } } } return b;
  }
  /** Een boerderij of mijn buiten de muur: daar gaat een groep plunderaars heen. */
  buiten(p: Provincie, huis: number): { x: number; z: number } | null { const w = this.r.v.stad(p.id), K: Gebouw[] = []; if (!w) return null; for (const g of w.gebouwen.values()) if ((info(g.type).groep === 'voedsel' || info(g.type).groep === 'grondstof') && g.staat === 'klaar' && !w.binnenMuur(g) && Math.max(Math.abs(g.x), Math.abs(g.z)) < (w === this.r.w ? HALF - 30 : 1e9)) K.push(g); const vrij = K.filter(g => !this.r.tw.gedekt(g.x, g.z, huis)), L = vrij.length ? vrij : K; return L.length ? L[Math.floor(this.rng.next() * L.length)] : null; }

  // ─── Elke dag ───
  stap() {
    const { r, o } = this; this.plekken.length = 0; this.werk.length = 0; for (const l of o.legers) if (!l.vloot) { const p = r.v.plek(l); this.plekken.push({ x: p.x, z: p.z, huis: l.huis }); }
    for (const l of [...o.legers]) { if (l.vloot || (!l.sloop && !l.brand && !l.tocht)) continue; if (l.slag || l.beleg || l.rust > 0 || o.gebonden(l)) continue; this.leger(l); } for (const [id, R] of r.bl.ring) this.ring(r.prov[id], R);
  }
  private leger(l: Leger) {
    const r = this.r, h = r.v.plek(l); if (h.loopt || l.pad.length || l.keer || /* plunderaars laden eerst hun buit op */ (l.tocht && l.roof && r.w.tel - l.roof.t < 70)) return; const hier = r.prov[l.prov]; if (!this.o.isVijand(l.huis, hier?.eigenaar ?? l.huis)) { if (l.sloop || l.roof) this.stop(l); return; }
    let q = l.sloop ? this.op(l.sloop.x, l.sloop.z) : null; if (q && (q.g.staat === 'brand' || this.mag(l, q.g, q.w, q.p))) { q = null; l.sloop = undefined; } if (!q) { if (!l.brand && !l.tocht) { this.klaar(l); return; } l.kern ??= [Math.round(h.x), Math.round(h.z)]; q = this.kies(l, { x: l.kern[0], z: l.kern[1] }); if (!q) { this.klaar(l); return; } l.sloop = { x: q.g.x, z: q.g.z }; }
    const { g, w, p } = q; if (Math.hypot(h.x - g.x, h.z - g.z) > straal(w, g) + BIJ + 34) { const post = l.post, f = this.loop(l, g, w); if (f || (!l.keer && !l.pad.length)) { /* er is geen weg heen */ l.sloop = undefined; l.post = post; if (l.kern) l.kern = undefined; if (!l.brand && !l.tocht) this.klaar(l); else this.sla(l, g, w, p); } return; } this.sla(l, g, w, p);
  }
  /** Een dag hakken, trekken en stoken. */
  private sla(l: Leger, g: Gebouw, w: Wereld, p: Provincie) { this.werk.push({ g, w, l }); this.weer(l, p, g); if (!this.o.legers.includes(l)) return; const v = w.br.vlambaar(g), stort = w.br.raak(g, this.kracht(l) / Brand.taai(g), 'tuig'); if (stort) { this.buit(l, g, p); return; } if (v && g.conditie <= (v > .9 ? .86 : v > .45 ? .74 : .5)) { w.br.steek(g, .4, 'vijand'); this.buit(l, g, p); } }
  /** Wat er te halen viel. */
  private buit(l: Leger, g: Gebouw, p: Provincie) {
    const r = this.r, w = r.w, T = info(g.type), R = l.roof ??= { n: 0, huizen: 0, goud: 0, t: w.tel, p: p.id }; l.sloop = undefined; let goud = Math.round((g.type === 'huis' ? 3 + g.stand * 7 : T.groep === 'voedsel' ? 7 : T.groep === 'handel' ? 46 : T.dekt?.soort === 'geloof' ? 38 : 12) * (.5 + p.welvaart) * (.7 + this.rng.next() * .6)); R.n++; R.t = w.tel; if (g.type === 'huis') R.huizen++; if (T.groep === 'voedsel') l.mond = Math.min(r.pv.max(l), (l.mond ?? 3) + Math.min(.5, 40 / Math.max(40, troepTel(l.troep)))); const thuis = p.id === r.thuis.id && !p.eigenaar; if (thuis) { goud = Math.round(Math.min(goud, Math.max(0, w.goud) * .02)); if (goud) w.betaal('Plundering', goud); } R.goud += goud; if (!l.huis) w.ontvang('Krijgsbuit', goud); else r.huizen[l.huis].goud = (r.huizen[l.huis].goud ?? 0) + goud;
    this.o.score(l.huis, p.eigenaar, .35); r.gh.boos(Math.max(0, p.eigenaar), l.huis, .3); l.moreel = Math.min(100, l.moreel + .6); if (!l.huis) this.wreed++; r.v.versie++; if (!p.eigenaar) { const sl = `brandschat${p.id}`; if ((this.gemeld.get(sl) ?? -1e9) < w.tel - MAAND) { this.gemeld.set(sl, w.tel); w.meld('gevaar', 'vuur', `${T.naam} in ${p.naam} in brand gestoken`, `Mannen van ${r.huizen[l.huis].naam} branden alles plat. Stuur soldaten, of zet een toren neer die tot daar schiet.`, { x: g.x, z: g.z }); w.gebeurtenissen.push({ soort: 'oorlog' }); } }
  }
  private gemeld = new Map<string, number>();
  /** De bezetting van de stad kijkt niet rustig toe als het dichtbij gebeurt. */
  private weer(l: Leger, p: Provincie, g: Gebouw) { const r = this.r, z = p.id === r.thuis.id ? r.w.kaart.burcht : r.v.zetel(p.id); if (!z || Math.hypot(z.x - g.x, z.z - g.z) > 330) return; const wacht = r.bl.bezetting(p), n = troepTel(l.troep); if (wacht < 8 || n < 1) return; this.o.geraakt(l, Math.min(.03, wacht * .0035 / n)); if (p.id !== r.thuis.id) p.garnizoen *= 1 - Math.min(.02, n * .0016 / wacht); }
  /** Er is niets meer, of het leger kreeg iets anders te doen: maak de rekening op. */
  private klaar(l: Leger) { const R = l.roof; l.sloop = undefined; if (!R) return; l.roof = undefined; l.kern = undefined; if (!R.n || l.huis) return; const p = this.r.prov[R.p], a = R.n - R.huizen; this.r.w.meld('info', 'vuur', `${l.naam} is klaar in ${p.naam}`, `${[R.huizen ? `${R.huizen} ${R.huizen > 1 ? 'huizen' : 'huis'}` : '', a ? `${a} ${a > 1 ? 'andere gebouwen' : 'ander gebouw'}` : ''].filter(Boolean).join(' en ')} in brand, ${R.goud} goud aan buit.`, this.r.v.plek(l)); }

  // ─── Rond een belegerde stad ───
  /** Belegeraars die mogen branden steken de voorstad aan, en schieten vuur over de muur als ze daar tuig voor hebben. Vechten ze in de straten, dan brandt het daar vanzelf. */
  private ring(p: Provincie, R: Ring) {
    const r = this.r, B = r.bl.leger(p), A = B.filter(l => l.brand); if (!B.length || (!A.length && !R.binnen)) return; const w = r.bl.wereld(p); if (!w) return; const z = r.bl.kasteel(p); if (!z) return; const wal = r.bl.ommuurd(p) && !R.binnen, man = (A.length ? A : B).reduce((s, l) => s + troepTel(l.troep), 0), L = A[0] ?? B[0]; if (R.dagen % 3 === 0 && A.length) { /* de voorstad */ let b: Gebouw | null = null, bd = 1e9; const k = r.v.plek(L); for (const g of w.gebouwenBij(z.x, z.z, 560)) { if (g.staat === 'puin' || g.staat === 'brand' || (wal && w.binnenMuur(g)) || this.mag(L, g, w, p)) continue; const d = Math.hypot(g.x - k.x, g.z - k.z) + Brand.taai(g) * .3; if (d < bd) { bd = d; b = g; } } if (b) { this.werk.push({ g: b, w, l: L }); if (w.br.raak(b, man * .9 / Brand.taai(b), 'tuig')) this.buit(L, b, p); else if (w.br.vlambaar(b) && b.conditie < .8) { w.br.steek(b, .4, 'vijand'); this.buit(L, b, p); } } }
    const T = r.bl.tuig(A), vuur = R.binnen ? .55 + man / 900 : T.katapult * .05 + T.blijde * .08 + T.bombarde * .05 + T.veldkanon * .03; if (vuur > 0 && this.rng.next() < vuur) { const H = [...w.gebouwenBij(z.x, z.z, 260)].filter(g => g.type === 'huis' && g.staat === 'klaar' && (R.binnen || w.binnenMuur(g))), g = H[Math.floor(this.rng.next() * H.length)]; if (g && w.br.steek(g, R.binnen ? .4 : .24, 'vijand')) { w.gebeurtenissen.push({ soort: 'brand', id: g.id }); if (R.binnen) this.buit(L, g, p); } } const brandt = w.br.tel.brandt; if (brandt) { R.moed = Math.max(0, R.moed - Math.min(1, brandt * .09)); R.land = Math.max(0, R.land - Math.min(.3, brandt * .02)); }
  }

  // ─── Elke maand ───
  maand() {
    const r = this.r, w = r.w; for (const p of r.prov) if (!p.zee && p.id !== r.thuis.id) { const q = this.van(p); q[0] = Math.min(70, q[0] + 18); q[1] = Math.min(46, q[1] + 9); const s = r.v.stadKlaar(p.id); if (s) { s.br.maand(); /* is de vesting of de eeuw verder, dan gaan de torens mee */ r.tw.kleed(s, p, false); } }
    /* wat we zelf aanrichtten gaat van mond tot mond */ if (this.wreed) { const n = this.wreed; this.wreed = 0; const a = Math.min(6, n * .22); w.aanzien = Math.max(0, w.aanzien - a); if (n > 7) { for (const h of r.vorsten()) if (h.band !== 'oorlog') h.relatie = Math.max(-100, h.relatie - Math.min(5, n * .2)); w.meld('let', 'vuur', 'Er wordt over ons gepraat', `${n} gebouwen in de as in één maand. Andere vorsten vinden het te veel, en priesters preken erover.`); } }
    for (const l of this.o.legers) if (l.roof && w.tel - l.roof.t > MAAND * 1.2) this.klaar(l);
  }
  /** Een vorst die een hekel aan ons heeft of van vechten houdt, laat zijn belegeraars branden. */
  wil(l: Leger, p: Provincie) { const h = this.r.huizen[l.huis]; if (!l.huis || !h || h.opstand) return false; return hash01(l.id, p.id, this.r.w.maandNr >> 3) < ({ krijgshaftig: .6, sluw: .4, handelsgeest: .2, vroom: .14, eigen: .3 } as Record<string, number>)[h.aard] + this.r.gh.haat(l.huis, Math.max(0, p.eigenaar)) * .005; }

  naarJson() { return { pot: [...this.pot].map(([p, [h, s]]) => [p, +h.toFixed(1), +s.toFixed(1)]), rng: this.rng.staat, wreed: this.wreed, steden: this.r.v.naarBrand() }; }
  vanJson(j?: ReturnType<Brandschat['naarJson']>) { if (!j) return; this.pot = new Map(j.pot.map(([p, h, s]) => [p, [h, s]])); this.rng.staat = j.rng; this.wreed = j.wreed ?? 0; this.r.v.vanBrand(j.steden); }
}
