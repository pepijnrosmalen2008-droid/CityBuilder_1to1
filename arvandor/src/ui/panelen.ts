import type { Tafereel } from '../simulatie/tafereel';
import { AMBACHTEN, DEKKINGEN, Gebouw, STANDEN, heeftDek, info, GebouwType } from '../core/gebouwen';
import { GOEDEREN, GOED_LIJST, Goed, isVerre } from '../core/goederen';
import { STIJLEN, STIJLTEKST, inSteigers, stijlVan, wisselt } from '../core/stijl';
import { gevelKeuze } from './gevelpaneel';
import { Rijk, TIJDPERKEN } from '../simulatie/rijk';
import { RELIEKNAMEN, ZEGES, Zege } from '../simulatie/kroon';
import { vreemdeZege } from './raadpaneel';
import type { Loper } from '../simulatie/straat';
import { STANDLIJST, Stand } from '../simulatie/standen';
import { HOFSTIJL, MAANDEN, Wereld } from '../simulatie/wereld';
import { balk, duur, getal, grafiek, ic, pct, plus, schild, veilig } from './basis';
import { opdrachtKaart } from './oorlogpaneel';
import { gezinHtml, gezinNaam, persoonHtml, werkplekHtml } from './bewonerspaneel';
import { familiePaneel, koersPaneel, portret } from './hofpaneel';
import { handelHtml } from './leefpanelen';
import type { Plaatjes } from './plaatjes';
import { Reiskeus, reisPaneel } from './reispaneel';
import { standenPaneel } from './standenpaneel';
import { tijdPaneel, tijdlijn } from './tijdpaneel';
import { tijdenHtml } from './wereldkroniek';
import { aderHtml, fortHtml, landHtml, volkHtml } from './veldpanelen';
export { techniekPaneel, tijdlijn } from './tijdpaneel';

