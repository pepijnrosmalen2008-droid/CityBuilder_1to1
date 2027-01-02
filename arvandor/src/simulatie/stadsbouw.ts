import { clamp } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { info } from '../core/gebouwen';
import { GOEDEREN } from '../core/goederen';
import { VOLKEN, VOLKLIJST } from '../core/volk';
import { AANPAK, Aanpak, OPBOUW, Toestand, Werk, kiesAanpak, boerNodig, kiesRollen, onderhoudVan, stapKost, tel, volgorde, wensen } from './bouwplan';
import { STAPGEBOUW, UTREIN, boerenkant, groeiwijze, huisTal, huizenIn, huizenMax, plaatsIn, stapNaam, straatBij } from './nederzetting';
import type { Huis, Provincie, Rijk } from './rijk';
import { VORMEN, Vorm, kiesVorm, stadsplan } from './stadsvormen';
import { JAREN, LAATSTE, TIJDPERKEN } from '../core/tijdperken';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// STADSBOUW: de andere vorsten bouwen volgens dezelfde regels als de speler
// Elk huis heeft een schatkist en betaalt daaruit de gewone prijzen. Hout, steen en ijzer komen uit de schuur
// van de provincie zelf en worden met wagens aangevoerd; valt dat weg, dan ligt de bouwplaats stil. Huizen
// kosten geen goud, maar er moeten wel mensen voor zijn. Wat een vorst kiest staat in bouwplan.ts.
// Alles staat ook echt in de wereld, met steigers. Kazernes en stallen maken hun leger groter, muren hun stad
// sterker en een volgroeid rijk gaat een nieuw tijdperk in.
// ════════════════════════════════════════════════════════════════════════════════════

const MAT = ['hout', 'steen', 'ijzer'] as const, HUIZIG = 'hu', /** Zo vaak per maand komen er karren met bouwstof langs. */ KARREN = 12, /** Wat een streek per maand zelf bij elkaar hakt en sprokkelt, ook zonder aanvoer. */ ZELF = [6, 4, .4], /** Is er meer bouwstof onderweg dan dit, dan begint een vorst daar niets nieuws. */ TEKORT = [16, 22, 6], /** Letters die onze eigen streken zonder hulp bouwen. */ BURGERS = 'hsbMkKadptuGOIPSH';
export { stapNaam } from './nederzetting';

