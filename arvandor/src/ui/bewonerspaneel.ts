import { BEZIGHEID } from '../core/burgers';
import { DEKKINGEN, DEK_LIJST, Gebouw, STANDEN, info } from '../core/gebouwen';
import { achternaam, voornaam } from '../core/namen';
import { GEDULD, GEVAAR, GRENS, GROEPNAAM, Groep, HULP, KLASSEN, KWALEN, PENNING, Reden } from '../simulatie/huishouden';
import type { Rijk } from '../simulatie/rijk';
import { Wereld } from '../simulatie/wereld';
import { DRUKNAAM, KRAP, VOL } from '../simulatie/stadslot';
import { redenLijst } from './leefpanelen';
import { ambtenTab } from './leerpaneel';
import { balk, getal, grafiek, ic, pct, plus, toonKl, veilig } from './basis';

// ════════════════════════════════════════════════════════════════════════════════════
// BEWONERS: het paneel Bevolking met vijf bladen, en de kaartjes van een gezin, een persoon en een werkplek
// Alles leest dezelfde sommen als de simulatie (huishouden.ts). Zwaardere overzichten worden kort bewaard.
// ════════════════════════════════════════════════════════════════════════════════════
export type BevolkingTab = 'overzicht' | 'stad' | 'werk' | 'ambten' | 'wonen' | 'ziekte' | 'humeur';
export const BTABS: [BevolkingTab, string][] = [['overzicht', 'Overzicht'], ['stad', 'Stad'], ['werk', 'Werk'], ['ambten', 'Ambten'], ['wonen', 'Wonen'], ['ziekte', 'Ziekte'], ['humeur', 'Humeur']];
const rij = (n: string, l: string, w: string, extra = '') => `<div class="rij">${n ? ic(n) : ''}<span>${l}</span><b>${w}</b>${extra}</div>`;
const knop = (d: string, t: string, k = '') => `<button class="kn ${k}" data-do="${d}">${t}</button>`;
/** Penningen; vanaf duizend in goud, zodat een rijke kist leesbaar blijft. */
export const penning = (p: number) => Math.abs(p) >= 1000 ? `${(p / PENNING).toFixed(1).replace('.', ',')} goud` : `${getal(p)} p`;
const keuze = (naam: string, d: string, nu: number, o: [number, string][], uitleg = '') => `<div class="keuze"><span>${naam}</span><div class="segment">${o.map(([v, t]) => `<button data-do="${d}:${v}" class="${Math.abs(nu - v) < .01 ? 'aan' : ''}">${t}</button>`).join('')}</div></div>${uitleg ? `<p class="uitleg klein">${uitleg}</p>` : ''}`;
/** Overzichten die de hele stad langslopen, hooguit eens per drie tellen van de klok opnieuw. */
let bak: { w: Wereld | null; t: number; m: Map<string, unknown> } = { w: null, t: -1, m: new Map() };
function bewaar<T>(w: Wereld, k: string, f: () => T): T { const t = Math.floor(w.tel / 30); if (bak.w !== w || bak.t !== t) bak = { w, t, m: new Map() }; if (!bak.m.has(k)) bak.m.set(k, f()); return bak.m.get(k) as T; }
export const KLKLEUR = ['var(--rood)', 'var(--oranje)', 'var(--groen)', '#7fa8d6'];
/** Balk met de vier klassen naast elkaar, met aantallen eronder. */
function klassen(k: number[], kaal = false) { const n = Math.max(1, k.reduce((a, b) => a + b, 0)); return `<div class="klassen">${k.map((v, i) => v ? `<i style="flex:${v / n};background:${KLKLEUR[i]}" title="${KLASSEN[i]}: ${getal(v)}"></i>` : '').join('')}</div>${kaal ? '' : `<div class="klasnamen">${k.map((v, i) => `<span><i style="background:${KLKLEUR[i]}"></i>${KLASSEN[i]}<b>${pct(v / n)}</b></span>`).join('')}</div>`}`; }
/** Regels met een balk naar links (min) of rechts (plus) vanaf het midden. */
const redenRij = (t: string, n: number, max: number, extra = '') => `<div class="reden"><span>${t}${extra}</span><div class="wip ${n < 0 ? 'min' : 'plus'}"><i style="width:${Math.min(50, Math.abs(n) / max * 50).toFixed(1)}%"></i></div><b class="${n > 0 ? 'op' : 'neer'}">${n > 0 ? '+' : '−'}${Math.abs(n) < 9.95 ? Math.abs(n).toFixed(1).replace('.', ',') : getal(Math.abs(n))}</b></div>`;
/** Onder één dak wonen meer gezinnen: de grootste familie geeft het huis zijn naam. */
export const gezinNaam = (w: Wereld, id: number) => { const G = w.burgers.gezinnen(id), n = G.length - 1; return `Familie ${achternaam(G[0]?.[0] ?? w.burgers.familie(id), w.seed)}${n > 0 ? ` en ${n} ${n > 1 ? 'andere' : 'ander'}` : ''}`; };
const gezinRij = (w: Wereld, g: Gebouw, regel: string, rechts: string) => `<button class="regel" data-do="zoek:${g.id}"><i class="stip" style="background:${KLKLEUR[g.beurs?.klas ?? 2]}"></i><span>${gezinNaam(w, g.id)}<small>${regel}</small></span><b>${rechts}</b></button>`;

