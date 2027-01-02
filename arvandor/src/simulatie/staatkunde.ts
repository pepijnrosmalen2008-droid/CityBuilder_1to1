import { troepLijst, troepNet, troepTel } from '../core/eenheden';
import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import type { Leger } from './oorlog';
import type { Huis, Provincie, Rijk } from './rijk';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// STAATKUNDE: waarom het volk trouw is of mort, en waarom vorsten elkaar mogen
// Onrust en relaties zijn nooit een los getal: ze kruipen naar de som van redenen, en die redenen kun je
// overal nalezen. Belasting, brood, soldaten, de vorige vorst en de handel wegen allemaal mee. Loopt het
// uit de hand, dan staat er een echt leger van opstandelingen voor de poort.
// ════════════════════════════════════════════════════════════════════════════════════

/** Eén reden, met zijn gewicht. */
export interface Reden { tekst: string; n: number }
export const AARDBAND: Record<Huis['aard'], number> = { eigen: 0, krijgshaftig: -14, handelsgeest: 18, vroom: 6, sluw: -5 };
const AARDTEKST: Record<Huis['aard'], string> = { eigen: '', krijgshaftig: 'Krijgshaftig van aard', handelsgeest: 'Zoekt graag handel', vroom: 'Houdt van rust', sluw: 'Vertrouwt niemand' };
/** Boeren zonder vorst. Ze hebben alleen land en legers als er ergens een opstand is. */
export const VRIJLANDERS: Omit<Huis, 'id' | 'hoofd'> = { naam: 'Vrijlanders', vorst: 'Joost', titel: 'Hoofdman', kleur: '#746b58', teken: 'ploeg', aard: 'sluw', relatie: -100, band: 'oorlog', huwelijk: false, bestandTot: 0, oorlogsstand: 0, goud: 0, eeuw: 0, opstand: true };
export const GRENS = 60;

