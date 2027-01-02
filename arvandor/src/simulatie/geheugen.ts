import { clamp } from '../core/math';
import { hash01 } from '../core/rng';
import type { Huis, Provincie, Rijk } from './rijk';
import type { Reden } from './staatkunde';

// ════════════════════════════════════════════════════════════════════════════════════
// GEHEUGEN: wat steden en vorstenhuizen generaties lang onthouden
// Een verloren stad, een plundering of een huwelijk telt niet alleen nu. Huizen dragen hun wrok over aan hun
// kinderen, een streek weet nog onder wie ze hoorde, en elke stad heeft een eigen geschiedenis. Elk jaar
// wordt de hele kaart vastgelegd, zodat je later kunt terugkijken hoe de rijken groeiden en vielen.
// ════════════════════════════════════════════════════════════════════════════════════

/** Jaar, icoon, zin, provincie (of -1) en gewicht: 1 telt voor de stad zelf, 2 voor het rijk, 3 voor de hele wereld. */
export type Feit = [jaar: number, icoon: string, tekst: string, prov: number, zwaar: number];
/** De kaart op één moment: per landprovincie de eigenaar en het aantal inwoners (honderdtallen, twee tekens). */
export interface Snede { j: number; e: string; v: string }
export interface Stam { /** Familienaam van wie nu regeert. */ n: string; sinds: number; /** De hoeveelste familie op deze troon. */ nr: number }
/** Zoveel feiten bewaren we; de kleine, oude vallen er als eerste uit. */ const MAX = 640, /** Zo lang houdt een huis vol dat een verloren streek nog van hem is. */ CLAIM = 70, /** Na zoveel jaar hoort een streek er echt bij. */ WORTEL = 30;
const STAMMEN = ['Adelmoed', 'Arkelstein', 'Berengaar', 'Brakenhorst', 'Dalemark', 'Eggerik', 'Everzwaard', 'Falkenrade', 'Gerlach', 'Haveling', 'Hardenstein', 'Ingelmar', 'Karelsberg', 'Leeuwenmond', 'Liudger', 'Maasdrecht', 'Nachtegael', 'Odinga', 'Ravensteen', 'Reinaert', 'Roderik', 'Sterrenburg', 'Tankred', 'Ubbinga', 'Valkenaer', 'Waldrade', 'Wolfaard', 'Zilverhand'];
const STICHTERS: Record<string, [string, string][]> = {
  kust: [['schip', 'Vissers bouwden hier de eerste hutten op het duin'], ['kerk', 'Monniken begonnen een klooster aan zee'], ['vuur', 'Een vuurbaak voor de schepen, en daaromheen een dorp'], ['haven', 'Kooplui van overzee bleven hier een winter, en gingen niet meer weg']],
  gebergte: [['steen', 'Steenhouwers sloegen hun kamp op tegen de berg'], ['kasteel', 'Een burchtheer koos de pas om tol te heffen'], ['ijzer', 'Een herder vond erts in de beek, en de smeden volgden'], ['zwaard', 'Een garnizoen dat de pas bewaakte liet hun gezinnen overkomen']],
  woud: [['hout', 'Houthakkers maakten een open plek in het bos'], ['kerk', 'Een kluizenaar bouwde hier een kapel bij de bron'], ['hert', 'Het jachtslot van een vorst, met een dorp voor zijn knechten'], ['vuur', 'Kolenbranders bleven waar het hout het beste brandde']],
  vlakte: [['ploeg', 'Boeren legden hun akkers rond een oude hoeve'], ['markt', 'Waar twee wegen kruisten ontstond een markt'], ['wegkruis', 'Een herberg bij de doorwaadbare plaats groeide uit tot een dorp'], ['zwaard', 'Veteranen kregen hier land als dank voor hun dienst'], ['water', 'Drie gehuchten dijkten samen het lage land in']] };