export function bevolkingPaneel(w: Wereld, tab: BevolkingTab, r: Rijk) {
  return `<div class="segment tabs">${BTABS.map(([k, t]) => `<button data-do="btab:${k}" class="${tab === k ? 'aan' : ''}">${t}</button>`).join('')}</div>${tab === 'stad' ? stadTab(w, r) : tab === 'werk' ? werk(w) : tab === 'ambten' ? ambtenTab(w, r) : tab === 'wonen' ? wonen(w) : tab === 'ziekte' ? ziekte(w) : tab === 'humeur' ? stemming(w) : overzicht(w)}`;
}
/** Klassen van nu: het gemiddelde van de laatste volle maand, of een telling zolang die er niet is. */
const klasNu = (w: Wereld) => bewaar(w, 'klas', () => { const k = [0, 0, 0, 0]; for (const g of w.lijstGebouwen) if (g.beurs && g.bewoners) k[g.beurs.klas]++; return k; });
export const opTijd = (w: Wereld) => bewaar(w, 'optijd', () => { let n = 0, a = 0; for (const g of w.lijstGebouwen) if (g.beurs && g.bewoners) { n++; if (g.beurs.achter < 1) a++; } return n ? a / n : 1; });

// ─── Overzicht ───
function overzicht(w: Wereld) {
  const s = w.stat, d = s.dekking, h = w.historie.slice(-90), tot = Math.max(1, s.huizen.reduce((a, b) => a + b, 0)), k = klasNu(w), n = Math.max(1, k.reduce((a, b) => a + b, 0)), C = w.hh.vorig, loon = C.lonen ? C.loon / C.lonen : 0, baan = s.werkenden / Math.max(1, s.werkenden + s.werklozen), fit = 1 - s.ziek / Math.max(1, s.bewoners), ot = opTijd(w);
  const schakel = (i: string, l: string, v: string, f: number, t: BevolkingTab) => `<button data-do="btab:${t}">${ic(i)}<b class="${toonKl(f)}">${v}</b><span>${l}</span></button>`;
  return `<div class="groot-getal">${ic('mensen', 'groot')}<b>${getal(s.bewoners)}</b><span>${plus(s.groei)} per maand</span></div>${grafiek(h.map(q => q.bew), '#8fb96e', 300, 60, 'inwoners')}
  <h4>Zo hangt het samen</h4><div class="kring">${schakel('werk', 'heeft werk', pct(baan), (baan - .5) * 1.8, 'werk')}<u>→</u>${schakel('goud', 'loon', `${getal(loon)} p`, loon / 110, 'werk')}<u>→</u>${schakel('huis', 'huur op tijd', pct(ot), (ot - .5) * 1.8, 'wonen')}<u>→</u>${schakel('humeur', 'tevreden', pct(s.tevreden), s.tevreden, 'humeur')}<u>→</u>${schakel('gezond', 'is gezond', pct(fit), (fit - .8) * 5, 'ziekte')}</div>
  <p class="uitleg klein">Van het loon gaan eten, brandhout, belasting en huur af. Wie tekortkomt raakt achter, wordt somber en eerder ziek. En wie ziek is verdient niets.</p>
  <h4>Hoe staan de ${n > 1 ? getal(n) + ' ' : ''}gezinnen ervoor?</h4>${klassen(k)}
  <h4>Wat bereikt de bewoners?</h4>${DEK_LIJST.map(q => `<button class="regel dun" data-do="laag:${q}">${ic(q)}<span>${DEKKINGEN[q].naam}</span>${balk(d[q] ?? 0)}<b>${pct(d[q] ?? 0)}</b></button>`).join('')}
  <h4>Woningen <small>${getal(s.bewoners)} van ${getal(s.plaatsen)} plaatsen bezet</small></h4><div class="standen">${STANDEN.map((S, i) => `<div style="flex:${Math.max(.6, s.huizen[i] / tot * 10)}" class="st${i}"><b>${getal(s.huizen[i])}</b><span>${S.naam}</span></div>`).join('')}</div>
  <h4>Vraag</h4><div class="meters twee-m"><div><span>Woningen</span>${balk(s.vraagWonen, 'groen')}</div><div><span>Ambacht</span>${balk(s.vraagAmbacht, 'oranje')}</div></div>${w.pest > 0 ? `<div class="alarm">${ic('pest')}<div><b>De pest waart rond</b><span>Hospitalen en schoon water redden levens.</span></div></div>` : ''}`;
}

