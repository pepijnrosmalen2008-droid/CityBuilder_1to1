import { hash01 } from './rng';

// ════════════════════════════════════════════════════════════════════════════════════
// BURGERS
// Iedere inwoner is een eigen persoon met huis, werk, leeftijd, ziekte en humeur, bewaard in
// platte reeksen: tienduizenden inwoners kosten zo maar een paar honderd kilobyte.
// ════════════════════════════════════════════════════════════════════════════════════
export const MAX_BURGERS = 120000; const BEGIN = 64, REEKS = ['huis', 'werk', 'maand', 'humeur', 'gezond', 'geleerd', 'ziek', 'kwaal', 'stam', 'les'] as const;
export type Bezigheid = 'slaapt' | 'ziek' | 'thuis' | 'werkt' | 'markt' | 'kerk' | 'herberg' | 'school' | 'water' | 'oefent';
export const BEZIGHEID: Record<Bezigheid, string> = { slaapt: 'Slaapt', ziek: 'Ligt ziek op bed', thuis: 'Thuis', werkt: 'Aan het werk', markt: 'Naar de markt', kerk: 'In de kerk', herberg: 'In de herberg', school: 'Op school', water: 'Water halen', oefent: 'Aan het oefenen' };
export class Burgers {
  /* De reeksen groeien mee: een stadje zonder uitgewerkte bewoners kost niets, een wereldstad een paar MB. */ huis = new Int32Array(BEGIN); werk = new Int32Array(BEGIN); maand = new Int16Array(BEGIN); humeur = new Uint8Array(BEGIN); gezond = new Uint8Array(BEGIN); geleerd = new Uint8Array(BEGIN); /** Beurten van een vijfde maand tot iemand beter is, en waaraan hij ziek is. */ ziek = new Uint8Array(BEGIN); kwaal = new Uint8Array(BEGIN); /** Waar de familienaam vandaan komt; die gaat mee als een gezin verhuist. */ stam = new Int32Array(BEGIN); /** Nummer van de opleiding die iemand volgt, of 0. Tot hij klaar is woont hij gewoon thuis. */ les = new Int32Array(BEGIN);
  private ruimte(n: number) { if (n <= this.huis.length) return; const m = Math.min(MAX_BURGERS, Math.max(n, this.huis.length * 2)); for (const k of REEKS) { const o = this[k], d = new (o.constructor as new (n: number) => typeof o)(m); d.set(o as never); (this as Record<string, unknown>)[k] = d; } }
  n = 0; top = 0; private vrij: number[] = [];
  /** Bewoners per huis en werkers per werkplek. */
  leden = new Map<number, number[]>(); ploeg = new Map<number, number[]>();
  /** Zonder `stam` hoort een nieuwkomer bij een gezin dat er al woont. */ nieuw(huis: number, leeftijd: number, stam = 0): number { if (this.n >= MAX_BURGERS - 1) return 0; const i = this.vrij.pop() ?? ++this.top; this.ruimte(i + 1); this.huis[i] = huis; this.werk[i] = 0; this.maand[i] = Math.round(leeftijd * 12); this.humeur[i] = 60; this.gezond[i] = 80; this.geleerd[i] = 0; this.ziek[i] = this.kwaal[i] = this.les[i] = 0; this.n++; let l = this.leden.get(huis); if (!l) this.leden.set(huis, l = []); this.stam[i] = stam || (l.length ? this.stam[l[(i * 7) % l.length]] : huis * 7 + i); l.push(i); return i; }
  /** Een nieuwe familienaam. */ nieuweStam(huis: number) { return huis * 7 + this.top + this.vrij.length * 13 + 1; }
  /** Gezinnen onder één dak: naam en leden, het grootste eerst. */ gezinnen(huis: number): [stam: number, wie: number[]][] { const m = new Map<number, number[]>(); for (const i of this.leden.get(huis) ?? []) { const l = m.get(this.stam[i]); if (l) l.push(i); else m.set(this.stam[i], [i]); } return [...m].sort((a, c) => c[1].length - a[1].length || a[0] - c[0]); }
  /** Oudste familie in een huis. */ familie(huis: number) { const l = this.leden.get(huis); return l?.length ? this.stam[l[0]] : huis; }
  weg(i: number) { if (!this.huis[i]) return; this.ontsla(i); const l = this.leden.get(this.huis[i]); if (l) { const k = l.indexOf(i); if (k >= 0) l.splice(k, 1); } this.huis[i] = this.les[i] = 0; this.vrij.push(i); this.n--; }
  verhuis(i: number, huis: number) { const l = this.leden.get(this.huis[i]); if (l) { const k = l.indexOf(i); if (k >= 0) l.splice(k, 1); } this.huis[i] = huis; let m = this.leden.get(huis); if (!m) this.leden.set(huis, m = []); m.push(i); }
  neemAan(i: number, werk: number) { this.ontsla(i); this.werk[i] = werk; let p = this.ploeg.get(werk); if (!p) this.ploeg.set(werk, p = []); p.push(i); }
  ontsla(i: number) { const w = this.werk[i]; if (!w) return; const p = this.ploeg.get(w); if (p) { const k = p.indexOf(i); if (k >= 0) p.splice(k, 1); } this.werk[i] = 0; }
  jaren(i: number) { return this.maand[i] / 12; }
  /** Volwassenen die niet het huishouden doen. */
  kanWerken(i: number) { const j = this.maand[i]; return j >= 14 * 12 && j < 66 * 12 && hash01(i, 21) > .3; }
  /** Wat doet deze inwoner op dit uur? Vast per persoon en dag, zonder iets te bewaren. */
  bezigheid(i: number, uur: number, dag: number): Bezigheid {
    const j = this.maand[i] / 12, r = hash01(i, 11), op = 5.6 + r * 1.4, bed = 20.4 + hash01(i, 12) * 2; if (uur < op || uur > bed) return 'slaapt'; if (this.ziek[i]) return 'ziek'; const zondag = dag % 7 === 0;
    if (zondag) { if (uur > 9 && uur < 11.2 && hash01(i, 13) < .72) return 'kerk'; if (uur > 13 && uur < 17 && hash01(i, dag) < .3) return 'markt'; }
    if (j < 14) return j > 5 && !zondag && uur > 8 && uur < 13.5 ? 'school' : hash01(i, dag, 4) < .3 && uur > 14 && uur < 16 ? 'water' : 'thuis';
    if (this.les[i] && !zondag && uur > 7 && uur < 17.5) return 'oefent';
    if (this.werk[i] && !zondag) { const s = 6.8 + hash01(i, 14) * 1.6; if (uur > s && uur < s + 10) return uur > 12 && uur < 12.9 && hash01(i, 15) < .4 ? 'markt' : 'werkt'; if (uur >= s + 10 && uur < s + 11.5 && hash01(i, dag, 5) < .35) return 'markt'; }
    else { const m = 8 + hash01(i, dag, 6) * 7; if (uur > m && uur < m + 1.6) return 'markt'; const p = 7 + hash01(i, dag, 7) * 10; if (uur > p && uur < p + .8) return 'water'; }
    if (uur > 18.5 && hash01(i, dag, 8) < .24) return 'herberg'; return 'thuis';
  }
  naarJson() { const t = this.top + 1; return { n: this.n, top: this.top, huis: this.huis.slice(0, t), werk: this.werk.slice(0, t), maand: this.maand.slice(0, t), humeur: this.humeur.slice(0, t), gezond: this.gezond.slice(0, t), geleerd: this.geleerd.slice(0, t), ziek: this.ziek.slice(0, t), kwaal: this.kwaal.slice(0, t), stam: this.stam.slice(0, t), les: this.les.slice(0, t) }; }
  vanJson(j: ReturnType<Burgers['naarJson']>) { this.n = j.n; this.top = j.top; this.ruimte(this.top + 1); for (const k of REEKS) { this[k].fill(0); if (j[k]) this[k].set(j[k] as never); } if (!j.stam) this.stam.set(this.huis); this.vrij = []; this.leden.clear(); this.ploeg.clear(); for (let i = 1; i <= this.top; i++) { if (!this.huis[i]) { this.vrij.push(i); continue; } let l = this.leden.get(this.huis[i]); if (!l) this.leden.set(this.huis[i], l = []); l.push(i); if (this.werk[i]) { let p = this.ploeg.get(this.werk[i]); if (!p) this.ploeg.set(this.werk[i], p = []); p.push(i); } } }
}
