import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import { info } from '../core/gebouwen';
import { VOLKEN, VOLKLIJST } from '../core/volk';
import { BOUWSTAPPEN, MAXHUIZEN, huizenIn, plaatsIn } from './nederzetting';
import type { Huis, Provincie, Rijk } from './rijk';
import { JAREN, LAATSTE, TIJDPERKEN } from '../core/tijdperken';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// STADSBOUW: de andere vorsten bouwen en ontwikkelen zelf
// Elk huis heeft een schatkist en zet zijn goud om in huizen, akkers, kazernes en muren. Per stadje loopt er
// één bouwwerk tegelijk, en dat staat ook echt in de wereld, met steigers. Kazernes en stallen maken hun
// leger groter, muren hun stad sterker en een volgroeid rijk gaat een nieuw tijdperk in.
// ════════════════════════════════════════════════════════════════════════════════════

export interface Werk { s: string; t: number; duur: number }
const tel = (rij: string, c: string) => { let n = 0; for (const q of rij) if (q === c) n++; return n; };
const VEST = { goud: [170, 400, 640], duur: [1.5, 3.5, 5] };
/** Naam, prijs en bouwtijd (in maanden) van een stap, gegeven wat er al staat. */
export function stapInfo(s: string, rij: string): { naam: string; goud: number; duur: number } { const B = BOUWSTAPPEN[s]; if (s !== 'f') return B; const n = Math.min(2, tel(rij, 'f')); return { naam: ['wachttorens', 'een stadsmuur', 'een burcht'][n], goud: VEST.goud[n], duur: VEST.duur[n] }; }
interface Toestand { tijd: number; oorlog: boolean; grens: boolean; hoofd: boolean; aard: Huis['aard']; /** Hoogste vesting die nu mag. */ vest: number; /** Letter van het eigen gebouw, als dat hier hoort. */ eigen?: string }

