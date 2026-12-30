import { ICONEN } from './iconen.gen';
import { GOEDEREN, Goed } from '../core/goederen';
import { MAAND, Wereld } from '../simulatie/wereld';
import type { Bundel } from '../core/goederen';

// ════════════════════════════════════════════════════════════════════════════════════
// Bouwstenen voor de bediening: iconen, getallen, balkjes en zuinig verversen
// ════════════════════════════════════════════════════════════════════════════════════
/** Alle iconen één keer in de pagina; daarna alleen verwijzingen. */
export function zetIconen() { const d = document.createElement('div'); d.hidden = true; d.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${Object.entries(ICONEN).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 512 512">${v}</symbol>`).join('')}</svg>`; document.body.prepend(d); }
export const ic = (n: string, k = '') => `<svg class="ic ${k}" aria-hidden="true"><use href="#i-${n in ICONEN ? n : 'boek'}"/></svg>`;
export const icoonPad = (n: string) => { const m = [...(ICONEN[n] ?? '').matchAll(/d="([^"]+)"/g)].map(q => q[1]); return m.join(' '); };
const NF = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 }), NF1 = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });
export const getal = (n: number) => NF.format(Math.round(n) || 0);
export const kort = (n: number) => Math.abs(n) >= 1e6 ? `${NF1.format(n / 1e6)} mln` : Math.abs(n) >= 1e5 ? `${NF.format(n / 1e3)}k` : NF.format(Math.round(n) || 0);
export const plus = (n: number, cijfers = 0) => { const v = cijfers ? Math.round(n * 10) / 10 : Math.round(n); return `<span class="${v > 0 ? 'op' : v < 0 ? 'neer' : 'vlak'}">${v > 0 ? '+' : v < 0 ? '−' : '±'}${(cijfers ? NF1 : NF).format(Math.abs(v))}</span>`; };
export const pct = (n: number) => `${Math.round(n * 100)}%`;
export const toonKl = (v: number) => v >= .66 ? 'goed' : v >= .4 ? 'let' : 'slecht';
export const balk = (v: number, k = '') => `<div class="balk ${k || toonKl(v)}"><i style="width:${Math.max(0, Math.min(100, v * 100)).toFixed(1)}%"></i></div>`;
export const geleden = (t: number, nu: number) => { const d = Math.floor((nu - t) / (MAAND / 30)); return d < 1 ? 'vandaag' : d === 1 ? 'gisteren' : d < 31 ? `${d} dagen geleden` : d < 365 ? `${Math.floor(d / 30.4)} mnd geleden` : `${Math.floor(d / 365)} jr geleden`; };
export const duur = (sec: number) => { const d = Math.max(1, Math.ceil(sec)); return d < 60 ? `${d} dagen` : `${Math.round(d / 30)} maanden`; };
export const veilig = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Knop met een opdracht; met een reden erbij staat hij uit. */
export const knop = (d: string, t: string, k = '', uit: string | null = null) => `<button class="kn ${k}" data-do="${d}"${uit ? ` disabled title="${veilig(uit)}"` : ''}>${t}</button>`;
export const rij = (i: string, l: string, v: string, b = '') => `<div class="rij">${ic(i)}<span>${l}</span>${b}<b>${v}</b></div>`;
/** Mist er bouwstof, dan staat hier wat de kooplui ervoor vragen, met een knop om het in één keer te halen. */
export function bijkoop(w: Wereld, mat: Bundel, rest: number, doel: string): string { const t = w.mk.tekort(mat); if (!t) return ''; const arm = w.goud < t.goud + rest; return `<button class="kn bijkoop" data-do="bijkoop:${doel}" title="${arm ? 'Daar is nu niet genoeg goud voor' : `De kooplui leveren ${t.mis.map(([g, n]) => `${n} ${GOEDEREN[g].naam.toLowerCase()}`).join(' en ')}`}"${arm ? ' disabled' : ''}>${ic('markt')}<em>Koop wat mist</em>${prijs(t.goud, {})}</button>`; }
export const prijs = (goud: number, mat: Partial<Record<Goed, number>>, n = 1) => `<span class="prijs"><span>${ic('goud')}${getal(goud * n)}</span>${Object.entries(mat).map(([k, v]) => `<span title="${GOEDEREN[k as Goed].naam}">${ic(k)}${getal(Math.ceil(v! * n))}</span>`).join('')}</span>`;
/** Schild in de huiskleur met het wapendier. */
export const schild = (kleur: string, teken: string, k = '') => `<span class="schild ${k}"><svg viewBox="0 0 100 116" aria-hidden="true"><path d="M6 6h88v48c0 30-20 47-44 58C26 101 6 84 6 54z" fill="${kleur}" stroke="#d9b56a" stroke-width="5"/><path d="M14 13h72v14H14z" fill="#fff" opacity=".1"/></svg>${ic(teken)}</span>`;
/** Lijngrafiekje zonder bibliotheek. */
export function grafiek(p: number[], kleur: string, b = 260, h = 64, voet = '') { if (p.length < 2) return `<div class="leeg">Na de eerste maanden verschijnt hier een grafiek.</div>`; const lo = Math.min(...p), hi = Math.max(...p), s = hi - lo || 1, n = p.length, y = (v: number) => (h - 6 - (v - lo) / s * (h - 14)).toFixed(1), l = p.map((v, i) => `${(i / (n - 1) * b).toFixed(1)},${y(v)}`).join(' '); return `<figure class="grafiek"><svg viewBox="0 0 ${b} ${h}" preserveAspectRatio="none"><polygon points="0,${h} ${l} ${b},${h}" fill="${kleur}" opacity=".16"/><polyline points="${l}" fill="none" stroke="${kleur}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><figcaption><span>${getal(lo)}</span><b>${voet}</b><span>${getal(hi)}</span></figcaption></figure>`; }
/** Zet alleen nieuwe inhoud als er echt iets veranderde. */
const vorige = new WeakMap<Element, string>();
export function zet(el: Element, html: string) { if (vorige.get(el) === html) return false; vorige.set(el, html); const t = document.createElement('template'); t.innerHTML = html; gelijk(el, t.content); return true; }
/** Maakt de inhoud gelijk zonder knopen te vervangen: een knop onder je vinger blijft dezelfde knop, en scrollen blijft staan. */
function gelijk(oud: Element, nieuw: ParentNode) {
  const N = [...nieuw.childNodes]; for (let i = 0; i < N.length; i++) { const n = N[i], o = oud.childNodes[i]; if (!o) { oud.append(n); continue; } if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o as Element).id !== (n as Element).id) { oud.replaceChild(n, o); continue; } if (n.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; continue; } const a = o as Element, b = n as Element; for (const x of [...a.attributes]) if (!b.hasAttribute(x.name)) a.removeAttribute(x.name); for (const x of b.attributes) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value); gelijk(a, b); }
  while (oud.childNodes.length > N.length) oud.lastChild!.remove();
}
export const vergeet = (el: Element) => vorige.delete(el);
/** Opstellingen, met een tekeningetje van twintig bij twintig. */
export const FORM: ['linie' | 'blok' | 'los' | 'wig', string, string][] = [['linie', 'Linie', 'M3 9h4v3H3zM8.5 9h4v3h-4zM14 9h4v3h-4zM3 13.500h4v3H3zM8.500 13.500h4v3h-4zM14 13.500h4v3h-4z'], ['blok', 'Blok', 'M5 5h3.400v3.400H5zM9 5h3.400v3.400H9zM13 5h3.400v3.400H13zM5 9h3.400v3.400H5zM9 9h3.400v3.400H9zM13 9h3.400v3.400H13zM5 13h3.400v3.400H5zM9 13h3.400v3.400H9zM13 13h3.400v3.400H13z'], ['los', 'Los', 'M2 6h2.600v2.600H2zM9 6h2.600v2.600H9zM16 6h2.600v2.600H16zM5.500 12h2.600v2.600H5.500zM12.500 12h2.600v2.600h-2.600z'], ['wig', 'Wig', 'M9 3.500h3v3H9zM6.500 8h3v3h-3zM11.500 8h3v3h-3zM4 12.500h3v3H4zM9 12.500h3v3H9zM14 12.500h3v3h-3z']];