// ─── De stad en haar lot ───
const kopje = (i: string, t: string, rechts: string, k = '') => `<h4 class="metic">${ic(i)}${t}<small class="${k}">${rechts}</small></h4>`;
/** Een som in mensen: wat erbij komt en wat eraf gaat, met een balk. */
function som(R: { tekst: string; n: number }[]) { const max = Math.max(1, ...R.map(q => Math.abs(q.n))); return `<div class="somlijst">${R.map(q => `<div class="${q.n < 0 ? 'af' : ''}"><span>${q.tekst}</span><i><u style="width:${(Math.abs(q.n) / max * 100).toFixed(0)}%"></u></i><b>${q.n < 0 ? '−' : '+'}${getal(Math.abs(q.n))}</b></div>`).join('')}</div>`; }
/** Wat er brandt of in puin ligt, en hoe het herstel loopt. */
function schade(w: Wereld) {
  const B = w.br, c = B.cijfers(); if (!c.brandt && !c.puin && !c.stuk) return ''; const dak = B.dakloos(), P = B.ploegen();
  return `${kopje('puin', 'Schade en herstel', c.brandt ? `${c.brandt} in brand` : c.puin ? `${c.puin} in puin` : 'bijna klaar', c.brandt ? 'slecht' : '')}${c.puin ? rij('huis', 'In puin', `${c.huizen ? `${c.huizen} ${c.huizen === 1 ? 'huis' : 'huizen'}` : ''}${c.huizen && c.puin > c.huizen ? ', ' : ''}${c.puin > c.huizen ? `${c.puin - c.huizen} ${c.huizen ? 'andere' : c.puin === 1 ? 'gebouw' : 'gebouwen'}` : ''}`) : ''}${c.stuk ? rij('puin', 'Beschadigd', getal(c.stuk)) : ''}${dak ? rij('mensen', 'Slapen in een tent', getal(dak)) : ''}${rij('werk', 'Ploegen aan het herstel', `${getal(B.werf.length)} van ${getal(P)}`)}${c.mist ? `<div class="let-op">${ic('hout')} ${c.mist === 1 ? 'Eén gebouw wacht' : `${getal(c.mist)} gebouwen wachten`} op hout of steen.</div>` : ''}<div class="knoppen"><button class="kn goud" data-do="schade">${ic('oog')} Laat zien</button></div>`;
}
/** Klein bericht in de hoek zolang er iets brandt of in puin ligt. */
export function schadeSchijf(w: Wereld) { const c = w.br.cijfers(), n = c.brandt || c.puin; if (!n) return ''; return `<button class="hof belegschijf${c.brandt ? ' nood' : ''}" data-do="schade">${ic(c.brandt ? 'vuur' : 'puin')}<div><b>${n === 1 ? 'Eén gebouw' : `${getal(n)} gebouwen`} in ${c.brandt ? 'brand' : 'puin'}</b><span>${c.brandt ? c.puin ? `${getal(c.puin)} al in puin` : 'Tik om te gaan kijken' : c.mist ? 'Er is te weinig bouwstof' : w.br.werf.length ? `${getal(w.br.werf.length)} ${w.br.werf.length === 1 ? 'ploeg is' : 'ploegen zijn'} aan het herstellen` : 'Nog niemand aan het werk'}</span></div></button>`; }
function stadTab(w: Wereld, r: Rijk) {
  const S = r.sl, t = r.tf, d = S.drukte, haven = w.lijstGebouwen.some(g => g.type === 'haven' && g.staat === 'klaar'), m = S.magBaggeren(), M = S.magBaggeren(true), rem = S.rem(), R = t.redenen(), G = t.gevolgen(), dienst = t.magHerdenken(), kn = (doe: string, tekst: string, f: string | null, k = '') => `<button class="kn ${k}" data-do="${doe}"${f ? ` disabled title="${f}"` : ''}>${tekst}</button>`, slibT = S.slib < .15 ? 'diep' : S.slib < .42 ? 'wordt ondieper' : S.slib < .76 ? 'slibt dicht' : 'bijna onbevaarbaar', oorlog = t.vijanden().length;
  return `<div class="groot-getal">${ic('kasteel', 'groot')}<b>${DRUKNAAM(d)}</b><span>${getal(w.stat.bewoners)} mensen, plaats voor ${getal(Math.round(S.draag / 100) * 100)}</span></div><div class="balk ${d < KRAP ? 'groen' : d < VOL ? 'oranje' : 'slecht'}"><i style="width:${Math.min(100, d * 100).toFixed(0)}%"></i></div>
  <p class="uitleg klein">${rem ?? 'Zolang de stad ruimte heeft, komen er vanzelf mensen bij. Daarboven worden ze sneller ziek en mopperiger.'}</p>
  <h4>Waar de stad van leeft</h4>${som(S.gronden())}
  ${haven ? `${kopje('haven', 'De haven', S.geul ? `${slibT}, met diepe geul` : slibT, S.slib > .42 ? 'slecht' : '')}<div class="balk ${S.slib < .3 ? 'groen' : S.slib < .6 ? 'oranje' : 'slecht'}"><i style="width:${Math.max(3, (1 - S.slib) * 100).toFixed(0)}%"></i></div><p class="uitleg klein">De rivier brengt elk jaar modder mee. ${S.slib > .05 ? `Nu levert de haven ${pct(S.slib * .5)} minder op.` : 'De grootste schepen leggen aan.'}</p><div class="knoppen">${kn('bagger', `Baggeren <small>${getal(S.baggerKost())} goud</small>`, m, 'goud')}${S.geul ? '' : kn('bagger:groot', `Nieuwe vaargeul <small>${getal(S.baggerKost(true))} goud, 160 hout, 120 steen</small>`, M)}</div>${m && M && S.slib > .12 ? `<p class="uitleg klein">${m}.</p>` : ''}` : ''}
  ${kopje('duif', 'Oorlog en volk', t.naam().toLowerCase(), t.moe >= 46 ? 'slecht' : '')}${t.moe < 1 && !R.length ? `<p class="uitleg klein">${oorlog ? 'De oorlog is nog ver weg.' : 'Het is vrede. Wie oorlog voert, merkt het hier: elke gevallen soldaat komt uit een huis in deze stad.'}</p>` : `<div class="balk ${t.moe < 28 ? 'groen' : t.moe < 46 ? 'oranje' : 'slecht'}"><i style="width:${Math.max(2, t.moe).toFixed(0)}%"></i></div>${redenLijst(R, false)}${G.length ? `<ul class="puntjes">${G.map(q => `<li>${q}</li>`).join('')}</ul>` : ''}${t.belofte ? `<div class="kern let"><b>Vrede beloofd.</b> Nog ${t.belofte - w.maandNr} maanden.</div>` : ''}<div class="knoppen">${kn('herdenk', `Herdenk de gevallenen <small>${getal(t.dienstKost())} goud</small>`, dienst, 'goud')}${oorlog ? kn('paneel:diplomatie', 'Vrede zoeken', null) : ''}</div>${dienst ? `<p class="uitleg klein">${dienst}.</p>` : ''}`}
  ${t.kamp ? rij('mensen', 'Kamp voor de poort', `${getal(t.kamp.n)} mensen, nog ${Math.max(0, t.kamp.tot - w.maandNr)} mnd`) : ''}
  ${schade(w)}
  ${kopje('vuur', 'Brandgevaar', S.keur >= 1 ? 'klein, alles in steen' : S.keur ? 'minder, brede straten' : S.brandkans() > .003 ? 'groot' : 'gewoon')}<p class="uitleg klein">${S.keur >= 1 ? 'Sinds de brandkeur mag niemand meer met riet of hout dekken.' : 'In een volle stad springt het vuur van dak naar dak, vooral in de zomer. Putten en een wacht helpen.'}</p>
  ${w.slap ? `${kopje('markt', 'Slechte tijden', `${pct(w.slap)} minder werk`, 'slecht')}<p class="uitleg klein">${r.cj.crisis?.tekst ?? 'Kooplui blijven weg'}. Werkplaatsen hebben minder handen nodig.${S.werk ? ` De werkverschaffing loopt nog ${S.werk.tot - w.maandNr} maanden.` : ''}</p>` : ''}`;
}

