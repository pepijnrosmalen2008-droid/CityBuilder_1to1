import type { Vector3 } from 'three';
import type { GebouwType } from '../core/gebouwen';
import { V2, dist2 } from '../core/math';
import type { Beeld } from '../render/beeld';
import type { StadCamera } from '../render/camera';
import { MAANDEN } from '../simulatie/wereld';
import type { Spel } from '../spel';
import { getal, veilig, zet } from './basis';

// ════════════════════════════════════════════════════════════════════════════════════
// BIOSCOOPSTAND: de bediening gaat weg en de camera maakt een rustige rondleiding langs wat er nu
// echt gebeurt: de burcht, een wandeling door een straat, de haven, legers onderweg, een beleg.
// Wie zelf sleept of zoomt neemt de camera over; het spel loopt gewoon door.
// ════════════════════════════════════════════════════════════════════════════════════
interface Stand { x: number; z: number; a: number; yaw: number; pitch: number }
interface Shot { naam: string; onder: string; duur: number; /** Stand op tijdstip t van 0 tot 1; null als het onderwerp weg is. */ op: (t: number) => Stand | null }
const G = Math.PI / 180, zacht = (t: number) => t * t * (3 - 2 * t);

export class Bioscoop {
  aan = false; /** De speler filmt zelf. */ vrij = false; private el: HTMLElement | null = null; private rij: Shot[] = []; private shot: Shot | null = null; private t = 0; private n = 0; private wacht = 0; private donker = true; private toon = 0; private wilFoto = false; private oud: { snel: number; pauze: boolean; x: number; z: number; a: number; yaw: number; pitch: number } | null = null; private vorig: Stand | null = null; private uit: AbortController | null = null;
  constructor(private s: Spel, private cam: StadCamera, private B: Beeld, private doek: HTMLElement, private stil: (aan: boolean) => void, private geluid: (n: string) => void) {}

  start() {
    if (this.aan) return; this.aan = true; this.vrij = false; const c = this.cam.stand; this.oud = { snel: this.s.snelheid, pauze: this.s.pauze, x: c.x, z: c.z, a: c.afstand, yaw: c.yaw, pitch: c.pitch }; this.s.pauze = false; this.s.snelheid = 1; this.stil(true); document.body.classList.add('bios');
    const e = this.el = document.createElement('div'); e.id = 'bios'; e.innerHTML = `<i class="balk-b"></i><i class="balk-o"></i><i class="doekje"></i><div class="titel-b"></div><nav><button data-b="volgende">Volgende plek</button><button data-b="vrij">Zelf filmen</button><button data-b="foto">Foto</button><button data-b="stop">Terug naar het spel</button></nav>`; document.body.append(e); this.uit = new AbortController(); const o = { signal: this.uit.signal };
    e.addEventListener('click', q => { const b = (q.target as Element).closest<HTMLElement>('[data-b]')?.dataset.b; if (!b) return; this.geluid('klik'); this.wakker(); if (b === 'stop') this.stop(); else if (b === 'foto') this.wilFoto = true; else if (b === 'volgende') this.volgende(); else if (this.vrij) this.volgende(); else this.neem(); }, o);
    addEventListener('pointermove', () => this.wakker(), o); addEventListener('pointerdown', () => this.wakker(), o); addEventListener('keydown', q => { if (q.key === 'Escape' || q.key === 'c') { q.stopImmediatePropagation(); q.preventDefault(); this.stop(); } else if (q.key === 'ArrowRight' || q.key === 'n') { q.stopImmediatePropagation(); this.volgende(); } else if (q.key === ' ') { q.stopImmediatePropagation(); q.preventDefault(); this.s.pauze = !this.s.pauze; } else if (/^[wasdqerf]$/.test(q.key) || q.key.startsWith('Arrow')) this.neem(); else if (!q.ctrlKey && !q.metaKey) q.stopImmediatePropagation(); }, { ...o, capture: true });
    let neer: V2 | null = null; this.doek.addEventListener('pointerdown', q => { neer = { x: q.clientX, z: q.clientY }; }, o); this.doek.addEventListener('pointermove', q => { if (neer && q.buttons && Math.hypot(q.clientX - neer.x, q.clientY - neer.z) > 12) this.neem(); }, o); this.doek.addEventListener('wheel', () => this.neem(), o); this.rij = []; this.volgende(); this.wakker();
  }
  stop() { if (!this.aan) return; this.aan = false; this.uit?.abort(); this.el?.remove(); this.el = null; this.shot = null; document.body.classList.remove('bios'); this.stil(false); const q = this.oud; if (q) { this.s.snelheid = q.snel; this.s.pauze = q.pauze; if (!this.vrij) this.cam.zet(q.x, q.z, q.a, q.yaw / G, q.pitch / G); } this.oud = null; this.vorig = null; }
  /** De speler neemt de camera over op de plek waar hij nu staat. */
  neem() { if (this.vrij || !this.aan) return; this.vrij = true; this.shot = null; this.donker = false; this.wacht = 0; this.verf(); }
  volgende() { if (!this.aan) return; this.vrij = false; this.donker = true; this.wacht = this.shot || this.vorig ? .5 : .02; this.shot = null; this.verf(); }
  private wakker() { this.toon = 2.8; this.el?.classList.add('wakker'); }
  private verf() { const e = this.el; if (!e) return; e.classList.toggle('donker', this.donker); e.classList.toggle('vrij', this.vrij); const w = this.s.w, S = this.shot; zet(e.querySelector('[data-b="vrij"]')!, this.vrij ? 'Rondleiding' : 'Zelf filmen'); zet(e.querySelector('.titel-b')!, S && !this.vrij ? `<b>${veilig(S.naam)}</b><span>${veilig(S.onder)}</span>` : this.vrij ? `<b>${veilig(w.naam)}</b><span>${MAANDEN[w.maand]} ${w.jaar}</span>` : ''); }

