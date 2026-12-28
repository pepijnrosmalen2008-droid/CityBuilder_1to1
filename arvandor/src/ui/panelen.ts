import { AMBACHTEN, DEKKINGEN, Gebouw, STANDEN, heeftDek, info } from '../core/gebouwen';
import { GOEDEREN, GOED_LIJST, Goed } from '../core/goederen';
import { achternaam } from '../core/namen';
import { Huis, Rijk, TECHNIEKEN, TIJDPERKEN } from '../simulatie/rijk';
import { RELIEKNAMEN, ZEGES, Zege } from '../simulatie/kroon';
import type { Loper } from '../simulatie/straat';
import { BEGINJAAR, HOFVRIJ, MAANDEN, Wereld } from '../simulatie/wereld';
import { balk, duur, getal, grafiek, ic, pct, plus, schild, veilig } from './basis';
import { opdrachtKaart } from './oorlogpaneel';
import { gezinHtml, persoonHtml, werkplekHtml } from './bewonerspaneel';
import { bandHtml, handelHtml } from './leefpanelen';
import type { Plaatjes } from './plaatjes';

// ════════════════════════════════════════════════════════════════════════════════════
// DE GROTE PANELEN: rijk, leger, economie, bevolking, techniek, diplomatie en selectie
// Elke functie geeft HTML terug; ui.ts ververst die alleen als er iets verandert.
// ════════════════════════════════════════════════════════════════════════════════════
const rij = (n: string, l: string, w: string, extra = '') => `<div class="rij">${n ? ic(n) : ''}<span>${l}</span><b>${w}</b>${extra}</div>`;
const knop = (d: string, t: string, k = '', uit: string | null = null) => `<button class="kn ${k}" data-do="${d}"${uit ? ` disabled title="${veilig(uit)}"` : ''}>${t}</button>`;
const som = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
export const EIND = 1500;
/** Tijdlijn van 1254 tot 1500 met de tijdperken. */
export function tijdlijn(w: Wereld, r: Rijk, klein = false) { const f = Math.max(0, Math.min(1, (w.maandNr / 12) / (EIND - BEGINJAAR))); const m = [[0, '1254'], [(1350 - BEGINJAAR) / 246, '1350'], [(1450 - BEGINJAAR) / 246, '1450'], [1, '1500']] as const; return `<div class="tijdlijn${klein ? ' klein' : ''}"><i style="width:${(f * 100).toFixed(1)}%"></i><u style="left:${(f * 100).toFixed(1)}%"></u>${klein ? '' : m.map(([x, t]) => `<s style="left:${(x * 100).toFixed(1)}%">${t}</s>`).join('')}</div>${klein ? '' : `<div class="tijdperk">${ic('klok')}<span>${TIJDPERKEN[r.tijdperk]}</span></div>`}`; }

