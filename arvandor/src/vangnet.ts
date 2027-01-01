import type { Bewaard } from './opslag';

// ════════════════════════════════════════════════════════════════════════════════════
// VANGNET
// Een telefoon mag een pagina zomaar sluiten als het geheugen krap wordt; die begint dan vanzelf opnieuw. Het spel laat
// daarom tijdens het spelen een merkteken achter. Staat dat er nog bij een nieuwe start, dan ging het mis en speelt de
// speler meteen verder waar hij was, met een lichter beeld als het vaker gebeurt. Fouten in één onderdeel worden
// opgevangen, zodat nooit de helft van het spel blijft hangen terwijl de andere helft doorloopt.
// ════════════════════════════════════════════════════════════════════════════════════
export type Fase = 'laden' | 'menu' | 'spel';
export interface Merk { fase: Fase; /** Laatste levensteken (ms). */ op: number; /** De speler keek naar een andere app; dan is sluiten normaal en geen teken van te weinig geheugen. */ weg: boolean; camera?: Bewaard['camera']; /** Het spel was bezig je terug te brengen naar waar je was. */ terug?: boolean }
const SLEUTEL = 'arvandor-leeft', VALLEN = 'arvandor-vallen', SPAN = 20 * 60e3;
const pak = <T>(o: () => Storage, k: string): T | null => { try { return JSON.parse(o().getItem(k) ?? 'null') as T | null; } catch { return null; } }, zet = (o: () => Storage, k: string, v: unknown) => { try { if (v === null) o().removeItem(k); else o().setItem(k, JSON.stringify(v)); } catch { /* zonder opslag geen merkteken */ } };
const S = () => sessionStorage, L = () => localStorage;
/** Werd de pagina opnieuw geladen in plaats van geopend? Alleen dan telt het merkteken van een ander tabblad. */
const opnieuw = () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';

export class Vangnet {
  /** Wat de vorige pagina achterliet als die niet netjes is gesloten. */ readonly vorig: Merk | null; /** Hoe vaak het beeld de laatste twintig minuten wegviel. */ readonly vallen: number; private nu: Merk = { fase: 'laden', op: 0, weg: false }; private uit = false; private laatst = 0;
  constructor() {
    const nu = Date.now(), s = pak<Merk>(S, SLEUTEL), l = opnieuw() ? pak<Merk>(L, SLEUTEL) : null; this.vorig = s ?? (l && nu - l.op < 60e3 ? l : null); const v = (pak<number[]>(S, VALLEN) ?? []).filter(t => nu - t < SPAN); if (this.vorig && !this.vorig.weg) v.push(nu); zet(S, VALLEN, v.length ? v : null); this.vallen = v.length; this.fase('laden');
    addEventListener('pagehide', e => { if (!e.persisted) this.sluit(); }); document.addEventListener('visibilitychange', () => { this.nu.weg = document.hidden; this.schrijf(); });
  }
  /** Is het beeld of de pagina net weggevallen, zodat de speler mag weten waarom hij hier ineens weer begint? */ get net() { return (pak<number[]>(S, VALLEN) ?? []).some(t => Date.now() - t < 90e3); }
  /** Was de speler midden in een spel toen de pagina verdween? */ get middenIn() { return !!this.vorig && (this.vorig.fase === 'spel' || !!this.vorig.terug); }
  hervat() { this.nu.terug = true; this.nu.camera = this.vorig?.camera; this.schrijf(); }
  fase(f: Fase) { this.nu.fase = f; if (f !== 'laden') this.nu.terug = false; this.schrijf(); }
  private schrijf() { if (this.uit) return; this.nu.op = Date.now(); this.laatst = performance.now(); zet(S, SLEUTEL, this.nu); zet(L, SLEUTEL, this.nu); }
  /** Levensteken: elke paar seconden waar de camera staat. */
  leeft(camera: () => Bewaard['camera']) { if (performance.now() - this.laatst < 4000) return; this.nu.camera = camera(); this.schrijf(); }
  /** De pagina gaat met opzet weg. */ sluit() { this.uit = true; zet(S, SLEUTEL, null); zet(L, SLEUTEL, null); }
  /** Het beeld viel weg terwijl de pagina bleef staan: telt mee, want de oorzaak is dezelfde. */ gevallen() { const v = pak<number[]>(S, VALLEN) ?? []; v.push(Date.now()); zet(S, VALLEN, v); return v.filter(t => Date.now() - t < SPAN).length; }

  // ─── Fouten in een onderdeel ───
  /** Laatste fout, om in de instellingen te tonen. */ fout = ''; private tel = new Map<string, { n: number; t: number }>();
  /** Voert een onderdeel van de hoofdlus uit. Gaat het mis, dan draait de rest door; blijft het misgaan, dan komt `herstel`. */
  doe(naam: string, f: () => void, herstel?: () => void) {
    try { f(); } catch (e) {
      const t = performance.now(), q = this.tel.get(naam) ?? { n: 0, t }; if (t - q.t > 4000) { q.n = 0; q.t = t; } q.n++; this.tel.set(naam, q); if (q.n <= 2) this.noteer(naam, e);
      if (q.n === 12 && herstel) { try { herstel(); } catch (e) { this.noteer(`${naam} herstellen`, e); } }
    }
  }
  noteer(naam: string, e: unknown) { console.error(naam, e); const f = e as Error; this.fout = `${naam}: ${String(f?.message ?? e).slice(0, 160)}${f?.stack ? ` (${/[\w-]+\.(?:ts|js)[^)\s]*:\d+:\d+/.exec(f.stack)?.[0]?.replace(/\?[^:]*/, '') ?? ''})` : ''}`; }
}