export class Stadsbouw {
  /** Hoofdsteden bij het begin: die krijgen een ruimere stad. */ readonly groot = new Set<number>(); /** Hoe goed de andere vorsten bouwen, 0 tot 3; een huis kan daarvan afwijken. */ opbouw = 1; private rng: Rng; private laatst = -99; private beurt = 0; private denk: number[] = []; private karren = 0; private plannen = new Map<string, number>();
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x51ab); }
  /** De bouwkunst van een huis. */
  kunst(h: number) { return OPBOUW[this.r.huizen[h]?.opbouw ?? this.opbouw]; }

  /** Wat er bij het begin al staat: in een oud rijk halve steden, in een jong rijk gehuchten. */
  begin(showcase: boolean, start = showcase ? 1 : 0) {
    const r = this.r; for (const h of r.huizen) this.groot.add(h.hoofd); for (const h of r.huizen) if (h.id) { h.goud = showcase ? 420 : 200; h.eeuw = start; } this.verdeel(); this.vormen();
    for (const p of r.prov) if (!p.zee) p.bouw = this.rij(p, p.fort, showcase ? (this.groot.has(p.id) ? 64 : 30 + Math.floor(this.rng.next() * 16)) + Math.max(0, start - 1) * 5 : (this.groot.has(p.id) ? 27 : 9 + Math.floor(this.rng.next() * 8)) + start * 6, start); for (const p of r.prov) if (!p.zee) p.bevolking = Math.round(this.plaats(p) * (.84 + this.rng.next() * .12));
  }
  /** Elke vorst een aanpak, elke stad een rol. */
  private verdeel() { const al: (Aanpak | undefined)[] = []; for (const h of this.r.huizen) { if (h.id && !h.opstand && !h.aanpak) { h.aanpak = kiesAanpak(h, this.rng, { oorlog: false, verliest: false, land: this.r.landen(h.id).length, anderen: al }); h.aanpakTot = 60 + Math.floor(this.rng.next() * 60); } al.push(h.aanpak); } for (const h of this.r.huizen) this.rollen(h); for (const p of this.r.prov) if (!p.zee && !p.rol) p.rol = p.goed === 'graan' ? 'graan' : p.goed === 'hout' || p.goed === 'steen' || p.goed === 'ijzer' ? 'mijn' : 'ambacht'; }
  private rollen(h: Huis) { const r = this.r; kiesRollen(r.landen(h.id), h.opstand ? -1 : h.hoofd, h.aanpak ?? 'groei', this.rng, { grens: p => this.dreiging(p, h.id, true), kust: p => p.buren.some(b => r.prov[b].zee), drukte: p => r.h.h[p.id] ? r.h.drukte(p.id) : 0 }); }
  /** De plattegrond van elke stad, nooit dezelfde als bij de buren. */
  private vormen() { for (const p of this.r.prov) if (!p.zee && p.id !== this.r.thuis.id) { p.plat = kiesVorm(this.rng, { land: p.aard, aard: this.r.huizen[Math.max(0, p.eigenaar)].aard, hoofd: this.groot.has(p.id), naast: p.buren.map(b => this.r.prov[b].plat), huis: this.r.landen(p.eigenaar).map(q => q.plat) }); p.groei = groeiwijze(p.aard, p.goed, hash01(p.id, this.r.w.seed, 88)); } }
  /** Bij hoeveel huizen deze stad weer een straat legt. */
  private straat(p: Provincie, rij: string) { return straatBij(p.plat, this.groot.has(p.id), this.straten(p), tel(rij, 's')); }
  /** Hoeveel straten het plan van deze stad telt. */
  straten(p: Provincie) { if (!p.plat) return 4; const k = `${p.id}${p.plat}`; let n = this.plannen.get(k); if (n === undefined) { const seed = this.r.w.seed, q = this.r.w.kaart.wijd?.zetels.find(z => z.prov === p.id); n = stadsplan(p.plat as Vorm, (p.id + seed) * 131 + VORMEN.indexOf(p.plat as Vorm), this.groot.has(p.id), boerenkant(seed, p.id), (q?.r ?? 138) + 64).straten.length; this.plannen.set(k, n); } return n; }
  /** Hoeveel gevaar er van over de grens komt. */
  private dreiging(p: Provincie, h: number, grenzen = false) { const r = this.r; let n = 0; for (const b of p.buren) { const q = r.prov[b]; if (q.zee || q.eigenaar < 0 || q.eigenaar === h) continue; n += r.o.isVijand?.(h, q.eigenaar) ? 1 : grenzen ? .7 : .12; } return grenzen ? n : Math.min(1, n); }
  /** Zoveel mensen kunnen er wonen in de huizen die er staan. */ plaats(p: Provincie) { const n = plaatsIn(p.bouw ?? '', this.groot.has(p.id)); return Math.max(n * .2, n - (this.r.bs?.rest(p).plaats ?? 0)); }
  /** Huizen die er nu staan. */ huisTal(p: Provincie) { return huisTal(p.bouw ?? ''); }
  /** Aan de rand van de stad staan huizen leeg, en die verdwijnen. */ leeg(p: Provincie, n = 1) { p.bouw = (p.bouw ?? '') + 'x'.repeat(Math.max(0, Math.min(n, this.huisTal(p) - 12))); this.r.v.bouwt(p.id); }
  /** Huizen per stand. */ huizen(p: Provincie) { return huizenIn(p.bouw ?? '', this.groot.has(p.id)); }
  /** Hoe het er met een stad voor staat. */
  private toestand(p: Provincie, rij: string, extra: Partial<Toestand> = {}): Toestand { const r = this.r, e = Math.max(0, p.eigenaar), h = r.huizen[e], hoofd = this.groot.has(p.id), t = this.eeuw(p.eigenaar); return { rij, tijd: t, oorlog: false, dreiging: 0, hoofd, aanpak: h.aanpak ?? 'groei', rol: p.rol ?? 'markt', aard: h.aard, vest: e ? t || p.id === h.hoofd ? 3 : 2 : 0, eigen: e && !h.opstand && p.id === h.hoofd ? r.af.stap(h.id) : undefined, straat: this.straat(p, rij), ruimte: Math.min(huizenMax(p.plat, hoofd), r.lv.draag(p)), bloei: r.lv.l[p.id]?.bloei ?? 0, werkloos: r.lv.l[p.id] ? r.cj.werkloos(p) : 0, vol: 1, eten: 1, boeren: this.boerWens(p, rij), ...extra }; }
  /** Zoveel boerderijen horen er bij de mensen die in deze huizen wonen. Een vorst die zijn schuren vol wil, zet er een extra neer. */
  private boerWens(p: Provincie, rij: string) { const s = Math.pow(Math.max(1, plaatsIn(rij, this.groot.has(p.id)) * .9) / 700, .6); return Math.round(boerNodig(s, p.goed === 'graan')) + (p.eigenaar > 0 && this.r.huizen[p.eigenaar].aanpak === 'boeren' ? 1 : 0); }
  /** Het boerenland hoort bij de stad zoals die er al staat. */
  private metBoeren(p: Provincie, rij: string) { const n = this.boerWens(p, rij); while (tel(rij, 'b') + 1 < n) rij += 'b'; return rij; }
  /** Een bouwgeschiedenis van n stappen, met de vesting die er al ligt. */
  private rij(p: Provincie, fort: number, n: number, tijd: number) { let rij = 'hhhhhhhhhhM'; const hoofd = this.groot.has(p.id); for (let i = 0; i < n; i++) rij += wensen(this.toestand(p, rij, { tijd, vest: fort }), this.rng, .8)[0]?.s ?? ''; /* de wijken die er al eeuwen staan */ for (let k = (hoofd ? 36 : 18) + Math.floor(this.rng.next() * 8); tel(rij, 'h') < k;) rij += tel(rij, 'h') > this.straat(p, rij) ? 's' : 'h'; while (tel(rij, 'f') < fort) rij += 'f'; /* de meeste stadjes zonder stenen muur hebben al een ring van boomstammen */ if (fort < 2 && !rij.includes('q') && this.rng.next() < (fort ? .75 : .5)) rij += 'q'; if (hoofd && tijd > 0 && p.eigenaar > 0 && !rij.includes(this.r.af.stap(p.eigenaar))) rij += this.r.af.stap(p.eigenaar); return this.metBoeren(p, rij); }
  /** Spellen van voor deze verandering: leid af wat er staat. */
  aanvullen(oud: boolean) { this.verdeel(); if (oud && !this.boerenland) for (const p of this.r.prov) if (!p.zee && p.bouw && p.id !== this.r.thuis.id) p.bouw = this.metBoeren(p, p.bouw); this.boerenland = true; for (const p of this.r.prov) if (!p.zee && p.bouw === undefined) p.bouw = this.rij(p, p.fort, this.groot.has(p.id) ? 44 : 26, this.r.tijdperk); if (oud) for (const h of this.r.huizen) if (h.id) { h.goud ??= 250; h.eeuw ??= this.r.tijdperk; } }
  /** Tijdperk van een huis; dat van ons kiest de speler. */
  eeuw(h: number) { return h <= 0 ? this.r.tijdperk : this.r.huizen[h].eeuw ?? this.r.tijdperk; }
  /** Een volle schatkist gaat naar het leger: dan lopen de regimenten sneller vol. */
  soldij(h: Huis) { if ((h.goud ?? 0) < 900) return 1; h.goud! -= 60; return 1.5; }
  /** Plaats voor soldaten in de kazernes, schietbanen, stallen en werkplaatsen van een huis: zoveel als bij ons. */
  plaatsen(h: number) { let n = 0; for (const p of this.r.landen(h)) { const b = p.bouw ?? ''; for (const c of 'zyrw') if (b.includes(c)) n += info(STAPGEBOUW[c]).soldaten ?? 0; } return n; }
  gebouwen(h: number) { return this.r.landen(h).reduce((s, p) => s + (p.bouw?.length ?? 0), 0); }

  /** Wat er in dit stadje staat, in gewone woorden. */
  staat(p: Provincie) { const b = p.bouw ?? '', n = (c: string) => tel(b, c), uit: string[] = [`${huisTal(b)} huizen`, `${n('b') + 1} ${n('b') ? 'boerderijen' : 'boerderij'}`]; for (const c of 'MkzyrwHSIPGRUDCV') if (n(c)) uit.push(info(STAPGEBOUW[c]).naam.toLowerCase()); for (const v of VOLKLIJST) if (b.includes(VOLKEN[v].stap)) uit.push(info(VOLKEN[v].gebouw).naam.toLowerCase()); return uit; }
  /** Alle bouwplaatsen in een stad: wat het wordt, hoe ver het is en waar het op wacht. */
  werven(p: Provincie) { const { rij, op } = volgorde(p), stil = this.r.o.belegeraars(p).length > 0; return (p.werken ?? []).map((k, i) => ({ s: k.s, naam: stapNaam(k.s, rij.slice(0, op[i])), deel: clamp(k.t / k.duur, 0, .99), mist: stil ? 'beleg' : this.wacht(k) ? k.mist! : '' })).sort((a, b) => +HUIZIG.includes(a.s) - +HUIZIG.includes(b.s) || b.deel - a.deel); }
  /** Bouwstof die nog gebracht moet worden. */
  mist(p: Provincie, g: string) { const i = MAT.indexOf(g as 'hout'); if (i < 0 || !p.werken?.length) return 0; let n = 0; for (const k of p.werken) n += k.m[i]; return n; }
  /** Kan er op deze bouwplaats niets meer gedaan worden tot er een kar komt? */ private wacht(k: Werk) { return !!k.mist && k.t >= k.duur * Math.min(1, 1.12 - (k.m[0] + k.m[1] + k.m[2]) / Math.max(1, k.tot)) - 1; }
  /** Wordt hier al aan de vesting gewerkt? */ vestWerk(p: Provincie) { return !!p.werken?.some(k => k.s === 'f' || k.s === 'q'); }

  // ─── Kiezen ───
  /** De maandbeurt: soldij en onderhoud betalen, een nieuw tijdperk ingaan, soms een andere koers. */
  maand() {
    const r = this.r, o = r.o; for (const h of r.huizen) { const L = r.landen(h.id); if (!L.length || h.opstand) continue; if (!h.id) { this.eigen(L); continue; }
      /* het goud komt met de wagens uit de provincies (handel.ts) */ let u = 0; for (const p of L) u += onderhoudVan(p.bouw ?? ''); h.goud = Math.max(0, (h.goud ?? 0) - u); this.vooruit(h, L); this.eeuwstap(h, L); this.koopIn(h, L);
      if (r.w.maandNr >= (h.aanpakTot ?? 0)) this.koers(h, o.vijanden(h.id).length > 0); if (L.some(p => !p.rol || (p.id === h.hoofd) !== (p.rol === 'hof'))) this.rollen(h); }
  }
  /** Wie goud genoeg heeft, koopt bouwstof bij waar het werk stilligt, tegen de prijs die wij ook betalen. */
  private koopIn(h: Huis, L: Provincie[]) { if (!this.kunst(h.id).spaar) return; for (const p of L) for (let i = 0; i < 3; i++) { const over = (h.goud ?? 0) - AANPAK[h.aanpak ?? 'groei'].kas - 260, g = MAT[i], nood = this.mist(p, g) - (this.r.h.h[p.id]?.v[g] ?? 0); if (over < 40) return; if (nood < 8 || !this.r.h.h[p.id] || this.r.o.belegeraars(p).length) continue; const n = Math.min(nood, [30, 26, 8][i], over / (GOEDEREN[g].prijs * 1.5)); h.goud! -= n * GOEDEREN[g].prijs * 1.5; this.r.h.h[p.id].v[g] += n; } }
  /** Een vorst bekijkt opnieuw waar hij heen wil. */
  koers(h: Huis, oorlog: boolean) { const r = this.r, oud = h.aanpak, land = r.landen(h.id).length; h.aanpak = kiesAanpak(h, this.rng, { oorlog, verliest: oorlog && h.oorlogsstand > 20, land, nu: oud, anderen: r.vorsten().filter(q => q !== h).map(q => q.aanpak) }); h.aanpakTot = r.w.maandNr + 60 + Math.floor(this.rng.next() * 60); if (oud && oud !== h.aanpak) { r.o.noteer('bouw', `${h.naam} kiest een andere koers: ${AANPAK[h.aanpak].naam.toLowerCase()}`); r.versie++; } }
  /** Een ronde plannen: alle steden van een vorst naast elkaar, het dringendste eerst, zolang er goud is. */
  private plan(h: Huis) {
    const r = this.r, o = r.o, O = this.kunst(h.id), L = r.landen(h.id), oorlog = o.vijanden(h.id).length > 0, K: { p: Provincie; s: string; n: number; rij: string }[] = [], vrij = new Map<number, [number, number]>();
    for (const p of L) { if (p.onrust > 40 || o.belegeraars(p).length) continue; const W = p.werken ??= [], hz = W.filter(k => HUIZIG.includes(k.s)).length, v: [number, number] = [O.huizen - hz, O.groot + +(p.id === h.hoofd) - (W.length - hz)]; if (v[0] <= 0 && v[1] <= 0) continue; vrij.set(p.id, v); const { rij } = volgorde(p), T = this.toestand(p, rij, { oorlog, dreiging: this.dreiging(p, h.id), vol: p.bevolking / Math.max(1, this.plaats(p)), eten: r.h.h[p.id]?.eten ?? 1 }); for (const q of wensen(T, this.rng, O.ruis)) K.push({ p, s: q.s, n: q.n * (p.id === h.hoofd ? 1.15 : 1), rij }); if (v[0] > 1 && T.vol > .88) for (let i = 1; i < Math.min(v[0], T.vol > .93 ? 4 : 2, T.ruimte - huisTal(rij)); i++) K.push({ p, s: 'h', n: 1.4, rij }); }
    const kort = new Map<number, number[]>(); for (const p of L) kort.set(p.id, MAT.map(g => this.mist(p, g) - (r.h.h[p.id]?.v[g] ?? 0) * .8)); K.sort((a, b) => b.n - a.n); let goud = (h.goud ?? 0) - AANPAK[h.aanpak ?? 'groei'].kas, spaart = false; for (const { p, s, n } of K) {
      const v = vrij.get(p.id)!, i = HUIZIG.includes(s) ? 0 : 1; if (v[i] <= 0 || (s === 'u' && !this.magU(p)) || ((s === 'f' || s === 'q') && this.vestWerk(p))) continue; const { rij } = volgorde(p), k = stapKost(s, rij, p.goed, this.groot.has(p.id)), nood = kort.get(p.id)!, m = [k.hout, k.steen, k.ijzer];
      /* eerst afmaken waar de karren nog voor rijden; een nieuwe groeve of houthakker mag altijd */ if (s !== 'd' && m.some((q, j) => q > 0 && nood[j] > TEKORT[j])) continue;
      if (k.goud > goud) { /* wie goed speelt legt geld opzij voor iets groots, de rest geeft het uit aan wat er nu kan */ if (O.spaar && !spaart && k.goud && n > 1.05) { spaart = true; goud = Math.min(goud, 45); } continue; } goud -= k.goud; h.goud! -= k.goud; v[i]--; m.forEach((q, j) => { nood[j] += q; }); this.zet(p, s);
    }
  }
  /** Een huis ophogen kan pas als de bouwplaatsen van dit moment niet te oud zijn; zie UTREIN. */
  private magU(p: Provincie) { const W = p.werken ?? []; if (!p.plat) return !W.some(k => HUIZIG.includes(k.s)); const { rij, op } = volgorde(p); let eerst = -1; W.forEach((k, j) => { if (HUIZIG.includes(k.s) && (eerst < 0 || op[j] < eerst)) eerst = op[j]; }); if (eerst < 0) return true; let n = 0; for (const c of rij.slice(eerst)) if (HUIZIG.includes(c)) n++; return n < UTREIN; }
  /** Onze eigen provincies groeien uit zichzelf; de vesting en het leger blijven aan de koning. */
  private eigen(L: Provincie[]) { for (const p of L) { if (p.id === this.r.thuis.id || (p.werken?.length ?? 0) > 1 || p.onrust > 30 || this.r.o.belegeraars(p).length || this.rng.next() > .5) continue; const s = wensen(this.toestand(p, volgorde(p).rij, { vol: p.bevolking / Math.max(1, this.plaats(p)) }), this.rng, .5).find(q => BURGERS.includes(q.s) && (q.s !== 'u' || this.magU(p)))?.s; if (s) this.zet(p, s); } }
  /** Begint een bouwwerk. Hout, steen en ijzer komen later, met de karren. */
  private zet(p: Provincie, s: string, betaald = false) { const k = stapKost(s, volgorde(p).rij, p.goed, this.groot.has(p.id)), m: Werk['m'] = betaald ? [0, 0, 0] : [k.hout, k.steen, k.ijzer]; (p.werken ??= []).push({ s, t: 0, duur: Math.max(20, Math.round(k.duur * MAAND)), na: (p.bouw ?? '').length, m, tot: m[0] + m[1] + m[2] }); this.r.v.bouwt(p.id); }
  /** De koning laat aan de vesting van een provincie werken. */
  vest(p: Provincie, s: 'f' | 'q' = 'f') { this.zet(p, s, true); }
  /** Nieuwe ideeën komen uit scholen, markten en havens, niet uit een volle kist. Eén is genoeg voor de volgende tijd. */
  private vooruit(h: Huis, L: Provincie[]) { const r = this.r; let n = .35; for (const p of L) { const b = p.bouw ?? '', q = r.lv.l[p.id]; if (!q) continue; n += (b.includes('S') ? .3 : 0) + .16 * r.lv.verkeer(p) + .3 * q.bloei - .4 * q.rouw + (p.id === h.hoofd && b.includes('R') ? .3 : 0); } const e = h.eeuw ?? 0, duur = Math.max(20, JAREN[Math.min(LAATSTE, e + 1)] - JAREN[e]); h.vooruit = Math.min(2, (h.vooruit ?? 0) + Math.max(.1, n) / 2.6 / (duur * 12)); }
  private eeuwstap(h: Huis, L: Provincie[]) {
    const e = h.eeuw ?? 0, r = this.r; if (e >= LAATSTE) return; /* wie achterblijft, wordt door de tijd ingehaald */ if (r.w.jaar >= JAREN[e + 1] + 38) { this.nieuw(h, 0); return; } const b = r.prov[h.hoofd].bouw ?? '', achter = r.tijdperk > e, kost = [520, 1300, 1700, 2100, 2400][e] * (achter ? .6 : 1); /* een huis met scholen en rijke steden is zijn tijd vooruit, een arm huis loopt achter */ if ((h.vooruit ?? 0) < (r.w.jaar < JAREN[e + 1] ? 1.35 : 1) || r.w.jaar < JAREN[e + 1] - 22 || r.w.maandNr < (achter ? 0 : [70, 190, 320, 460, 600][e]) || !b.includes('k') || !b.includes('z') || !b.includes('M') || L.reduce((s, p) => s + (p.bouw?.length ?? 0), 0) < [55, 130, 165, 190, 210][e] || (h.goud ?? 0) < kost) return;
    this.nieuw(h, kost);
  }
  private nieuw(h: Huis, kost: number) {
    const e = h.eeuw ?? 0, r = this.r; h.goud = Math.max(0, (h.goud ?? 0) - kost); h.eeuw = e + 1; h.vooruit = 0; r.gh.feit('boek', e + 1 > r.tijdperk ? `${h.naam} is zijn tijd vooruit: ${TIJDPERKEN[e + 1].toLowerCase()}` : `${h.naam} gaat de ${TIJDPERKEN[e + 1].toLowerCase()} in`, h.hoofd, 2); r.o.noteer('kroon', `${h.naam} gaat de ${TIJDPERKEN[e + 1].toLowerCase()} in`); r.w.meld('info', 'kroon', `${h.naam}: ${TIJDPERKEN[e + 1].toLowerCase()}`, e + 1 > r.tijdperk ? 'Ze zijn ons voor. Hun soldaten dragen nu beter staal.' : 'Hun soldaten dragen nu beter staal.'); r.versie++;
  }


  /** Een generatie of meer verder: elke stad buiten de onze is een paar bouwwerken groter. */
  groei(n: number) { for (const p of this.r.prov) { if (p.zee || p.id === this.r.thuis.id) continue; while (p.werken?.length) this.klaar(p, p.werken[0]); for (let i = 0; i < n; i++) { const s = wensen(this.toestand(p, p.bouw ?? '', p.eigenaar ? { vest: 3 } : {}), this.rng, .6).find(q => p.eigenaar || BURGERS.includes(q.s))?.s; if (!s) break; this.zet(p, s, true); this.klaar(p, p.werken![0]); } p.bevolking = Math.max(p.bevolking, Math.round(this.plaats(p) * (.84 + this.rng.next() * .12))); } }

  // ─── Bouwen ───
  /** Elke seconde: de vorsten plannen, de karren brengen bouwstof en de bouwplaatsen schieten op. Bij een belegering ligt het werk stil. */
  stap(dt: number) {
    const r = this.r, t = r.w.tel; for (const h of r.huizen) { if (!h.id || h.opstand || t < (this.denk[h.id] ??= t + Math.floor(this.rng.next() * MAAND))) continue; this.denk[h.id] = t + Math.round(this.kunst(h.id).denk * MAAND); if (r.landen(h.id).length) this.plan(h); }
    const kar = t >= this.karren; if (kar) this.karren = t + MAAND / KARREN; for (const p of r.prov) { const W = p.werken; if (!W?.length || r.o.belegeraars(p).length || r.o.strijden.some(s => s.prov === p.id)) continue; if (kar) this.lever(p, W); const f = dt * r.a.bouw(p.id) * (1 + .05 * this.eeuw(p.eigenaar)); let af = false; for (const k of [...W]) { const rest = k.m[0] + k.m[1] + k.m[2], tot = k.duur * (k.tot ? Math.min(1, 1.12 - rest / k.tot) : 1); k.t = Math.max(k.t, Math.min(k.t + f, tot)); if (k.t >= k.duur && rest <= 0) { this.klaar(p, k); af = true; } } if (!af && ++this.beurt % 3 === 0) r.v.vordert(p.id); } r.v.brandt(dt);
  }
  /** De karren van deze streek rijden langs alle bouwplaatsen, de oudste eerst. Wat het volk zelf nodig heeft blijft liggen. */
  private lever(p: Provincie, W: Werk[]) { const v = this.r.h.h[p.id]?.v, n = v ? this.r.h.nodig(p) : null; for (let i = 0; i < 3; i++) { const g = MAT[i]; let zelf = ZELF[i] / KARREN * (p.eigenaar > 0 ? this.kunst(p.eigenaar).handen : 1); for (const k of W) { if (k.m[i] <= 0) { if (k.mist === g) k.mist = undefined; continue; } let d = Math.min(k.m[i], zelf); zelf -= d; if (v && n) { const q = Math.min(k.m[i] - d, Math.max(0, v[g] - n[g] * .5), Math.max(2, k.tot / 5)); v[g] -= q; d += q; k.mist = q <= 0 && k.m[i] > d ? g : k.mist === g ? undefined : k.mist; } k.m[i] = k.m[i] - d < .05 ? 0 : k.m[i] - d; } } }
  private klaar(p: Provincie, k: Werk) {
    const r = this.r, b = p.bouw ?? '', W = p.werken!, i = W.indexOf(k), naam = stapNaam(k.s, b), rijk = (n: number) => { p.welvaart = Math.min(.95, p.welvaart + n); }; p.bouw = b.slice(0, k.na) + k.s + b.slice(k.na); W.splice(i, 1); if (r.gh.sneden.length) r.gh.mijlpaal(p, k.s, naam, this.huisTal(p)); W.forEach((q, j) => { if (q.na > k.na || (q.na === k.na && j >= i)) q.na++; }); r.v.vordert(p.id, true);
    switch (k.s) { case 'h': break; case '1': case '2': case '3': case '4': case '5': case '6': rijk(.05); p.garnizoen += 15; break; case 'u': rijk(.003); break; case 'b': case 'a': case 'd': case 'O': case 'G': rijk(.015); break; case 'M': rijk(.04); break; case 'k': rijk(.03); p.onrust = Math.max(0, p.onrust - 10); break; case 'K': case 'H': rijk(.015); p.onrust = Math.max(0, p.onrust - 5); break; case 'S': case 'I': case 'P': rijk(.02); break; case 'R': case 'U': case 'D': rijk(.03); break; case 'C': case 'V': rijk(.06); break; case 't': p.garnizoen += 12; break; case 'z': p.garnizoen += 30; break; case 'q': p.garnizoen += 15; r.versie++; break; case 'f': p.fort = Math.min(3, p.fort + 1); p.garnizoen += 40; r.versie++; break; }
    const h = r.huizen[Math.max(0, p.eigenaar)], groots = k.s === 'f' && p.fort > 1; if (!h.id) { if (k.s === 'f' || k.s === 'q') r.w.meld('goed', 'kasteel', `${p.naam}: ${naam} klaar`, 'Het garnizoen betrekt de wallen.'); return; } if (groots) r.o.noteer('kasteel', `${h.naam} voltooit ${naam} in ${p.naam}`);
    if ((groots || 'zrw'.includes(k.s) || k.s < 'A') && r.w.maandNr - this.laatst >= 4 && r.buurhuizen().has(h.id) && h.band !== 'verbond') { this.laatst = r.w.maandNr; r.w.meld('info', k.s === 'f' ? 'kasteel' : 'zwaard', `${h.naam} bouwt door`, `In ${p.naam} staat nu ${naam}${k.s === 'f' ? '. Innemen kost voortaan een beleg.' : '. Hun leger kan groeien.'}`); }
  }
  /** Na een verovering branden er huizen; wie wint, bouwt verder waar de ander ophield. */
  veroverd(p: Provincie, brand = .3) { if (brand) this.r.v.steekAan(p.id, brand); }
  naarJson() { return { land: 1, opbouw: this.opbouw, denk: Array.from(this.denk, n => n ?? 0), karren: this.karren }; }
  /** In spellen van voor het boerenland stonden er te weinig boerderijen om een stad te voeden. */ private boerenland = true;
  vanJson(j?: ReturnType<Stadsbouw['naarJson']>) { this.boerenland = !!j?.land; this.denk = j?.denk ?? []; this.karren = j?.karren ?? 0; /* in een ouder spel volgt de bouwkunst uit hoe fel de vorsten waren */ this.opbouw = j?.opbouw ?? this.r.raad.tegenstand; }
}
