import type { Gebouw } from '../core/gebouwen';
import { STIJLEN, STIJLTEKST, stijlVan, wisselt } from '../core/stijl';
import type { Gevelkeuze } from '../simulatie/erfgoed';
import type { Wereld } from '../simulatie/wereld';
import { getal, ic } from './basis';
import type { Plaatjes } from './plaatjes';

// ════════════════════════════════════════════════════════════════════════════════════
// OUDE GEVELS KIEZEN: per gebouw, met de kwast per straat, en voor de hele stad en haar muur
// ════════════════════════════════════════════════════════════════════════════════════
/** Korte namen voor op een knop. */
const KORT = ['Middeleeuws', 'Trapgevels', 'Halsgevels', 'Mansardes'];
/** De kleur waarmee de kwast een stijl laat zien. */
export const STIJLKLEUR: [number, number, number][] = [[.78, .6, .34], [.82, .34, .22], [.3, .58, .5], [.36, .5, .82]];
const css = (s: number) => `rgb(${STIJLKLEUR[s].map(q => Math.round(q * 255)).join(',')})`;
export const stijlLegenda = (max: number) => KORT.slice(0, max + 1).map((n, s) => `<span><i style="background:${css(s)}"></i>${n}</span> `).join('') + '<span><i class="goudrand"></i>beschermd</span>';

/** Vier knoppen met een foto van de stijl. `aan` is de stijl die nu geldt. */
const stijlen = (doe: string, P: Plaatjes, model: string, max: number, aan: number | null, prijs: (s: number) => string) => `<div class="stijlrij">${STIJLEN.map((n, s) => { const f = s > max ? '' : P.stijlfoto(model, s); return `<button data-do="${doe}:${s}" class="${aan === s ? 'aan' : ''}"${s > max ? ' disabled' : ''} title="${STIJLTEKST[s]}">${f ? `<img src="${f}" alt="">` : `<span class="beeld">${ic(s > max ? 'nee' : 'huis')}</span>`}<b>${KORT[s]}</b><small>${s > max ? 'later' : aan === s ? 'nu' : prijs(s)}</small></button>`; }).join('')}</div>`;

/** Onder een gebouw: met de tijd mee, of blijven zoals het is; of terug naar een andere eeuw. */
export function gevelKeuze(w: Wereld, g: Gebouw, P: Plaatjes): string {
  if (!wisselt(g) || g.staat !== 'klaar') return ''; const E = w.eg, vast = E.beschermd(g), s = g.klus?.naar ?? stijlVan(g, w.stijl), k = g.klus, prijs = E.prijs(g);
  return `<h4>De gevel <small>${k ? k.naar === null ? 'wordt vernieuwd' : `wordt ${STIJLEN[k.naar].toLowerCase()}` : vast ? 'beschermd' : 'gaat met de tijd mee'}</small></h4><div class="segment"><button data-do="gevel:${g.id}:mee" class="${vast ? '' : 'aan'}">Met de tijd mee</button><button data-do="gevel:${g.id}:bewaar" class="${vast ? 'aan' : ''}">Bewaren</button></div>${E.hoogste ? stijlen(`gevel:${g.id}`, P, g.model, E.hoogste, s, () => `${prijs} goud`) : ''}`;
}