/** Alle huizen met hun punten, de sterkste bovenaan. */
export const puntenLijst = (r: Rijk) => `<div class="punten">${r.k.ranglijst().map(({ h, n }) => `<div class="${h.id ? '' : 'wij'}${n ? '' : ' weg-h'}"><i style="background:${h.kleur}"></i><span>${veilig(h.naam)}</span>${h.band === 'oorlog' ? ic('zwaard') : h.band === 'verbond' ? ic('schild') : ''}<b>${n ? getal(n) : 'gevallen'}</b></div>`).join('')}</div>`;
export function rijkPaneel(w: Wereld, r: Rijk) {
  const o = r.overzicht(), H = r.huizen[0], uit = som(w.vorigeMaand.uit), inn = som(w.vorigeMaand.in);
  return `<div class="held">${schild(H.kleur, H.teken, 'groot')}<div><h3>Koninkrijk ${veilig(w.naam)}</h3><p>${H.titel} ${veilig(w.vorst)}, jaar ${w.jaar - BEGINJAAR + 1} van de regering</p></div></div>
  <div class="vakken">${[['kasteel', 'Provincies', getal(o.provincies)], ['stad', 'Steden', getal(o.steden)], ['kavels', 'Dorpen', getal(o.dorpen)], ['mensen', 'Bevolking', getal(o.bevolking)], ['leger', 'Legers', getal(o.legers)], ['schip', 'Schepen', getal(o.vloot)]].map(([i, l, v]) => `<div>${ic(i)}<b>${v}</b><span>${l}</span></div>`).join('')}</div>
  <h4>Schatkist per maand</h4>${rij('goud', 'Inkomsten', plus(inn))}${rij('belasting', 'Uitgaven', plus(-uit))}${rij('waarde', 'Saldo', plus(inn - uit), '')}
  <h4>Drie wegen naar de overwinning</h4>${(Object.keys(ZEGES) as Zege[]).map(z => { const [n, m, t] = r.k.stand(z), Z = ZEGES[z], af = r.k.gewonnen.includes(z); return `<div class="zege${af ? ' af' : ''}">${ic(Z.icoon)}<div><b>${Z.naam}</b><small>${r.k.uitleg(z)}</small>${balk(af ? 1 : Math.min(1, n / m), 'goudbalk')}</div><span>${af ? 'Behaald' : t}</span></div>`; }).join('')}<div class="relieken">${r.k.relieken.map((p, i) => { const P = r.prov[p], e = P.eigenaar; return `<button class="regel" data-do="kaart:${p}">${ic('geloof')}<span>${RELIEKNAMEN[i]}<small>in ${P.naam}, ${e ? `van ${r.huizen[Math.max(0, e)].naam}` : 'onder onze hoede'}</small></span><b class="${e ? '' : 'goed'}">${e ? '' : '+40 goud'}</b></button>`; }).join('')}</div>
  <h4>Punten</h4>${puntenLijst(r)}
  <h4>De tijd</h4>${tijdlijn(w, r)}
  <h4>Onze provincies</h4><div class="lijst">${r.landen(0).map(p => `<button class="regel" data-do="kaart:${p.id}">${ic(p.id === r.thuis.id ? 'kasteel' : 'stad')}<span>${p.naam}<small>${p.id === r.thuis.id ? 'Hoofdstad' : `levert ${GOEDEREN[p.goed].naam.toLowerCase()}`}${p.onrust > 5 ? ` · <em class="slecht">onrust ${Math.round(p.onrust)}%</em>` : ''}</small></span><b>${getal(p.id === r.thuis.id ? w.stat.bewoners : p.bevolking)}</b></button>`).join('')}</div>
  <div class="knoppen">${knop('kaart', `${ic('rijk')} Landkaart openen`, 'goud')}</div>`;
}

const keuze = (naam: string, d: string, nu: number, o: [number, string][]) => `<div class="keuze"><span>${naam}</span><div class="segment">${o.map(([v, t]) => `<button data-do="${d}:${v}" class="${Math.abs(nu - v) < .01 ? 'aan' : ''}">${t}</button>`).join('')}</div></div>`;
export function economiePaneel(w: Wereld, r: Rijk) {
  const m = w.vorigeMaand, post = (o: Record<string, number>, s: number) => Object.entries(o).filter(([, v]) => v >= .5).sort((a, b) => b[1] - a[1]).map(([k, v]) => rij('', k, plus(v * s))).join('') || '<div class="leeg">De eerste maandafrekening volgt.</div>'; const inn = som(m.in), uit = som(m.uit), h = w.historie.slice(-60);
  return `<div class="groot-getal">${ic('goud', 'groot')}<b>${getal(w.goud)}</b><span>${plus(inn - uit)} per maand</span></div>${grafiek(h.map(q => q.goud), '#d9b56a', 300, 60, 'schatkist')}
  ${keuze('Belasting', 'beleid:belasting', w.beleid.belasting, [[.6, 'Laag'], [1, 'Gewoon'], [1.4, 'Hoog'], [1.8, 'Zwaar']])}${keuze('Huren', 'beleid:huur', w.beleid.huur, [[.7, 'Laag'], [1, 'Gewoon'], [1.35, 'Hoog']])}${keuze('Rantsoen', 'beleid:rantsoen', w.beleid.rantsoen, [[.7, 'Karig'], [1, 'Gewoon'], [1.3, 'Royaal']])}${keuze('Feesten', 'beleid:feest', w.beleid.feest, [[0, 'Geen'], [1, 'Markten'], [2, 'Groots']])}
  <div class="twee"><div><h4>Inkomsten <small>${getal(inn)}</small></h4>${post(m.in, 1)}</div><div><h4>Uitgaven <small>${getal(uit)}</small></h4>${post(m.uit, -1)}</div></div>${w.hofstaat() > 1 ? `<p class="uitleg">Hoe rijker de kroon, hoe grootser het hof. Van wat er gemiddeld boven ${getal(HOFVRIJ)} goud per maand binnenkomt, gaat ruim twee derde naar gevolg, gasten en geschenken.</p>` : ''}
  ${handelHtml(r)}
  <h4>Voorraad en handel <small>opslag ${getal(w.stat.opslag)} per soort</small></h4><p class="uitleg">De markt en de haven verkopen wat boven je bovengrens ligt en kopen bij wat onder de ondergrens zakt.</p>
  <div class="goederen">${GOED_LIJST.map(g => { const q = w.handel[g], v = w.voorraad[g]; return `<div class="waar${q.aan ? '' : ' dicht'}">${ic(g)}<span>${GOEDEREN[g].naam}<small>${plus(w.trend[g])} /mnd</small></span><b>${getal(v)}</b><div class="grens"><button data-do="handel:${g}:min:-1">−</button><i>${getal(q.min)}</i><button data-do="handel:${g}:min:1">+</button></div><div class="grens"><button data-do="handel:${g}:max:-1">−</button><i>${getal(q.max)}</i><button data-do="handel:${g}:max:1">+</button></div><button class="schuif${q.aan ? ' aan' : ''}" data-do="handel:${g}:aan" aria-label="Handel in ${GOEDEREN[g].naam}"></button></div>`; }).join('')}</div>`;
}

