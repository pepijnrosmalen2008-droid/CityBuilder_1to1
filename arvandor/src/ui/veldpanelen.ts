import { eenheid, troepTel } from '../core/eenheden';
import { Gebouw, info } from '../core/gebouwen';
import { GOEDEREN } from '../core/goederen';
import { VOLKEN, VOLKLIJST, Volk } from '../core/volk';
import { Erts, ERTSNAAM, soortVan } from '../simulatie/grond';
import { LADDERS, Post } from '../simulatie/forten';
import type { Leger } from '../simulatie/oorlog';
import type { Provincie, Rijk } from '../simulatie/rijk';
import { Schatting, SPION } from '../simulatie/zicht';
import type { Wereld } from '../simulatie/wereld';
import { balk, duur, getal, ic, knop, pct, prijs, rij, schild, veilig } from './basis';

// ════════════════════════════════════════════════════════════════════════════════════
// HET VELD: afkomst kiezen, forten, aders en wat we van anderen weten
// ════════════════════════════════════════════════════════════════════════════════════

// ─── Afkomst ───
const eigenRij = (i: string, naam: string, uitleg: string) => `<div class="eigen">${ic(i, 'groot')}<div><b>${naam}</b><small>${uitleg}</small></div></div>`;
/** Zes volken om uit te kiezen, met wat ze goed kunnen. */
export function volkKies(v: Volk) { const V = VOLKEN[v]; return `<div class="volken" role="group" aria-label="Volk">${VOLKLIJST.map(k => `<button data-n="volk:${k}" class="${k === v ? 'aan' : ''}">${ic(VOLKEN[k].icoon)}<span>${VOLKEN[k].naam}</span></button>`).join('')}</div><div class="volkinfo"><p>${V.tekst}</p><div class="plus">${V.plus.map(p => `<span>${ic('ja')}${p}</span>`).join('')}</div>${eigenRij('e-' + V.eenheid, eenheid(V.eenheid).naam, eenheid(V.eenheid).uitleg)}${eigenRij(V.gebouw, info(V.gebouw).naam, info(V.gebouw).uitleg)}</div>`; }
/** Waar we vandaan komen en wat we van anderen leerden. */
export function volkHtml(r: Rijk) { const a = r.af, V = VOLKEN[a.volk[0]]; return `<h4>Waar we vandaan komen</h4><div class="volkinfo kort"><p><b>${V.naam}.</b> ${V.tekst}</p><div class="plus">${V.plus.map(p => `<span>${ic('ja')}${p}</span>`).join('')}</div>${eigenRij('e-' + V.eenheid, eenheid(V.eenheid).naam, 'Alleen wij leiden ze op')}${eigenRij(V.gebouw, info(V.gebouw).naam, r.w.lijstGebouwen.some(g => g.type === V.gebouw && g.staat === 'klaar') ? 'Staat in onze stad' : 'Nog niet gebouwd')}${a.geleerd.map(v => `<p>${ic(VOLKEN[v].icoon)} Geleerd van de ${VOLKEN[v].mensen}: ${eenheid(VOLKEN[v].eenheid).naam.toLowerCase()} en ${info(VOLKEN[v].gebouw).naam.toLowerCase()}.</p>`).join('')}</div>`; }
/** Eén regel over een ander huis. */
export const volkRegel = (r: Rijk, h: number) => { const v = r.af.van(h); return v ? `<small class="volkr" title="${VOLKEN[v].plus.join(', ')}">${ic(VOLKEN[v].icoon)}${VOLKEN[v].mensen}, bekend om hun ${eenheid(VOLKEN[v].eenheid).naam.toLowerCase()}</small>` : ''; };

