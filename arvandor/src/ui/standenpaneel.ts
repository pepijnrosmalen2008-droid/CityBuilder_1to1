import { hash01 } from '../core/rng';
import type { Telg } from '../simulatie/dynastie';
import type { Advies } from '../simulatie/raadsheer';
import type { Rijk } from '../simulatie/rijk';
import { KROONKLEUR, LANDDAG, MONDIG, STANDINFO, STANDLIJST, Stand, recht, rechtenVan } from '../simulatie/standen';
import { balk, getal, ic, knop, pct, veilig } from './basis';
import { portret } from './hofpaneel';
import { redenLijst } from './leefpanelen';

// ════════════════════════════════════════════════════════════════════════════════════
// DE STANDEN EN DE RAADSHEER IN BEELD
// Eén stand tegelijk open: waarom ze zo denken, wat ze mogen, en wat je kunt vragen.
// ════════════════════════════════════════════════════════════════════════════════════
const meerv = (s: Stand) => s === 'burgers' || s === 'boeren';
const maanden = (n: number) => n < 1 ? 'deze maand' : n < 24 ? `${n} ${n === 1 ? 'maand' : 'maanden'}` : `${Math.floor(n / 12)} jaar${n % 12 > 5 ? ' en een halfjaar' : ''}`;
const gunstKl = (g: number) => g >= 58 ? 'goed' : g > 42 ? 'let' : 'slecht';

/** Wie hoeveel te zeggen heeft: één balk, samen honderd. */
function machtHtml(r: Rijk) {
  const M = r.sd.macht, D = r.sd.machtDoel(), L = [{ k: 'kroon' as const, naam: 'Kroon', kleur: KROONKLEUR, icoon: 'kroon' }, ...STANDLIJST.map(s => ({ k: s, naam: STANDINFO[s].naam, kleur: STANDINFO[s].kleur, icoon: STANDINFO[s].icoon }))];
  return `<div class="macht">${L.map(q => `<div style="flex:${M[q.k].toFixed(1)};background:${q.kleur}" title="${q.naam}: ${Math.round(M[q.k])} van de 100">${ic(q.icoon)}<b>${Math.round(M[q.k])}</b></div>`).join('')}</div><div class="machtnaam">${L.map(q => { const d = D[q.k] - M[q.k]; return `<span><i style="background:${q.kleur}"></i>${q.naam}${Math.abs(d) > 1.5 ? `<em class="${d > 0 ? 'op' : 'neer'}">${d > 0 ? '▲' : '▼'}</em>` : ''}</span>`; }).join('')}</div>`;
}
export function standenPaneel(r: Rijk, open: Stand | null): string {
  const S = r.sd, w = r.w; if (!S.actief) return `<div class="held klein">${ic('landdag', 'groot')}<div><h3>De standen</h3><p>Nog niemand wil meepraten</p></div></div><p class="uitleg">Vanaf ${getal(MONDIG)} inwoners gaan adel, kerk, burgers en boeren zich met het bestuur bemoeien. Ze krijgen macht, ze onthouden wat je doet, en om de vier jaar zitten ze samen in de grote zaal.</p>${balk(Math.min(1, w.stat.bewoners / MONDIG), 'goudbalk')}<p class="uitleg">${getal(w.stat.bewoners)} van ${getal(MONDIG)} inwoners.</p><div class="standlijst dicht-s">${STANDLIJST.map(s => `<div class="standrij">${ic(STANDINFO[s].icoon)}<span><b>${STANDINFO[s].naam}</b><small>${STANDINFO[s].tekst}</small></span></div>`).join('')}</div>`;
  const g = S.gezag(), b = S.voortgang(), nog = S.volgende - w.maandNr;
  return `<h4>Wie heeft het voor het zeggen</h4>${machtHtml(r)}<p class="uitleg">${Math.abs(g) > .008 ? `Het gezag van de kroon levert <b class="${g > 0 ? 'op' : 'neer'}">${g > 0 ? '+' : '−'}${Math.abs(Math.round(g * 100))}% belasting</b> op. ` : ''}Een sterke burcht, aanzien en een raadhuis maken de kroon groter. Hoe machtiger een stand, hoe harder zijn mening aankomt.</p>
  ${b ? `<div class="troon ${b.nu >= b.doel ? 'goed' : b.mnd < 10 ? 'slecht' : 'let'}">${ic(b.q.icoon)}<div class="vol"><b>Beloofd aan de ${STANDINFO[b.q.s].naam.toLowerCase()}: ${b.q.titel.toLowerCase()}</b>${balk(Math.min(1, b.nu / Math.max(.01, b.doel)), 'goudbalk')}<span>${b.doel > 1 ? `${getal(b.nu)} van ${getal(b.doel)}, nog ${maanden(b.mnd)}` : `Nog ${maanden(b.mnd)}`}</span></div></div>` : `<div class="rij">${ic('landdag')}<span>Volgende landdag</span><b>${nog > 0 ? `over ${maanden(nog)}` : 'zeer binnenkort'}</b></div>${nog > 0 ? balk(1 - nog / LANDDAG, 'goudbalk') : ''}`}
  ${S.schuld ? `<div class="rij">${ic('bank')}<span>Lening</span><b>nog ${getal(S.schuld.rest)} goud in ${maanden(S.schuld.mnd)}</b></div>` : ''}
  <h4>De vier standen</h4><div class="standlijst">${STANDLIJST.map(s => standHtml(r, s, s === open)).join('')}</div>`;
}
function standHtml(r: Rijk, s: Stand, open: boolean): string {
  const S = r.sd, I = STANDINFO[s], gu = S.gunst[s], doel = S.gunstDoel(s), eff = S.effect(s), mijn = S.rechten.filter(k => recht(k).stand === s), kop = `<button class="standrij${open ? ' open' : ''}" data-do="stand:kies:${s}" aria-expanded="${open}"><i style="background:${I.kleur}">${ic(I.icoon)}</i><span><b>${I.naam}</b><small>${eff || I.tekst}</small></span><span class="gunst"><b class="${gunstKl(gu)}">${S.stemming(s)}</b>${balk(gu / 100, gunstKl(gu))}</span></button>`; if (!open) return kop;
  const f = S.magVragen(s), n = s === 'kerk' ? `Levert ${getal(S.bijdrage())} goud op` : s === 'burgers' ? `${getal(S.lening())} goud nu, ${getal(S.lening() * 1.15)} terug in twee jaar` : I.vraag.tekst;
  return `${kop}<div class="standvak"><p class="uitleg">${I.tekst} ${meerv(s) ? 'Tevreden helpen ze met' : 'Tevreden helpt de ' + I.naam.toLowerCase() + ' met'}: ${I.helpt.toLowerCase()}. Gunst ${Math.round(gu)}${Math.abs(doel - gu) > 3 ? `, <b class="${doel > gu ? 'op' : 'neer'}">op weg naar ${Math.round(doel)}</b>` : ''}.</p>${redenLijst(S.redenen(s), true)}
  <h4>Voorrechten <small>${mijn.length} van 2</small></h4>${rechtenVan(s).map(k => { const q = recht(k), aan = S.heeft(k), uit = aan ? S.magNemen(k) : S.magGeven(k); return `<div class="recht${aan ? ' aan' : ''}">${ic(q.icoon)}<div><b>${q.naam}</b><small>${q.tekst}</small><small><span class="op">${q.plus}</span> · <span class="neer">${q.min}</span>${q.boos ? ` · de ${STANDINFO[q.boos].naam.toLowerCase()} ${meerv(q.boos) ? 'balen' : 'baalt'}` : ''}</small>${aan && uit ? `<small class="neer">${uit}</small>` : ''}</div>${aan ? knop(`stand:neem:${k}`, 'Neem terug', 'dun', uit) : knop(`stand:geef:${k}`, 'Geef', 'dun goud', uit)}</div>`; }).join('')}
  <div class="daad"><div><b>${ic(I.vraag.icoon)} ${I.vraag.naam}</b><small>${f ?? n}</small></div>${knop(`stand:vraag:${s}`, 'Vraag', 'goud', f)}</div></div>`;
}