export function techniekPaneel(w: Wereld, r: Rijk) {
  const nu = r.huidig, p = nu ? (r.stand[nu.id] ?? 0) / nu.kosten : 0; return `<div class="groot-getal">${ic('boek', 'groot')}<b>${nu ? nu.naam : 'Kies een onderzoek'}</b><span>${nu ? pct(p) : 'Geleerden wachten op je keuze'}</span></div>${balk(p, 'goudbalk')}<p class="uitleg">Kennis komt van kloosterscholen, de universiteit en een groeiende stad. Vijf ontdekkingen openen het volgende tijdperk.</p>
  ${TIJDPERKEN.map((t, i) => `<h4 class="${i > r.tijdperk ? 'dicht' : ''}">${t} <small>${TECHNIEKEN.filter(q => q.tijdperk === i && w.technieken.has(q.id)).length} van ${TECHNIEKEN.filter(q => q.tijdperk === i).length}</small></h4><div class="technieken">${TECHNIEKEN.filter(q => q.tijdperk === i).map(q => { const af = w.technieken.has(q.id), kan = r.kan(q), bezig = r.onderzoek === q.id, eis = q.eist.filter(e => !w.technieken.has(e)).map(e => TECHNIEKEN.find(z => z.id === e)!.naam); return `<button class="techniek ${af ? 'af' : bezig ? 'bezig' : kan ? 'kan' : 'dicht'}" data-do="techniek:${q.id}"${kan ? '' : ' disabled'}>${ic(q.icoon, 'groot')}<b>${q.naam}</b><small>${q.tekst}</small><i>${af ? `${ic('ja')} Bekend` : bezig ? `${Math.round((r.stand[q.id] ?? 0))} / ${q.kosten}` : eis.length ? `Eerst ${eis.join(' en ')}` : `${q.kosten} kennis`}</i>${bezig ? balk((r.stand[q.id] ?? 0) / q.kosten, 'goudbalk') : ''}</button>`; }).join('')}</div>`).join('')}`;
}

