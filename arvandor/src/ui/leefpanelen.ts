import { KUSTEN } from '../simulatie/verreis';
import { GOEDEREN, Goed } from '../core/goederen';
import { TOLNAAM, WAREN, type Konvooi } from '../simulatie/handel';
import type { Leger } from '../simulatie/oorlog';
import type { Huis, Provincie, Rijk } from '../simulatie/rijk';
import type { Reden } from '../simulatie/staatkunde';
import { balk, duur, getal, ic, pct, schild, veilig } from './basis';

// ════════════════════════════════════════════════════════════════════════════════════
// HET LEVENDE RIJK UITGELEGD: redenen, voorraden, wagens onderweg, handelspartners en proviand
// Elk getal op de landkaart is hier na te lezen: waar het vandaan komt en wat je eraan kunt doen.
// ════════════════════════════════════════════════════════════════════════════════════
/** De lagen van de landkaart. */
export const KAARTLAGEN = [['rijk', 'rijk', 'Rijken'], ['handel', 'drukte', 'Handel'], ['voorraad', 'graan', 'Eten'], ['trouw', 'humeur', 'Trouw'], ['band', 'duif', 'Banden'], ['toen', 'klok', 'Vroeger']] as const;
export type Kaartlaag = (typeof KAARTLAGEN)[number][0];
/** Groen, geel, rood: 1 is goed. */
export function tint(f: number) { const v = Math.round(Math.max(0, Math.min(1, f)) * 20) / 20, K = [[158, 52, 38], [196, 142, 52], [92, 138, 70]], i = v < .5 ? 0 : 1, t = v * 2 - i, a = K[i], b = K[i + 1]; return `rgb(${a.map((q, n) => Math.round(q + (b[n] - q) * t)).join(',')})`; }
export const LEGENDA: Record<Kaartlaag, string> = { toen: 'Sleep over de grafiek om door de jaren te reizen. Hoe groter de stip, hoe meer mensen er woonden.', rijk: 'Wie waar regeert. De stipjes zijn wagens en schepen die nu onderweg zijn.', handel: 'Hoe dikker de lijn, hoe meer er langs ging. Tik op een wagen of een schip om te zien wat het vervoert.', voorraad: 'Groen heeft voor maanden eten, rood lijdt gebrek. Kijk welke weg erheen dicht is.', trouw: 'Groen is trouw, rood staat op de rand van opstand.', band: 'Hoe elk huis over ons denkt. Lijnen tonen wie met wie vecht of een verdrag heeft.' };
const rij = (n: string, l: string, w: string, x = '') => `<div class="rij">${ic(n)}<span>${l}</span>${x}<b>${w}</b></div>`;
/** Redenen, met de zwaarste vooraan. Positief is slecht bij onrust en goed bij een band. */
export const redenLijst = (R: Reden[], goedIsPlus: boolean) => `<div class="redenen">${R.map(q => `<i class="${(q.n > 0) === goedIsPlus ? 'goed' : 'slecht'}"><span>${veilig(q.tekst)}</span><b>${q.n > 0 ? '+' : '−'}${Math.abs(q.n)}</b></i>`).join('')}</div>`;
const waarnaam = (g: Goed) => GOEDEREN[g].naam;