// ─── Werk en loon ───
function werk(w: Wereld) {
  const s = w.stat, L = bewaar(w, 'beroep', () => w.hh.beroepen()), C = w.hh.vorig, loon = C.lonen ? C.loon / C.lonen : 0, mis = L.reduce((a, q) => a + q.ziek * q.loon, 0), h = w.historie.filter(q => q.loon !== undefined).slice(-60);
  return `<div class="groot-getal">${ic('werk', 'groot')}<b>${getal(s.werkenden)}</b><span>aan het werk, ${getal(s.werklozen)} zoeken</span></div>
  <div class="vakken drie"><div>${ic('goud')}<b>${getal(loon)} p</b><span>gemiddeld loon</span></div><div>${ic('gezond')}<b>${getal(s.verzuim)}</b><span>ziek thuis</span></div><div>${ic('ambacht')}<b>${getal(Math.max(0, s.werkplekken - s.werkenden))}</b><span>open plekken</span></div></div>${s.leert ? rij('klok', 'In de leer voor leger of ambt', getal(s.leert)) : ''}
  ${h.length > 2 ? grafiek(h.map(q => q.loon!), '#d9b56a', 300, 50, 'gemiddeld loon in penningen') : ''}
  ${keuze('Werkdagen', 'beleid:dagen', w.beleid.dagen, [[.88, 'Kort'], [1, 'Gewoon'], [1.12, 'Lang']], w.beleid.dagen > 1 ? 'Ook op heiligendagen wordt gewerkt: meer loon en opbrengst, maar meer zieken, ongelukken en gemor.' : w.beleid.dagen < 1 ? 'Veel vrije dagen: mensen zijn gezonder en blijer, maar verdienen en maken minder.' : 'Langer werken brengt meer op en maakt zieker; kort werken doet het omgekeerde.')}
  ${s.werklozen > (s.werkenden + s.werklozen) * .12 ? `<div class="kern let"><b>${pct(s.werklozen / (s.werkenden + s.werklozen))} vindt geen werk.</b> Bouw bedrijven of schilder ambachtskavels; van losse klussen kan een gezin de huur vaak niet betalen.</div>` : ''}
  <h4>Beroepen <small>loon per maand</small></h4><div class="beroepen">${L.slice(0, 26).map(q => `<button class="beroep" data-do="zoek:${q.id}">${ic(q.icoon)}<span>${q.naam}<small>${getal(q.werkers)} van ${getal(q.plekken)}${q.ziek ? ` · <em class="${q.ziek / q.werkers > .08 ? 'slecht' : ''}">${getal(q.ziek)} ziek</em>` : ''}${q.gevaar > .012 ? ' · gevaarlijk' : ''}</small></span><b>${getal(q.loon)} p</b>${gezicht(q.humeur)}</button>`).join('')}</div>
  <p class="uitleg klein">Mensen kiezen werk om het loon, de afstand en het gevaar. Kennis levert een hoger loon op, vooral op school, in het raadhuis en aan de universiteit.${mis > 200 ? ` Zieken lopen nu samen zo'n ${getal(mis / PENNING)} goud loon per maand mis${w.technieken.has('gilden') ? '; hun gildebus betaalt de helft door' : '. Met gilden zou de helft worden doorbetaald'}.` : ''}</p>`;
}
const gezicht = (v: number) => `<i class="gezicht ${toonKl(v + .04)}" title="Tevreden: ${pct(v)}">${ic(v >= .62 ? 'humeur' : v >= .36 ? 'humeur-let' : 'humeur-slecht')}</i>`;