// ─── Wat we weten ───
/** Kans in woorden: één getal als we het zien, anders van en tot. */
export const kansTekst = (k: { van: number; tot: number; zeker: boolean }) => k.zeker ? `kans ${pct((k.van + k.tot) / 2)}` : `kans ${Math.round(k.van * 100)} tot ${pct(k.tot)}`;
export const schatTekst = (s: Schatting) => s.zeker || s.van === s.tot ? getal(s.van) : `${getal(s.van)} tot ${getal(s.tot)}`;
/** Hoe oud ons laatste bericht uit deze streek is. */
export function weetHtml(r: Rijk, p: Provincie) { const s = r.z.stand(p); if (p.zee || s === 2) return ''; const m = r.z.schat(p).maanden; return `<div class="weet">${ic('mist')}<span>${m === null ? 'Hier waren we nog nooit. Dit zijn geruchten.' : m < 1 ? 'Bericht van deze maand.' : `Laatste bericht: ${m === 1 ? 'een maand' : `${m} maanden`} geleden.`} Verkenners, een gezant of een wachttoren aan de grens weten meer.</span></div>`; }

// ─── Forten ───
/** Kunnen we de wallen nu zien? */
const zienFort = (r: Rijk, q: Post) => !q.huis || r.z.zietPlek(q.g.x, q.g.z);
const wachtTekst = (r: Rijk, q: Post) => zienFort(r, q) ? `${Math.round(q.f.wacht)} van ${r.f.max(q.huis)}` : `hooguit ${r.f.max(q.huis)}`;
/** Een fort, van ons of van een ander. */
export function fortHtml(r: Rijk, g: Gebouw): string {
  const q = r.f.van(g.id); if (!q) return ''; const f = r.f, ons = !q.huis, vij = !ons && r.o.isVijand(0, q.huis), L = f.omheen(g.id), H = r.huizen[Math.max(0, q.huis)], P = f.prov(g), v = f.vooruit(q); let h = ons ? '' : `<div class="rij">${schild(H.kleur, H.teken)}<span>Van ${H.naam}</span><b>${vij ? '<em class="slecht">Vijand</em>' : r.o.isVriend(0, q.huis) ? 'Vriend' : 'Vrede'}</b></div>`;
  if (!f.staat(q)) return h + `<div class="let-op">${ic('fort')}<span>${ons ? 'De wallen zijn geslecht. De metselaars repareren het elke maand een stuk, en daarna komt er weer een wacht.' : 'De wallen zijn geslecht. Voorlopig houdt dit fort niemand tegen.'}</span></div>`;
  h += rij('schild', 'Op de wallen', wachtTekst(r, q)) + `<div class="rij">${ic('muur')}<span>Muren</span>${balk(f.heel(g))}<b>${pct(f.heel(g))}</b></div>` + rij('brood', 'Eten voor', zienFort(r, q) ? `${q.f.brood.toFixed(1).replace('.', ',')} maanden` : 'onbekend') + rij('oog', 'Verspert de weg tot', `${getal(f.bereik(q.huis))} meter`);
  if (L.length) { const B = L[0].huis, sterk = L.reduce((s, l) => s + troepTel(l.troep), 0); h += `<div class="alarm klein">${ic('beleg')}<b>${B ? `${r.huizen[B].naam} ligt ervoor met ${getal(sterk)} man` : `Omsingeld door ${getal(sterk)} man van ons`}</b></div>${v.puin ? `<p class="uitleg">Over ongeveer ${v.puin} dagen ligt de muur in puin, over ${v.honger} dagen is het eten op.</p>` : `<p class="uitleg">Over ongeveer ${v.honger} dagen is het eten op.</p>`}`; if (!B) h += L.map(l => fortVoor(r, l, true)).join(''); }
  else if (vij) { const A = r.o.eigen().filter(l => !l.vloot && !l.los && !l.beleg && !r.z.spion(l)); h += A.length ? `<div class="knoppen">${A.slice(0, 3).map(l => knop(`fortheen:${l.id}:${g.id}`, `${ic('zwaard')} ${veilig(l.naam)} erop af`, 'rood', r.o.magNaar(l, g.x, g.z))).join('')}</div>` : '<p class="uitleg">Stuur er een leger heen om de weg vrij te maken.</p>'; }
  else if (ons) h += `<p class="uitleg">Een vijandelijk leger dat door ${P?.naam ?? 'deze streek'} trekt, komt hier niet zomaar langs. Verkenners glippen er altijd tussendoor.</p>`; return h;
}
/** Een leger van ons dat voor een fort staat: hoe nu verder? */
export function fortVoor(r: Rijk, l: Leger, metNaam = false): string {
  const q = l.voor && r.f.van(l.voor.f); if (!q) return r.f.afgesneden(l) ? `<div class="let-op">${ic('fort')}<span>Er staat een vijandelijk fort achter ons. Zolang het er staat, komen er geen wagens met eten.</span></div>` : ''; const v = r.f.vooruit(q), k = r.f.kans(l, q), klim = r.f.klim(l), nog = Math.max(0, Math.ceil(LADDERS - l.voor!.dagen)), g = r.f.glipverlies(l, q), n = troepTel(l.troep), om = r.sp.omweg(l);
  return `<div class="fortkeus"><b>${metNaam ? veilig(l.naam) : `${ic('fort')} Fort van ${r.huizen[Math.max(0, q.huis)].naam}`}</b>${metNaam ? '' : `<small>${wachtTekst(r, q)} man op de wallen, muren ${pct(r.f.heel(q.g))}</small>`}${klim > 0 ? `<small>De ladders zijn over ${nog === 1 ? 'een dag' : `${nog} dagen`} klaar. Nu bestormen kost meer mannen.</small>${balk(1 - klim, 'goudbalk')}` : ''}<div class="keuzes klein"><button data-do="fbestorm:${l.id}"><b>${ic('ladder')} Bestorm de wal</b><span>Kans ${pct(k)}</span></button><button data-do="fglip:${l.id}"><b>${ic('wind')} Glip erlangs</b><span>Kost ongeveer ${getal(n * g)} man, en er komt geen eten meer achteraan</span></button><button data-do="fomtrek:${l.id}" ${om ? '' : 'disabled'}><b>${ic('weg')} Trek eromheen</b><span>${om ? `${om.meter < 100 ? 'Bijna even ver' : `Ongeveer ${getal(Math.round(om.meter / 50) * 50)} meter om`}. Kost niemand, maar ook dan komt er geen eten meer achteraan` : 'Dit fort bewaakt de enige weg'}</span></button><button data-do="thuis"><b>${ic('vlucht')} Keer om</b><span>Terug naar huis</span></button></div><small>Of wacht af: ${v.puin ? `over ${v.puin} dagen is de muur stuk, ` : ''}over ${v.honger} dagen is het eten op.</small></div>`;
}