export class Geheugen {
  feiten: Feit[] = []; sneden: Snede[] = []; /** Hoeveel huis a tegen huis b heeft, -60 (vrienden) tot 100 (erfvijand). */ wrok: number[][] = []; stam: Stam[] = []; /** Per provincie: welk huis er nog recht op meent te hebben, en sinds welk jaar het haar kwijt is. */ claims: Record<number, [number, number][]> = {}; /** Jaar waarin de huidige heer er kwam. */ private sinds: number[] = []; /** Grootste bevolking die een stad ooit had, en wanneer. */ top: [number, number][] = []; versie = 0; private land: number[] = []; /** Zo groot was elk huis op zijn hoogtepunt: aantal provincies en jaar. */ hoogte: [number, number][] = []; /** Laatste oorlogsjaar van elk huis. */ private slag: number[] = [];
  constructor(private r: Rijk) {}
  private get jaar() { return this.r.w.jaar; }
  begin() { const { r } = this; this.land = r.prov.filter(p => !p.zee).map(p => p.id); for (const p of r.prov) this.sinds[p.id] = this.jaar - 45; this.vul(); for (const h of r.huizen) this.hoogte[h.id] = [r.landen(h.id).length, this.jaar]; this.neem(); }
  /** Zoveel jaar leeft een huis al in vrede. */ rust(h: number) { return this.jaar - (this.slag[h] ?? this.r.w.begin); }
  private vul() { const n = this.r.huizen.length, seed = this.r.w.seed; while (this.wrok.length < n) this.wrok.push([]); for (const q of this.wrok) while (q.length < n) q.push(0); for (const h of this.r.huizen) this.stam[h.id] ??= { n: this.naam(h.id, 0, seed), sinds: this.jaar - 30 - Math.floor(hash01(h.id, seed, 4) * 90), nr: 1 }; }
  private naam(h: number, nr: number, seed: number) { let i = Math.floor(hash01(h, nr, seed) * STAMMEN.length); for (let k = 0; k < STAMMEN.length && this.stam.some(s => s?.n === STAMMEN[i]); k++) i = (i + 1) % STAMMEN.length; return STAMMEN[i]; }