// ─── Wonen en huur ───
const HUREN: [number, string][] = [[.7, 'Laag'], [1, 'Gewoon'], [1.35, 'Hoog']];
function wonen(w: Wereld) {
  const S = bewaar(w, 'wonen', () => w.hh.wonen()), C = w.hh.vorig, ot = opTijd(w), nood = bewaar(w, 'nood', () => w.hh.gezinnen('nood')), b = w.beleid, last = C.gezinnen ? C.last / C.gezinnen : 0;
  return `<div class="groot-getal">${ic('huis', 'groot')}<b>${pct(ot)}</b><span>van de gezinnen betaalt op tijd</span></div>${klassen(klasNu(w))}
  <div class="vakken drie"><div>${ic('belasting')}<b>${pct(last)}</b><span>van het loon naar huur en belasting</span></div><div>${ic('goud')}<b>${getal(C.gemist / PENNING)}</b><span>goud niet betaald</span></div><div>${ic('vlucht')}<b>${getal(C.uitgezet)}</b><span>gezinnen eruit gezet</span></div></div>
  <h4>Wat doet de kroon?</h4>${keuze('Huren', 'beleid:huur', b.huur, HUREN)}${keuze('Achterstand', 'beleid:geduld', b.geduld, GEDULD.map((t, i) => [i, t]), b.geduld === 0 ? 'Niemand wordt uit huis gezet. Wie krap zit betaalt dan wel later.' : b.geduld === 1 ? `Na ${GRENS[1]} maanden achterstand moet een gezin eruit, naar een kleiner huis of de stad uit.` : `Al na ${GRENS[2]} maanden staat de rentmeester voor de deur. Dat houdt mensen bij de les, en bang.`)}${keuze('Armenzorg', 'beleid:hulp', b.hulp, HULP.map((t, i) => [i, t]), b.hulp === 0 ? 'Gezinnen in nood moeten het zelf redden, of met wat de kerk uitdeelt.' : `Vorige maand kregen ${getal(C.geholpen)} gezinnen hulp; dat kostte ${getal(w.vorigeMaand.uit.Armenzorg ?? 0)} goud.`)}
  <h4>Per soort huis</h4><div class="huizen"><div class="kopje"><span></span><span>gezinnen</span><span>huur</span><span>achter</span><span>eigen huis</span></div>${S.map((q, i) => q.n ? `<div><span>${STANDEN[i].naam}${klassen(q.klas, true)}</span><b>${getal(q.n)}</b><b>${getal(q.huur / q.n)} p</b><b class="${q.achter / q.n > .12 ? 'slecht' : ''}">${getal(q.achter)}</b><b>${getal(q.eigen)}</b></div>` : '').join('')}</div>
  <h4>Gezinnen in nood</h4>${nood.length ? nood.map(g => { const m = w.hh.mnd(g); return gezinRij(w, g, `${STANDEN[g.stand].naam} · ${g.bewoners} mensen${g.ziek ? ` · ${g.ziek} ziek` : ''}`, m > .3 ? `${m.toFixed(1).replace('.', ',')} mnd achter` : 'krap'); }).join('') : '<div class="leeg">Geen enkel gezin loopt achter.</div>'}
  <p class="uitleg klein">Een penning is een honderdste goud. De huur stijgt mee met de grondwaarde. Wie lang genoeg spaart koopt zijn huis en betaalt daarna alleen nog grondrente. Een huis groeit pas uit als het gezin een duurder huis kan betalen.</p>`;
}

// ─── Ziekte ───
const KWIC = ['ja', 'vuur', 'water', 'wind', 'gereedschap', 'pest', 'brood'];
function ziekte(w: Wereld) {
  const s = w.stat, d = s.dekking, Q = bewaar(w, 'kwaal', () => w.hh.kwalen()), H = w.hh, h = w.historie.filter(q => q.ziek !== undefined).slice(-60), L = bewaar(w, 'zieken', () => H.gezinnen('ziek', 6)), max = Math.max(1, ...Q.n.slice(1)), dv = s.ziek / Math.max(1, s.bewoners);
  const middel = [d.water < .85 ? ['water', 'Schoon water', 'laag:water', `${pct(1 - (d.water ?? 0))} drinkt uit de rivier: daar komt buikloop van`] : null, d.zorg < .7 ? ['zorg', 'Verzorging', 'laag:zorg', `${pct(1 - (d.zorg ?? 0))} heeft geen heelmeester; met zorg zijn zieken bijna twee keer zo snel beter`] : null, w.beleid.dagen > 1 ? ['tijd', 'Werkdagen', 'btab:werk', 'Lange werkdagen maken meer mensen ziek'] : null, w.voorraad.hout < 10 ? ['hout', 'Brandhout', 'paneel:economie', 'Het hout is op; in de kou krijgen mensen longziekte'] : null].filter(Boolean) as string[][];
  return `<div class="groot-getal">${ic('gezond', 'groot')}<b>${getal(s.ziek)}</b><span>zieken, ${(dv * 100).toFixed(1).replace('.', ',')}% van de stad</span></div>${h.length > 2 ? grafiek(h.map(q => q.ziek!), '#dc7059', 300, 50, 'zieken in procenten') : ''}
  <div class="vakken drie"><div>${ic('werk')}<b>${getal(Q.werk)}</b><span>missen op hun werk</span></div><div>${ic('persoon')}<b>${getal(Q.kind)}</b><span>kinderen</span></div><div>${ic('huis')}<b>${pct(Q.arm)}</b><span>van de arme mensen is ziek</span></div></div>
  <h4>Waar komt het van? <small>nu ziek · vorige maand erbij</small></h4>${KWALEN.map((k, i) => i && (Q.n[i] || H.vorigZieken[i]) ? `<div class="regel dun kwaal">${ic(KWIC[i])}<span>${k.naam}<small>${k.wat}</small></span>${balk(Q.n[i] / max, 'slecht')}<b>${getal(Q.n[i])}</b><u>+${getal(H.vorigZieken[i])}</u></div>` : '').join('') || '<div class="leeg">Niemand is ziek.</div>'}
  <h4>Wat helpt?</h4>${middel.map(([i, n, a, t]) => `<button class="regel" data-do="${a}">${ic(i)}<span>${n}<small>${t}</small></span></button>`).join('') || '<div class="kern goed">Bijna iedereen heeft schoon water en verzorging. Meer dan dat kan een stad niet doen.</div>'}
  <h4>Zwaarst getroffen gezinnen</h4>${L.length ? L.map(g => gezinRij(w, g, `${STANDEN[g.stand].naam} · ${g.bewoners} mensen · ${KLASSEN[g.beurs?.klas ?? 2].toLowerCase()}`, `${g.ziek} ziek`)).join('') : '<div class="leeg">Geen zieken gevonden.</div>'}
  <p class="uitleg klein">Een zieke blijft thuis, verdient niets en steekt huisgenoten aan. Honger, kou, vuil water, zwaar werk en een slecht humeur maken mensen vatbaar.</p>`;
}