/** In het paneel van de stad. `kies` is een stijl die al is aangewezen maar nog niet bevestigd. */
export function stadsgevels(w: Wereld, P: Plaatjes, kies: number | null): string {
  const E = w.eg, k = E.stad, L = E.laatst, n = E.bezig, max = E.hoogste, wal = E.wal, vast = typeof k === 'number' ? k : null; let tel = 0; for (const g of w.gebouwen.values()) if (E.beschermd(g)) tel++;
  const knop = (d: string, v: Gevelkeuze, nu: Gevelkeuze, t: string) => `<button data-do="${d}:${v}" class="${nu === v ? 'aan' : ''}">${t}</button>`, walNu = +E.ring()[8];
  return `<h4 class="gevelkop">Gevels van de stad <small>${n ? `${n} in de steigers` : tel ? `${tel} beschermd` : ''}</small></h4>
  <div class="segment">${knop('gevels', 'mee', k, 'Met de tijd mee')}${knop('gevels', 'bewaar', k, 'Bewaar het oude')}</div>
  <p class="uitleg">${k === 'mee' ? 'Bewoners vernieuwen hun gevel als de mode verandert. Een pand dat je zelf beschermt, blijft staan.' : k === 'bewaar' ? 'Wat er staat, blijft staan. Nieuwe huizen zijn van deze tijd.' : `Alles wordt gebouwd als in de stijl ${STIJLEN[k].toLowerCase()}, ook wat er nieuw bij komt.`}</p>
  ${max ? `<div class="stijlkop">Of de hele stad in één stijl</div>${stijlen('gevels', P, 'h2c', max, vast, s => `± ${getal(E.kosten(s))}`)}` : '<p class="uitleg">In een volgend tijdperk kun je de hele stad ook in één stijl houden.</p>'}
  ${kies !== null && kies !== vast ? `<div class="voorstel"><b>De hele stad ${STIJLEN[kies].toLowerCase()}</b><p>${STIJLTEKST[kies]}. Het werk duurt anderhalf jaar en kost de kroon ongeveer ${getal(E.kosten(kies))} goud, pand voor pand. Wat je zelf beschermde, blijft zoals het is.</p><div class="knoppen"><button class="kn goud" data-do="gevels:${kies}:ja">Begin</button><button class="kn" data-do="gevels:niet">Toch niet</button></div></div>` : ''}
  ${w.muren.length && max ? `<div class="stijlkop">De stadsmuur${E.walBezig ? ' <em>wordt verbouwd</em>' : ''}</div><div class="segment">${knop('wal', 'mee', wal, 'Met de tijd mee')}${knop('wal', 'bewaar', wal, 'Bewaren')}</div><div class="segment stijlkort">${STIJLEN.map((q, s) => `<button data-do="wal:${s}" class="${wal === s ? 'aan' : ''}"${s > max ? ' disabled' : ''} title="${['Hoge muren met ronde torens', 'Baksteen met ronde torens', 'Lage wallen met bastions', 'Lage wallen met bastions'][s]}${walNu === s ? '' : `, ${getal(E.walPrijs())} goud`}">${['Hoog', 'Baksteen', 'Bastions', 'Vesting'][s]}</button>`).join('')}</div>${E.walSterkte < 1 ? `<p class="uitleg">Tegen modern geschut is deze muur ${Math.round((1 - E.walSterkte) * 100)}% zwakker.</p>` : ''}` : ''}
  ${L.punten > 1 ? `<div class="rij">${ic('oog')}<span>Reizigers die de oude stad komen zien</span><b>${getal(L.reizigers)}</b></div><div class="rij">${ic('goud')}<span>Zij geven uit, na ${getal(L.kosten)} goud onderhoud</span><b class="${L.goud >= L.kosten ? 'goed' : 'slecht'}">${L.goud >= L.kosten ? '+' : ''}${getal(L.goud - L.kosten)}</b></div>${L.vol ? `<div class="let-op">${ic('herberg')} De herbergen zitten vol. Met meer bedden komen er meer reizigers.</div>` : ''}` : max ? '<p class="uitleg">Beschermde gebouwen uit een vorige eeuw trekken reizigers en geven aanzien. Zij slapen in herbergen. Oud hout brandt wel sneller.</p>' : ''}
  <div class="knoppen"><button class="kn" data-do="groep:gevels">${ic('huis')} Kies per straat</button></div>`;
}
/** Bij een nieuw tijdperk meteen de vraag: wat doen we met de oude stad? */
export const tijdperkGevels = (k: Gevelkeuze) => `<div class="oudstad"><span>De oude stad</span><div class="segment">${([['mee', 'Gaat met de tijd mee'], ['bewaar', 'Blijft zoals zij is'], ...(typeof k === 'number' ? [[k, `Blijft ${STIJLEN[k].toLowerCase()}`]] : [])] as [Gevelkeuze, string][]).map(([v, t]) => `<button data-do="gevels:${v}" class="${k === v ? 'aan' : ''}">${t}</button>`).join('')}</div><small>Later veranderen kan ook: bij Gevels, onderaan in beeld.</small></div>`;