// ─── Aders ───
const SOORTICOON: Record<Erts, string> = { steen: 'steen', erts: 'ijzer', zilver: 'zilver' };
/** Hoeveel er nog in de grond zit, en wat je eraan kunt doen. */
export function aderHtml(w: Wereld, g: Gebouw): string {
  const G = w.gr, a = G.ader(g), s = soortVan(g.type); if (!a || !s || g.staat !== 'klaar') return ''; const f = a.over / a.vol, m = G.maanden(g), k = G.dieperKost(g), nee = G.magDieper(g), diep = g.diep ?? 0;
  return `${g.type === 'zilvermijn' ? rij('goud', 'Levert per maand', `${getal(G.zilver(g))} goud`) : ''}<h4>De ader${diep ? ` <small>${diep === 1 ? 'een keer' : `${diep} keer`} dieper gegraven</small>` : ''}</h4><div class="rij">${ic(SOORTICOON[s])}<span>Nog in de grond</span>${balk(Math.min(1, f * 1.4))}<b>${pct(Math.min(1, f))}</b></div>${rij('klok', a.over > 0 ? 'Leeg over ongeveer' : 'Leeg', a.over > 0 ? m > 60 ? `${Math.round(m / 12)} jaar` : `${m} maanden` : 'alleen nog gruis')}
  ${G.graaft(g) ? `<div class="bouwt"><span>De mannen graven dieper</span><small>Nog ${duur((g.graaft! - w.tel) / 10)}. Zolang komt er de helft uit.</small></div>` : f <= .6 || nee?.startsWith('Dieper') ? `<div class="uitbreiden"><b>${ic('zilvermijn')} Dieper graven</b><small>Weer jaren werk, maar beneden gebeuren meer ongelukken.</small>${prijs(k.goud, k.mat)}${knop(`dieper:${g.id}`, 'Graaf dieper', 'goud', nee)}${nee ? `<small>${nee}.</small>` : ''}</div>` : ''}${f < .5 ? ertszoeker(w, [s]) : ''}`;
}
/** Het land van een boer: hoeveel akkers of weiden erbij horen, hoe groot ze zijn en wat er gemiddeld van komt. */
export function landHtml(w: Wereld, g: Gebouw): string {
  const T = info(g.type); if (!T.akkers || !g.akkers) return ''; const n = g.akkers.length, wei = g.type === 'schaapskooi', een = wei ? 'weide' : 'akker', veel = wei ? 'weiden' : 'akkers', d = w.landDeel(g), K = ['graan', 'kool en bonen', 'braak', 'gerst'], L = wei ? '' : [...new Set(g.akkers.map(q => K[q.gewas]))].join(', ');
  return `<h4>Het land</h4>${n ? `<div class="rij">${ic('graan')}<span>${n} ${n === 1 ? een : veel}, samen ${w.hectare(g).toFixed(2).replace('.', ',')} ha</span>${balk(Math.min(1, d))}<b>${pct(d)}</b></div>${rij('klok', 'Met alle handen aan het werk', `${w.oogst(g).map(([k, m]) => `${getal(m)} ${GOEDEREN[k].naam.toLowerCase()}`).join(' en ')} /mnd`)}${L ? `<small class="uitleg">Nu op het land: ${L}.</small>` : ''}` : `<div class="let-op">${ic('graan')} Zonder ${veel} levert deze plek niets op.</div>`}${d < .85 ? `<div class="uitbreiden"><b>${ic('graan')} Te weinig land</b><small>Er is iets op gebouwd, of er was geen plaats. Is er nu meer ruimte, zet dan nieuwe ${veel} uit.</small>${knop(`verkavel:${g.id}`, `Nieuwe ${veel} uitzetten`, 'goud')}</div>` : ''}`;
}
/** De ertszoeker: wat hij kost, hoe vaak het lukt, en of hij al op pad is. */
export function ertszoeker(w: Wereld, L: Erts[] = ['steen', 'erts', 'zilver']): string {
  const G = w.gr, z = G.zoekt; if (z) return `<div class="uitbreiden"><b>${ic('oog')} De ertszoeker is op pad</b><small>Hij zoekt naar ${ERTSNAAM[z.soort]} en is over ${duur((z.klaar - w.tel) / 10)} terug.</small></div>`; const B = G.vondsten.filter(q => q.bekend && L.includes(q.soort) && !w.kaart.buiten(q.x, q.z, 20) && !w.lijstGebouwen.some(g => soortVan(g.type) === q.soort && Math.hypot(g.x - q.x, g.z - q.z) < q.r));
  return `<div class="uitbreiden"><b>${ic('oog')} Stuur een ertszoeker</b><small>Hij loopt de heuvels af en zet een vlag waar iets zit.</small><div class="zoekers">${L.map(s => knop(`zoekerts:${s}`, `${ic(SOORTICOON[s])} ${s === 'erts' ? 'IJzer' : s === 'steen' ? 'Steen' : 'Zilver'} <small>${getal(G.zoekKost(s))} goud, kans ${pct(G.zoekKans(s))}</small>`, L.length > 1 ? '' : 'goud', w.heeft(G.zoekKost(s)))).join('')}</div>${B.slice(0, 4).map(q => `<button class="kn breed" data-do="ga:${q.x}:${q.z}">${ic('vlag')} Hier wacht nog ${ERTSNAAM[q.soort]}</button>`).join('')}</div>`;
}

// ─── Verkenners ───
/** Knop om lichte ruiters uit het garnizoen op pad te sturen. */
export function verkenKnop(r: Rijk) { const n = Math.min(SPION, Math.floor(r.o.garnizoen.verkenner ?? 0)); return knop('verkenners', `${ic('oog')} Stuur verkenners${n >= 5 ? ` (${n})` : ''}`, '', n < 5 ? 'Leid eerst lichte ruiters op in de stal' : r.beleg ? 'De stad wordt belegerd' : null); }