/** Naam van de verre kust waar een vloot heen gaat of vandaan komt; null bij gewone ritten. */
function verreKust(r: Rijk, k: Konvooi): string | null { if (k.soort !== 'verre') return null; const o = r.vr.reizen.find(q => q.konvooi === k.id); return o ? r.vr.weet[o.kust] === 2 ? KUSTEN[o.kust].naam : 'een onbekende kust' : 'een post overzee'; }
/** Eén rit in één regel; tikken brengt je erheen. */
export function ritRegel(r: Rijk, k: Konvooi, uit = -1) {
  const P = r.prov, h = r.huizen[k.huis], heen = k.soort === 'verre' ? !k.terug : k.van === uit, ver = verreKust(r, k); return `<button class="regel dun rit" data-do="konvooi:${k.id}">${ic(k.zee ? 'schip' : 'drukte')}<span>${heen ? 'naar' : 'uit'} ${ver ?? P[heen ? k.naar : k.van].naam}<small>${r.h.lading(k.goud, k.n, k.g)}${k.wacht > 0 ? ' · <em class="slecht">staat stil</em>' : ''}</small></span><b><i class="vlek" style="background:${h.kleur}"></i>${duur(r.h.nog(k) / 10)}</b></button>`;
}
/** Voorraad van een streek, in maanden. */
function schuren(r: Rijk, p: Provincie) {
  const h = r.h, n = h.nodig(p), v = h.h[p.id].v, m = h.maakt(p); return `<div class="schuren">${WAREN.filter(g => n[g] > .2 || m[g] > .2 || v[g] > 2).map(g => { const mnd = g === 'vis' ? 9 : h.maanden(p, g), d = m[g] - n[g]; return `<div title="${waarnaam(g)}: maakt ${getal(m[g])}, gebruikt ${getal(n[g])} per maand">${ic(g)}<b>${getal(v[g])}</b>${balk(Math.min(1, mnd / 3))}<small class="${d >= 0 ? 'op' : 'neer'}">${d >= 0 ? '+' : '−'}${getal(Math.abs(d))}</small></div>`; }).join('')}</div>`;
}
/** Wat er in deze streek speelt, in één zin. */
export function kernzin(r: Rijk, p: Provincie): [string, string] | null {
  const H = r.h.h[p.id], B = r.o.belegeraars(p); if (r.huizen[p.eigenaar]?.opstand) return ['De boeren regeren hier zelf. Ze handelen met niemand tot er een vorst komt die ze vertrouwen.', 'let']; if (H.opstand) return ['Opstandelingen staan voor de poort. Zonder leger valt de streek in hun handen.', 'slecht']; if (B.length) return [`Omsingeld door ${r.huizen[B[0].huis].naam}: er komt geen wagen meer in of uit.`, 'slecht']; if (H.eten < .55) return ['Er is honger. Kijk of de wegen open zijn en of er ergens graan over is.', 'slecht']; if (p.onrust >= 45) return [r.st.kern(p), 'slecht']; if (H.gevuld < .5) return ['De markt is halfleeg. Ambachten staan stil door gebrek aan grondstoffen.', 'let']; if (p.welvaart > .75 && p.onrust < 12) return ['Het gaat hier goed: volle schuren en een trouw volk.', 'goed']; return null;
}
/** Het hele leven van een streek: volk, belasting, schuren en verkeer. */
export function streekHtml(r: Rijk, p: Provincie, ons: boolean) {
  const H = r.h.h[p.id], d = r.st.doel(p), rich = d > p.onrust + 3 ? `<em class="neer">stijgt naar ${Math.round(d)}%</em>` : d < p.onrust - 3 ? `<em class="op">zakt naar ${Math.round(d)}%</em>` : '', z = kernzin(r, p), R = r.st.redenen(p), K = r.h.konvooien.filter(k => k.van === p.id || k.naar === p.id).sort((a, b) => r.h.nog(a) - r.h.nog(b)), vrij = !!r.huizen[p.eigenaar]?.opstand;
  return `${z ? `<div class="kern ${z[1]}">${z[0]}</div>` : ''}<h4>Het volk <small>${vrij ? 'vrij' : r.st.trouw(p).toLowerCase()}</small></h4>${rij('humeur', `Onrust ${rich}`, `${Math.round(p.onrust)}%`)}${redenLijst(R, false)}${ons ? `<div class="keuze"><span>Belasting</span><div class="segment">${TOLNAAM.map((t, i) => `<button data-do="tol:${p.id}:${i}" class="${H.tol === i ? 'aan' : ''}">${t}</button>`).join('')}</div></div>` : ''}${vrij ? verzoenKnop(r, p) : ''}
  <h4>De schuren <small>balk is drie maanden</small></h4>${schuren(r, p)}${rij('goud', ons ? 'Klaar voor de volgende wagen' : 'In de schatkist', getal(H.kist))}
  <h4>Onderweg <small>${K.length ? `${K.length} ${K.length > 1 ? 'ritten' : 'rit'}` : 'niets'}</small></h4>${K.slice(0, 4).map(k => ritRegel(r, k, p.id)).join('') || '<div class="leeg">Er komt nu niets en er gaat niets weg.</div>'}`;
}
function verzoenKnop(r: Rijk, p: Provincie) { const k = r.st.prijsVrede(p), mag = r.h.h[p.id].heer === 0 || p.buren.some(b => r.prov[b].eigenaar === 0), arm = r.w.goud < k, strijd = r.o.strijden.some(s => s.prov === p.id); return `<button class="kn goud breed" data-do="verzoen:${p.id}"${!mag || arm || strijd ? ` disabled title="${!mag ? 'Deze streek grenst niet aan ons land' : strijd ? 'Er wordt gevochten' : 'Te weinig goud'}"` : ''}>${ic('duif')} Verzoen je met de boeren <small>${getal(k)} goud</small></button><p class="uitleg">Dan leggen ze de wapens neer en hoort de streek bij ons, met lichte belasting. Veroveren kan ook, maar dat vergeten ze niet.</p>`; }

