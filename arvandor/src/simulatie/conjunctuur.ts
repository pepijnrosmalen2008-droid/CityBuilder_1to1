import { troepTel } from '../core/eenheden';
import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import { AANPAK, tel } from './bouwplan';
import { huisTal } from './nederzetting';
import type { Huis, Provincie, Rijk } from './rijk';
import type { Reden } from './staatkunde';

// ════════════════════════════════════════════════════════════════════════════════════
// CONJUNCTUUR: goede en slechte tijden, die uit de wereld zelf komen
// Kooplui nemen risico zolang ze vertrouwen hebben. Oorlog, pest, misoogst en een vorst die zijn schuld niet
// betaalt knagen daaraan, vrede bouwt het weer op. Legers kosten goud: wie langer vecht dan hij kan betalen leent,
// en wie niet meer kan lenen gaat bankroet en sleept zijn handelspartners mee. Te weinig werk maakt een stad
// onrustig, en een stad die van één afnemer leeft valt stil als die grens dichtgaat.
// ════════════════════════════════════════════════════════════════════════════════════

/** Goud per man per maand, in vrede en in oorlog. */ const MAN = [.034, .062];
export interface Crisis { /** Waar het begon. */ tekst: string; sinds: number; jaar: number; diep: number }
/** Handel die stilviel: a deed zo veel zaken met b, en dat ging dicht. */ interface Stil { a: number; b: number; n: number; sinds: number }