export class Staatkunde {
  private rng: Rng; /** Hoe moe elk huis van de oorlog is, in maanden. */ moe: number[] = [];
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x33c7); }
  /** Nummer van de opstandelingen in de lijst van huizen. */
  get vrij() { return this.r.huizen.findIndex(h => h.opstand); }

  // ─── Het volk ───
  redenen(p: Provincie): Reden[] {
    const r = this.r, o = r.o, H = r.h.h[p.id], e = p.eigenaar, R: Reden[] = [], zet = (tekst: string, n: number) => { if (Math.abs(n) >= 1) R.push({ tekst, n: Math.round(n) }); }; if (!H || e < 0) return R; const u = r.huizen[e]; if (u.opstand) return [{ tekst: 'Het volk bestuurt zichzelf', n: 6 }]; zet('Zorgen van alledag', 16); if (H.tol !== 1) zet(H.tol ? 'Zware belasting' : 'Lichte belasting', H.tol ? 26 : -12);
    if (H.eten < .96) zet('Te weinig eten', (1 - H.eten) * 60); zet('Lege markt', Math.max(0, .85 - H.gevuld) * 34); if (H.heer >= 0 && H.heer !== e) zet(r.huizen[H.heer].opstand ? 'Wil geen vorst' : `Verlangt terug naar ${r.huizen[H.heer].naam}`, 40 * Math.max(0, 1 - (r.w.tel - H.sinds) / MAAND / 60)); const B = o.belegeraars(p); if (B.length) zet('Vijand voor de poort', 14); if (o.legers.some(l => !l.vloot && l.prov === p.id && l.post && !l.pad.length && o.isVijand(l.huis, e))) zet('Plunderende soldaten', 16);
    const m = o.legers.reduce((s, l) => s + (!l.vloot && l.huis === e && l.prov === p.id && !l.pad.length ? troepTel(l.troep) : 0), 0); zet('Ons leger houdt de orde', -Math.min(20, m / 10)); zet('Garnizoen', -Math.min(12, p.garnizoen / 14)); if (p.bouw?.includes('k')) zet('De kerk predikt vrede', -5); zet(p.welvaart > .5 ? 'Het gaat de mensen goed' : 'Armoede', -(p.welvaart - .5) * 30); const t = r.prov[u.hoofd]; if (t && t !== p) zet('Ver van de hoofdstad', clamp((Math.hypot(t.x - p.x, t.y - p.y) / 130 - 2) * 3, 0, 12)); zet('Moe van de oorlog', Math.min(14, e ? (this.moe[e] ?? 0) * .55 : r.tf.moe * .17)); if (!e) zet('Aanzien van de kroon', -Math.min(10, r.w.aanzien / 25)); zet('Te weinig werk', Math.max(0, r.cj.werkloos(p) - .07) * 62); if (e && r.cj.sindsBankroet(e) < 5) zet('De kroon betaalt niemand meer', 9 - 1.8 * r.cj.sindsBankroet(e)); const te = this.uitgerekt(e); if (te > 0 && t !== p) zet('Het rijk is te groot voor één bestuur', te * (t ? clamp(.5 + Math.hypot(t.x - p.x, t.y - p.y) / 700, .6, 1.4) : 1)); for (const q of [...r.gh.onrust(p), ...r.a.onrust(p), ...r.d.onrust(e), ...r.koers.onrust(e), ...r.af.onrust(e), ...r.sd.onrust(e)]) zet(q.tekst, q.n); return R.sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
  }
  /** Hoe ver een rijk over zijn grens heen is: elk land boven wat een hof kan besturen geeft onrust in alle andere. Betere wegen, raadhuizen en een kundig vorst rekken die grens op. */
  uitgerekt(e: number) { const r = this.r, n = r.landen(e).length, kan = this.bestuurbaar(e); return clamp((n - kan) * 4.5, 0, 30); }
  bestuurbaar(e: number) { const r = this.r, h = r.huizen[e]; if (!h || h.opstand) return 99; return 5.5 + .6 * r.b.eeuw(e) + (e ? 0 : 2) + clamp(r.d.kunde(e, 0) * .28, -1, 1.5) + +!!r.prov[h.hoofd]?.bouw?.includes('R') * .7; }
  /** Waar de onrust naartoe kruipt. */
  doel(p: Provincie) { return clamp(this.redenen(p).reduce((s, q) => s + q.n, 0), 0, 100); }
  /** Trouw in één woord, voor kaart en paneel. */
  trouw(p: Provincie) { const n = p.onrust; return n < 12 ? 'Trouw' : n < 28 ? 'Rustig' : n < 45 ? 'Morrend' : n < GRENS ? 'Woelig' : 'Op de rand van opstand'; }
  zetTol(p: Provincie, n: number) { if (p.eigenaar || p.id === this.r.thuis.id) return; this.r.h.h[p.id].tol = clamp(n, 0, 2); this.r.versie++; }

  maand() {
    const r = this.r, o = r.o, w = r.w, V = this.vrij; for (const h of r.huizen) { const m = this.moe[h.id] ?? 0; this.moe[h.id] = !h.opstand && o.vijanden(h.id).some(v => v !== V) ? Math.min(30, m + .5) : Math.max(0, m - 2); }
    for (const p of r.prov) {
      if (p.zee || p.eigenaar < 0 || p.id === r.thuis.id) continue; const H = r.h.h[p.id]; if (H.nu !== p.eigenaar) { H.nu = p.eigenaar; H.sinds = w.tel; if (p.eigenaar) H.tol = 1; } if (H.heer !== p.eigenaar && w.tel - H.sinds > MAAND * 60) H.heer = p.eigenaar; const d = this.doel(p), was = p.onrust; p.onrust = clamp(p.onrust + (d - p.onrust) * (d > p.onrust ? .1 : .14), 0, 100);
      const R = o.legers.filter(l => l.huis === V && l.prov === p.id); if (H.opstand && !R.length) { H.opstand = false; if (p.eigenaar !== V) { p.onrust = Math.min(p.onrust, 34); if (!p.eigenaar) w.meld('goed', 'schild', `Rust in ${p.naam}`, 'De opstand is neergeslagen. Kijk wat de boeren zo boos maakte, anders komen ze terug.'); else o.noteer('schild', `${r.huizen[p.eigenaar].naam} slaat de opstand in ${p.naam} neer`); } }
      if (p.eigenaar === V) { p.garnizoen = Math.min(130, p.garnizoen + 4); this.zoektHeer(p); continue; } if (!p.eigenaar && was <= 45 && p.onrust > 45) w.meld('let', 'vlag', `Onrust in ${p.naam}`, this.kern(p)); if (H.opstand || w.maandNr < 14 || p.onrust < GRENS || o.belegeraars(p).length || o.legers.filter(l => l.huis === V).length > 2) continue; if (this.rng.next() < (p.onrust - GRENS + 6) / 150) this.opstand(p);
    }
  }
  /** De zwaarste grieven in één zin. */
  kern(p: Provincie) { const K = this.redenen(p).filter(q => q.n > 4 && q.tekst !== 'Zorgen van alledag').slice(0, 2).map(q => q.tekst.toLowerCase()); return K.length ? `De mensen klagen: ${K.join(' en ')}.` : 'De mensen zijn ontevreden.'; }
  /** De boeren grijpen naar de wapens. Ze verzamelen zich eerst een maand voor de poort. */
  opstand(p: Provincie) {
    const r = this.r, w = r.w, n = Math.min(p.bevolking * .3, clamp(r.gewicht(p) * .02 * (.5 + p.onrust / 120), 50, 230)), l = r.o.nieuw(this.vrij, p.id, false, { speer: Math.round(n * .62), boog: Math.round(n * .26), zwaard: Math.round(n * .12) }, `Boeren van ${p.naam}`); l.rust = MAAND * 1.2; l.mond = 4; l.moreel = 78; r.h.h[p.id].opstand = true; p.garnizoen = Math.round(p.garnizoen * .75); const q = r.v.plek(l);
    if (!p.eigenaar) { w.meld('gevaar', 'zwaard', `Opstand in ${p.naam}!`, `${this.kern(p)} ${Math.round(n)} boeren trekken op naar de stad. Stuur een leger.`, { x: q.x, z: q.z }); w.gebeurtenissen.push({ soort: 'oorlog' }); } else { r.o.noteer('zwaard', `Opstand tegen ${r.huizen[p.eigenaar].naam} in ${p.naam}`); if (r.buurhuizen().has(p.eigenaar)) w.meld('info', 'zwaard', `Opstand in ${p.naam}`, `De boeren van ${r.huizen[p.eigenaar].naam} grijpen naar de wapens.`); } r.versie++;
  }
  /** Een vrije provincie zoekt na een jaar of wat bescherming bij de buur met de tevredenste mensen. */
  private zoektHeer(p: Provincie) { const r = this.r, H = r.h.h[p.id]; if (this.herrijst(p)) return; /* waar een priester voor ons preekt, valt die keus veel eerder */ const roep = Math.max(...r.huizen.map(h => r.a.trek(p, h.id))); if (r.w.tel - H.sinds < MAAND * (roep ? 7 : 16) || this.rng.next() > .05 + roep * .006) return; const N = [...new Set(p.buren.map(b => r.prov[b]).filter(b => !b.zee && b.eigenaar >= 0 && b.eigenaar !== this.vrij).map(b => b.eigenaar))].map(e => { const L = r.landen(e); return { e, s: L.reduce((s, q) => s + q.onrust, 0) / L.length + (e === H.heer ? 14 : 0) - (e ? 0 : r.w.aanzien / 20) - r.a.trek(p, e) }; }).sort((a, b) => a.s - b.s)[0]; if (N) this.sluitAan(p, N.e); }
  /** Een gevallen huis komt terug waar het volk het niet vergeten is, of een nieuwe familie pakt de lege kroon. Zo raken er nooit tronen op. */
  private herrijst(p: Provincie) { const r = this.r, H = r.h.h[p.id], m = (r.w.tel - H.sinds) / MAAND; if (m < 7 || r.o.belegeraars(p).length) return false; const dood = r.vorsten().filter(h => !r.landen(h.id).length); if (!dood.length) return false; const oud = dood.find(h => H.heer === h.id || r.gh.claim(p.id, h.id) || r.af.eerst[p.id] === h.id); if (this.rng.next() > (oud ? .09 : .022)) return false; r.d.sticht(oud ?? dood[Math.floor(this.rng.next() * dood.length)], p, !!oud); return true; }
  /** Een streek zegt de eed op en gaat zijn eigen weg. */
  scheurAf(p: Provincie) { const r = this.r, V = this.vrij, oud = p.eigenaar, n = clamp(r.gewicht(p) * .016, 50, 210); for (const l of r.o.legers) if (!l.vloot && l.prov === p.id && l.huis === oud && !l.pad.length) r.o.naarHuis(l); p.eigenaar = V; p.onrust = 20; p.garnizoen = Math.max(70, p.garnizoen); const H = r.h.h[p.id]; H.nu = V; H.sinds = r.w.tel; H.opstand = false; const l = r.o.nieuw(V, p.id, false, { speer: Math.round(n * .55), boog: Math.round(n * .28), zwaard: Math.round(n * .17) }, `Burgers van ${p.naam}`); l.moreel = 80; r.gh.wissel(p, oud, V, 'opstand'); r.v.buurland.eigendom(); r.o.noteer('vlag', `${p.naam} zegt ${r.huizen[oud].naam} de eed op`); if (r.huizen[oud].hoofd === p.id) { const L = r.landen(oud); if (L.length) r.huizen[oud].hoofd = L.sort((a, b) => b.fort - a.fort)[0].id; } r.versie++; }
  private sluitAan(p: Provincie, e: number) { const r = this.r, V = this.vrij, H = r.h.h[p.id]; for (const l of r.o.legers.filter(q => q.huis === V && q.prov === p.id)) r.o.ontbindt(l); { const oud = p.eigenaar; p.eigenaar = e; r.gh.wissel(p, oud, e, 'keus'); } p.onrust = 30; p.garnizoen = Math.max(40, Math.round(p.garnizoen * .6)); H.nu = e; H.sinds = r.w.tel; H.heer = e; H.opstand = false; H.tol = e ? 1 : 0; r.v.buurland.eigendom(); r.versie++; if (!e) r.w.meld('goed', 'vlag', `${p.naam} kiest voor ${r.w.naam}`, 'De boeren leggen de wapens neer en vragen om onze bescherming. De belasting staat op licht.'); else { r.o.noteer('vlag', `${p.naam} sluit zich aan bij ${r.huizen[e].naam}`); } }
  /** Praten met een vrije provincie: geld, lichte belasting en ze horen (weer) bij ons. */
  prijsVrede(p: Provincie) { return Math.round((260 + this.r.gewicht(p) * .07 + p.garnizoen) * (this.r.h.h[p.id].heer === 0 ? .8 : 1.25) / 10) * 10; }
  verzoen(p: Provincie): string | null { const r = this.r; if (p.eigenaar !== this.vrij) return 'Hier is geen opstand'; if (r.h.h[p.id].heer !== 0 && !p.buren.some(b => r.prov[b].eigenaar === 0)) return 'Deze streek grenst niet aan ons land'; if (r.o.strijden.some(s => s.prov === p.id)) return 'Er wordt gevochten'; const k = this.prijsVrede(p), f = r.w.heeft(k); if (f) return f; r.w.betaal('Verzoening', k); this.sluitAan(p, 0); return null; }

  /** Wat doen we met een stad die net viel? De stad onthoudt het, en de andere vorsten ook. */
  lot(p: Provincie, l: Leger) {
    const r = this.r, w = r.w; if (r.keuze) return; const H = r.h.h[p.id], buit = Math.round(clamp(r.gewicht(p) * .1 * (.4 + p.welvaart), 60, 2400) / 10) * 10, POST = 80, man = () => r.o.legers.includes(l) ? troepTel(l.troep) : 0; r.stel({ id: 'lot', icoon: 'vlag', titel: `${p.naam} ligt aan onze voeten`, tekst: 'De burgemeester brengt de sleutels op een kussen. Onze soldaten kijken naar de winkels, en de winkeliers kijken naar onze soldaten. Iedereen wacht op wat de kroon zegt.', als: () => true, keuzes: [
      { tekst: 'Bevestig hun oude rechten', gevolg: 'Onrust −24 en lichte belasting, +3 aanzien', doe: () => { p.onrust = Math.max(8, p.onrust - 24); if (!p.eigenaar) H.tol = 0; w.aanzien += 3; r.sd.feit('burgers', 'De kroon spaarde een stad', 5, 24); r.gh.feit('vlag', `${w.vorst} laat ${p.naam} haar oude rechten`, p.id, 1); } },
      { tekst: 'Leg een bezetting in de stad', gevolg: `${POST} man blijven achter op de muur, onrust −12`, kan: () => man() >= POST * 1.7 ? null : 'Te weinig soldaten', doe: () => { const n = man(); for (const [e, k] of troepLijst(l.troep)) l.troep[e] = k * (1 - POST / n); troepNet(l.troep); p.garnizoen += POST; p.onrust = Math.max(8, p.onrust - 12); r.o.tel(); } },
      { tekst: 'Geef de stad een nacht aan de soldaten', gevolg: `+${buit} goud en moed voor het leger. Niemand vergeet het`, doe: () => { w.ontvang('Buit', buit); if (man()) l.moreel = Math.min(100, l.moreel + 15); r.lv.geplunderd(p, .15); p.welvaart = Math.max(.12, p.welvaart - .12); p.onrust = Math.min(96, p.onrust + 16); r.raad.vrees[0] = (r.raad.vrees[0] ?? 0) + 7; for (const h of r.vorsten()) h.relatie = Math.max(-100, h.relatie - 6); r.sd.feit('kerk', `Wat er in ${p.naam} gebeurde`, -12, 60); r.gh.feit('vuur', `Onze soldaten plunderen ${p.naam}`, p.id, 2); } }] });
  }

  // ─── De vorsten ───
  /** Waar de band met dit huis naartoe kruipt, en waarom. */
  band(h: Huis): Reden[] {
    const r = this.r, R: Reden[] = [], zet = (tekst: string, n: number) => { if (Math.abs(n) >= 1) R.push({ tekst, n: Math.round(n) }); }; zet(AARDTEKST[h.aard], AARDBAND[h.aard]); if (h.huwelijk) zet('Door huwelijk verbonden', 25); if (h.band === 'handel') zet('Handelsverdrag', 14); if (h.band === 'verbond') zet('Verbond', 30); const a = r.h.aandeel(h.id, 0); zet('Verdient aan onze markt', Math.min(16, a * 30)); if (h.embargo) zet('Ons embargo', -30); zet('Aanzien van de kroon', Math.min(12, r.w.aanzien / 20)); zet('Ons rijk wordt te groot', -Math.max(0, r.landen(0).length - 9) * 2.5);
    const V = r.o.vijanden(h.id); if (V.some(v => v !== this.vrij && r.o.isVijand(0, v))) zet('Vecht tegen dezelfde vijand', 12); if (h.band !== 'oorlog' && h.band !== 'verbond' && r.o.eigen().some(l => !l.vloot && r.prov[l.prov].eigenaar === h.id)) zet('Onze soldaten op hun land', -18); if (r.o.eigen().some(l => l.vloot && r.prov[h.hoofd].buren.includes(l.prov)) && h.band === 'vrede' && !r.prov[h.hoofd].buren.some(b => r.thuis.buren.includes(b))) zet('Onze vloot voor hun haven', -8); { const b = r.raad.buit(0); if (b > 6 && h.leen !== 0) zet('Kijkt jaloers naar onze rijkdom', -(b - 6) * 1.5); } for (const q of r.a.band(h)) zet(q.tekst, q.n); for (const q of [...r.gh.band(h), ...r.raad.band(h), ...r.d.band(h), ...r.koers.band(h), ...r.af.band(h)]) zet(q.tekst, q.n); return R.sort((x, y) => Math.abs(y.n) - Math.abs(x.n));
  }
  bandDoel(h: Huis) { return clamp(this.band(h).reduce((s, q) => s + q.n, 0), -100, 100); }
  /** Wie van je markt leeft, valt je niet gauw aan: deel van de aanvalslust dat overblijft. */
  lust(a: number, b: number) { return (1 - Math.min(.85, this.r.h.aandeel(a, b) * 1.9)) * this.r.a.lust(a, b); }
}
