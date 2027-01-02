import type { Feit } from '../simulatie/geheugen';
import { STAATNAAM } from '../simulatie/levensloop';
import type { Provincie, Rijk } from '../simulatie/rijk';
import { balk, getal, grafiek, ic, pct, schild, veilig } from './basis';
import { redenLijst } from './leefpanelen';

// ════════════════════════════════════════════════════════════════════════════════════
// DE WERELDKRONIEK: de kaart door de tijd, met alle rijken, steden en families
// De grafiek is ook de schuif: sleep eroverheen en de kaart springt naar dat jaar. Elke stad heeft haar eigen
// verhaal, van de eerste hut tot vandaag. En hier staat ook waarom kooplui nu wel of niet durven te kopen.
// ════════════════════════════════════════════════════════════════════════════════════
/** Lichtere tinten van de huiskleuren: op de donkere grond goed te zien en naast elkaar ook voor kleurenblinden te onderscheiden. */
const TINT = ['#4a78c8', '#c2503f', '#14a890', '#6c9a48', '#8c62b4', '#c98a35'], GRIJS = '#8d8776';
/** Volgorde in de grafiek, van onder naar boven: altijd dezelfde, ook als een rijk verdwijnt. */ const STAPEL = [0, 1, 2, 5, 4, 3];
export const huisTint = (r: Rijk, h: number) => r.huizen[h]?.opstand ? GRIJS : TINT[h] ?? GRIJS;
const volgorde = (r: Rijk) => [...STAPEL.filter(h => r.huizen[h]), ...r.huizen.map(h => h.id).filter(h => !STAPEL.includes(h))];
/** Wat elk huis in een jaar bezat: streken en inwoners. */
function stand(r: Rijk, j: number) { const t = r.gh.toen(j), n = r.huizen.map(() => 0), v = r.huizen.map(() => 0); t.e.forEach((h, p) => { if (h === undefined || !r.huizen[h]) return; n[h]++; v[h] += t.v[p]; }); return { j: t.j, n, v }; }

let beeld = { sleutel: '', html: '' };
/** Alle inwoners per rijk, gestapeld. */
export function toenGrafiek(r: Rijk): string {
  const S = r.gh.sneden, sl = `${r.w.seed}|${S.length}|${S[0]?.j}|${r.w.maandNr}`; if (beeld.sleutel === sl) return beeld.html; const B = 600, H = 100, j0 = S[0].j, j1 = Math.max(j0 + 2, r.w.jaar), stap = Math.max(1, Math.floor(S.length / 150)), P = [...S.filter((s, i) => i % stap === 0 && s.j < r.w.jaar).map(s => s.j), r.w.jaar].map(j => stand(r, j)), top = Math.max(1, ...P.map(p => p.v.reduce((a, b) => a + b, 0))) * 1.04, x = (j: number) => ((j - j0) / (j1 - j0) * B).toFixed(1); const laag = P.map(() => 0), vlak = volgorde(r).map(h => { const onder = [...laag]; P.forEach((p, i) => laag[i] += p.v[h]); if (!P.some(p => p.v[h])) return ''; const y = (n: number) => (H - n / top * H).toFixed(1); return `<path fill="${huisTint(r, h)}" d="M${P.map((p, i) => `${x(p.j)} ${y(laag[i])}`).join('L')}L${P.map((p, i) => `${x(p.j)} ${y(onder[i])}`).reverse().join('L')}Z"/>`; }).join('');
  /* grote gebeurtenissen als streepje bovenaan */ const merk = r.gh.wereld(3).filter(f => f[0] >= j0 && f[0] <= j1).map(f => `<line x1="${x(f[0])}" x2="${x(f[0])}" y1="0" y2="5"/>`).join(''); beeld = { sleutel: sl, html: `<svg viewBox="0 0 ${B} ${H}" preserveAspectRatio="none" aria-hidden="true">${vlak}<g class="merk">${merk}</g></svg>` }; return beeld.html;
}
/** Jaartallen onder de grafiek. */
export function toenAs(r: Rijk): string { const S = r.gh.sneden, a = S[0].j, b = Math.max(a + 2, r.w.jaar), d = b - a, st = d > 300 ? 100 : d > 120 ? 50 : d > 50 ? 20 : d > 20 ? 10 : 5, L: string[] = []; for (let j = Math.ceil(a / st) * st; j <= b; j += st) { const f = (j - a) / d * 100; if (f > 4 && f < 96) L.push(`<s style="left:${f.toFixed(1)}%">${j}</s>`); } return L.join(''); }
/** Het jaar onder je vinger. */
export function toenJaar(r: Rijk, f: number) { const S = r.gh.sneden, a = S[0].j, b = Math.max(a + 2, r.w.jaar); return Math.round(a + Math.max(0, Math.min(1, f)) * (b - a)); }
export function toenPlek(r: Rijk, j: number) { const S = r.gh.sneden, a = S[0].j, b = Math.max(a + 2, r.w.jaar); return Math.max(0, Math.min(1, (j - a) / (b - a))); }
/** Het nieuws van dat moment in één regel. */
export function toenNieuws(r: Rijk, j: number): string { const L = r.gh.wereld(2).filter(f => f[0] <= j && f[0] > j - 7), f = L.filter(q => q[4] >= 3).pop() ?? L.pop(); return f ? `${ic(f[1])}<span><b>${f[0]}</b> ${veilig(f[2])}</span>` : '<span>Rustige jaren.</span>'; }
const regels = (L: Feit[]) => `<ol class="kroniek">${L.map(f => `<li class="${f[4] >= 3 ? 'groot' : ''}"><b>${f[0]}</b>${ic(f[1])}<span>${veilig(f[2])}</span></li>`).join('')}</ol>`;

