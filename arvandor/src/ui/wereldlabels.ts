import * as THREE from 'three';
import { HALF } from '../core/kaart';
import { AMBTEN } from '../core/ambten';
import { troepTel } from '../core/eenheden';
import type { Beeld } from '../render/beeld';
import type { Fig } from '../render/legers';
import type { Veldtocht } from '../simulatie/veldtocht';
import { getal, ic, schild, veilig, zet } from './basis';
import { soortIcoon } from './oorlogpaneel';

// ════════════════════════════════════════════════════════════════════════════════════
// NAMEN IN DE WERELD: legers, vloten, steden, zeeën en strijdtonelen, boven hun plek in 3D.
// De borden vangen zelf geen muis of vinger; het gereedschap vraagt hier wat er onder een punt staat.
// ════════════════════════════════════════════════════════════════════════════════════
export type Bordding = { soort: 'leger' | 'plaats' | 'zee' | 'strijd' | 'konvooi' | 'ambt'; id: number; /** Eén figuur van dat leger. */ fig?: Fig };
interface Bord extends Bordding { el: HTMLElement; h: string; b: number; hg: number; sx: number; sy: number; af: number; rang: number; toon: boolean; aan: boolean; zicht: boolean }

export class Wereldlabels {
  readonly el = document.createElement('div'); private wijzer = document.createElement('div'); private B_ = new Map<string, Bord>(); private n = 0; private p = new THREE.Vector3(); verberg = false;
  constructor(private v: Veldtocht, private B: Beeld) { this.el.id = 'borden'; this.wijzer.id = 'wijzer'; this.wijzer.className = 'weg'; this.el.append(this.wijzer); document.body.append(this.el); }
  /** De hoofdstad heeft geen zetel in de lijst van stadjes: haar bord hangt boven de burcht. */
  private get thuis() { const b = this.v.C.kaart.burcht; return { prov: this.v.C.thuis, x: b.x, y: b.h, z: b.z }; }
  weg() { this.el.remove(); }
  /** Regel tekst bij de muis: wat een bevel hier zou doen. */
  wijs(w: { x: number; y: number; tekst: string; toon: string } | null) { this.wijzer.classList.toggle('weg', !w); if (!w) return; this.wijzer.className = w.toon; if (this.wijzer.textContent !== w.tekst) this.wijzer.textContent = w.tekst; const br = this.wijzer.offsetWidth, uit = document.querySelector('#keus:not(.weg)')?.getBoundingClientRect(), rand = uit && uit.width < innerWidth * .6 && w.y > uit.top - 40 && w.x < uit.left ? uit.left : innerWidth; this.wijzer.style.transform = `translate(${w.x + 16 + br > rand - 6 ? Math.max(6, w.x - br - 12) : w.x + 16}px,${Math.min(innerHeight - 46, w.y + 18)}px)`; }
  raak(x: number, y: number, ruim = 0): Bordding | null { let best: Bord | null = null; for (const b of this.B_.values()) if (b.zicht && Math.abs(x - b.sx) < b.b / 2 + ruim && y < b.sy + ruim && y > b.sy - b.hg - ruim && (!best || b.rang > best.rang)) best = b; return best; }
  private bord(soort: Bordding['soort'], id: number): Bord { const k = soort + id; let b = this.B_.get(k); if (!b) { const el = document.createElement('div'); el.className = 'bord ' + soort; el.style.opacity = '0'; this.el.append(el); this.B_.set(k, b = { soort, id, el, h: '', b: 40, hg: 24, sx: 0, sy: 0, af: 0, rang: 0, toon: false, aan: false, zicht: false }); } return b; }
  private vul(b: Bord, k: string, h: string) { if (b.h === k + h) return; b.h = k + h; b.el.className = `bord ${b.soort} ${k}`; zet(b.el, h); b.b = b.el.offsetWidth; b.hg = b.el.offsetHeight; }
  private leg(b: Bord, x: number, y: number, z: number, B: number, H: number, /** Zoveel beeldpunten staat het bord op een stokje boven zijn plek. */ stok = 0) { const c = this.B.k.cam, p = this.p.set(x, y, z); b.af = p.distanceTo(c.position); p.project(c); const sx = (p.x * .5 + .5) * B, sy = (.5 - p.y * .5) * H - stok; b.toon = p.z < 1 && sx > -b.b && sx < B + b.b && sy > 0 && sy < H + b.hg; b.sx = sx; b.sy = sy; }
  stap(afstand: number, kies: Set<number>) {
    const { v, B } = this, r = v.rijk, o = r.o, W = B.doek.clientWidth, H = B.doek.clientHeight, vol = this.n++ % 8 === 0; for (const b of this.B_.values()) b.aan = false;
    if (!this.verberg) {
      for (const g of B.legers?.groepen.values() ?? []) if (!B.legers!.weg.has(g.l.id)) { const l = g.l, h = r.huizen[l.huis], b = this.bord('leger', l.id), vij = o.isVijand(0, l.huis), af = Math.hypot(g.x - B.k.cam.position.x, g.y - B.k.cam.position.y, g.z - B.k.cam.position.z); const gek = kies.has(l.id); b.aan = !l.los || gek || af < 2600; b.rang = (gek ? 100 : l.huis === 0 ? 80 : vij ? 70 : 45) - (l.los ? 12 : 0); if (vol || !b.h) this.vul(b, `${l.huis ? vij ? 'vijand' : '' : 'ons'}${gek ? ' gekozen' : ''}${l.los ? ' los' : ''}`, `<i style="background:${h.kleur}">${ic(soortIcoon(l))}</i>${gek && !l.los ? `<span>${veilig(l.naam)}</span>` : ''}<b>${getal(troepTel(l.troep))}</b>${l.beleg ? ic('beleg', 'staat') : l.jacht !== undefined && !l.huis ? ic('zwaard', 'staat') : ''}`); this.leg(b, g.x, l.vloot ? 24 : g.y + (l.los ? 3.4 : 7.6), g.z, W, H, l.los ? 0 : 20); }
      for (const s of o.strijden) { const l = o.legers.find(q => s.a.legers.includes(q.id)), g = l && B.legers?.groepen.get(l.id); if (!g || s.wij < 0) continue; const b = this.bord('strijd', s.id); b.aan = true; b.rang = 95; if (vol || !b.h) this.vul(b, '', `${ic('slag')}<b>Slag</b>`); this.leg(b, g.x + 34, g.y + 20, g.z, W, H); }
      if (afstand > 90 && afstand < 3200) for (const q of B.leven.ritten.values()) { const k = q.k, gek = B.leven.gekozenRit === k.id, vij = o.isVijand(0, k.huis); if (!gek && k.huis && k.naar !== v.C.thuis && k.van !== v.C.thuis && !vij) continue; const af = Math.hypot(q.x - B.k.cam.position.x, q.y - B.k.cam.position.y, q.z - B.k.cam.position.z); if (!gek && af > 2600) continue; const b = this.bord('konvooi', k.id); b.aan = true; b.rang = gek ? 90 : k.huis ? 26 : 32; if (vol || !b.h) this.vul(b, `${k.huis ? vij ? 'vijand' : '' : 'ons'}${gek ? ' gekozen' : ''}`, `<i style="background:${r.huizen[k.huis].kleur}">${ic(k.zee ? 'schip' : k.goud > 40 && !k.huis ? 'goud' : k.g ?? 'drukte')}</i>${k.wacht > 0 ? ic('halt', 'staat') : ''}`); this.leg(b, q.x, q.y + (k.zee ? 18 : 4.4), q.z, W, H); }
      for (const m of B.leven.mensen.values()) { const p = m.p, gek = B.leven.gekozenMens === p.id, vij = o.isVijand(0, p.huis), thuis = p.prov === v.C.thuis; if (p.cel !== undefined || !gek && (m.boord || afstand > 3200 || (p.huis ? !(thuis || r.prov[p.prov].eigenaar === 0 || vij) || p.leger !== undefined : p.leger !== undefined || (thuis && !p.reis && afstand > 90)))) continue; const af = Math.hypot(m.x - B.k.cam.position.x, m.y - B.k.cam.position.y, m.z - B.k.cam.position.z); if (!gek && af > 2600) continue; const b = this.bord('ambt', p.id); b.aan = true; b.rang = gek ? 92 : p.huis ? 34 : 38; if (vol || !b.h) this.vul(b, `${p.huis ? vij ? 'vijand' : '' : 'ons'}${gek ? ' gekozen' : ''}`, `<i style="background:${r.huizen[p.huis].kleur}">${ic(AMBTEN[p.ambt].icoon)}</i>${gek ? `<span>${veilig(p.naam)}</span>` : ''}`); this.leg(b, m.x, m.y + (m.zee ? 15 : m.loopt ? 3.4 : 2.5), m.z, W, H); }
      if (afstand > 700) for (const q of [this.thuis, ...v.zetels]) { const P = r.prov[q.prov], h = r.huizen[Math.max(0, P.eigenaar)], thuis = q.prov === v.C.thuis, b = this.bord('plaats', q.prov), vij = o.isVijand(0, P.eigenaar), zetel = P.id === h.hoofd; b.rang = thuis ? 65 : zetel ? 60 : P.eigenaar === 0 ? 55 : 40; b.aan = !thuis || afstand > 900; if (vol || !b.h) this.vul(b, `${P.eigenaar === 0 ? 'ons' : vij ? 'vijand' : ''}${zetel ? ' zetel' : ''}`, `${schild(h.kleur, h.teken)}<div><b>${veilig(P.naam)}</b><small>${ic('schild')}${getal(thuis ? troepTel(o.garnizoenVan(P)) : P.garnizoen)}${P.fort > 1 ? ic('kasteel') : ''}</small></div>`); this.leg(b, q.x, q.y + (thuis ? 95 : P.fort > 2 ? 62 : 34), q.z, W, H); if (b.af > 9000 && afstand < 1800) b.toon = false; }
      if (afstand > 2400) for (const p of r.prov) if (p.zee) { const b = this.bord('zee', p.id); b.aan = true; b.rang = 10; if (!b.h) this.vul(b, '', veilig(p.naam)); this.leg(b, v.C.wx(p.x), 0, v.C.wz(p.y), W, H); }
    }
    // Overlappende borden: het belangrijkste blijft staan.
    if (vol) { const L: Bord[] = []; for (const b of [...this.B_.values()].sort((a, c) => c.rang - a.rang || a.af - c.af)) { const ja = b.aan && b.toon && !L.some(q => Math.abs(q.sx - b.sx) < (q.b + b.b) / 2 - 3 && q.sy > b.sy - b.hg + 3 && b.sy > q.sy - q.hg + 3); if (ja) L.push(b); if (ja !== b.zicht) { b.zicht = ja; b.el.style.opacity = ja ? '' : '0'; } if (!b.aan && b.soort !== 'plaats' && b.soort !== 'zee' && !(b.soort === 'leger' && o.legers.some(l => l.id === b.id))) { b.el.remove(); this.B_.delete(b.soort + b.id); } } }
    for (const b of this.B_.values()) if (b.zicht) { if (!b.aan || !b.toon) { b.zicht = false; b.el.style.opacity = '0'; } else b.el.style.transform = `translate(${(b.sx - b.b / 2).toFixed(1)}px,${(b.sy - b.hg).toFixed(1)}px)`; }
  }
}
export const inStad = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < HALF;