// ─── Humeur ───
function stemming(w: Wereld) {
  const s = w.stat, Q = bewaar(w, 'stem', () => w.hh.stemming()), h = w.historie.slice(-60), G = Q.groepen.filter(([, n]) => Math.abs(n) > .15), max = Math.max(4, ...G.map(([, n]) => Math.abs(n))), pos = Q.redenen.filter(q => q.n > .15).slice(0, 6), neg = Q.redenen.filter(q => q.n < -.05).slice(0, 7), m2 = Math.max(3, ...pos.concat(neg).map(q => Math.abs(q.n))), S = bewaar(w, 'somber', () => w.hh.gezinnen('somber', 5)), b = w.beleid, wie = (d: number) => d > .97 ? '' : `<small>${pct(Math.max(.01, d))}</small>`;
  return `<div class="groot-getal">${ic('humeur', 'groot')}<b>${pct(s.tevreden)}</b><span>tevreden</span></div>${grafiek(h.map(q => q.tev), '#8fb96e', 300, 50, 'tevredenheid')}
  <h4>Waar komt het humeur vandaan? <small>punten per inwoner</small></h4>${G.map(([g, n]) => redenRij(GROEPNAAM[g as Groep], n, max)).join('')}
  <h4>Wat drukt de stemming? <small>en bij hoeveel mensen</small></h4>${neg.length ? neg.map(q => redenRij(q.t, q.n, m2, wie(q.deel))).join('') : '<div class="leeg">Niemand klaagt.</div>'}
  <h4>Wat maakt mensen blij?</h4>${pos.map(q => redenRij(q.t, q.n, m2, wie(q.deel))).join('')}
  <h4>Besluiten</h4>${keuze('Belasting', 'beleid:belasting', b.belasting, [[.6, 'Laag'], [1, 'Gewoon'], [1.4, 'Hoog'], [1.8, 'Zwaar']])}${keuze('Rantsoen', 'beleid:rantsoen', b.rantsoen, [[.7, 'Karig'], [1, 'Gewoon'], [1.3, 'Royaal']])}${keuze('Feesten', 'beleid:feest', b.feest, [[0, 'Geen'], [1, 'Markten'], [2, 'Groots']])}
  <h4>De somberste gezinnen</h4>${S.map(g => gezinRij(w, g, bewaar(w, 'r' + g.id, () => w.hh.redenen(g)).filter(q => q.n < 0).slice(0, 2).map(q => q.t.toLowerCase()).join(', ') || STANDEN[g.stand].naam, pct(g.tevreden))).join('')}
  <p class="uitleg klein">Blije mensen werken harder, krijgen meer kinderen en worden minder snel ziek. Onder de 24 punten pakt iemand zijn spullen en vertrekt.</p>`;
}