/** Naast de kaart: wie toen wat bezat, en wat er speelde. */
export function toenHtml(r: Rijk, j: number): string {
  const S = stand(r, j), V = volgorde(r).filter(h => S.n[h]).sort((a, b) => S.v[b] - S.v[a]), som = S.v.reduce((a, b) => a + b, 0) || 1, F = r.gh.wereld(2).filter(f => f[0] <= j).slice(-14).reverse(), weg = r.vorsten().filter(h => !S.n[h.id]);
  return `<h4>De rijken in ${S.j} <small>${getal(som)} mensen</small></h4><table class="toentafel"><thead><tr><th>Rijk</th><th>Land</th><th>Mensen</th></tr></thead><tbody>${V.map(h => `<tr><td><i style="background:${huisTint(r, h)}"></i>${r.huizen[h].naam}</td><td>${S.n[h]}</td><td>${getal(S.v[h])}</td></tr>`).join('')}</tbody></table>${weg.length ? `<p class="uitleg">Zonder land: ${weg.map(h => h.naam).join(', ')}.</p>` : ''}<h4>Wat er gebeurde</h4>${F.length ? regels(F) : '<p class="uitleg">Nog niets dat de boeken haalde.</p>'}${j >= r.w.jaar - 2 ? stammen(r) : ''}<p class="uitleg">Tik op een streek voor haar eigen geschiedenis.</p>`;
}
/** De families die nu regeren. */
function stammen(r: Rijk) { return `<h4>Families op de troon</h4>${r.vorsten().filter(h => r.landen(h.id).length).map(h => { const s = r.gh.stam[h.id], top = r.gh.hoogte[h.id]; return `<div class="regel dun">${schild(h.kleur, h.teken)}<span>${h.naam}<small>Huis ${s.n}, sinds ${s.sinds}${s.nr > 1 ? `, de ${s.nr}e familie` : ''}${top && top[0] > r.landen(h.id).length ? `. Op zijn grootst in ${top[1]}: ${top[0]} streken` : ''}</small></span></div>`; }).join('')}`; }

/** Hoe het een stad vergaat, waarom, en wat ze meemaakte. */
export function stadsLeven(r: Rijk, p: Provincie, kort: boolean): string {
  const thuis = p.id === r.thuis.id && !p.eigenaar, L = r.lv.l[p.id], V = r.gh.van(p), C = (r.gh.claims[p.id] ?? []).filter(c => c[0] !== p.eigenaar && !r.huizen[c[0]].opstand), top = r.gh.top[p.id], wl = r.cj.werkloos(p), nu = thuis ? r.w.stat.bewoners : p.bevolking;
  const staat = thuis || !L ? '' : `<h4>De stad <small>${STAATNAAM(L.bloei).toLowerCase()}</small></h4><div class="bloei" title="${STAATNAAM(L.bloei)}"><i style="left:${Math.round(50 + L.bloei * 50)}%"></i></div>${redenLijst(r.lv.redenen(p).map(q => ({ tekst: q.tekst, n: Math.round(q.n * 100) })).filter(q => q.n).sort((a, b) => Math.abs(b.n) - Math.abs(a.n)).slice(0, kort ? 5 : 9), true)}${wl >= .03 ? `<div class="rij">${ic('werk')}<span>Zonder werk</span><b class="${wl > .1 ? 'slecht' : ''}">${pct(wl)}</b></div>` : ''}${top && top[0] > nu * 1.25 ? `<div class="rij">${ic('mensen')}<span>Op haar grootst</span><b>${getal(top[0])} <small>in ${top[1]}</small></b></div>` : ''}`;
  return `${staat}${C.length ? `<div class="kern let">${C.map(c => `${r.huizen[c[0]].naam} noemt deze streek nog steeds van hen, sinds ${c[1]}`).join('. ')}.</div>` : ''}<h4>Haar geschiedenis</h4>${regels(kort ? [V[0], ...V.slice(1).slice(-5)].reverse() : [...V].reverse())}`;
}
/** Een stad door de jaren heen, naast de kaart van toen. */
export function toenStad(r: Rijk, p: Provincie, j: number): string { const T = r.gh.toen(j), e = r.huizen[T.e[p.id]], v = [...r.gh.sneden.map(s => s.j).filter(q => q < r.w.jaar), r.w.jaar].map(q => r.gh.toen(q).v[p.id]); return `<button class="kn breed" data-do="toenwereld">${ic('kaart')} Alle rijken</button><div class="held klein">${schild(e.kleur, e.teken, 'groot')}<div><h3>${p.naam}</h3><p>${T.j}: ${e.opstand ? 'vrij' : `van ${e.naam}`}, ${getal(T.v[p.id])} mensen</p></div></div>${grafiek(v, '#d9b56a', 300, 56, 'inwoners')}<h4>Haar geschiedenis</h4>${regels([...r.gh.van(p)].reverse())}`; }