  // ─── Opschrijven ───
  feit(icoon: string, tekst: string, prov = -1, zwaar = 1) { this.feiten.push([this.jaar, icoon, tekst, prov, zwaar]); this.versie++; if (this.feiten.length > MAX) { let b = 0, bs = 1e9; for (let i = 0; i < this.feiten.length * .8; i++) { const f = this.feiten[i], s = f[4] * 140 + i * .35; if (s < bs) { bs = s; b = i; } } this.feiten.splice(b, 1); } }
  /** De geschiedenis van één stad, met de stichting vooraan. */
  van(p: Provincie): Feit[] { return [this.stichting(p), ...this.feiten.filter(f => f[3] === p.id)]; }
  /** Wat een stad in vrede opschrijft: haar eerste muur, de kerk, en de dag dat ze een echte stad werd. Elk ding één keer. */
  mijlpaal(p: Provincie, stap: string, naam: string, huizen: number) {
    const h = this.r.huizen[p.eigenaar], zet = (icoon: string, tekst: string, merk = tekst) => { if (!this.feiten.some(f => f[3] === p.id && f[2].includes(merk))) this.feit(icoon, tekst, p.id, 1); };
    if (stap === 'h') { if (huizen === 34) zet('boek', h && !h.opstand && h.vorst ? `${h.titel} ${h.vorst} geeft ${p.naam} stadsrechten` : `${p.naam} geeft zichzelf stadsrechten`, 'stadsrechten'); else if (huizen === 64) zet('huis', `${p.naam} bouwt nieuwe wijken buiten de oude kern`); else if (huizen === 104) zet('mensen', `${p.naam} hoort nu bij de grootste steden van het land`); return; }
    const i = ({ f: 'muur', q: 'verdediging', k: 'kerk', K: 'kapel', M: 'markt', H: 'hospitaal', U: 'universiteit', D: 'boek', R: 'raadhuis', S: 'school', C: 'laken', V: 'bouw' } as Record<string, string>)[stap]; if (i) zet(i, `${p.naam} voltooit ${naam}`);
  }
  stichting(p: Provincie): Feit { const s = this.r.w.seed, L = STICHTERS[p.aard] ?? STICHTERS.vlakte, [icoon, tekst] = L[Math.floor(hash01(p.id, s, 61) * L.length)]; return [780 + Math.floor(hash01(p.id, s, 62) * 420), icoon, tekst, p.id, 1]; }
  /** De grote lijnen, voor de wereldkroniek. */
  wereld(zwaar = 2) { return this.feiten.filter(f => f[4] >= zwaar); }
  private neem() { const P = this.r.prov; if (this.sneden.length && this.sneden[this.sneden.length - 1].j === this.jaar) this.sneden.pop(); this.sneden.push({ j: this.jaar, e: this.land.map(i => String.fromCharCode(48 + Math.max(0, P[i].eigenaar))).join(''), v: this.land.map(i => clamp(Math.round(this.volk(P[i]) / 100), 0, 1295).toString(36).padStart(2, '0')).join('') }); }
  private volk(p: Provincie) { return p.id === this.r.thuis.id ? this.r.w.stat.bewoners : p.bevolking; }
  /** Zo zag de kaart er in dit jaar uit: eigenaar en inwoners per provincie. */
  toen(jaar: number): { j: number; e: number[]; v: number[] } { const e: number[] = [], v: number[] = []; if (jaar >= this.jaar) { /* vandaag is geen herinnering */ for (const p of this.land) { e[p] = Math.max(0, this.r.prov[p].eigenaar); v[p] = Math.round(this.volk(this.r.prov[p]) / 100) * 100; } return { j: this.jaar, e, v }; } let a = 0, b = this.sneden.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.sneden[m].j <= jaar) a = m; else b = m - 1; } const s = this.sneden[a]; this.land.forEach((p, i) => { e[p] = s.e.charCodeAt(i) - 48; v[p] = parseInt(s.v.slice(i * 2, i * 2 + 2), 36) * 100; }); return { j: s.j, e, v }; }

  // ─── Wrok en vriendschap ───
  /** a heeft er een reden bij om b te haten (of, met een min, te mogen). */
  boos(a: number, b: number, n: number) { const H = this.r.huizen; if (a < 0 || b < 0 || a === b || H[a]?.opstand || H[b]?.opstand) return; this.vul(); const was = this.erf(a, b); this.wrok[a][b] = clamp(this.wrok[a][b] + n, -60, 100); if (!was && this.erf(a, b)) { this.feit('zwaard', `${H[a].naam} en ${H[b].naam} zijn erfvijanden geworden`, -1, 2); if (a && b) this.r.o.noteer('zwaard', `${H[a].naam} en ${H[b].naam} haten elkaar nu al generaties`); } }
  /** Hoe het tussen deze huizen ligt, over en weer. */
  haat(a: number, b: number) { return ((this.wrok[a]?.[b] ?? 0) + (this.wrok[b]?.[a] ?? 0)) / 2; }
  erf(a: number, b: number) { return this.haat(a, b) > 42; }
  /** Meent dit huis nog recht te hebben op een streek? Geeft het jaar waarin het haar verloor. */
  claim(p: number, h: number) { return this.claims[p]?.find(q => q[0] === h)?.[1] ?? 0; }
  band(h: Huis): Reden[] { const n = this.wrok[h.id]?.[0] ?? 0, C = this.r.landen(0).find(p => this.claim(p.id, h.id)), R: Reden[] = []; if (Math.abs(n) > 4) R.push({ tekst: n > 42 ? 'Erfvijand, al generaties' : n > 0 ? C ? `Is ${C.naam} niet vergeten` : 'Oude wrok tussen onze huizen' : 'Oude vriendschap tussen onze huizen', n: -n * .34 }); return R; }
  onrust(p: Provincie): Reden[] { const C = (this.claims[p.id] ?? []).filter(([h]) => h !== p.eigenaar && this.r.landen(h).length).sort((a, b) => b[1] - a[1])[0]; if (!C) return []; const n = 9 * (1 - (this.jaar - C[1]) / CLAIM); return n > 1 ? [{ tekst: `Ouderen praten nog over ${this.r.huizen[C[0]].naam}`, n }] : []; }

  // ─── Wat er gebeurt ───
  /** Een streek krijgt een andere heer. `hoe` zegt of er gevochten is. */
  wissel(p: Provincie, oud: number, nieuw: number, hoe: 'slag' | 'tafel' | 'keus' | 'opstand' | 'stil') {
    const { r } = this, H = r.huizen; if (oud === nieuw) return; const was = this.jaar - (this.sinds[p.id] ?? this.jaar), C = this.claims[p.id] ??= []; if (oud >= 0 && !H[oud].opstand && (was >= WORTEL || this.claim(p.id, oud))) { this.claims[p.id] = C.filter(q => q[0] !== oud); this.claims[p.id].push([oud, this.jaar]); } const mijn = this.claim(p.id, nieuw); this.claims[p.id] = (this.claims[p.id] ?? []).filter(q => q[0] !== nieuw).slice(-3);
    if (hoe !== 'keus' && hoe !== 'stil') this.boos(oud, nieuw, (hoe === 'slag' ? 17 : 11) + (p.id === H[oud]?.hoofd ? 14 : 0) - (mijn ? 7 : 0)); this.sinds[p.id] = this.jaar; const N = H[nieuw], O = H[oud]; if (hoe === 'stil') return; if (N.opstand) { this.feit('vlag', `${p.naam} schudt ${O?.naam ?? 'zijn heer'} af`, p.id, 2); return; }
    this.feit('vlag', hoe === 'keus' ? `${p.naam} kiest voor ${N.naam}` : hoe === 'tafel' ? `${O?.naam ?? 'Niemand'} staat ${p.naam} af aan ${N.naam}` : mijn ? `${N.naam} heroverde ${p.naam}, verloren in ${mijn}` : `${N.naam} nam ${p.naam} in op ${O?.naam ?? 'niemand'}`, p.id, 2); const n = r.landen(nieuw).length; if (n > (this.hoogte[nieuw]?.[0] ?? 0)) this.hoogte[nieuw] = [n, this.jaar]; if (oud >= 0 && !r.landen(oud).length && !O.opstand) this.feit('kroon', `Het huis ${O.naam} verloor zijn laatste stad`, p.id, 3);
  }
  /** Er zit een nieuwe familie op de troon. */
  nieuweStam(h: Huis, tekst: string, prov = h.hoofd) { const nr = (this.stam[h.id]?.nr ?? 0) + 1; this.stam[h.id] = { n: this.naam(h.id, nr, this.r.w.seed), sinds: this.jaar, nr }; this.feit('kroon', tekst.replace('$', this.stam[h.id].n), prov, 3); for (const q of this.r.huizen) if (q.id !== h.id) { this.wrok[h.id][q.id] *= .45; this.wrok[q.id][h.id] *= .6; } return this.stam[h.id]; }
  maand() {
    for (const h of this.r.huizen) if (this.r.o.vijanden(h.id).some(v => !this.r.huizen[v].opstand)) this.slag[h.id] = this.jaar;
    const { r } = this, w = r.w; for (const a of this.wrok) for (let b = 0; b < a.length; b++) a[b] *= .9987; /* na een halve eeuw is de helft vergeten */ for (const a of r.huizen) for (const b of r.huizen) if (a.id < b.id && !a.opstand && !b.opstand) { if (r.o.isVriend(a.id, b.id)) { this.wrok[a.id][b.id] = Math.max(-60, this.wrok[a.id][b.id] - .22); this.wrok[b.id][a.id] = Math.max(-60, this.wrok[b.id][a.id] - .22); } else if (r.o.isVijand(a.id, b.id)) { this.wrok[a.id][b.id] = Math.min(100, this.wrok[a.id][b.id] + .11); this.wrok[b.id][a.id] = Math.min(100, this.wrok[b.id][a.id] + .11); } }
    for (const p of r.prov) if (!p.zee) { const n = this.volk(p), t = this.top[p.id]; if (!t || n > t[0]) this.top[p.id] = [n, w.jaar]; } if (w.maand === 2) { for (const k in this.claims) { this.claims[k] = this.claims[k].filter(q => this.jaar - q[1] < CLAIM); if (!this.claims[k].length) delete this.claims[k]; } }
    /* elk jaar op het eind een kaart, zodat alles wat er dat jaar gebeurde erop staat */ if (w.maand === 11) this.neem();
  }
  naarJson() { return { feiten: this.feiten, sneden: this.sneden, wrok: this.wrok.map(q => q.map(n => +n.toFixed(1))), stam: this.stam, claims: this.claims, sinds: Array.from(this.sinds, n => n ?? 0), top: Array.from(this.top, t => t ?? 0), hoogte: this.hoogte, slag: Array.from(this.slag, n => n ?? 0) }; }
  vanJson(j?: ReturnType<Geheugen['naarJson']>) { this.land = this.r.prov.filter(p => !p.zee).map(p => p.id); if (!j) { this.feiten = []; this.sneden = []; this.wrok = []; this.stam = []; this.claims = {}; this.top = []; this.begin(); return; } Object.assign(this, { feiten: j.feiten, sneden: j.sneden, wrok: j.wrok, stam: j.stam, claims: j.claims, sinds: j.sinds, top: j.top.map(t => t || undefined), hoogte: j.hoogte ?? [], slag: (j.slag ?? []).map(n => n || undefined) }); this.vul(); }
}