const BAND: Record<Huis['band'], [string, string]> = { vrede: ['Vrede', 'vlak'], handel: ['Handelsverdrag', 'op'], verbond: ['Bondgenoot', 'op'], oorlog: ['In oorlog', 'neer'] };
const AARD: Record<Huis['aard'], string> = { eigen: '', krijgshaftig: 'Zoekt roem op het slagveld', handelsgeest: 'Denkt in winst en verlies', vroom: 'Luistert naar de kerk', sluw: 'Laat zelden iets los' };
export function diplomatiePaneel(w: Wereld, r: Rijk) {
  const buren = r.buurhuizen(); return `<p class="uitleg">Een band kruipt langzaam naar de som van zijn redenen. Een huis dat goed aan onze markt verdient, valt ons niet gauw aan.</p>${r.vorsten().map(h => { const L = r.landen(h.id).length, k = 150 + Math.round(Math.max(0, h.relatie) * 5); if (!L) return `<div class="huiskaart weg">${schild(h.kleur, h.teken)}<div class="mid"><b>${h.naam}</b><small>Het huis is gevallen</small></div></div>`; const oorlog = h.band === 'oorlog'; return `<div class="huiskaart">${schild(h.kleur, h.teken, 'groot')}<div class="mid"><b>${h.naam}</b><small>${h.titel} ${h.vorst} · ${AARD[h.aard]}</small><small><em class="${BAND[h.band][1]}">${BAND[h.band][0]}</em>${h.huwelijk ? ' · door huwelijk verbonden' : ''} · ${L} provincie${L > 1 ? 's' : ''}${buren.has(h.id) ? ' · buurland' : ''}${r.o.kust(h.id).length ? ' · aan zee' : ''}</small>${r.o.veten.some(v => v.a === h.id || v.b === h.id) ? `<small><em class="neer">Vecht tegen ${r.o.veten.filter(v => v.a === h.id || v.b === h.id).map(v => r.huizen[v.a === h.id ? v.b : v.a].naam).join(' en ')}</em></small>` : ''}<div class="relatie"><i style="left:${(h.relatie + 100) / 2}%"></i></div>${bandHtml(r, h)}</div>
  <div class="acties">${oorlog ? knop(`dipl:${h.id}:vrede`, `${ic('duif')} Vrede`, 'goud') : `${knop(`dipl:${h.id}:geschenk`, `${ic('geschenk')} Geschenk <small>${k}</small>`, '', w.goud < k ? 'Te weinig goud' : null)}${h.band === 'vrede' ? knop(`dipl:${h.id}:handel`, `${ic('schip')} Handel`, '', h.relatie < 10 ? 'Band van minstens 10 nodig' : null) : ''}${h.band !== 'verbond' ? knop(`dipl:${h.id}:verbond`, `${ic('schild')} Verbond`, '', h.relatie < 50 ? 'Band van minstens 50 nodig' : null) : ''}${h.huwelijk ? '' : knop(`dipl:${h.id}:huwelijk`, `${ic('ring')} Huwelijk <small>400</small>`, '', h.relatie < 25 ? 'Band van minstens 25 nodig' : w.goud < 400 ? 'Te weinig goud' : null)}${h.band === 'verbond' ? '' : knop(`dipl:${h.id}:embargo`, `${ic('halt')} ${h.embargo ? 'Hef embargo op' : 'Embargo'}`)}${knop(`dipl:${h.id}:oorlog`, `${ic('zwaard')} Oorlog`, 'rood', w.tel < h.bestandTot ? 'Het bestand geldt nog' : null)}`}</div></div>`; }).join('')}`;
}

