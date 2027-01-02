import { EIND, JAREN, STARTJAREN, TIJDPERKEN } from '../core/tijdperken';
import { TIJDPERKKOSTEN } from '../simulatie/kroon';
import { TECHNIEKEN, Rijk } from '../simulatie/rijk';
import { TIJDLIJN } from '../simulatie/tijdlijn';
import type { Wereld } from '../simulatie/wereld';
import { balk, bijkoop, duur, getal, ic, pct, veilig } from './basis';
import { kennisHtml } from './standenpaneel';

// ════════════════════════════════════════════════════════════════════════════════════
// DE TIJD IN BEELD: de balk van 1254 tot 1830, wat er nu doorwerkt, wat er komt en de kroniek
// ════════════════════════════════════════════════════════════════════════════════════
const plek = (jaar: number) => Math.max(0, Math.min(100, (jaar - JAREN[0]) / (EIND - JAREN[0]) * 100));
/** De hele tijdlijn met de zes tijdperken; klein is alleen de balk. */
export function tijdlijn(w: Wereld, r: Rijk, klein = false) {
  const nu = plek(w.jaar + w.maand / 12), vak = JAREN.map((j, n) => `<i class="${n < r.tijdperk ? 'af' : n === r.tijdperk ? 'nu' : ''}" style="left:${plek(j).toFixed(1)}%;width:${(plek(JAREN[n + 1] ?? EIND) - plek(j)).toFixed(1)}%"${klein ? '' : ` title="${TIJDPERKEN[n]}, vanaf ${j}"`}></i>`).join(''); const naald = `<u style="left:${nu.toFixed(1)}%"></u>`;
  if (klein) return `<div class="tijdbalk klein">${vak}${naald}</div>`;
  return `<div class="tijdbalk">${vak}${TIJDLIJN.map(q => `<em class="${r.tl.gehad.includes(q.id) ? 'af' : ''}" style="left:${plek(q.jaar).toFixed(1)}%" title="${q.jaar}${r.tl.gehad.includes(q.id) ? `: ${q.titel}` : ''}"></em>`).join('')}${naald}${[...JAREN, EIND].map(j => `<s style="left:${plek(j).toFixed(1)}%">${j}</s>`).join('')}</div>`;
}
const MULT: Record<string, string> = { voedsel: 'voedsel', winning: 'winning', ambacht: 'ambacht', bouw: 'bouwen', belasting: 'belasting', handel: 'handel', gezondheid: 'gezondheid', tevreden: 'tevredenheid', kennis: 'onderzoek', onderhoud: 'onderhoud', les: 'opleiden' };
const deel = (f: number) => `${f > 0 ? '+' : '−'}${Math.round(Math.abs(f) * 100)}%`;
const mnd = (n: number) => n >= 24 ? `nog ${Math.round(n / 12)} jaar` : `nog ${n} ${n === 1 ? 'maand' : 'maanden'}`;
/** Knop en uitleg om de jaren tot het volgende tijdperk te laten verstrijken. */
export function sprongHtml(r: Rijk) { const n = r.tl.doel(); if (!n) return ''; const f = r.tl.magSpringen(), j = n - r.w.jaar; return `<button class="kn goud breed" data-do="spring"${f ? ` disabled title="${veilig(f)}"` : ''}>${ic('klok')} Laat ${j} jaar voorbijgaan, tot ${n}</button>${f ? `<p class="uitleg">${f}.</p>` : ''}`; }