export class Stadsbouw {
  /** Hoofdsteden bij het begin: die krijgen een ruimere stad. */ readonly groot = new Set<number>(); private rng: Rng; private laatst = -99; private beurt = 0;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x51ab); }

  /** Wat er bij het begin al staat: in een oud rijk halve steden, in een jong rijk gehuchten. */
  begin(showcase: boolean, start = showcase ? 1 : 0) {
    for (const h of this.r.huizen) this.groot.add(h.hoofd); for (const h of this.r.huizen) if (h.id) { h.goud = showcase ? 420 : 160; h.eeuw = start; }
    for (const p of this.r.prov) if (!p.zee) p.bouw = this.rij(p, p.fort, showcase ? (this.groot.has(p.id) ? 64 : 30 + Math.floor(this.rng.next() * 16)) + Math.max(0, start - 1) * 5 : (this.groot.has(p.id) ? 27 : 9 + Math.floor(this.rng.next() * 8)) + start * 6, start); for (const p of this.r.prov) if (!p.zee) p.bevolking = Math.round(this.plaats(p) * (.84 + this.rng.next() * .12));
  }
  /** Zoveel mensen kunnen er wonen in de huizen die er staan. */ plaats(p: Provincie) { return plaatsIn(p.bouw ?? '', this.groot.has(p.id)); }
  /** Huizen per stand. */ huizen(p: Provincie) { return huizenIn(p.bouw ?? '', this.groot.has(p.id)); }
  /** Een bouwgeschiedenis van n stappen, met de vesting die er al ligt. */
  private rij(p: Provincie, fort: number, n: number, tijd: number) { let rij = 'hhhhhhhhhhM'; const h = this.r.huizen[Math.max(0, p.eigenaar)], T: Toestand = { tijd, oorlog: false, grens: false, hoofd: this.groot.has(p.id), aard: h?.aard ?? 'eigen', vest: fort }; for (let i = 0; i < n; i++) rij += this.kies(rij, T); /* de wijken die er al eeuwen staan */ for (let k = (T.hoofd ? 36 : 18) + Math.floor(this.rng.next() * 8); tel(rij, 'h') < k;) rij += tel(rij, 'h') > 13 + tel(rij, 's') * 7 && tel(rij, 's') < 4 ? 's' : 'h'; while (tel(rij, 'f') < fort) rij += 'f'; if (T.hoofd && tijd > 0 && p.eigenaar > 0) rij += this.r.af.stap(p.eigenaar); return rij; }
  /** Spellen van voor deze verandering: leid af wat er staat. */
  aanvullen(oud: boolean) { for (const p of this.r.prov) if (!p.zee && p.bouw === undefined) p.bouw = this.rij(p, p.fort, this.groot.has(p.id) ? 44 : 26, this.r.tijdperk); if (oud) for (const h of this.r.huizen) if (h.id) { h.goud ??= 250; h.eeuw ??= this.r.tijdperk; } }
  /** Tijdperk van een huis; dat van ons kiest de speler. */
  eeuw(h: number) { return h <= 0 ? this.r.tijdperk : this.r.huizen[h].eeuw ?? this.r.tijdperk; }
  /** Een volle schatkist gaat naar het leger: dan lopen de regimenten sneller vol. */
  soldij(h: Huis) { if ((h.goud ?? 0) < 700) return 1; h.goud! -= 60; return 1.5; }
  /** Plaats voor soldaten in de kazernes, schietbanen, stallen en werkplaatsen van een huis. */
  plaatsen(h: number) { let n = 0; for (const p of this.r.landen(h)) { const b = p.bouw ?? ''; if (b.includes('z')) n += 60; if (b.includes('y')) n += 35; if (b.includes('r')) n += 35; if (b.includes('w')) n += 25; } return n; }
  gebouwen(h: number) { return this.r.landen(h).reduce((s, p) => s + (p.bouw?.length ?? 0), 0); }

  /** Wat er in dit stadje staat, in gewone woorden. */
  staat(p: Provincie) { const b = p.bouw ?? '', n = (c: string) => tel(b, c), uit: string[] = [`${n('h')} huizen`]; for (const [c, een] of [['b', 'boerderij'], ['M', 'markt'], ['k', 'kerk'], ['z', 'kazerne'], ['y', 'schietbaan'], ['r', 'stoeterij'], ['w', 'belegeringswerkplaats']] as const) if (n(c)) uit.push(c === 'b' && n(c) > 0 ? `${n(c) + 1} boerderijen` : een); for (const v of VOLKLIJST) if (b.includes(VOLKEN[v].stap)) uit.push(info(VOLKEN[v].gebouw).naam.toLowerCase()); return uit; }
  /** Wat er nu gebouwd wordt, en hoe ver dat is. */
  bezig(p: Provincie) { return p.werk ? { naam: stapInfo(p.werk.s, p.bouw ?? '').naam, deel: clamp(p.werk.t / p.werk.duur, 0, 1), stil: this.r.o.belegeraars(p).length > 0 } : null; }

  // ─── Kiezen ───
  /** Wat dit stadje nu het meest nodig heeft; leeg als het af is. */
  private kies(rij: string, T: Toestand): string {
    const n = (c: string) => tel(rij, c), alle = n('h'), /* wat er bovenop de oude kern gebouwd is bepaalt wat er nog meer nodig is */ h = alle - (T.hoofd ? 16 : 10), rest = rij.length - alle - n('u'), K: [string, number][] = [], op = (c: string, v: number) => { if (v > 0) K.push([c, v * (1 + this.rng.next() * .4)]); }, krijg = (T.aard === 'krijgshaftig' ? .7 : T.aard === 'handelsgeest' ? -.4 : 0) + (T.oorlog ? .8 : 0) + (T.grens ? .3 : 0);
    op('h', alle >= (T.hoofd ? MAXHUIZEN.groot : MAXHUIZEN.klein) ? 0 : h < 7 ? 4 : h < 6 + rest * 2.1 ? 2.3 : .9); if (alle > 13 + n('s') * 7 && n('s') < 4) op('s', 3.4); if (n('b') < Math.min(3, h / 15)) op('b', 1.8); if (!n('M') && alle > 9) op('M', 2.5); if (!n('k') && h > 17) op('k', 1.7 + (T.aard === 'vroom' ? 1 : 0)); if (n('a') < Math.min(5, h / 9)) op('a', 1.5 + (T.aard === 'handelsgeest' ? .7 : 0)); if (n('d') < (h > 24 ? 2 : 1) && h > 8) op('d', 1.7); if (n('p') < Math.min(3, h / 16)) op('p', 1.2); if (n('t') < Math.min(3, h / 14)) op('t', 1.1 + (T.aard === 'sluw' ? .5 : 0) + (T.grens ? .3 : 0));
    if (h > 10) { if (!n('z')) op('z', 2 + krijg + (T.hoofd ? .6 : 0)); else { if (!n('y')) op('y', 1.4 + krijg); if (!n('r')) op('r', 1.4 + krijg); if (!n('w') && T.tijd > 0) op('w', 1.2 + krijg); } } const f = n('f'); if (f < T.vest && h > [6, 12, 22][f]) op('f', 1.6 + krijg + f * .1); if (n('M') && n('u') < alle * (.4 + T.tijd * .5)) op('u', 1.3 + T.tijd * .3);
    if (T.eigen && h > 20 && !rij.includes(T.eigen)) op(T.eigen, 1.9); K.sort((a, b) => b[1] - a[1]); return K[0]?.[0] ?? '';
  }
  /** De maandbeurt: belasting innen, plannen maken, een nieuw tijdperk ingaan. */
  maand() {
    const r = this.r, o = r.o; for (const h of r.huizen) { const L = r.landen(h.id); if (!L.length || h.opstand) continue; if (!h.id) { this.eigen(L); continue; }
      const V = o.vijanden(h.id); h.goud ??= 0; /* het goud komt met de wagens uit de provincies (handel.ts) */ this.eeuwstap(h, L);
      const rang = [...L].sort((a, b) => +(b.id === h.hoofd) - +(a.id === h.hoofd) || (a.bouw?.length ?? 0) - (b.bouw?.length ?? 0) + (this.rng.next() - .5) * 20); for (const p of rang) { if (p.werk || p.onrust > 40 || o.belegeraars(p).length) continue; const T: Toestand = { tijd: this.eeuw(h.id), oorlog: V.length > 0, grens: p.buren.some(b => r.prov[b].eigenaar >= 0 && r.prov[b].eigenaar !== h.id), hoofd: p.id === h.hoofd, aard: h.aard, vest: this.eeuw(h.id) || p.id === h.hoofd ? 3 : 2, eigen: p.id === h.hoofd ? r.af.stap(h.id) : undefined }; let s = this.kies(p.bouw ?? '', T); if (!s) continue; let k = stapInfo(s, p.bouw ?? ''); if (k.goud > h.goud) { if (this.rng.next() < .5) continue; s = 'h'; k = stapInfo(s, ''); if (k.goud > h.goud || tel(p.bouw ?? '', 'h') > 48) continue; } h.goud -= k.goud; this.zet(p, s); } }
  }
  /** Onze eigen provincies groeien uit zichzelf; de vesting en het leger blijven aan de koning. */
  private eigen(L: Provincie[]) { for (const p of L) { if (p.id === this.r.thuis.id || p.werk || p.onrust > 30 || this.r.o.belegeraars(p).length || this.rng.next() > .45) continue; let s = ''; for (let i = 0; i < 6 && !'hsbMkadptu'.includes(s || '-'); i++) s = this.kies(p.bouw ?? '', { tijd: this.r.tijdperk, oorlog: false, grens: false, hoofd: false, aard: 'eigen', vest: 0 }); if ('hsbMkadptu'.includes(s || '-')) this.zet(p, s); } }
  /** Een bouwwerk vraagt hout en steen uit de eigen schuren; is dat er niet, dan duurt alles langer. */
  private zet(p: Provincie, s: string, betaald = false) { const v = betaald ? null : this.r.h.h[p.id]?.v, k: ['hout' | 'steen', number][] = s === 'f' ? [['steen', 18], ['hout', 10]] : 'kMzw'.includes(s) ? [['hout', 9], ['steen', 6]] : [['hout', 5]]; let kaal = 0; if (v) for (const [g, n] of k) { if (v[g] < n * .6) kaal++; v[g] = Math.max(0, v[g] - n); } p.werk = { s, t: 0, duur: Math.max(20, Math.round(stapInfo(s, p.bouw ?? '').duur * MAAND * (1 + kaal * .45))) }; this.r.v.bouwt(p.id); }
  /** De koning laat aan de vesting van een provincie werken. Wat er in aanbouw was wordt vlot afgemaakt. */
  vest(p: Provincie) { if (p.werk) this.klaar(p); this.zet(p, 'f', true); }
  private eeuwstap(h: Huis, L: Provincie[]) {
    const e = h.eeuw ?? 0, r = this.r; if (e >= LAATSTE) return; /* wie achterblijft, wordt door de tijd ingehaald */ if (r.w.jaar >= JAREN[e + 1] + 15) { this.nieuw(h, 0); return; } const b = r.prov[h.hoofd].bouw ?? '', achter = r.tijdperk > e, kost = [520, 1300, 1700, 2100, 2400][e] * (achter ? .6 : 1); if (e > r.tijdperk || r.w.maandNr < (achter ? 0 : [70, 190, 320, 460, 600][e]) || !b.includes('k') || !b.includes('z') || !b.includes('M') || L.reduce((s, p) => s + (p.bouw?.length ?? 0), 0) < [55, 130, 165, 190, 210][e] || (h.goud ?? 0) < kost) return;
    this.nieuw(h, kost);
  }
  private nieuw(h: Huis, kost: number) {
    const e = h.eeuw ?? 0, r = this.r; h.goud = Math.max(0, (h.goud ?? 0) - kost); h.eeuw = e + 1; r.o.noteer('kroon', `${h.naam} gaat de ${TIJDPERKEN[e + 1].toLowerCase()} in`); r.w.meld('info', 'kroon', `${h.naam}: ${TIJDPERKEN[e + 1].toLowerCase()}`, e + 1 > r.tijdperk ? 'Ze zijn ons voor. Hun soldaten dragen nu beter staal.' : 'Hun soldaten dragen nu beter staal.'); r.versie++;
  }

  /** Een generatie of meer verder: elke stad buiten de onze is een paar bouwwerken groter. */
  groei(n: number) { for (const p of this.r.prov) { if (p.zee || p.id === this.r.thuis.id) continue; const h = this.r.huizen[Math.max(0, p.eigenaar)]; if (p.werk) this.klaar(p); for (let i = 0; i < n; i++) { const s = this.kies(p.bouw ?? '', { tijd: this.eeuw(p.eigenaar), oorlog: false, grens: false, hoofd: p.id === h.hoofd, aard: h.aard, vest: p.eigenaar ? 3 : 0, eigen: p.eigenaar && p.id === h.hoofd ? this.r.af.stap(h.id) : undefined }); if (!s || (!p.eigenaar && !'hsbMkadptu'.includes(s))) break; p.werk = { s, t: 0, duur: 1 }; this.klaar(p); } p.bevolking = Math.max(p.bevolking, Math.round(this.plaats(p) * (.84 + this.rng.next() * .12))); } }

  // ─── Bouwen ───
  /** Elke seconde: de bouwplaatsen schieten op. Bij een belegering ligt het werk stil. */
  stap(dt: number) { const r = this.r; for (const p of r.prov) { const k = p.werk; if (!k || r.o.belegeraars(p).length || r.o.strijden.some(s => s.prov === p.id)) continue; k.t += dt * r.a.bouw(p.id); if (k.t >= k.duur) this.klaar(p); else if (++this.beurt % 3 === 0) r.v.vordert(p.id); } r.v.brandt(dt); }
  private klaar(p: Provincie) {
    const r = this.r, k = p.werk!, naam = stapInfo(k.s, p.bouw ?? '').naam, rijk = (n: number) => { p.welvaart = Math.min(.95, p.welvaart + n); }; p.bouw = (p.bouw ?? '') + k.s; p.werk = null; r.v.vordert(p.id, true);
    switch (k.s) { case 'h': break; case '1': case '2': case '3': case '4': case '5': case '6': rijk(.05); p.garnizoen += 15; break; case 'u': rijk(.003); break; case 'b': rijk(.015); break; case 'M': rijk(.04); break; case 'k': rijk(.02); p.onrust = Math.max(0, p.onrust - 10); break; case 'a': case 'd': rijk(.015); break; case 't': p.garnizoen += 12; break; case 'z': p.garnizoen += 30; break; case 'f': p.fort = Math.min(3, p.fort + 1); p.garnizoen += 40; r.versie++; break; }
    const h = r.huizen[Math.max(0, p.eigenaar)], groots = k.s === 'f' && p.fort > 1; if (!h.id) { if (k.s === 'f') r.w.meld('goed', 'kasteel', `${p.naam}: ${naam} klaar`, 'Het garnizoen betrekt de wallen.'); return; } if (groots) r.o.noteer('kasteel', `${h.naam} voltooit ${naam} in ${p.naam}`);
    if ((groots || 'zrw'.includes(k.s) || k.s < 'A') && r.w.maandNr - this.laatst >= 4 && r.buurhuizen().has(h.id) && h.band !== 'verbond') { this.laatst = r.w.maandNr; r.w.meld('info', k.s === 'f' ? 'kasteel' : 'zwaard', `${h.naam} bouwt door`, `In ${p.naam} staat nu ${naam}${k.s === 'f' ? '. Innemen kost voortaan een beleg.' : '. Hun leger kan groeien.'}`); }
  }
  /** Na een verovering branden er huizen; wie wint, bouwt verder waar de ander ophield. */
  veroverd(p: Provincie, brand = .3) { if (brand) this.r.v.steekAan(p.id, brand); }
}