// ════════════════════════════════════════════════════════════════════════════════════
// DE GROTE PANELEN: rijk, leger, economie, bevolking, techniek, diplomatie en selectie
// Elke functie geeft HTML terug; ui.ts ververst die alleen als er iets verandert.
// ════════════════════════════════════════════════════════════════════════════════════
const rij = (n: string, l: string, w: string, extra = '') => `<div class="rij">${n ? ic(n) : ''}<span>${l}</span><b>${w}</b>${extra}</div>`;
const knop = (d: string, t: string, k = '', uit: string | null = null) => `<button class="kn ${k}" data-do="${d}"${uit ? ` disabled title="${veilig(uit)}"` : ''}>${t}</button>`;
const som = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
/** Alle huizen met hun punten, de sterkste bovenaan. */
export const puntenLijst = (r: Rijk) => `<div class="punten">${r.k.ranglijst().map(({ h, n }) => `<div class="${h.id ? '' : 'wij'}${n ? '' : ' weg-h'}"><i style="background:${h.kleur}"></i><span>${veilig(h.naam)}</span>${h.band === 'oorlog' ? ic('zwaard') : h.band === 'verbond' ? ic('schild') : ''}<b>${n ? getal(n) : 'gevallen'}</b></div>`).join('')}</div>`;
export type RijkTab = 'overzicht' | 'standen' | 'reizen' | 'tijd' | 'familie' | 'koers';
/** Wat er in de tabbladen van het rijk openstaat. */ export interface RijkKeus { telg: number; stand: Stand | null; reis: Reiskeus }
export type EcoTab = 'tijden' | 'kas' | 'markt' | 'voorraad' | 'onderweg';
const tabs = (d: string, nu: string, L: [string, string][]) => `<div class="segment tabs">${L.map(([k, t]) => `<button data-do="${d}:${k}" class="${nu === k ? 'aan' : ''}">${t}</button>`).join('')}</div>`;
export function rijkPaneel(w: Wereld, r: Rijk, tab: RijkTab = 'overzicht', keus: RijkKeus) {
  const T = tabs('rtab', tab, [['overzicht', 'Rijk'], ['standen', r.sd.actief && STANDLIJST.some(s => r.sd.gunst[s] < 28) ? 'Standen <i class="nieuwstip"></i>' : 'Standen'], ['reizen', r.vr.reizen.some(o => o.vraag) || r.vr.posten.some(o => o.vraag) ? 'Reizen <i class="nieuwstip"></i>' : 'Reizen'], ['tijd', r.tl.doel() && !r.tl.magSpringen() ? 'Tijd <i class="nieuwstip"></i>' : 'Tijd'], ['familie', 'Familie'], ['koers', r.koers.open() ? 'Koers <i class="nieuwstip"></i>' : 'Koers']]); if (tab === 'tijd') return T + tijdPaneel(w, r); if (tab === 'familie') return T + familiePaneel(w, r, keus.telg); if (tab === 'standen') return T + standenPaneel(r, keus.stand); if (tab === 'reizen') return T + reisPaneel(r, keus.reis); if (tab === 'koers') return T + koersPaneel(w, r);
  const o = r.overzicht(), H = r.huizen[0], uit = som(w.vorigeMaand.uit), inn = som(w.vorigeMaand.in);
  const V = r.d.vorstVan(0); return `${T}<div class="held">${schild(H.kleur, H.teken, 'groot')}<div><h3>Koninkrijk ${veilig(w.naam)}</h3><p>${H.titel} ${veilig(w.vorst)}${V ? `, ${r.d.jaren(V)} jaar oud` : ''}</p></div>${V ? `<button class="naarhof" data-do="rtab:familie" aria-label="De vorstenfamilie">${portret(r, V)}</button>` : ''}</div>
  <div class="vakken">${[['kasteel', 'Provincies', getal(o.provincies)], ['stad', 'Steden', getal(o.steden)], ['kavels', 'Dorpen', getal(o.dorpen)], ['mensen', 'Bevolking', getal(o.bevolking)], ['leger', 'Legers', getal(o.legers)], ['schip', 'Schepen', getal(o.vloot)]].map(([i, l, v]) => `<div>${ic(i)}<b>${v}</b><span>${l}</span></div>`).join('')}</div>
  <h4>Schatkist per maand</h4>${rij('goud', 'Inkomsten', plus(inn))}${rij('belasting', 'Uitgaven', plus(-uit))}${rij('waarde', 'Saldo', plus(inn - uit), '')}
  <h4>Vier wegen naar de overwinning</h4>${(Object.keys(ZEGES) as Zege[]).map(z => { const [n, m, t] = r.k.stand(z), Z = ZEGES[z], af = r.k.gewonnen.includes(z); return `<div class="zege${af ? ' af' : ''}">${ic(Z.icoon)}<div><b>${Z.naam}</b><small>${r.k.uitleg(z)}</small>${balk(af ? 1 : Math.min(1, n / m), 'goudbalk')}</div><span>${af ? 'Behaald' : t}</span></div>`; }).join('')}${r.raad.voorsprong().length ? `<h4>Andere huizen op weg naar de eer</h4>${vreemdeZege(r)}` : ''}<div class="relieken">${r.k.relieken.map((p, i) => { const P = r.prov[p], e = P.eigenaar; return `<button class="regel" data-do="kaart:${p}">${ic('geloof')}<span>${RELIEKNAMEN[i]}<small>in ${P.naam}, ${e ? `van ${r.huizen[Math.max(0, e)].naam}` : 'onder onze hoede'}</small></span><b class="${e ? '' : 'goed'}">${e ? '' : '+40 goud'}</b></button>`; }).join('')}</div>
  <h4>Punten</h4>${puntenLijst(r)}
  ${volkHtml(r)}<h4>De tijd</h4><button class="tijdknop" data-do="rtab:tijd">${tijdlijn(w, r)}<span>${TIJDPERKEN[r.tijdperk]}, ${w.jaar}</span></button>
  <h4>Onze provincies</h4><div class="lijst">${r.landen(0).map(p => `<button class="regel" data-do="kaart:${p.id}">${ic(p.id === r.thuis.id ? 'kasteel' : 'stad')}<span>${p.naam}<small>${p.id === r.thuis.id ? 'Hoofdstad' : `levert ${GOEDEREN[p.goed].naam.toLowerCase()}`}${p.onrust > 5 ? ` · <em class="slecht">onrust ${Math.round(p.onrust)}%</em>` : ''}</small></span><b>${getal(p.id === r.thuis.id ? w.stat.bewoners : p.bevolking)}</b></button>`).join('')}</div>
  <div class="knoppen">${knop('kaart', `${ic('rijk')} Landkaart openen`, 'goud')}</div>`;
}