/** Kaartje van een gekozen wagen of schip. */
export function konvooiKaart(r: Rijk, k: Konvooi, volgt: boolean) {
  const h = r.huizen[k.huis], P = r.prov, l = k.leger ? r.o.legers.find(q => q.id === k.leger) : null, soort = k.soort === 'proviand' ? 'Proviandwagen' : k.soort === 'levering' ? k.goud ? 'Belastingwagen' : 'Voorraadwagen' : k.soort === 'verre' ? k.terug ? 'Retourvloot' : 'Vloot naar verre kusten' : k.soort === 'reis' ? k.zee ? 'Handelsreiziger op zee' : 'Handelsreiziger' : k.zee ? 'Koopvaarder' : 'Karavaan', gevaar = r.o.legers.some(q => q.vloot === k.zee && r.o.isVijand(q.huis, k.huis) && [k.hier, k.pad[0]].includes(q.prov)); return `<header class="metschild">${schild(h.kleur, h.teken, 'groot')}<div><h3>${soort}</h3><small>van ${h.naam}</small></div><button class="sluit" data-do="sluitkeus" aria-label="Sluiten">${ic('nee')}</button></header>${k.n ? rij(k.g!, 'Lading', `${getal(k.n)} ${waarnaam(k.g!).toLowerCase()}`) : ''}${k.goud >= 1 ? rij('goud', k.soort === 'levering' ? 'Belasting aan boord' : 'Goud aan boord', getal(k.goud)) : ''}${k.prijs >= 1 ? rij('waarde', 'Betaald bij aankomst', `${getal(k.prijs)} goud`) : ''}${(k.schepen ?? 0) > 1 ? rij('schip', 'Schepen', getal(k.schepen!)) : ''}${rij('kasteel', 'Vertrok uit', k.soort === 'verre' && k.terug ? verreKust(r, k)! : P[k.van].naam)}${rij('vlag', 'Op weg naar', l ? veilig(l.naam) : k.soort === 'verre' && !k.terug ? verreKust(r, k)! : P[k.naar].naam)}${rij('klok', 'Nog', duur(r.h.nog(k) / 10))}<p class="uitleg">${k.wacht > 0 ? '<em class="slecht">Staat stil: de weg is dicht.</em> ' : ''}${gevaar ? '<em class="slecht">Er is een vijand in de buurt van deze route.</em> ' : ''}${k.huis === 0 ? 'Een leger naast de weg of een vloot op de route houdt rovers weg.' : r.o.isVijand(0, k.huis) ? 'Van de vijand: een leger langs deze weg neemt de lading als buit.' : 'Komt deze reis niet aan, dan voelen beide kanten het.'}</p><div class="knoppen"><button class="kn goud" data-do="volgkonvooi:${k.id}">${ic('oog')} ${volgt ? 'Laat los' : 'Volgen'}</button><button class="kn" data-do="gaprov:${k.naar}">${ic('rijk')} ${P[k.naar].naam}</button></div>`;
}