export class Conjunctuur {
  /** Vertrouwen van de kooplui, 0 tot 1; gewoon is ongeveer .7. */ v = .68; /** Wat elk huis geleend heeft, en of het nog iets kan lenen. */ schuld: number[] = []; krediet: number[] = []; /** Wanneer een huis voor het laatst bankroet ging (maandnummer). */ bank: number[] = []; crisis: Crisis | null = null; /** Wanneer de vorige crisis voorbij was. */ private klaar = -999; /** Bij het begin heeft bijna iedereen werk: wat een stad dan tekortkomt telt pas in de jaren erna mee. */ private wen: number[] = []; private wen0 = -1; stil: Stil[] = []; private deel: number[][] = []; /** Waarom het vertrouwen stijgt of daalt. */ loop: number[] = []; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x51c7); }
  private get nu() { return this.r.w.maandNr; }

  // ─── Vertrouwen ───
  /** Waar het vertrouwen naartoe gaat, in punten van honderd. */
  redenen(): Reden[] { const { r } = this, R: Reden[] = [], zet = (tekst: string, n: number) => { if (Math.abs(n) >= 1) R.push({ tekst, n: Math.round(n) }); }, H = r.vorsten().filter(h => r.landen(h.id).length); let vetes = r.huizen.slice(1).filter(h => h.band === 'oorlog' && r.landen(h.id).length).length; for (const a of H) for (const b of H) if (a.id < b.id && r.o.isVijand(a.id, b.id)) vetes++; zet('Gewone tijden', 74); zet(vetes > 1 ? `${vetes} oorlogen tegelijk` : 'Oorlog', -Math.min(40, vetes * 7.5)); const L = r.prov.filter(p => !p.zee), ziek = L.filter(p => r.lv.l[p.id]?.pest > .04).length / L.length; zet('Pest langs de wegen', -ziek * 60); const oogst = L.reduce((s, p) => s + r.lv.oogst(p.id), 0) / L.length; zet(oogst < .9 ? 'Slechte oogst' : 'Volle schuren', oogst < .9 ? (oogst - 1) * 85 : 3); const vers = this.bank.filter(m => m !== undefined && m > 0 && this.nu - m < 48).length; zet('Een vorst betaalde zijn schuld niet', -vers * 16); if (this.crisis) zet('Iedereen houdt zijn hand op de beurs', -9 * this.crisis.diep); zet('Schepen uit verre landen', Math.min(8, 2 * r.b.eeuw(0))); return R; }
  /** Hoeveel er verkocht wordt ten opzichte van gewone tijden. */
  vraag() { return clamp(.5 + .72 * this.v, .6, 1.16); }
  naam() { return this.crisis ? 'Crisis' : this.v > .8 ? 'Hoogtij' : this.v > .62 ? 'Goede tijden' : this.v > .46 ? 'Onzeker' : 'Somber'; }

  // ─── Werk ───
  /** Deel van de mensen in een stad buiten de hoofdstad dat geen werk vindt. */
  werkloos(p: Provincie): number { if (p.zee || p.id === this.r.thuis.id && !p.eigenaar) return 0; const r = this.r, b = p.bouw ?? '', n = Math.max(14, huisTal(b)), L = r.lv.l[p.id], q = (c: string) => tel(b, c); const werk = .47 + .98 * (q('a') * (r.h.h[p.id]?.v.ijzer > 2 || p.goed === 'wol' ? 1 : .8) + q('b') * .8 * r.lv.oogst(p.id) + q('d') * .8 + q('p') * .6 + (q('I') + q('P') + q('S')) * .7 + q('f') * .4) / n + .2 * r.lv.verkeer(p) * this.vraag() ** 2 + (p.id === r.huizen[p.eigenaar]?.hoofd ? .12 : 0) + (p.werken?.length ?? 0) * .012 + (L?.rouw ?? 0) * .25 + (L?.gunst ?? 0) * .06 - this.stilte(p.eigenaar) * .3; if (this.wen0 < 0) this.wen0 = this.nu; const g = this.wen[p.id] ??= Math.max(0, +(.95 - werk).toFixed(3)); return clamp(1 - werk - g * Math.exp(-(this.nu - this.wen0) / 45), 0, .5); }

  // ─── Afhankelijk ───
  /** Het deel van de handel dat door gesloten grenzen stilligt, en wegebt als kooplui andere wegen vinden. */
  stilte(h: number) { let n = 0; for (const s of this.stil) if (s.a === h) n += s.n * Math.exp(-(this.nu - s.sinds) / 30); return Math.min(.8, n); }
  stilMet(h: number) { return this.stil.filter(s => s.a === h && s.n * Math.exp(-(this.nu - s.sinds) / 30) > .05).map(s => this.r.huizen[s.b].naam); }
  /** Van wie een huis het meest afhangt: aandeel in alle handel. */
  leunt(h: number): { h: number; n: number } | null { let b = -1, n = 0; for (const q of this.r.huizen) if (q.id !== h && !q.opstand) { const k = this.r.h.aandeel(h, q.id); if (k > n) { n = k; b = q.id; } } return b < 0 || n < .08 ? null : { h: b, n }; }
  private grenzen() { const { r } = this, N = r.huizen.length; for (let a = 0; a < N; a++) { const D = this.deel[a] ??= []; if (r.huizen[a].opstand) continue; for (let b = 0; b < N; b++) { if (a === b || r.huizen[b].opstand) continue; const n = r.h.aandeel(a, b), dicht = r.h.waaromNiet(a, b); if (!dicht) { D[b] = Math.max(n, (D[b] ?? 0) * .97); this.stil = this.stil.filter(s => s.a !== a || s.b !== b); } else if ((D[b] ?? 0) > .14) { this.stil.push({ a, b, n: D[b], sinds: this.nu }); if (!a) r.w.meld('let', 'markt', `De handel met ${r.huizen[b].naam} ligt stil`, `${Math.round(D[b] * 100)}% van onze handel ging daarheen. De markt is krap tot de kooplui andere kopers vinden.`); D[b] = 0; } } } this.stil = this.stil.filter(s => this.nu - s.sinds < 110); }

  // ─── Goud en schuld ───
  /** Wat de legers en vloten van een huis per maand kosten. */
  soldij(h: Huis) { let n = 0; for (const l of this.r.o.legers) if (l.huis === h.id) n += troepTel(l.troep) * (l.vloot ? .7 : 1); return n * MAN[+(this.r.o.vijanden(h.id).length > 0)]; }
  /** Zoveel wil iemand dit huis lenen. */
  limiet(h: Huis) { return (240 + this.r.landen(h.id).reduce((s, p) => s + this.r.gewicht(p) * .034 * p.welvaart, 0)) * clamp(this.krediet[h.id] ?? 1, 0, 1) * clamp(.4 + this.v, .5, 1.3); }
  private kas(h: Huis) {
    const { r, rng } = this, o = r.o, id = h.id, kost = this.soldij(h); this.schuld[id] ??= 0; this.krediet[id] = Math.min(1, (this.krediet[id] ?? 1) + .0045); this.schuld[id] *= 1.0045; let g = (h.goud ?? 0) - kost; if (g < 0) { const ruim = Math.max(0, this.limiet(h) - this.schuld[id]), k = Math.min(ruim, -g); this.schuld[id] += k; g += k; if (g < 0) { /* niemand leent meer: de mannen krijgen niets en lopen weg */ const tekort = clamp(-g / Math.max(1, kost), 0, 1); for (const l of o.legers) if (l.huis === id && !l.slag) { l.moreel = Math.max(20, l.moreel - 2.5 * tekort); if (!l.vloot) for (const e in l.troep) { const u = e as keyof typeof l.troep; l.troep[u] = l.troep[u]! * (1 - .035 * tekort); } } g = 0; if (this.schuld[id] > 260 && rng.next() < .035 + .05 * tekort) this.bankroet(h); } }
    else if (this.schuld[id] > 1 && g > AANPAK[h.aanpak ?? 'groei'].kas + 140) { const k = Math.min(this.schuld[id], (g - 140) * .3); this.schuld[id] -= k; g -= k; } h.goud = Math.max(0, g);
  }
  bankroet(h: Huis) {
    const { r } = this, o = r.o, n = this.schuld[h.id]; this.schuld[h.id] = 0; this.krediet[h.id] = 0; this.bank[h.id] = this.nu; this.v = Math.max(.12, this.v - .13); r.st.moe[h.id] = 30; for (const p of r.landen(h.id)) { p.onrust = Math.min(100, p.onrust + 9); p.welvaart = Math.max(.15, p.welvaart - .06); } for (const l of o.legers) if (l.huis === h.id) l.moreel = Math.max(20, l.moreel - 12);
    for (const q of r.vorsten()) if (q.id !== h.id && r.landen(q.id).length) { const k = r.h.aandeel(q.id, h.id); if (k > .06) { q.goud = Math.max(0, (q.goud ?? 0) - n * k); const s = r.prov[q.hoofd]; r.lv.l[s.id].bloei = Math.max(-1, r.lv.l[s.id].bloei - k * .8); } } const t = `${h.naam} kan zijn schuld niet betalen en gaat bankroet`; r.gh.feit('goud', t, h.hoofd, 3); o.noteer('goud', t); r.w.meld('info', 'goud', `${h.naam} is bankroet`, `Jaren oorlog en hof houden waren te duur. Kooplui in het hele land verliezen hun geld.`); if (!this.crisis && this.v < .54 && this.nu - this.klaar > 60) this.begin(`Het begon met het bankroet van ${h.naam}`);
  }
  private begin(tekst: string) { const r = this.r; this.crisis = { tekst, sinds: this.nu, jaar: r.w.jaar, diep: 1 }; r.gh.feit('markt', `Handelscrisis: ${tekst.replace(/^./, c => c.toLowerCase())}`, -1, 3); r.o.noteer('markt', 'Handelscrisis in het hele land'); r.w.meld('let', 'markt', 'Handelscrisis', `${tekst}. Kooplui kopen minder en steden hebben minder werk.`); }

  maand() {
    const { r, rng } = this; this.grenzen(); for (const h of r.vorsten()) if (r.landen(h.id).length && !h.opstand) this.kas(h); const doel = clamp(this.redenen().reduce((s, q) => s + q.n, 0) / 100, .05, .98); this.v = clamp(this.v + (doel - this.v) * (doel < this.v ? .045 : .016) + (rng.next() - .5) * .016, .05, 1); if (r.w.maand % 3 === 0) { this.loop.push(+this.v.toFixed(2)); if (this.loop.length > 80) this.loop.shift(); }
    r.w.mk.tijden = this.vraag() * (1 - .5 * this.stilte(0));
    if (!this.crisis && this.v < .44 && this.nu - this.klaar > 130) { const q = this.redenen().filter(k => k.n < 0).sort((a, b) => a.n - b.n)[0]; this.begin(q ? { 'Slechte oogst': 'Het begon met een slechte oogst', 'Pest langs de wegen': 'Het begon met de pest' }[q.tekst] ?? (q.tekst.includes('oorlog') || q.tekst === 'Oorlog' ? 'De oorlogen legden de wegen lam' : 'Niemand durft nog te lenen') : 'Niemand durft nog te lenen'); } else if (this.crisis) { const C = this.crisis; C.diep = Math.max(0, C.diep - .014); if (this.v > .58 || C.diep <= 0) { const n = Math.max(1, Math.round((this.nu - C.sinds) / 12)); r.gh.feit('markt', `De handel trekt weer aan, na ${n} ${n === 1 ? 'mager jaar' : 'magere jaren'}`, -1, 2); r.w.meld('goed', 'markt', 'De handel trekt weer aan', 'Kooplui durven weer te kopen en te lenen.'); this.crisis = null; this.klaar = this.nu; this.v = Math.min(1, this.v + .06); } }
  }
  /** Is dit huis pas bankroet gegaan? Jaren geleden, of 99. */
  sindsBankroet(h: number) { const m = this.bank[h]; return m ? (this.nu - m) / 12 : 99; }
  naarJson() { return { v: +this.v.toFixed(3), schuld: /* Array.from: een lege plek wordt zo een getal, en niet null in het bestand */ Array.from(this.schuld, n => Math.round(n ?? 0)), krediet: Array.from(this.krediet, n => +(n ?? 1).toFixed(3)), bank: Array.from(this.bank, n => n ?? 0), crisis: this.crisis, klaar: this.klaar, wen: Array.from(this.wen, n => n ?? 0), wen0: this.wen0, stil: this.stil, deel: Array.from(this.deel, q => Array.from(q ?? [], n => +(n ?? 0).toFixed(3))), loop: this.loop }; }
  vanJson(j?: ReturnType<Conjunctuur['naarJson']>) { if (j) Object.assign(this, { v: j.v, schuld: j.schuld, krediet: j.krediet, bank: j.bank, crisis: j.crisis, klaar: j.klaar ?? -999, wen: j.wen ?? [], wen0: j.wen0 ?? -1, stil: j.stil, deel: j.deel, loop: j.loop }); }
}