// ─── Selectie ───
const STAAT: Record<Gebouw['staat'], string> = { bouw: 'In aanbouw', klaar: 'In bedrijf', brand: 'Staat in brand!', leeg: 'Verlaten', bezet: 'In handen van de vijand' };
export function gebouwPaneel(w: Wereld, r: Rijk, g: Gebouw, P: Plaatjes) {
  const T = info(g.type), S = STANDEN[g.stand], huis = g.type === 'huis', kas = g.type === 'kasteel', naam = huis ? S.naam : kas ? w.burchtKosten(g.stand).naam : T.naam, foto = P.van(g.model), str = [...w.net.wegen.values()].find(q => q.a === g.knoop || q.b === g.knoop)?.naam ?? (g.langs ? 'Rijksweg' : 'Zonder weg'); let h = `<header>${foto ? `<img src="${foto}" alt="">` : `<div class="geenfoto">${ic(huis ? 'huis' : g.type, 'groot')}</div>`}<div><h3>${naam}</h3><small>${huis && g.bewoners ? `Familie ${achternaam(w.burgers.familie(g.id), w.seed)} · ` : ''}${str}</small><em class="${g.staat === 'brand' ? 'slecht' : g.staat === 'klaar' ? 'goed' : 'let'}">${huis && g.staat === 'klaar' ? (g.bewoners ? 'Bewoond' : 'Staat leeg') : STAAT[g.staat]}</em></div><button class="sluit" data-do="sluitkeus" aria-label="Sluiten">${ic('nee')}</button></header>`;
  if (g.staat === 'bouw') h += `<div class="bouwt"><span>Bouw vordert</span><b>${pct(g.voortgang)}</b>${balk(g.voortgang, 'goudbalk')}<small>Nog ongeveer ${duur(w.bouwtijdOver(g))}</small></div>`;
  if (huis) h += gezinHtml(w, g);
  else {
    if (g.staat === 'klaar') { const o = opdrachtKaart(w, r, g.type); if (o) h += o + '<h4>Het gebouw</h4>'; }
    if (g.staat === 'klaar' && T.werk) h += werkplekHtml(w, g); if (T.plek) h += rij('rijk', `Ligging: ${T.plekUitleg?.toLowerCase()}`, pct(g.plek)); const v = Object.entries(T.vraagt ?? {}), m = Object.entries(T.maakt ?? {}).filter(q => q[1]); if (v.length || m.length) h += `<div class="keten">${v.map(([k, n]) => `<span>${ic(k)}${getal(n! * g.rendement)}</span>`).join('')}${v.length ? '<u>→</u>' : ''}${m.map(([k, n]) => `<span class="uit">${ic(k)}${getal(n! * g.rendement)} ${GOEDEREN[k as Goed].naam.toLowerCase()}</span>`).join('')}<small>per maand</small></div>`; if (v.length && g.aanvoer < .7 && g.staat === 'klaar') h += `<div class="let-op">${ic('drukte')} Te weinig aanvoer van ${v.map(q => GOEDEREN[q[0] as Goed].naam.toLowerCase()).join(' en ')}.</div>`;
    if (T.dekt) h += rij(T.dekt.soort, `${DEKKINGEN[T.dekt.soort].naam} voor`, `${getal(T.dekt.cap)} mensen`); if (T.soldaten || kas) h += rij('leger', 'Plaats voor soldaten', getal(kas ? 80 + g.stand * 160 : T.soldaten!)); if (T.pakhuis) h += rij('pakhuis', 'Opslag', `+${getal(T.pakhuis)}`); h += rij('belasting', 'Onderhoud', `${T.onderhoud} goud /mnd`); if (!g.knoop && !g.langs && T.groep !== 'burcht') h += `<div class="let-op">${ic('wegen')} Geen weg in de buurt: werkers en waren komen traag aan.</div>`; h += `<p class="uitleg">${T.uitleg}</p>`; if (AMBACHTEN.includes(g.type)) h += '<p class="uitleg">Verschijnt vanzelf op ambachtskavels als de stad erom vraagt.</p>';
    if (kas && g.stand < 2 && g.staat === 'klaar') { const k = w.burchtKosten(g.stand + 1), f = w.heeft(k.goud, k.mat); h += `<div class="uitbreiden"><b>Uitbreiden tot ${k.naam}</b><small>${getal(k.goud)} goud · ${Object.entries(k.mat).map(([q, n]) => `${getal(n!)} ${GOEDEREN[q as Goed].naam.toLowerCase()}`).join(' · ')}</small>${knop('burcht', `${ic('kasteel')} Laat bouwen`, 'goud', f)}</div>`; } }
  if (!kas) h += `<div class="knoppen">${knop(`sloop:${g.id}`, `${ic('sloop')} Slopen`, 'rood')}</div>`; return h;
}
export function loperPaneel(w: Wereld, l: Loper, d: { naam: string; regel: string }, volgt: boolean) {
  if (l.burger && w.burgers.huis[l.burger]) return persoonHtml(w, l.burger, l.naar, volgt, true); return `<header><div class="geenfoto">${ic(l.soort === 'kar' ? 'drukte' : l.soort === 'ruiter' ? 'ruiters' : 'persoon', 'groot')}</div><div><h3>${d.naam}</h3><small>${d.regel}</small></div><button class="sluit" data-do="sluitkeus" aria-label="Sluiten">${ic('nee')}</button></header><div class="knoppen">${knop('volg', `${ic('oog')} ${volgt ? 'Laat los' : 'Volgen'}`, 'goud')}</div>`;
}
export { heeftDek, MAANDEN };