// ─── Een gezin ───
const oordeel = (w: Wereld, g: Gebouw, saldo: number): [string, string] => { const q = g.beurs!, m = w.hh.mnd(g), rest = GRENS[w.beleid.geduld] - m; return m > .9 ? ['slecht', `Loopt ${m.toFixed(1).replace('.', ',')} maanden achter met de huur. ${rest === Infinity ? 'De kroon zet niemand op straat.' : saldo >= 0 ? 'Deze maand kan er iets worden ingelopen.' : `Zo moet het gezin er over ${rest <= 1 ? 'een maand' : `${Math.ceil(rest)} maanden`} uit.`}`] : q.honger > .12 ? ['slecht', 'Er is te weinig geld voor eten.'] : saldo < 0 && q.buffer < 1.2 ? ['let', 'Teert in op het laatste spaargeld. Nog even en de huur blijft liggen.'] : q.klas === 1 ? ['let', 'Kan de huur net betalen; er mag niets tegenzitten.'] : q.eigen ? ['goed', 'Dit huis is van het gezin zelf. Ze betalen alleen nog grondrente.'] : q.klas === 3 ? ['goed', 'Kan de huur ruim betalen en spaart.'] : ['goed', 'Kan de huur betalen.']; };
export function gezinHtml(w: Wereld, g: Gebouw) {
  const S = STANDEN[g.stand], B = w.burgers, L = B.leden.get(g.id) ?? [], stop = g.staat === 'klaar' ? w.heftOp(g) : null, groei = g.stand < 3 ? `<p class="uitleg klein">${stop ? `Groeit nog niet uit: ${stop}.` : `Klaar om uit te groeien tot ${STANDEN[g.stand + 1].naam.toLowerCase()}.`}</p>` : ''; if (!L.length) return `${rij('mensen', 'Bewoners', `0 van ${S.bewoners}`)}${rij('waarde', 'Grondwaarde', pct(g.waarde), balk(Math.min(1, g.waarde * 1.2)))}<p class="uitleg">Dit huis staat leeg en wacht op een nieuw gezin.</p>${groei}`;
  const q = w.hh.beurs(g), b = w.hh.begroting(g), saldo = b.inn - b.uit, [toon, tekst] = oordeel(w, g, saldo), R = w.hh.redenen(g), max = Math.max(5, ...R.slice(0, 7).map(r => Math.abs(r.n))), top = Math.max(b.inn, b.uit, 1);
  const inn: [string, number, string][] = [['Loon', b.loon, '#d3ad62'], ['Uit het leger', b.soldij, '#c9774f'], ['Gildebus', b.ziekengeld, '#a98f5c'], ['Losse klussen', b.klussen, '#8f8468'], ['Moestuin en hulp', b.thuis, '#7f9a63']], uit: [string, number, string][] = [['Eten', b.eten, '#94bd6c'], ['Brandhout', b.stook, '#b98a55'], ['Kruiden', b.dokter, '#c98ab0'], ['Kleren en huisraad', b.spullen, '#7d93b5'], ['Belasting', b.belasting, '#d98c5a'], [q.eigen ? 'Grondrente' : 'Huur', b.huur, '#dc7059']];
  const kolom = (n: string, P: [string, number, string][], t: number) => `<div class="boekrij"><span>${n}</span><div class="stapel" style="width:${(t / top * 100).toFixed(1)}%">${P.map(([l, v, k]) => v > .5 ? `<i style="flex:${v.toFixed(1)};background:${k}" title="${l}: ${getal(v)} p"></i>` : '').join('')}</div><b>${getal(t)} p</b></div>`, lijst = (P: [string, number, string][]) => P.filter(p => p[1] > .5).map(([l, v, k]) => `<span><i style="background:${k}"></i>${l}<b>${getal(v)}</b></span>`).join('');
  return `<div class="kern ${toon}"><b>${KLASSEN[q.klas]}.</b> ${tekst}</div>
  <h4>Huishoudboekje <small>per maand</small></h4>${kolom('Erbij', inn, b.inn)}${kolom('Eraf', uit, b.uit)}<div class="posten">${lijst(inn)}${lijst(uit)}</div>
  ${rij('goud', saldo >= 0 ? 'Houdt over' : 'Komt tekort', `<span class="${saldo >= 0 ? 'op' : 'neer'}">${penning(Math.abs(saldo))}</span>`)}${rij('bank', 'Spaargeld', `${penning(q.kas)}`, `<small class="bij">${q.buffer < .1 ? 'niets achter de hand' : `${q.buffer.toFixed(1).replace('.', ',')} mnd vooruit`}</small>`)}${rij('huis', q.eigen ? 'Grondrente' : 'Huur', `${getal(b.huur)} p`, `<small class="bij">${b.huur <= b.inn ? `${pct(b.huur / b.inn)} van het inkomen` : 'meer dan er binnenkomt'}</small>`)}
  <h4>Bewoners <small>${L.length} van ${S.bewoners}, ${B.gezinnen(g.id).length} gezinnen onder één dak</small></h4><div class="leden">${[...L].sort((a, c) => B.maand[c] - B.maand[a]).map(i => lid(w, i)).join('')}</div>
  <h4>Humeur <small>${pct(g.tevreden)}</small></h4>${R.slice(0, 7).map(r => redenRij(r.t, r.n, max)).join('')}${rij('waarde', 'Grondwaarde', pct(g.waarde), balk(Math.min(1, g.waarde * 1.2)))}${groei}`;
}
const lid = (w: Wereld, i: number, werk = true) => { const B = w.burgers, l = w.hh.loon(i); return `<button class="regel dun lid" data-do="persoon:${i}">${ic(B.ziek[i] ? 'gezond' : B.werk[i] ? 'werk' : 'persoon', B.ziek[i] ? 'ziek' : '')}<span>${voornaam(i, w.seed)}, ${Math.floor(B.jaren(i))}<small>${B.ziek[i] ? KWALEN[B.kwaal[i]].naam : werk ? w.hh.beroep(i) : `Familie ${achternaam(B.stam[i], w.seed)}`}</small></span>${l ? `<b>${getal(l)} p</b>` : ''}${gezicht(B.humeur[i] / 100)}</button>`; };