// ─── Goede en slechte tijden ───
export function tijdenHtml(r: Rijk): string {
  const c = r.cj, v = c.v, k = c.vraag(), leun = c.leunt(0), stil = c.stilMet(0), kl = c.crisis || v < .46 ? 'slecht' : v > .62 ? 'goed' : '';
  return `<div class="groot-getal">${ic('markt', 'groot')}<b class="${kl}">${c.naam()}</b><span>${pct(v)} vertrouwen</span></div>${balk(v, v > .62 ? 'goudbalk' : '')}<p class="uitleg">Kooplui kopen en lenen alleen als ze vertrouwen hebben. Nu verkopen we ${Math.abs(k - 1) < .03 ? 'ongeveer evenveel als' : k > 1 ? `${pct(k - 1)} meer dan` : `${pct(1 - k)} minder dan`} in gewone tijden.</p>${c.crisis ? `<div class="kern slecht"><b>Handelscrisis sinds ${c.crisis.jaar}.</b> ${veilig(c.crisis.tekst)}. Ze eindigt als het vertrouwen terugkomt: vrede, volle schuren en vorsten die hun schuld betalen.</div>` : ''}${redenLijst(c.redenen().filter(q => q.tekst !== 'Gewone tijden'), true)}${c.loop.length > 1 ? grafiek(c.loop.map(n => n * 100), '#d9b56a', 300, 56, 'vertrouwen') : ''}
  <h4>Van wie wij afhangen</h4>${leun ? `<div class="regel dun">${schild(r.huizen[leun.h].kleur, r.huizen[leun.h].teken)}<span>${r.huizen[leun.h].naam}<small>${leun.n > .3 ? 'Gaat die grens dicht, dan valt onze markt stil' : 'Onze grootste klant'}</small></span><b>${pct(leun.n)}</b></div>` : '<p class="uitleg">Onze handel is over veel kopers verdeeld.</p>'}${stil.length ? `<p class="uitleg slecht">Stilgevallen: de handel met ${stil.join(' en ')}. Kooplui zoeken andere wegen, dat duurt een paar jaar.</p>` : ''}
  <h4>De beurs van de vorsten</h4>${r.vorsten().filter(h => r.landen(h.id).length).map(h => { const n = r.raad.kent(h), s = c.schuld[h.id] ?? 0, b = c.sindsBankroet(h.id), lim = c.limiet(h); return `<div class="regel dun">${schild(h.kleur, h.teken)}<span>${h.naam}<small>${b < 15 ? `<em class="slecht">Bankroet in ${Math.round(r.w.jaar - b)}</em>` : n ? s > lim * .6 ? '<em class="slecht">Leent bijna alles wat hij krijgen kan</em>' : s > 20 ? 'Leeft op geleend geld' : 'Geen schulden' : 'Zonder gezant weten we dit niet'}</small></span><b>${n ? `${getal(c.soldij(h))} <small>soldij</small>` : '?'}</b></div>`; }).join('')}<p class="uitleg">Een leger kost elke maand goud, in oorlog bijna dubbel. Wie niet meer kan lenen gaat bankroet, en sleept zijn handelspartners mee.</p>`;
}
/** Burgers die de muur willen bemannen. */
export function landweerHtml(r: Rijk): string {
  const q = r.lw, f = q.magniet(), m = r.w.opDeMuurMnd; return `<h4>Vrijwilligers op de muur <small>${q.op ? `${getal(q.n)} van ${getal(q.plafond())}` : 'nu thuis'}</small></h4>${q.op ? `<p class="uitleg">${pct(r.w.opDeMuur)} van de werkende mensen staat op wacht in plaats van aan het werk${m > 4 ? `, al ${Math.round(m)} maanden. De gezinnen worden ongeduldig` : ''}.</p><div class="knoppen"><button class="kn breed" data-do="landweer:uit">${ic('huis')} Laat ze naar huis gaan</button></div>` : `<div class="knoppen"><button class="kn goud breed" data-do="landweer:aan"${f ? ` disabled title="${veilig(f)}"` : ''}>${ic('e-speer')} Roep ${getal(q.plafond())} burgers op</button></div><p class="uitleg">${f ? `${f}.` : 'Ze vechten voor hun eigen stad, zonder soldij. Maar wie op de muur staat, werkt niet.'}</p>`}`;
}