// ─── De raadsheer ───
const RAADSNAMEN = ['Broeder Alard', 'Meester Godevaart', 'Doctor Erasmina', 'Heer van Tuyl', 'Freule de Wit', 'Mijnheer Pastoor-Smit'], VROUW = [0, 0, 1, 0, 1, 0];
/** Elke eeuw een andere raadsheer, met een eigen gezicht. */
function raadsheer(r: Rijk): Telg { const t = r.tijdperk; return { id: 7100 + t * 13 + (hash01(t, 3, r.w.seed & 63) > .5 ? 1 : 0), huis: 0, bloed: 0, naam: RAADSNAMEN[t], ...(VROUW[t] ? { v: 1 as const } : {}), geb: r.w.maandNr - 12 * 61, ouders: [], aan: [0, 0, 0, 0], k: [0, 0, 0, 0], leer: 0, trek: [] }; }
export function raadHtml(r: Rijk, L: Advies[]): string {
  const t = raadsheer(r), haast = L.filter(q => q.ernst === 3).length; return `<div class="raadkop">${portret(r, t)}<div><b>${veilig(t.naam)}</b><span>${!L.length ? '"Niets te melden. Ik wantrouw het wel een beetje."' : haast ? `"${haast > 1 ? `${haast} dingen kunnen` : 'Eén ding kan'} niet wachten."` : L[0].ernst === 2 ? '"Niets brandt. Maar kijk hier eens naar."' : '"Het gaat goed. Ik zie nog wel een kans."'}</span></div></div>${L.slice(0, 5).map(q => `<div class="advies e${q.ernst}">${ic(q.icoon)}<div><b>${q.kop}</b><small>${q.tekst}</small></div>${q.doe ? `<span class="kn2">${knop(q.doe, q.knop ?? 'Bekijk', 'dun')}${q.doe2 ? knop(q.doe2, q.knop2 ?? 'Bekijk', 'dun stil') : ''}</span>` : ''}</div>`).join('')}`;
}
/** Waar kennis vandaan komt, voor het paneel met ontdekkingen. */
export const kennisHtml = (r: Rijk) => { const L = r.w.kennisBronnen().filter(q => q.n >= .5).sort((a, b) => b.n - a.n), n = L.reduce((s, q) => s + q.n, 0); return L.length ? `<div class="kennisbron"><span class="kb-kop">Per maand <b>+${getal(n)}</b></span>${L.map(q => `<span title="${pct(q.n / n)} van alle kennis">${q.tekst} <b>+${getal(q.n)}</b></span>`).join('')}</div>` : ''; };