// ─── Een persoon ───
/** Kaartje van één inwoner; `regel` is wat iemand op straat aan het doen is. */
export function persoonHtml(w: Wereld, i: number, regel: string | null, volgt: boolean, buiten: boolean) {
  const B = w.burgers, h = w.gebouwen.get(B.huis[i]); if (!h) return ''; const o = B.werk[i] ? w.gebouwen.get(B.werk[i]) : null, j = Math.floor(B.jaren(i)), ziek = B.ziek[i], K = KWALEN[B.kwaal[i]], R: Reden[] = [], doel = w.hh.humeur(i, h, R), max = Math.max(6, ...R.map(r => Math.abs(r[2]))), d = o && o !== h ? Math.hypot(o.x - h.x, o.z - h.z) : 0, zg = w.hh.ziekengeld(i), M = (B.leden.get(h.id) ?? []).filter(q => q !== i), wat = BEZIGHEID[B.bezigheid(i, w.uur, w.dag)], n = Math.round(ziek * 6);
  R.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])); const mee = R.slice(0, 9), hu = B.humeur[i] / 100;
  return `<header><div class="geenfoto">${ic(ziek ? 'gezond' : 'persoon', 'groot')}</div><div><h3>${w.hh.naam(i)}</h3><small>${j} jaar · ${w.hh.beroep(i)}</small><em class="${ziek ? 'slecht' : 'goed'}">${veilig(regel ?? wat)}</em></div><button class="sluit" data-do="sluitkeus" aria-label="Sluiten">${ic('nee')}</button></header>
  ${ziek ? `<div class="kern slecht"><b>${K.naam}:</b> ${K.wat}. Ligt nog zo'n ${n} dagen op bed${o ? zg ? `; de gildebus betaalt ${getal(zg)} p door` : ' en verdient niets' : ''}.</div>` : ''}
  ${o ? `<button class="regel" data-do="zoek:${o.id}">${ic(o.type)}<span>${o === h ? 'Werkt thuis' : o.type === 'huis' ? `Bij familie ${achternaam(B.familie(o.id), w.seed)}` : info(o.type).naam}<small>${d ? `${getal(d)} m van huis` : 'in de eigen werkplaats'}${(GEVAAR[o.type] ?? 0) > .01 ? ' · gevaarlijk werk' : ''}</small></span><b>${getal(w.hh.loonBij(i, o))} p</b></button>` : ''}
  <button class="regel" data-do="zoek:${h.id}"><i class="stip" style="background:${KLKLEUR[h.beurs?.klas ?? 2]}"></i><span>${STANDEN[h.stand].naam}<small>${h.bewoners} bewoners · ${KLASSEN[h.beurs?.klas ?? 2].toLowerCase()}</small></span><b>${ic('volgende')}</b></button>
  ${rij('gezond', 'Gezondheid', pct(B.gezond[i] / 100), balk(B.gezond[i] / 100))}${rij('kennis', 'Kennis', pct(B.geleerd[i] / 100), balk(B.geleerd[i] / 100, 'goudbalk'))}${rij('humeur', 'Humeur', pct(hu), balk(hu))}
  <h4>Waarom? <small>${Math.abs(doel - B.humeur[i]) < 4 ? 'blijft zo' : doel > B.humeur[i] ? 'gaat vooruit' : 'gaat achteruit'}</small></h4>${mee.map(([, t, v]) => redenRij(t, v, max)).join('')}
  ${M.length ? `<h4>Huisgenoten</h4><div class="genoten">${M.sort((a, b) => B.maand[b] - B.maand[a]).map(q => `<button data-do="persoon:${q}" class="${B.ziek[q] ? 'ziek' : ''}">${voornaam(q, w.seed)}, ${Math.floor(B.jaren(q))}</button>`).join('')}</div>` : ''}
  <div class="knoppen">${buiten ? knop('volg', `${ic('oog')} ${volgt ? 'Laat los' : 'Volgen'}`, 'goud') : ''}${knop(`zoek:${h.id}`, `${ic('huis')} Naar huis`)}</div>`;
}

// ─── Een werkplek ───
export function werkplekHtml(w: Wereld, g: Gebouw) {
  const B = w.burgers, P = B.ploeg.get(g.id) ?? [], n = P.length, max = w.plekken(g), z = P.filter(i => B.ziek[i]).length, gem = n ? P.reduce((a, i) => a + w.hh.loonBij(i, g), 0) / n : 0, hu = n ? P.reduce((a, i) => a + B.humeur[i], 0) / n / 100 : 0, gv = GEVAAR[g.type] ?? 0;
  return `${rij('mensen', 'Werkers', `${n} van ${max}`, balk(n / Math.max(1, max)))}${z ? rij('gezond', 'Ziek thuis', `<span class="${z / n > .1 ? 'neer' : ''}">${z}</span>`) : ''}${n ? `${rij('goud', 'Loon', `${getal(gem)} p`)}${rij('humeur', 'Tevreden', pct(hu), balk(hu))}` : ''}${rij('werk', 'Rendement', pct(g.rendement), balk(g.rendement))}${max ? keuze('Werkers', `voorrang:${g.id}`, g.voorrang ?? 0, [[1, 'Eerst'], [0, 'Gewoon'], [-1, 'Laatst']], g.voorrang === 1 ? 'Nieuwe werkers komen eerst hierheen.' : g.voorrang === -1 ? 'Hier komen alleen mensen werken die nergens anders nodig zijn.' : '') : ''}${gv > .008 ? `<div class="let-op">${ic('pest')} Gevaarlijk werk: per jaar raakt 1 op de ${Math.max(2, Math.round(1 / (gv * 12 * w.beleid.dagen ** 4)))} gewond.</div>` : ''}${!n && max ? `<div class="let-op">${ic('persoon')} Niemand wil of kan hier werken.</div>` : ''}${n ? `<h4>Aan het werk</h4><div class="leden">${P.slice(0, 8).map(i => lid(w, i, false)).join('')}</div>${n > 8 ? `<p class="uitleg klein">en nog ${n - 8} anderen</p>` : ''}` : ''}`;
}
