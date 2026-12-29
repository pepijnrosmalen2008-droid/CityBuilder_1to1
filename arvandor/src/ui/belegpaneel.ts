import type { Provincie, Rijk } from '../simulatie/rijk';
import { FASEN, Belegering } from '../simulatie/beleg';
import { troepTel } from '../core/eenheden';
import { balk, getal, ic, knop, pct, rij, veilig } from './basis';

// ════════════════════════════════════════════════════════════════════════════════════
// HET BELEG IN HET VENSTER
// Eén kaart voor aanvaller en verdediger: hoe ver het beleg is, wat er breekt en wanneer, voor hoeveel dagen
// er nog eten is, hoe het met de moed staat en waarom, en wat je nu kunt doen.
// ════════════════════════════════════════════════════════════════════════════════════
type Zicht = NonNullable<ReturnType<Belegering['overzicht']>>;
const DOELEN: ['poort' | 'muur' | 'toren' | 'burcht', string, string][] = [['poort', 'hout', 'Poort'], ['muur', 'muur', 'Muur'], ['toren', 'wachttoren', 'Toren'], ['burcht', 'kasteel', 'Burcht']];
export const doelNaam = (s: string | null, kasteel = 'burcht') => s === 'poort' ? 'de poort' : s === 'muur' ? 'de muur' : s === 'toren' ? 'een toren' : `de ${kasteel}`;
const dagen = (n: number) => n > 720 ? 'jaren' : n > 90 ? `${Math.round(n / 30)} maanden` : n === 1 ? '1 dag' : `${getal(n)} dagen`;
const omgekeerd = (v: number) => v > .6 ? 'goed' : v > .25 ? 'let' : 'slecht';
/** Vier stappen van omsingelen tot de burcht. */
const trap = (o: Zicht) => `<ol class="belegtrap">${FASEN.map((n, i) => `<li class="${i < o.fase ? 'klaar' : i === o.fase ? 'nu' : ''}">${ic(['ring', 'breuk', 'zwaard', 'kasteel'][i])}<span>${['Omsingeld', 'Bres', 'Straten', 'Burcht'][i]}</span></li>`).join('')}</ol>`;
/** In één zin wat er nu gebeurt. */
export function belegRegel(r: Rijk, p: Provincie): string {
  const o = r.bl.overzicht(p); if (!o) return ''; const ons = o.R.door === 0; if (o.S) return `Gevecht in de straten van ${p.naam}, ${pct(o.S.gaande!.t / o.S.gaande!.duur)}`; if (o.fase === 3) return `Alleen de ${o.kasteel} van ${p.naam} houdt nog stand`; if (o.R.aanpak === 'honger') return `${p.naam} wordt uitgehongerd, eten voor ${dagen(o.eten)}`; if (o.gaten && ons) return `Er ${o.gaten > 1 ? `zijn ${o.gaten} bressen` : 'is een bres'} in de muur van ${p.naam}`; return o.nog !== null ? `${doelNaam(o.soort, o.kasteel).replace(/^./, c => c.toUpperCase())} van ${p.naam} breekt over ${dagen(o.nog)}` : `${p.naam} is omsingeld, dag ${o.R.dagen}`;
}
function gevecht(r: Rijk, p: Provincie, o: Zicht) {
  const G = o.S!.gaande!, [a, v] = r.bl.nu(o.S!), wijA = o.S!.a.huis === 0, A = troepTel(a), D = troepTel(v), k = A / Math.max(1, A + D); return `<div class="kern let"><b>${wijA ? 'Onze mannen vechten in de straten.' : 'De vijand is binnen de muren.'}</b> Het gevecht schuift van de bres naar de burcht op.</div><div class="belegstrijd"><span>${ic('zwaard')}<b>${getal(A)}</b><small>valt aan</small></span><div class="kansbalk"><i style="width:${(k * 100).toFixed(0)}%"></i></div><span>${ic('schild')}<b>${getal(D)}</b><small>verdedigt</small></span></div>${balk(G.t / G.duur, 'goudbalk')}<div class="knoppen">${knop(`bzie:${p.id}`, `${ic('oog')} Kijk mee`, 'goud')}${wijA ? knop(`bstaak:${p.id}`, `${ic('vlucht')} Blaas de aftocht`) : ''}</div>`;
}
/** De hele kaart. `kort` laat de uitleg weg, voor in het kaartje van een leger. */
export function belegHtml(r: Rijk, p: Provincie, kort = false): string {
  const bl = r.bl, o = bl.overzicht(p); if (!o) return ''; const R = o.R, wij = R.door === 0, ons = p.eigenaar === 0, thuis = bl.thuis(p), L = o.B.find(l => l.huis === 0), heeftTuig = o.tuig.ram + o.tuig.katapult + o.tuig.blijde + o.tuig.bombarde > 0, ver = o.tuig.katapult + o.tuig.blijde + o.tuig.bombarde > 0;
  let h = `<section class="beleg">${kort ? '' : `<h4>${wij ? `Beleg van ${p.naam}` : `${r.huizen[R.door].naam} belegert ${thuis ? 'onze hoofdstad' : p.naam}`} <small>dag ${R.dagen}</small></h4>`}${trap(o)}`; if (o.S) h += gevecht(r, p, o);
  // Wat er stukgaat, hoe de stad eraan toe is, en wat je kunt doen. Wat nu telt staat bovenaan.
  let steen = '', nood = '', rest = '', doe = ''; if (o.ommuurd && !R.binnen) steen += o.soort && o.soort !== 'burcht' && o.doel && o.doel !== 'burcht' ? `<div class="rij">${ic(o.soort === 'poort' ? 'hout' : 'muur')}<span>${doelNaam(o.soort).replace(/^./, c => c.toUpperCase())}${o.gaten ? ` <small>${o.gaten} ${o.gaten > 1 ? 'bressen' : 'bres'}</small>` : ''}</span>${balk(o.hp, omgekeerd(o.hp))}<b>${o.S ? 'stil' : o.nog === null ? 'houdt' : dagen(o.nog)}</b></div>` : rij('muur', 'Muur', o.gaten ? `${o.gaten} ${o.gaten > 1 ? 'bressen' : 'bres'}` : R.aanpak === 'honger' ? 'met rust gelaten' : 'houdt');
  steen += `<div class="rij">${ic('kasteel')}<span>${o.kasteel.replace(/^./, c => c.toUpperCase())}</span>${balk(o.burcht, omgekeerd(o.burcht))}<b>${o.soort === 'burcht' && o.nog !== null ? dagen(o.nog) : pct(o.burcht)}</b></div>`;
  rest += rij('schild', 'Verdedigers', `${getal(o.bezetting)} man`) + (kort ? '' : rij('zwaard', wij ? 'Ons leger' : 'Belegeraars', `${getal(o.man)} man`));
  rest += `<div class="rij">${ic('ring')}<span>Wegen dicht</span>${balk(R.dicht, wij ? 'goudbalk' : R.dicht > .8 ? 'slecht' : 'let')}<b>${pct(R.dicht)}</b></div>`;
  const op = o.eten < 1; nood += `<div class="rij">${ic('eten')}<span>Eten in de stad</span>${balk(Math.min(1, o.eten / 120), wij ? 'goudbalk' : omgekeerd(o.eten / 120))}<b>${op ? `op, ${Math.round(R.honger)} dagen honger` : dagen(o.eten)}</b></div>`;
  if (R.dicht < .97) rest += `<p class="uitleg klein">Met ${getal(o.nodig)} man zitten alle wegen dicht. Nu glipt er nog een wagen door.</p>`; if (o.zee) nood += `<p class="uitleg klein">${ic('schip')} Er komt nog eten binnen over zee. ${wij ? 'Leg een oorlogsvloot voor de haven om dat te stoppen.' : 'Hou de haven open, dan houd je het lang vol.'}</p>`;
  if (!thuis) { const M = bl.moedLijst(p, R, o.B); nood += `<div class="rij">${ic('humeur')}<span>Moed van de stad</span>${balk(R.moed / 100, wij ? 'goudbalk' : omgekeerd(R.moed / 100))}<b>${Math.round(R.moed)}%</b></div><div class="redenen">${M.map(q => `<i class="${q.n < 0 ? 'slecht' : ''}">${q.tekst}<b>${q.n > 0 ? '+' : '−'}${Math.abs(q.n)}</b></i>`).join('')}</div>`; }
  if (wij && L && !o.S) {
    if (!R.binnen) { doe += `<div class="segment">${([['sloop', 'beleg', 'Breken'], ['honger', 'eten', 'Uithongeren']] as const).map(([k, i, n]) => `<button data-do="baanpak:${p.id}:${k}" class="${R.aanpak === k ? 'aan' : ''}">${ic(i)} ${n}</button>`).join('')}</div>`;
      if (R.aanpak === 'sloop' && o.ommuurd) doe += `<div class="segment doelen">${DOELEN.map(([k, i, n]) => { const uit = k === 'burcht' ? ver ? null : 'Over de muur heen schieten alleen katapulten, blijden en bombardes' : heeftTuig ? null : 'Daar is een stormram of geschut voor nodig'; return `<button data-do="bdoel:${p.id}:${k}" class="${o.soort === k ? 'aan' : ''}"${uit ? ` disabled title="${uit}"` : ''}>${ic(i)}<span>${n}</span></button>`; }).join('')}</div>${heeftTuig ? '<p class="uitleg klein">Of tik zelf een stuk muur aan in de wereld.</p>' : `<p class="uitleg klein">Zonder tuig breekt de muur niet. ${R.dagen < 12 && o.man > 80 ? `Je timmerlieden hebben over ${dagen(12 - Math.floor(L.beleg?.dagen ?? 0))} een stormram klaar.` : 'Laat een stormram of katapult komen.'}</p>`}`;
      if (R.aanpak === 'honger') doe += '<p class="uitleg klein">Niemand vecht. De stad eet haar voorraad op, en daarna zakt de moed tot de poort opengaat.</p>'; } else doe += '<p class="uitleg klein">De straten zijn van ons. De verdedigers zitten in de burcht. Valt die, of geven ze op, dan is de stad van ons.</p>';
    const nee = bl.waaromNiet(p); doe += `<div class="knoppen">${R.binnen ? '' : knop(`bestorm:${L.id}`, `${ic('zwaard')} Bestormen <small>kans ${pct(o.kans ?? 0)}</small>`, 'rood')}${knop(`beis:${p.id}`, `${ic('brief')} Eis overgave`, R.moed < 36 ? 'goud' : '', nee)}${knop(`bop:${p.id}`, `${ic('vlucht')} Breek op`)}</div>${R.binnen ? '' : `<button class="vink${R.storm ? ' aan' : ''}" data-do="bauto:${p.id}"><i>${ic('ja')}</i><span>Vanzelf bestormen <small>zodra er een bres is en de kans goed staat</small></span></button>`}`;
  } else if (ons && !o.S) doe += `<p class="uitleg klein">${thuis ? 'Zolang ze er liggen komt er geen wagen binnen. ' : ''}${bl.ontzet(p) ? 'Er is een leger onderweg om de stad te bevrijden.' : 'Stuur een leger om ze in de rug te vallen, of val zelf uit.'}</p><div class="knoppen">${knop(`valuit:${p.id}`, `${ic('zwaard')} Val uit`, 'rood')}${thuis ? knop('stormklok', `${ic('bel')} ${r.w.alarm ? 'Stil de klok' : 'Stormklok'}`) : ''}${knop(`bzie:${p.id}`, `${ic('oog')} Bekijk`)}</div>`;
  const honger = R.aanpak === 'honger' && !R.binnen || !wij; return h + (honger ? nood + doe + steen + rest : steen + doe + nood + rest) + '</section>';
}
/** Korte regels bovenaan het scherm: elk beleg waar wij bij betrokken zijn. */
export function belegSchijven(r: Rijk) {
  return r.bl.onze().map(p => { const o = r.bl.overzicht(p); if (!o) return ''; const wij = o.R.door === 0, f = o.S ? o.S.gaande!.t / o.S.gaande!.duur : o.fase === 3 ? 1 - o.burcht : o.R.aanpak === 'honger' && !o.gaten ? 1 - o.R.moed / 100 : o.doel && o.soort !== 'burcht' ? 1 - o.hp : 1 - o.R.moed / 100; return `<button class="hof belegschijf${wij ? '' : ' nood'}" data-do="bzie:${p.id}">${ic(o.S ? 'slag' : wij ? 'beleg' : 'schild')}<div><b>${wij ? `Beleg van ${veilig(p.naam)}` : `${veilig(p.naam)} wordt belegerd`}</b><span>${belegRegel(r, p)}</span>${balk(f, wij ? 'goudbalk' : 'slecht')}</div></button>`; }).join('');
}