const keuze = (naam: string, d: string, nu: number, o: [number, string][]) => `<div class="keuze"><span>${naam}</span><div class="segment">${o.map(([v, t]) => `<button data-do="${d}:${v}" class="${Math.abs(nu - v) < .01 ? 'aan' : ''}">${t}</button>`).join('')}</div></div>`;
const lijntje = (L: number[], op: boolean) => { if (L.length < 2) return '<svg class="lijntje" viewBox="0 0 60 20"></svg>'; const lo = Math.min(...L, .7), hi = Math.max(...L, 1.3), y = (v: number) => (18 - (v - lo) / (hi - lo) * 16).toFixed(1); return `<svg class="lijntje" viewBox="0 0 60 20" preserveAspectRatio="none"><path d="M0 ${y(1)}H60" class="nul"/><polyline points="${L.map((v, i) => `${(i / (L.length - 1) * 60).toFixed(1)},${y(v)}`).join(' ')}" class="${op ? 'op' : 'neer'}"/></svg>`; };
const G1 = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Verre waren staan er pas bij als er wat van in huis is geweest. */
const waren = (w: Wereld) => GOED_LIJST.filter(g => !isVerre(g) || w.voorraad[g] >= 1 || w.trend[g] !== 0);
function marktHtml(w: Wereld) {
  const m = w.mk, n = m.partij(), L = waren(w), duur = [...L].sort((a, b) => m.koers[b] - m.koers[a]).filter(g => m.koers[g] > 1.18).slice(0, 3), laag = [...L].sort((a, b) => m.koers[a] - m.koers[b]).filter(g => m.koers[g] < .82).slice(0, 3), noem = (G: Goed[]) => G.map(g => GOEDEREN[g].naam.toLowerCase()).join(', ');
  /** Waarom de prijs staat waar hij staat: onze eigen handel, of wat er in het land gebeurt. */
  const waarom = (g: Goed) => { const k = m.koers[g], d = m.doel[g]; return k < d * .8 ? 'we verkopen er veel van' : k > d * 1.25 ? 'we kopen er veel van' : Math.abs(k - 1) > .03 && (d > 1) === (k > 1) ? m.reden[g] : ''; };
  return `<p class="uitleg">Verkoop je veel van één ding, dan zakt de prijs. Schaarste, oorlog en het seizoen duwen hem weer omhoog.${duur.length ? ` <b class="op">Nu duur: ${noem(duur)}.</b>` : ''}${laag.length ? ` <b class="neer">Nu goedkoop: ${noem(laag)}.</b>` : ''}</p>${m.open ? '' : `<div class="let-op">${ic('halt')}<span>Zonder marktplein of haven komt er geen koopman langs.</span></div>`}
  <div class="koersen">${L.map(g => { const k = m.koers[g], op = k >= 1, v = w.voorraad[g], a = Math.min(n, Math.floor(v)), b = Math.min(n, Math.floor(w.stat.opslag - v)), pk = m.waarde(g, b, true), dV = !m.open || a < 1, dK = !m.open || b < 1 || w.goud < pk; return `<div class="koersrij">${ic(g)}<span class="wat">${GOEDEREN[g].naam}<small>${getal(v)} in huis</small>${waarom(g) ? `<small class="reden">${waarom(g)}</small>` : ''}</span>${lijntje([...m.loop[g], k], op)}<span class="pr"><b>${G1.format(m.prijs(g))}</b><small class="${k > 1.04 ? 'op' : k < .96 ? 'neer' : ''}">${k > 1.04 ? '▲' : k < .96 ? '▼' : ''} ${Math.round(k * 100)}%</small></span><button data-do="markt:verkoop:${g}"${dV ? ' disabled' : ''}><b>Verkoop ${a || n}</b><small>+${getal(m.waarde(g, a || n))}</small></button><button data-do="markt:koop:${g}"${dK ? ' disabled' : ''}><b>Koop ${b > 0 ? b : n}</b><small>−${getal(b > 0 ? pk : m.waarde(g, n, true))}</small></button></div>`; }).join('')}</div>`;
}
export function economiePaneel(w: Wereld, r: Rijk, tab: EcoTab = 'kas') {
  const T = tabs('etab', tab, [['kas', 'Schatkist'], ['markt', 'Markt'], ['voorraad', 'Voorraad'], ['onderweg', 'Onderweg'], ['tijden', r.cj.crisis ? 'Tijden <i class="nieuwstip"></i>' : 'Tijden']]); if (tab === 'tijden') return T + tijdenHtml(r); if (tab === 'markt') return T + marktHtml(w); if (tab === 'onderweg') return T + handelHtml(r);
  const m = w.vorigeMaand, post = (o: Record<string, number>, s: number) => Object.entries(o).filter(([, v]) => v >= .5).sort((a, b) => b[1] - a[1]).map(([k, v]) => rij('', k, plus(v * s))).join('') || '<div class="leeg">De eerste maandafrekening volgt.</div>'; const inn = som(m.in), uit = som(m.uit), h = w.historie.slice(-60);
  if (tab === 'voorraad') return `${T}<h4>Vanzelf handelen <small>opslag ${getal(w.stat.opslag)} per soort</small></h4><p class="uitleg">Links de ondergrens, rechts de bovengrens. Wat erboven ligt gaat naar de markt en de haven, wat eronder zakt kopen ze bij. Is een prijs te slecht, dan wachten ze.</p>
  <div class="goederen">${waren(w).map(g => { const q = w.handel[g], v = w.voorraad[g]; return `<div class="waar${q.aan ? '' : ' dicht'}">${ic(g)}<span>${GOEDEREN[g].naam}<small>${plus(w.trend[g])} /mnd</small></span><b>${getal(v)}</b><div class="grens min"><button data-do="handel:${g}:min:-1" aria-label="Ondergrens lager">−</button><i>${getal(q.min)}</i><button data-do="handel:${g}:min:1" aria-label="Ondergrens hoger">+</button></div><div class="grens max"><button data-do="handel:${g}:max:-1" aria-label="Bovengrens lager">−</button><i>${getal(q.max)}</i><button data-do="handel:${g}:max:1" aria-label="Bovengrens hoger">+</button></div><button class="schuif${q.aan ? ' aan' : ''}" data-do="handel:${g}:aan" aria-label="Handel in ${GOEDEREN[g].naam}"></button></div>`; }).join('')}</div>`;
  return `${T}<div class="groot-getal">${ic('goud', 'groot')}<b>${getal(w.goud)}</b><span>${plus(inn - uit)} per maand</span></div>${grafiek(h.map(q => q.goud), '#d9b56a', 300, 60, 'schatkist')}
  ${keuze('Belasting', 'beleid:belasting', w.beleid.belasting, [[.6, 'Laag'], [1, 'Gewoon'], [1.4, 'Hoog'], [1.8, 'Zwaar']])}${keuze('Huren', 'beleid:huur', w.beleid.huur, [[.7, 'Laag'], [1, 'Gewoon'], [1.35, 'Hoog']])}${keuze('Rantsoen', 'beleid:rantsoen', w.beleid.rantsoen, [[.7, 'Karig'], [1, 'Gewoon'], [1.3, 'Royaal']])}${keuze('Smeden', 'beleid:smeden', w.beleid.smeden, [[0, 'Ploegen'], [.3, 'Gemengd'], [.7, 'Vooral wapens'], [1, 'Wapens']])}${keuze('Feesten', 'beleid:feest', w.beleid.feest, [[0, 'Geen'], [1, 'Markten'], [2, 'Groots']])}${keuze('Het hof', 'beleid:hof', w.beleid.hof, HOFSTIJL.map((q, i) => [i, q.naam] as [number, string]))}<p class="uitleg klein">${HOFSTIJL[w.beleid.hof].tekst}</p>
  <div class="twee"><div><h4>Inkomsten <small>${getal(inn)}</small></h4>${post(m.in, 1)}</div><div><h4>Uitgaven <small>${getal(uit)}</small></h4>${post(m.uit, -1)}</div></div>${w.hofstaat() > 1 ? `<p class="uitleg">Hoe rijker de kroon, hoe grootser het hof. Van wat er gemiddeld boven ${getal(w.hofvrij())} goud per maand binnenkomt, gaat nu ${Math.round(w.hofdeel() * 100)}% naar gevolg, gasten en geschenken. Een volle schatkist trekt meer gasten.${w.hoflek() > 1 ? ` Er ligt nu meer dan ${getal(w.hofvrij() * 4.2)} goud: daarvan gaat elke maand ${getal(w.hoflek())} extra op aan feesten en leningen.` : ''}</p>` : ''}`;
}