  /** Vóór de camerastap: zet de camera neer. */
  stap(dt: number) {
    if (!this.aan) return; this.toon -= dt; if (this.toon <= 0) this.el?.classList.remove('wakker'); if (this.vrij) return; if (this.wacht > 0) { this.wacht -= dt; if (this.wacht <= 0) this.kies(); return; } const S = this.shot; if (!S) return; this.t += dt / S.duur; if (this.t < 1 && this.donker && this.t * S.duur > .35) { this.donker = false; this.verf(); }
    const q = S.op(Math.min(1, this.t)); if (!q || this.t >= 1) { this.volgende(); return; } if (this.t * S.duur > S.duur - .5 && !this.donker) { this.donker = true; this.el?.classList.add('donker'); } this.vorig = q; this.cam.film(q.x, q.z, q.a, q.yaw, q.pitch);
  }
  /** Na het tekenen: nu staat het beeld nog in het geheugen van de videokaart. */
  naBeeld(doek: HTMLCanvasElement) { if (!this.wilFoto) return; this.wilFoto = false; const w = this.s.w; doek.toBlob(b => { if (!b) return; const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = `${w.naam.replace(/[^\p{L}\p{N}]+/gu, '-')}-${w.jaar}-${w.maand + 1}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/jpeg', .93); this.el?.classList.add('flits'); setTimeout(() => this.el?.classList.remove('flits'), 180); }

  private kies() { for (let i = 0; i < 12; i++) { if (!this.rij.length) this.rij = this.maakRij(); const S = this.rij.shift(); if (!S) break; const q = S.op(0); if (!q) continue; this.shot = S; this.t = 0; this.vorig = q; this.cam.zet(q.x, q.z, q.a, q.yaw / G, q.pitch / G); this.verf(); return; } this.neem(); }
  /** Zoekt een kant met vrij zicht en het licht schuin van achter. */
  private kant(x: number, z: number, a: number, pitch: number, voorkeur?: number): number {
    const zon = this.B.k.U.uZon.value as Vector3, zl = Math.hypot(zon.x, zon.z) || 1, K = this.s.w.kaart, y0 = Math.max(0, K.hoogte(x, z)); let best = 0, bs = 1e9; for (let i = 0; i < 16; i++) { const yaw = i / 16 * Math.PI * 2, sx = Math.sin(yaw), sz = Math.cos(yaw); let dicht = 0; for (let d = a * .12; d <= a; d += Math.max(2, a / 26)) { const r = d * Math.cos(pitch), h = y0 + d * Math.sin(pitch), px = x + sx * r, pz = z + sz * r; if (Math.max(this.B.bouwhoogte(px, pz, true), K.hoogte(px, pz)) > h - 1) dicht++; } const licht = (sx * zon.x + sz * zon.z) / zl, s = dicht * 3 + Math.abs(licht - .45) * 2.2 + (voorkeur === undefined ? 0 : Math.abs(Math.sin((yaw - voorkeur) / 2)) * 3); if (s < bs) { bs = s; best = yaw; } } return best;
  }
  /** Langzaam om iets heen, terwijl de camera iets dichterbij komt. */
  private rond(naam: string, onder: string, x: number, z: number, a: number, pitch: number, duur = 11, draai = 26): Shot { let y: number | null = null; const kant = this.n++ % 2 ? 1 : -1; return { naam, onder, duur, op: t => { y ??= this.kant(x, z, a, pitch * G); const e = t; return { x, z, a: a * (1.1 - .16 * zacht(e)), yaw: y + kant * draai * G * (e - .5), pitch: (pitch + 2 - 4 * e) * G }; } }; }
  /** Een wandeling over de straat, met de blik vooruit. */
  private wandel(P: V2[], naam: string): Shot | null { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + dist2(P[i - 1], P[i])); const L = Math.min(S[S.length - 1], 74); if (L < 34) return null; const plek = (s: number) => { let j = 0; while (j < S.length - 2 && S[j + 1] < s) j++; const t = Math.min(1, (s - S[j]) / (S[j + 1] - S[j] || 1)); return { x: P[j].x + (P[j + 1].x - P[j].x) * t, z: P[j].z + (P[j + 1].z - P[j].z) * t }; }; let yaw: number | null = null; return { naam, onder: 'Tussen de mensen', duur: 13, op: t => { const p = plek(6 + (L - 20) * t), v = plek(Math.min(L, 6 + (L - 20) * t + 14)), h = Math.atan2(p.x - v.x, p.z - v.z); if (yaw === null) yaw = h; else { let d = h - yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; yaw += d * .02; } return { ...p, a: 15, yaw, pitch: 13 * G }; } }; }
  /** Achter of naast iets dat beweegt. */
  private volg(naam: string, onder: string, waar: () => (V2 & { rot?: number }) | null, a: number, pitch: number): Shot { let y: number | null = null, p: V2 | null = null; return { naam, onder, duur: 12, op: t => { const q = waar(); if (!q) return null; if (!p) p = { x: q.x, z: q.z }; p.x += (q.x - p.x) * .06; p.z += (q.z - p.z) * .06; y ??= this.kant(q.x, q.z, a, pitch * G, q.rot === undefined ? undefined : q.rot + 2.4); return { x: p.x, z: p.z, a: a * (1.08 - .14 * t), yaw: y + 20 * G * (t - .5), pitch: pitch * G }; } }; }

  /** Wat er nu te zien is, het belangrijkste eerst en daarna door elkaar. */
  private maakRij(): Shot[] {
    const { w, r } = this.s, seiz = ['Lente', 'Zomer', 'Herfst', 'Winter'][w.seizoen], G_ = w.lijstGebouwen.filter(g => g.staat === 'klaar'), wil = () => Math.random() - .5, een = (t: GebouwType[]) => G_.filter(g => t.includes(g.type)).sort(wil)[0], eerst: Shot[] = [], rest: Shot[] = [], K = w.kaart; const burcht = G_.find(g => g.type === 'kasteel');
    eerst.push(this.rond(w.naam, `${seiz} ${w.jaar}, ${getal(w.stat.bewoners)} inwoners`, (burcht?.x ?? 0) * .6, (burcht?.z ?? 0) * .6, G_.length > 200 ? 560 : 230, 22, 12, 20));
    for (const p of r.bl.onze()) { const k = r.bl.kasteel(p); if (k) eerst.push(this.rond(`Het beleg van ${p.naam}`, 'De muren staan onder vuur', k.x, k.z, 250, 24)); }
    if (burcht) rest.push(this.rond('De burcht', w.burchtKosten(burcht.stand).naam ? 'Zetel van de kroon' : '', burcht.x, burcht.z, 118, 15, 12)); const sier: [GebouwType[], string, string, number, number][] = [[['markt'], 'De markt', 'Kramen, karren en nieuws', 46, 17], [['kathedraal', 'kerk'], 'Onder de toren', 'De klokken van de stad', 82, 14], [['haven', 'scheepswerf', 'visserij'], 'Aan het water', 'Hier komt de wereld aan land', 92, 13], [['boerderij', 'molen'], 'Buiten de poort', 'Het land dat de stad voedt', 84, 12], [['smidse', 'bakkerij', 'weverij', 'brouwerij'], 'De ambachten', 'Vuur, meel en wol', 40, 18], [['fontein', 'raadhuis', 'universiteit'], 'Het hart van de stad', 'Steen op steen', 52, 16], [['steengroeve', 'ijzermijn', 'houthakker'], 'Hout en steen', 'Waar de stad van gemaakt is', 70, 16]];
    for (const [t, n, o, a, p] of sier) { const g = een(t); if (g) rest.push(this.rond(n, o, g.x, g.z, a, p)); }
    // Twee wandelingen door drukke straten.
    const druk = [...w.net.wegen.values()].filter(q => !q.brug && q.type !== 'pad').sort((a, b) => b.druk - a.druk).slice(0, 40).sort(wil); let n = 0; for (const q of druk) { if (n > 1) break; const P: V2[] = [w.net.knopen.get(q.a)!, w.net.knopen.get(q.b)!]; let van = q.a, op = q.b, weg = q.id; for (let i = 0; i < 9; i++) { const k = w.net.knopen.get(op)!, u = { x: P[P.length - 1].x - P[P.length - 2].x, z: P[P.length - 1].z - P[P.length - 2].z }; let beste = -1, bs = .72; for (const j of k.wegen) { if (j === weg) continue; const v = w.net.wegen.get(j)!, o = w.net.knopen.get(v.a === op ? v.b : v.a)!, d = { x: o.x - k.x, z: o.z - k.z }, c = (d.x * u.x + d.z * u.z) / ((Math.hypot(d.x, d.z) || 1) * (Math.hypot(u.x, u.z) || 1)); if (c > bs) { bs = c; beste = j; } } if (beste < 0) break; const v = w.net.wegen.get(beste)!; van = op; op = v.a === van ? v.b : v.a; weg = beste; P.push(w.net.knopen.get(op)!); } const s = this.wandel(P, q.naam); if (s) { rest.push(s); n++; } }
    const L = this.B.legers; if (L) for (const l of r.o.eigen().sort(wil).slice(0, 2)) rest.push(this.volg(l.naam, l.vloot ? 'Onder zeil' : l.beleg ? 'In het veld' : 'Onder de banier', () => L.groepen.get(l.id) ?? null, l.vloot ? 120 : 52, l.vloot ? 11 : 13));
    const Z = r.v.zetels.filter(q => K.binnen(q.x, q.z, -9999) || true).sort(wil)[0]; if (Z) { const p = r.prov[Z.prov], h = r.huizen[Math.max(0, p.eigenaar)]; rest.push(this.rond(p.naam, p.eigenaar ? `Land van ${h.naam}` : 'Ons land', Z.x, Z.z, 250, 20)); }
    const uit = [...eerst, ...rest.sort(wil)]; return uit;
  }
}