/** Wat een huis aan ons bindt of van ons wegdrijft. */
export function bandHtml(r: Rijk, h: Huis) {
  const a = r.h.aandeel(h.id, 0), b = r.h.aandeel(0, h.id), d = r.st.bandDoel(h), n = Math.round(h.relatie), dicht = r.h.waaromNiet(0, h.id); return `<div class="banden"><p>Band <b>${n}</b>${d > n + 3 ? ` <em class="op">groeit naar ${Math.round(d)}</em>` : d < n - 3 ? ` <em class="neer">zakt naar ${Math.round(d)}</em>` : ''}${a >= .02 || b >= .02 ? ` · ${pct(a)} van hun handel loopt via ons, ${pct(b)} van de onze via hen` : ''}${!dicht && r.h.geenWeg.has(h.id) ? ' · <em class="neer">hun kooplui vinden geen open weg naar ons</em>' : ''}${dicht && h.band !== 'oorlog' ? ` · <em class="neer">geen handel: ${dicht}</em>` : ''}</p>${redenLijst(r.st.band(h), true)}</div>`;
}
/** De handel van het hele rijk voor het economiepaneel. */
export function handelHtml(r: Rijk) {
  const K = r.h.konvooien, ons = K.filter(k => k.huis === 0 || k.naar === r.thuis.id || k.van === r.thuis.id).sort((a, b) => r.h.nog(a) - r.h.nog(b)), goud = ons.filter(k => k.soort === 'levering' && k.huis === 0).reduce((s, k) => s + k.goud, 0), D = r.vorsten().filter(h => r.landen(h.id).length).map(h => ({ h, a: r.h.aandeel(0, h.id), b: r.h.aandeel(h.id, 0) })).sort((a, b) => b.a - a.a); return `<h4>Onderweg voor ons <small>${ons.length} ritten${goud ? `, ${getal(goud)} goud belasting` : ''}</small></h4><p class="uitleg">Belasting en waren tellen pas mee als de wagen aankomt. Vijanden langs de weg roven ze leeg; oorlog en embargo's sluiten grenzen.</p><div class="ritten">${ons.slice(0, 6).map(k => ritRegel(r, k, r.thuis.id)).join('') || '<div class="leeg">Er is nu niets onderweg.</div>'}</div>
  <h4>Handelspartners <small>deel van de handel</small></h4>${D.map(({ h, a, b }) => { const d = r.h.waaromNiet(0, h.id); return `<div class="regel dun">${schild(h.kleur, h.teken)}<span>${h.naam}<small>${d ? `<em class="slecht">Grens dicht: ${d}</em>` : h.band === 'handel' || h.band === 'verbond' ? 'Kooplui reizen heen en weer' : 'Koopt en verkoopt zonder verdrag'}</small></span>${balk(Math.min(1, a * 1.6), 'goudbalk')}<b title="Van hun handel loopt ${pct(b)} via ons">${pct(a)}</b></div>`; }).join('')}<div class="knoppen"><button class="kn" data-do="kaartlaag:handel">${ic('drukte')} Toon handel op de kaart</button></div>`;
}
/** Hoe lang een leger nog te eten heeft, en waar het vandaan komt. */
export function proviandHtml(r: Rijk, l: Leger) {
  const m = l.mond ?? 3, M = r.pv.max(l), b = r.pv.bron(l), w = r.h.konvooien.find(k => k.leger === l.id), t = m <= 0 ? '<em class="slecht">Lijdt honger: de moed zakt en er lopen mannen weg.</em>' : b.soort === 'eigen' ? `Eet uit de schuren van ${b.p!.naam}` : b.soort === 'haven' ? `Bevoorraad vanuit ${b.p!.naam}` : b.soort === 'roof' ? r.h.ligt(b.p!.id, 'graan') + r.h.ligt(b.p!.id, 'vis') > 3 ? `Plundert de schuren van ${b.p!.naam}` : `De schuren van ${b.p!.naam} zijn leeg` : l.vloot ? 'Vaart op eigen voorraad' : 'Leeft van de eigen wagens'; const nood = m < 1.4 ? ' nood' : ''; return `<div class="rij mond${nood}">${ic('brood')}<span>Proviand</span>${balk(m / M)}<b>${m <= 0 ? 'op' : m < 1 ? `${Math.round(m * 30)} dgn` : `${m.toFixed(1).replace('.', ',')} mnd`}</b></div><p class="proviand${nood}">${t}${w ? `. <button class="link" data-do="konvooi:${w.id}">Wagen onderweg uit ${r.prov[w.van].naam}</button>` : ''}</p>`;
}