export { diplomatiePaneel } from './raadpaneel';

// ─── Selectie ───
/** Wat er aan de grote gebouwen verandert, per stijl. */
const MONUMENT: Partial<Record<GebouwType, string[]>> = {
  kapel: ['Een klein kerkje van breuksteen', 'Baksteen met een trapgevel en een dakruiter', 'Baksteen met een klokgevel en een klein koepeltje', 'Een zuilenportaal en een kleine witte spits'], kerk: ['Breuksteen met een stenen spits', 'Baksteen, met een toren die in een uispits eindigt', 'Hoge boogramen en een witte toren van tempeltjes', 'Baksteen, met een wit tempelfront onder een slanke spits'],
  kathedraal: ['Gotisch: luchtbogen en twee torens', 'Het gotische schip kreeg een grote ribkoepel', 'Barok, met een koepel op een kring van zuilen', 'Een zuilenfront en een koperen koepel'], raadhuis: ['Natuursteen met een belfort', 'Trapgevels, wapens en een klokkentoren', 'Baksteen met witte pilasters en een koepel', 'Een zuilenportaal en een uurwerktoren'], universiteit: ['Een gesloten hof met een poorttoren', 'Vier vleugels met ronde hoektorens', 'Vier lage vleugels onder een koepel', 'Lange vleugels van baksteen met een klokkentoren'],
  kazerne: ['Breuksteen met een weertoren', 'Baksteen met trapgevels', 'Schuiframen en kanonnen op het plein', 'Een lange kazerne met kanonnen op het plein'], wachttoren: ['Een weertoren met kantelen', 'Een bakstenen toren met geschut', 'Een uitkijk onder een koepel', 'Een seinmast geeft berichten door van toren tot toren'], haven: ['Een houten kade met pakhuizen', 'Bakstenen pakhuizen aan de kade', 'Statige pakhuizen aan de kade', 'Grote pakhuizen voor de vaart overzee'],
  kasteel: ['Dikke muren en hoge torens', 'Een slot met uispitsen, achter muren die geschut verdragen', 'Een paleis met een voorhof, omringd door bastions', 'Een paleis met zuilen; de wal is vooral nog om op te wandelen'],
};
/** In welke stijl het gebouwd is, en of er een nieuwe gevel aan komt. */
function stijlHtml(w: Wereld, g: Gebouw) { if (!wisselt(g) || g.staat === 'bouw') return ''; const s = stijlVan(g, w.stijl), T = MONUMENT[g.type]; return `<div class="rij" title="${T ? T[s] : STIJLTEKST[s]}">${ic('steen')}<span>Bouwstijl</span><b>${STIJLEN[s]}</b></div>${inSteigers(g, w.stijl, w.stijlDoel) ? '<p class="uitleg">Staat in de steigers: volgende maand is de nieuwe gevel klaar.</p>' : T ? `<p class="uitleg">${T[s]}.</p>` : s ? '<p class="uitleg">Steen en pannen: hier slaat brand half zo vaak toe als in hout en riet.</p>' : ''}`; }
const STAAT: Record<Gebouw['staat'], string> = { bouw: 'In aanbouw', klaar: 'In bedrijf', brand: 'Staat in brand!', leeg: 'Verlaten', bezet: 'In handen van de vijand' };
export function gebouwPaneel(w: Wereld, r: Rijk, g: Gebouw, P: Plaatjes) {
  const T = info(g.type), S = STANDEN[g.stand], huis = g.type === 'huis', kas = g.type === 'kasteel', naam = huis ? S.naam : kas ? w.burchtKosten(g.stand).naam : T.naam, foto = P.gebouw(g, w.stijl), str = [...w.net.wegen.values()].find(q => q.a === g.knoop || q.b === g.knoop)?.naam ?? (g.langs ? 'Rijksweg' : 'Zonder weg'); let h = `<header>${foto ? `<img src="${foto}" alt="">` : `<div class="geenfoto">${ic(huis ? 'huis' : g.type, 'groot')}</div>`}<div><h3>${naam}</h3><small>${huis && g.bewoners ? `${gezinNaam(w, g.id)} · ` : ''}${str}</small><em class="${g.staat === 'brand' ? 'slecht' : g.staat === 'klaar' ? 'goed' : 'let'}">${huis && g.staat === 'klaar' ? (g.bewoners ? 'Bewoond' : 'Staat leeg') : g.type === 'fort' && g.staat === 'bezet' ? `Van ${r.huizen[Math.max(0, r.f.heer(g))].naam}` : STAAT[g.staat]}</em></div><button class="sluit" data-do="sluitkeus" aria-label="Sluiten">${ic('nee')}</button></header>`;
  if (g.staat === 'bouw') h += `<div class="bouwt"><span>Bouw vordert</span><b>${pct(g.voortgang)}</b>${balk(g.voortgang, 'goudbalk')}<small>Nog ongeveer ${duur(w.bouwtijdOver(g))}</small></div>`;
  if (huis) h += gezinHtml(w, g);
  else {
    if (g.staat === 'klaar') { const o = opdrachtKaart(w, r, g); if (o) h += o + '<h4>Het gebouw</h4>'; }
    if (g.type === 'fort' && g.staat !== 'bouw') h += fortHtml(r, g); h += landHtml(w, g); if (g.staat === 'klaar' && T.werk) h += werkplekHtml(w, g); h += aderHtml(w, g); if (T.plek) h += rij('rijk', `Ligging: ${T.plekUitleg?.toLowerCase()}`, pct(g.plek)); const v = Object.entries(T.vraagt ?? {}), m = Object.entries(T.maakt ?? {}).filter(q => q[1]); if (v.length || m.length) h += `<div class="keten">${v.map(([k, n]) => `<span>${ic(k)}${getal(n! * g.rendement)}</span>`).join('')}${v.length ? '<u>→</u>' : ''}${m.map(([k, n]) => `<span class="uit">${ic(k)}${getal(n! * g.rendement)} ${GOEDEREN[k as Goed].naam.toLowerCase()}</span>`).join('')}<small>per maand</small></div>`; if (v.length && g.aanvoer < .7 && g.staat === 'klaar') h += `<div class="let-op">${ic('drukte')} Te weinig aanvoer van ${v.map(q => GOEDEREN[q[0] as Goed].naam.toLowerCase()).join(' en ')}.</div>`;
    if (T.dekt) h += rij(T.dekt.soort, `${DEKKINGEN[T.dekt.soort].naam} voor`, `${getal(T.dekt.cap)} mensen`); if (T.soldaten || kas) h += rij('leger', 'Plaats voor soldaten', getal(kas ? 80 + g.stand * 160 : T.soldaten!)); if (T.pakhuis) h += rij('pakhuis', 'Opslag', `+${getal(T.pakhuis)}`); if (g.staat !== 'bezet') h += rij('belasting', 'Onderhoud', `${T.onderhoud} goud /mnd`); if (!g.knoop && !g.langs && T.groep !== 'burcht') h += `<div class="let-op">${ic('wegen')} Geen weg in de buurt: werkers en waren komen traag aan.</div>`; h += `<p class="uitleg">${T.uitleg}</p>`; if (AMBACHTEN.includes(g.type)) h += '<p class="uitleg">Verschijnt vanzelf op ambachtskavels als de stad erom vraagt.</p>';
    if (kas && g.stand < 2 && g.staat === 'klaar') { const k = w.burchtKosten(g.stand + 1), f = w.heeft(k.goud, k.mat); h += `<div class="uitbreiden"><b>Uitbreiden tot ${k.naam}</b><small>${getal(k.goud)} goud · ${Object.entries(k.mat).map(([q, n]) => `${getal(n!)} ${GOEDEREN[q as Goed].naam.toLowerCase()}`).join(' · ')}</small>${knop('burcht', `${ic('kasteel')} Laat bouwen`, 'goud', f)}</div>`; } }
  if (g.staat === 'bezet') return h + stijlHtml(w, g); h += stijlHtml(w, g) + gevelKeuze(w, g, P); if (!kas) h += `<div class="knoppen">${knop(`sloop:${g.id}`, `${ic('sloop')} Slopen`, 'rood')}</div>`; return h;
}
export function loperPaneel(w: Wereld, l: Loper, d: { naam: string; regel: string }, volgt: boolean) {
  if (l.burger && w.burgers.huis[l.burger]) return persoonHtml(w, l.burger, l.naar, volgt, true); return `<header><div class="geenfoto">${ic(l.soort === 'kar' || l.soort === 'koets' ? 'drukte' : l.soort === 'ruiter' ? 'ruiters' : 'persoon', 'groot')}</div><div><h3>${d.naam}</h3><small>${d.regel}</small></div><button class="sluit" data-do="sluitkeus" aria-label="Sluiten">${ic('nee')}</button></header><div class="knoppen">${knop('volg', `${ic('oog')} ${volgt ? 'Laat los' : 'Volgen'}`, 'goud')}</div>`;
}
/** Wat je op straat ziet, en waar het vandaan komt. */
export const tafereelKaart = (t: Tafereel) => `<header><div class="geenfoto">${ic(t.icoon, 'groot')}</div><div><h3>${t.kop}</h3><small>Op straat</small></div><button class="sluit" data-do="sluitkeus" aria-label="Sluiten">${ic('nee')}</button></header><p class="uitleg">${t.tekst}</p>${t.doe ? `<div class="knoppen">${knop(t.doe, t.knop ?? 'Bekijk', 'goud')}</div>` : ''}`;
export { heeftDek, MAANDEN };