export function tijdPaneel(w: Wereld, r: Rijk): string {
  const n = r.tijdperk + 1, T = TIJDPERKKOSTEN[n], tl = r.tl, volgend = tl.volgende(), d = Math.min(5, r.k.ontdekt()), f = T ? r.k.magOpweg() : null, regels = [...tl.kroniek].reverse();
  const stap = !T ? '<p class="uitleg">Dit is het laatste tijdperk. Wat je nu bouwt, blijft staan.</p>' : r.k.opweg ? `<p><b>Op weg naar: ${TIJDPERKEN[n]}</b></p>${balk(r.k.voortgang, 'goudbalk')}<p class="uitleg">Nog ${duur((T.duur - r.k.opweg) / 10)}.</p>` : `<div class="rij">${ic('kennis')}<span>Ontdekkingen</span><b>${d} van 5</b></div>${balk(d / 5, 'goudbalk')}<div class="opent klein">${T.opent.map(([i, t]) => `<div>${ic(i)}<span>${t}</span></div>`).join('')}</div><button class="kn goud breed" data-do="eeuw"${f ? ` disabled title="${veilig(f)}"` : ''}>${ic('kroon')} Ga verder voor ${getal(T.goud)} goud</button>${f ? `<p class="uitleg">${f}.</p>` : ''}${d >= 5 ? bijkoop(w, T.mat, T.goud, 'eeuw') : ''}`;
  return `<div class="tijdkop"><b>${w.jaar}</b><span>${TIJDPERKEN[r.tijdperk]}</span></div>${tijdlijn(w, r)}
  ${tl.klaar ? `<p class="uitleg goed">In ${EIND} maakten de geschiedschrijvers de balans op: plek ${tl.plek}. Regeren mag zolang je wilt.</p>` : volgend ? `<p class="uitleg">Rond ${volgend.jaar} verandert er iets dat iedereen raakt. In ${EIND} stopt de tijdlijn en telt de ranglijst.</p>` : ''}
  ${sprongHtml(r)}${tl.lopend.length ? `<h4>Werkt nu door</h4>${tl.lopend.map(l => `<div class="rij lopend ${l.goed ? '' : 'last'}">${ic(l.icoon)}<span>${l.naam}<small>${[...Object.entries(l.m).map(([k, v]) => `${MULT[k]} ${deel(v!)}`), ...(l.leger ? [`leger ${deel(l.leger)}`] : [])].join(', ')}</small></span><b>${mnd(Math.max(1, l.tot - w.maandNr))}</b></div>`).join('')}` : ''}
  <h4>${T ? `Hierna: ${TIJDPERKEN[n].toLowerCase()}` : 'Vroege industrie'}</h4>${stap}
  <h4>Kroniek</h4><div class="knoppen"><button class="kn breed" data-do="kaartlaag:toen">${ic('kaart')} Bekijk de hele wereld door de jaren</button></div>${regels.length ? `<ol class="kroniek">${regels.map(([j, i, t]) => `<li><b>${j}</b>${ic(i)}<span>${veilig(t)}</span></li>`).join('')}</ol>` : '<p class="uitleg">Nog onbeschreven. Wat er in jouw tijd gebeurt, komt hier te staan.</p>'}`;
}
/** Het venster na een sprong: wat er in de tussentijd gebeurde. */
export function sprongVenster(w: Wereld, r: Rijk, van: number): string {
  const L = r.tl.kroniek.filter(q => q[0] > van && q[0] < w.jaar), V = r.d.boek.filter(b => b[2] > van).slice(-5); return `<div class="brief feest sprong"><div class="stralen"></div>${ic('klok', 'zegel')}<small class="aanhef">Koninkrijk ${veilig(w.naam)}</small><h2>${w.jaar - van} jaar later</h2><p>Het is ${w.jaar}. ${r.huizen[0].titel} ${veilig(w.vorst)} zit op de troon. De straten zijn dezelfde, de gezichten niet.</p>${L.length ? `<ol class="kroniek">${L.map(([j, i, t]) => `<li><b>${j}</b>${ic(i)}<span>${veilig(t)}</span></li>`).join('')}</ol>` : ''}${V.length ? `<p class="uitleg">Er regeerden: ${V.map(b => `${veilig(b[0])} (${b[1]}–${b[2]})`).join(', ')}.</p>` : ''}<button class="kn goud" data-do="dicht">Regeer verder</button></div>`;
}
/** Keuze van het beginjaar in het menu. */
export const startHtml = (t: number, stad: boolean) => `<div class="segment jaren">${STARTJAREN.map(q => `<button data-n="t:${q.t}" class="${q.t === t ? 'aan' : ''}"${stad && !q.t ? ' disabled' : ''}>${q.jaar}</button>`).join('')}</div><p class="uitleg"><b>${TIJDPERKEN[t]}.</b> ${STARTJAREN[t].tekst}</p>`;
/** Ontdekkingen per tijdperk: wat achter ons ligt klapt in, wat ver weg is blijft dicht. */
export function techniekPaneel(w: Wereld, r: Rijk) {
  const nu = r.huidig, p = nu ? (r.stand[nu.id] ?? 0) / r.prijsVan(nu) : 0, kaart = (q: typeof TECHNIEKEN[0]) => { const af = w.technieken.has(q.id), kan = r.kan(q), bezig = r.onderzoek === q.id, eis = q.eist.filter(e => !w.technieken.has(e)).map(e => TECHNIEKEN.find(z => z.id === e)!.naam); return `<button class="techniek ${af ? 'af' : bezig ? 'bezig' : kan ? 'kan' : 'dicht'}" data-do="techniek:${q.id}"${kan ? '' : ' disabled'}>${ic(q.icoon, 'groot')}<b>${q.naam}</b><small>${q.tekst}</small><i>${af ? `${ic('ja')} Bekend` : bezig ? `${getal(r.stand[q.id] ?? 0)} / ${getal(r.prijsVan(q))}` : eis.length ? `Eerst ${eis.join(' en ')}` : `${getal(r.prijsVan(q))} kennis`}</i>${!af && !eis.length && r.bekend(q).deel > .02 ? `<em class="afgekeken" title="${r.bekend(q).van.map(h => h.naam).join(', ')} ${r.bekend(q).van.length > 1 ? 'weten' : 'weet'} dit al. Geleerden, kooplui en overlopers vertellen het door.">afgekeken: −${pct(r.bekend(q).deel)}</em>` : ''}${bezig ? balk(p, 'goudbalk') : ''}</button>`; };
  const rij = TIJDPERKEN.map((t, i) => { const L = TECHNIEKEN.filter(q => q.tijdperk === i), n = L.filter(q => w.technieken.has(q.id)).length; return { t, i, L, n, vol: n === L.length }; }), blok = ({ t, i, L, n, vol }: typeof rij[0]) => { const kop = `<h4 class="${i > r.tijdperk ? 'dicht' : ''}">${t} <small>${i > r.tijdperk + 1 ? `vanaf ${JAREN[i]}` : `${n} van ${L.length}`}</small></h4>`; return kop + (vol ? `<div class="bekend">${L.map(q => `<span title="${veilig(q.tekst)}">${ic(q.icoon)}${q.naam}</span>`).join('')}</div>` : i > r.tijdperk + 1 ? '' : `<div class="technieken">${L.map(kaart).join('')}</div>`); };
  /* eerst waar je nu mee bezig bent, dan wat komt, dan wat al bekend is */ return `<div class="groot-getal">${ic('boek', 'groot')}<b>${nu ? nu.naam : 'Kies een onderzoek'}</b><span>${nu ? `${Math.round(p * 100)}%` : 'Geleerden wachten op je keuze'}</span></div>${balk(p, 'goudbalk')}${kennisHtml(r)}<p class="uitleg">Wat andere hoven al weten, leren wij sneller. Vijf ontdekkingen openen het volgende tijdperk.</p>${[...rij.filter(q => !q.vol && q.i <= r.tijdperk).reverse(), ...rij.filter(q => !q.vol && q.i > r.tijdperk), ...rij.filter(q => q.vol).reverse()].map(blok).join('')}`;
}
