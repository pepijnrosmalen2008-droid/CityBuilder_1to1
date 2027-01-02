import { Beeld } from './render/beeld';
import { StadCamera } from './render/camera';
import { Kwaliteit, Stand } from './render/kern';
import { Gereedschap } from './gereedschap';
import { Geluid } from './geluid';
import { Buiten, Klankwereld, Troep } from './klankwereld';
import { HELDER, WEERSOORTEN, Weer, weerOp } from './core/weer';
import { eenheid, troepLijst } from './core/eenheden';
import { GRENS } from './simulatie/staatkunde';
import { Bewaard, Plek, haal, lijst } from './opslag';
import { Spel } from './spel';
import { HUISVOLK, VOLKEN, Volk } from './core/volk';
import { volkKies } from './ui/veldpanelen';
import { Moeilijk, moeilijkHtml } from './ui/raadpaneel';
import { MAANDEN } from './simulatie/wereld';
import { getal, ic, schild, veilig, zetIconen } from './ui/basis';
import { Plaatjes } from './ui/plaatjes';
import { Bioscoop } from './ui/bioscoop';
import { UI } from './ui/ui';
import type { Aard } from './core/eenheden';
import { SlagBeeld } from './render/slagbeeld';
import { SlagSpel } from './slagspel';
import { JAREN, STARTJAREN } from './core/tijdperken';
import { startHtml } from './ui/tijdpaneel';
import { SlagPlan, maakSlag, proefLeger } from './simulatie/slag/opzet';
import type { Strijd } from './simulatie/oorlog';
import type { Muurdeel } from './simulatie/slag/terrein';
import type { SlagSoort, Uitslag } from './simulatie/slag/slag';
import { HUIZEN } from './simulatie/rijk';
import { Vangnet } from './vangnet';

// ════════════════════════════════════════════════════════════════════════════════════
// ARVANDOR: laden, beginscherm, hoofdlus en zelfregelende beeldkwaliteit
// ════════════════════════════════════════════════════════════════════════════════════
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!, P = new URLSearchParams(location.search), doek = $<HTMLCanvasElement>('#doek'), tik = matchMedia('(pointer: coarse)').matches;
interface Instel { kwaliteit: Stand | 'auto'; middag: boolean; geluid: boolean; /** Zacht, gewoon of hard. */ sterkte: number; /** Trekken er buien over? */ weer: boolean; auto: Stand | null; /** Hoe groot knoppen en vensters zijn. */ maat: 'klein' | 'gewoon' | 'groot' }
const I: Instel = { kwaliteit: 'auto', middag: true, geluid: true, sterkte: 1, weer: true, auto: null, maat: 'gewoon' }; try { Object.assign(I, JSON.parse(localStorage.getItem('arvandor') ?? '{}')); } catch { /* zonder opslag spelen we gewoon met de standaard */ }
const bewaarI = () => { try { localStorage.setItem('arvandor', JSON.stringify(I)); } catch { /* idem */ } };
/** Eerste schatting van wat dit apparaat aankan; de hoofdlus stelt daarna bij. */
function schat(): Stand { if (I.auto) return I.auto; const c = document.createElement('canvas').getContext('webgl2'), x = c?.getExtension('WEBGL_debug_renderer_info'), g = String(c && x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); c?.getExtension('WEBGL_lose_context')?.loseContext(); const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 4, k = navigator.hardwareConcurrency || 4; if (/SwiftShader|llvmpipe|Mali-(4|T|G5[12])|Adreno.*\b[345]\d\d\b|PowerVR/i.test(g) || mem <= 2 || k <= 3) return 'laag'; if (!tik && /NVIDIA|GeForce|RTX|Radeon (RX|Pro)|Apple M\d/i.test(g) && mem >= 8) return 'hoog'; return 'midden'; }
/** Houdt bij of de pagina of het beeld wegviel, en vangt fouten op. */ const V = new Vangnet(); const LAGER = { ultra: 'hoog', hoog: 'midden', midden: 'laag', laag: 'laag' } as const, gekozen: Stand = I.kwaliteit === 'auto' ? schat() : I.kwaliteit;
const stand: Stand = (P.get('stand') as Stand | null) ?? (V.vallen > 2 ? LAGER[gekozen] : gekozen), Q: Kwaliteit = Beeld.kwaliteit(stand), vast = P.has('vast'); if (P.has('kaal')) Q.hdr = false; if (tik && !Q.hdr) Q.dpr = stand === 'laag' ? 1.1 : 1.6;
/* Een telefoon deelt zijn geheugen met alles wat er openstaat: daar passen iets kleinere schaduwkaarten bij. Viel het beeld al eens weg, dan gaat het nog een stap lichter. */ if (tik && Q.ultra) { Q.sch0 = 3072; Q.sch1 = 2048; Q.fijn = 3; } if (V.vallen) { Q.sch0 = Math.max(1024, Q.sch0 >> 1); Q.sch1 = Q.sch1 && Math.max(1024, Q.sch1 >> 1); Q.dpr = Math.min(Q.dpr, 1.6); Q.fijn = 2; Q.mager = true; }
const G = new Geluid(); G.aan = I.geluid; G.zetSterkte(I.sterkte); const KW = new Klankwereld(G);
/** Hoe lang er gespeeld is, voor het weer; en het weer zoals je het nu ziet, dat langzaam omslaat. */ let weerT = 0, troepT = 0, troepen: Troep[] = [], vorst = -1; const W0: Weer = { ...HELDER };

let B: Beeld, cam: StadCamera, spel: Spel, tools: Gereedschap, ui: UI | null = null, foto: Plaatjes, menu = true, laatst = 0, tijd = 0, bezig = false, laatsteBewaring = 0, maandBewaren = false;
/** Viel het spel weg tijdens het laden, of steeds opnieuw? Dan heeft het toestel te weinig geheugen en blijven de zwaarste bestanden uit. */
const zuinig = V.vallen > 1 || V.vorig?.fase === 'laden' && !V.vorig.weg; let kapot = false, geladen = false, invoer = 0; for (const n of ['pointerdown', 'keydown'] as const) addEventListener(n, () => { invoer = performance.now(); }, { capture: true, passive: true });
addEventListener('error', e => V.noteer('pagina', e.error ?? e.message)); addEventListener('unhandledrejection', e => V.noteer('belofte', e.reason));
const F = { ms: 25, n: 0, traag: 0, vlot: 0 };

function meet() { B.maat(innerWidth, innerHeight, devicePixelRatio || 1); }
/** Houdt het spel vloeiend: eerst minder beeldpunten, dan minder detail ver weg. */
function regel(ms: number) {
  if (ms > 200) return; F.ms += (ms - F.ms) * .06; if (vast || ++F.n < 45) return; if (F.ms > 31) { F.traag++; F.vlot = 0; } else if (F.ms < 19) { F.vlot++; F.traag = 0; } else F.traag = F.vlot = 0;
  if (F.traag > 40) { F.traag = 0; F.n = 0; if (B.hdr?.hoek && B.schaal < .85) B.hdr.hoek = false; else if (B.schaal > .62) { B.schaal = Math.max(.6, B.schaal - .1); meet(); } else if (B.q.lod > .5) B.q.lod *= .84; else if (I.kwaliteit === 'auto' && stand !== 'laag') { I.auto = stand === 'ultra' ? 'hoog' : stand === 'hoog' ? 'midden' : 'laag'; bewaarI(); } }
  else if (F.vlot > 240) { F.vlot = 0; F.n = 0; if (B.schaal < 1) { B.schaal = Math.min(1, B.schaal + .08); meet(); } else if (B.q.lod < Beeld.kwaliteit(stand).lod) B.q.lod *= 1.1; }
}

function zetSpel(s: Spel, c?: Bewaard['camera']) {
  bios?.stop(); bios = null; ui?.weg(); ui = null; tools?.ruimOp(); spel = s; B.begin(s.w, s.r.v); void B.metLegers(s.r.v).then(l => { if (l) l.beleg.klank = (n, v) => { if (v > .05 && !menu) G.strijd(`s-${n}`, Math.min(1, v)); }; }).catch(e => console.warn('Legers niet geladen', e)); B.altijdMiddag = I.middag; if (cam) cam.t = s.w.kaart; else cam = new StadCamera(B.k.cam, doek, s.w.kaart); cam.volg = null; tools = new Gereedschap(s, B, cam, doek); if (c) cam.zet(c.x, c.z, c.afstand, c.yaw * 57.2958, c.pitch * 57.2958); else { const b = [...s.w.gebouwen.values()].find(g => g.type === 'kasteel') ?? s.begin; if (s.showcase) cam.zet(b.x * .55 - 60, b.z * .55 + 10, 560, 60, 18); else cam.zet(s.begin.x - 40, s.begin.z - 30, 290, 62, 16.5); /* met de riviermonding en de zee in beeld */ }
}
function speel() { menu = false; V.fase('spel'); $('#begin')?.classList.add('uit'); setTimeout(() => $('#begin')?.remove(), 500); ui = new UI(spel, tools, cam, foto, { bewaar, bioscoop: () => bios?.start(), menu: () => { void bewaar('auto').catch(() => {}).then(() => { ui?.weg(); ui = null; tools.kies({ soort: 'kies' }); toonMenu(); }); }, instelling, geluid: n => { G.strijd(n); if (n === 'zege' || n === 'tijdperk') KW.vier(16); }, slag: s => void rijksSlag(s), stand: () => ({ kwaliteit: I.kwaliteit, middag: I.middag, geluid: I.geluid, sterkte: I.sterkte, weer: I.weer, maat: I.maat, fps: 1000 / F.ms, schaal: B.schaal, opdrachten: B.stats.opdrachten, driehoeken: B.stats.driehoeken, telMs: spel.telMs, fout: V.fout }) }, B); ui.straat = l => B.beschrijf(l); ui.kamp = () => { const l = spel.r.o.legers.find(q => q.beleg && q.huis && q.prov === spel.r.thuis.id); return l ? spel.r.v.plek(l) : null; }; bios = new Bioscoop(spel, cam, B, doek, aan => { tools.stil = aan; if (ui) ui.stil = aan; if (aan) { tools.kies({ soort: 'kies' }); tools.kiesDing(null); if (tools.laag !== 'geen') tools.zetLaag('geen'); if (ui) ui.paneel = ui.groep = null; } }, n => G.strijd(n)); spel.pauze = false; cam.eenVingerPannen(); (window as unknown as Record<string, unknown>).A = { B, spel, cam, ui, tools, bios, G, KW, W0 }; }
async function bewaar(p: Plek) { if (bezig) return; bezig = true; try { const q = performance.now(); await spel.bewaar(p, cam.stand); laatsteBewaring = q; } finally { bezig = false; } }
/** Bioscoopstand van dit spel. */ let bios: Bioscoop | null = null; const zetMaat = () => { document.documentElement.style.setProperty('--maat', { klein: '.86', gewoon: '1', groot: '1.16' }[I.maat] ?? '1'); }; zetMaat();
function instelling(n: string, v: string) {
  if (n === 'maat') { I.maat = v as Instel['maat']; zetMaat(); bewaarI(); return; }
  if (n === 'middag') { I.middag = v === 'ja'; B.altijdMiddag = I.middag; } else if (n === 'geluid') { I.geluid = v !== 'nee'; if (I.geluid) I.sterkte = +v || 0; G.zet(I.geluid, I.sterkte); } else if (n === 'weer') I.weer = v === 'ja'; else if (n === 'kwaliteit' && v !== I.kwaliteit) { I.kwaliteit = v as Stand; I.auto = null; bewaarI(); void bewaar('auto').then(() => { const u = new URL(location.href); u.search = '?verder'; location.href = u.href; }, () => ui?.toast('gevaar', 'nee', 'Bewaren lukte niet, dus het beeld blijft zoals het is')); return; } bewaarI();
}

// ─── Slagveld ───
let slag: SlagSpel | null = null; /** Uitweg als een slag blijft haperen. */ let slagNood: (() => void) | null = null; const FIG = { laag: 130, midden: 220, hoog: 340, ultra: 420 };
/** Verlaat stad of menu, speelt één slag en geeft de uitslag door. */
async function vecht(plan: SlagPlan, titel: string, klaar: (u: Uitslag) => void, legers: number[] = []) {
  const hier = !!plan.toneel || !!plan.stad; /* in de wereld zelf: de stad, de zee en het land blijven gewoon staan */ if (!hier || !B.legers) await wacht('De legers trekken op'); const bieb = await B.laadOorlog(); bios?.stop(); bios = null; ui?.weg(); ui = null; tools?.ruimOp(); plan.figMax = FIG[stand]; const s = maakSlag(plan); if (hier) { for (const i of legers) B.legers?.weg.add(i); if (s.w === B.wereld) { B.stad.beleg = s.t.muren.length > 0; B.leven.binnen = true; } else { B.wijd?.werkBij(s.t.mid.x, s.t.mid.z); B.wijd?.belegerd(s.w, true); } if (spel.w.uur < 6.5 || spel.w.uur > 19.5) B.altijdMiddag = true; } else { s.w.tel = spel.w.tel; s.w.uur = 15; B.begin(s.w); B.stad.beleg = true; cam.t = s.w.kaart; } const b = new SlagBeeld(B, s, bieb); menu = false; $('#begin')?.remove();
  slag = new SlagSpel(B, cam, doek, s, b, { titel, geluid: (n, v) => G.strijd(n, v), klaar: u => { muren = [...b.s.t.muren]; ruimSlag(); klaar(u); } }); slagBeeld = b; (window as unknown as Record<string, unknown>).A = { B, spel, cam, slag, s, beeld: b, tools }; cam.stap(.016); B.teken(B.wereld, .016, cam.doel, cam.afstand); $('#laden').classList.add('uit');
}
let slagBeeld: SlagBeeld | null = null, /** De muur zoals hij er na de laatste slag bij stond. */ muren: Muurdeel[] = [];
function ruimSlag() { slagNood = null; slag?.weg(); slag = null; slagBeeld?.weg(); slagBeeld = null; B.legers?.weg.clear(); B.leven.binnen = false; B.altijdMiddag = I.middag; }
/** Een slag uit het rijk zelf leiden: eerst bewaren, dan vechten op de plek zelf, en daarna gaat het spel daar gewoon verder. */
async function rijksSlag(s: Strijd) {
  const o = spel.r.o, verder = () => { tools = new Gereedschap(spel, B, cam, doek); speel(); }; try {
    await bewaar('auto').catch(() => {}); /* loopt het gevecht al, dan neem je het over zoals het er nu voor staat; was het intussen voorbij, dan valt er niets meer te leiden */ if (!o.strijden.includes(s)) return; o.tr.stop(s); await vecht(o.plan(s, FIG[stand]), o.titel(s), u => { const n = spel.w.meldingen[spel.w.meldingen.length - 1]?.id ?? 0; if (o.inStad(s)) spel.r.bl.schade(spel.r.prov[s.prov], muren); o.zelfGeleid(s, u.winnaar, u.begin, u.rest); verder(); for (const m of spel.w.meldingen.filter(m => m.id > n).slice(-2)) ui?.toast(m.toon, m.icoon, m.kop, m.tekst); void bewaar('auto').catch(() => {}); }, [...s.a.legers, ...s.v.legers]);
    slagNood = () => terug('De slag liep vast');
  } catch (e) { console.error(e); terug('De slag kon niet worden geladen'); } function terug(kop: string) { ruimSlag(); tools?.ruimOp(); o.maarschalk(s); verder(); $('#laden').classList.add('uit'); ui?.toast('let', 'nee', kop, 'De maarschalk heeft het bevel overgenomen.'); }
}
interface Los { soort: SlagSoort; kant: 'aanval' | 'verdedig'; groot: 'klein' | 'middel' | 'groot'; tijdperk: number; vijand: number }
const L0: Los = { soort: 'veld', kant: 'aanval', groot: 'middel', tijdperk: 1, vijand: 1 };
/** Een losse slag tegen een gekozen huis, los van het rijk. */
function losseSlag(l: Los) {
  const N = { klein: 140, middel: 260, groot: 460 }[l.groot], v = HUIZEN[l.vijand], wij = HUIZEN[0], zee = l.soort === 'zee', land = l.soort === 'landing', beleg = l.soort === 'beleg', ik = l.kant === 'aanval', S = { klein: 5, middel: 8, groot: 12 }[l.groot], leger = (aard: Aard, valt: boolean, huis: number) => proefLeger(zee ? 0 : beleg && !valt ? N * .62 : land && valt ? N * 1.2 : N, aard, l.tijdperk, { tuig: beleg && valt ? 2 + S / 4 : l.soort === 'veld' && l.tijdperk > 0 ? 1 : 0, garnizoen: beleg && !valt, schepen: zee ? S : land ? (valt ? S : Math.round(S * .4)) : 0, landing: land && valt, eigen: VOLKEN[HUISVOLK[huis]].eenheid }), partij = (h: typeof v, i: number, naam: string) => ({ huis: i, naam, kleur: h.kleur, teken: h.teken, moreel: 78, mult: 1, muurMult: 1 });
  const plan: SlagPlan = { soort: l.soort, land: (['vlakte', 'woud', 'gebergte'] as const)[l.vijand % 3], naam: v.naam, partijen: [partij(wij, 0, wij.naam), partij(v, l.vijand, v.naam)], troepen: [leger('eigen', ik, 0), leger(v.aard as Aard, !ik, l.vijand)], aanvaller: ik ? 0 : 1, speler: 0, zaad: +(P.get('seed') ?? 0) || 1 + Math.floor(Math.random() * 1e6), figMax: 200, fort: 1 + Math.min(2, l.tijdperk) };
  const T = { veld: 'De slag tegen ', beleg: ik ? 'De bestorming van een burcht van ' : 'Het beleg door ', zee: 'De zeeslag tegen ', landing: ik ? 'De landing bij ' : 'De landing van ', stad: '' }; return vecht(plan, T[l.soort] + v.naam, () => { zetSpel(spel); $('#laden').classList.add('uit'); void toonMenu(); });
}

// ─── Beginscherm ───
const wacht = (t: string) => new Promise<void>(k => { const l = $('#laden'); l.querySelector('p')!.textContent = t; l.classList.remove('uit'); requestAnimationFrame(() => setTimeout(k, 60)); });
/** Hoe goed de andere vorsten bouwen en hoe graag ze vechten in een nieuw rijk. */ const M0: Moeilijk = { opbouw: 1, fel: 1, per: {}, open: false };
const moeilijk = () => moeilijkHtml(M0, (wat, v, h) => `data-t="${wat}:${v}${h ? `:${h}` : ''}"`);
const zetMoeilijk = (t: string) => { const [wat, v, h] = t.split(':'), n = +v; if (wat === 'open') { M0.open = !!n; if (!n) M0.per = {}; } else if (h) { const q = M0.per[+h] ??= {}; if (n < 0) delete q[wat as 'fel']; else q[wat as 'fel'] = Math.min(3, n); } else M0[wat as 'fel'] = n; };
/** Wat er gekozen is voor een nieuw rijk. */ const N0 = { soort: 'dorp' as 'dorp' | 'stad', t: 0, volk: 'rivier' as Volk };
const nieuwHtml = () => `<div class="segment">${[['dorp', 'Klein dorp'], ['stad', 'Hoofdstad']].map(([k, n]) => `<button data-n="soort:${k}" class="${N0.soort === k ? 'aan' : ''}">${n}</button>`).join('')}</div>${startHtml(N0.t, N0.soort === 'stad')}<span>Waar komt je volk vandaan?</span>${volkKies(N0.volk)}`;
const nieuwKnop = () => `${ic(N0.soort === 'stad' ? 'kasteel' : 'kavels')}<div><b>${N0.soort === 'stad' ? 'Regeer de hoofdstad' : 'Sticht het dorp'}</b><span>Lente ${STARTJAREN[N0.t].jaar}${N0.soort === 'dorp' ? ', met uitleg bij je eerste stappen' : ', met burcht, muren en een leger'}</span></div>`;
async function toonMenu(nieuw = false, los = false) {
  menu = true; V.fase('menu'); $('#begin')?.remove(); const L = await lijst(), d = document.createElement('div'); d.id = 'begin'; const knop = (doe: string, i: string, t: string, s: string, k = '') => `<button class="grootknop ${k}" data-m="${doe}">${ic(i)}<div><b>${t}</b><span>${s}</span></div></button>`; const auto = L.find(q => q.plek === 'auto') ?? L[0];
  const kr = (t: string, n: keyof Los, l: [string | number, string][]) => `<div class="kiesrij"><span>${t}</span><div class="segment">${l.map(([v, q]) => `<button data-l="${n}:${v}" class="${L0[n] === v ? 'aan' : ''}">${q}</button>`).join('')}</div></div>`; const losHtml = () => `<p>Kies het strijdtoneel. Je voert zelf het bevel, met de muis of met je vingers.</p>${kr('Strijd', 'soort', [['veld', 'Open veld'], ['beleg', 'Beleg'], ['zee', 'Zeeslag'], ['landing', 'Landing']])}${kr('Jij', 'kant', [['aanval', 'Valt aan'], ['verdedig', 'Verdedigt']])}${kr('Leger', 'groot', [['klein', 'Klein'], ['middel', 'Middel'], ['groot', 'Groot']])}${kr('Tijdperk', 'tijdperk', JAREN.map((j, i) => [i, String(j)] as [number, string]))}${kr('Vijand', 'vijand', HUIZEN.slice(1).map((h, i) => [i + 1, h.naam.replace(/^Huis /, '')] as [number, string]))}${knop('vecht', 'zwaard', 'Ten strijde', 'De legers staan klaar', 'eerst')}<button class="terug" data-m="terug">Terug</button>`;
  d.innerHTML = `<div class="menu">${schild('#2f5596', 'leeuw', 'groot')}<h1>Arvandor</h1>${los ? `<div id="los">${losHtml()}</div>` : nieuw ? `<div class="fel" id="m-begin">${nieuwHtml()}</div><div class="veld"><label>Naam van het rijk<input id="m-naam" maxlength="18" value="Arvandor" autocomplete="off"></label><label>Naam van de vorst<input id="m-vorst" maxlength="18" value="Reinoud" autocomplete="off"></label></div><div class="veld"><div class="segment" id="m-vrouw"><button data-v="0" class="aan">Koning</button><button data-v="1">Koningin</button></div></div><div class="veld"><label>Landschap (getal)<input id="m-zaad" inputmode="numeric" maxlength="6" value="${1 + Math.floor(Math.random() * 9999)}" autocomplete="off"></label></div><div class="fel"><span>Andere vorsten</span><div id="m-tegen">${moeilijk()}</div></div><button class="grootknop eerst" data-m="begin" id="m-start">${nieuwKnop()}</button><button class="terug" data-m="terug">Terug</button>` : `<p>Bouw een stad, straat voor straat, en leid je rijk van de middeleeuwen tot de eerste fabrieken: 1254 tot 1830.</p>${auto ? knop('laad:' + auto.plek, 'kroon', 'Verder spelen', `${veilig(auto.naam)}, ${MAANDEN[auto.maand]} ${auto.jaar} · ${getal(auto.bewoners)} inwoners`, 'eerst') : ''}${knop('stad', 'kasteel', 'Regeer de hoofdstad', 'Een grote stad met burcht, muren en havens', auto ? '' : 'eerst')}${knop('nieuw', 'kavels', 'Sticht een nieuw rijk', 'Klein of groot, in elk tijdperk van 1254 tot 1760')}${knop('los', 'slag', 'Losse veldslag', 'Leid een leger of een vloot, zonder je rijk op het spel te zetten')}${L.filter(q => q !== auto).map(q => knop('laad:' + q.plek, 'bewaar', `${veilig(q.naam)}, ${q.jaar}`, `${q.plek === 'auto' ? 'Automatisch bewaard' : 'Plek ' + (1 + 'abc'.indexOf(q.plek))} · ${getal(q.bewoners)} inwoners`)).join('')}<div class="voet">Iconen van game-icons.net (CC BY 3.0), foto's van Poly Haven en ambientCG (CC0).</div>`}</div>`; document.body.append(d);
  d.addEventListener('click', e => { const vr = (e.target as Element).closest<HTMLElement>('[data-v]'); if (vr) { G.speel('klik'); for (const b of d.querySelectorAll('#m-vrouw button')) b.classList.toggle('aan', b === vr); const n = d.querySelector<HTMLInputElement>('#m-vorst')!; if (/^(Reinoud|Machteld)$/.test(n.value)) n.value = vr.dataset.v === '1' ? 'Machteld' : 'Reinoud'; return; } const tg = (e.target as Element).closest<HTMLElement>('[data-t]')?.dataset.t; if (tg) { zetMoeilijk(tg); G.speel('klik'); d.querySelector('#m-tegen')!.innerHTML = moeilijk(); return; } const nw = (e.target as Element).closest<HTMLElement>('[data-n]')?.dataset.n; if (nw) { const [n, v] = nw.split(':'); if (n === 't') N0.t = +v; else if (n === 'volk') N0.volk = v as Volk; else { N0.soort = v as 'dorp'; if (v === 'stad' && !N0.t) N0.t = 1; } G.speel('klik'); d.querySelector('#m-begin')!.innerHTML = nieuwHtml(); d.querySelector('#m-start')!.innerHTML = nieuwKnop(); return; } const q = (e.target as Element).closest<HTMLElement>('[data-l]')?.dataset.l; if (q) { const [n, v] = q.split(':'); (L0 as unknown as Record<string, string | number>)[n] = n === 'tijdperk' || n === 'vijand' ? +v : v; G.speel('klik'); d.querySelector('#los')!.innerHTML = losHtml(); return; } const k = (e.target as Element).closest<HTMLElement>('[data-m]')?.dataset.m; if (k) { G.speel('klik'); void kiesMenu(k, d); } });
}
async function kiesMenu(k: string, d: HTMLElement) {
  if (k === 'nieuw') return void toonMenu(true); if (k === 'terug') return void toonMenu(); if (k === 'los') return void toonMenu(false, true); if (k === 'vecht') { try { await losseSlag(L0); } catch (e) { console.error(e); $('#laden').classList.add('uit'); alert('Het slagveld kon niet worden geladen.'); } return; } const [a, p] = k.split(':'), v = (id: string, s: string) => d.querySelector<HTMLInputElement>('#' + id)?.value.trim() || s;
  try {
    if (a === 'laad') { await wacht('Je rijk wordt wakker'); const b = await haal(p as Plek); if (!b) throw new Error('leeg'); zetSpel(Spel.van(b), b.camera); laatsteBewaring = performance.now(); await B.stijlBinnen(); } else if (a === 'begin') { laatsteBewaring = -performance.now(); await wacht(N0.soort === 'stad' ? 'De hoofdstad ontwaakt' : 'Het eerste dorp wordt gebouwd'); zetSpel(Spel.nieuw(N0.soort, Math.abs(parseInt(v('m-zaad', '7'), 10)) || 7, v('m-naam', 'Arvandor'), v('m-vorst', 'Reinoud'), !!d.querySelector('#m-vrouw [data-v="1"].aan'), N0.t, N0.volk)); { const r = spel.r; r.raad.tegenstand = M0.fel; r.b.opbouw = M0.opbouw; for (const h of r.vorsten()) for (const wat of ['opbouw', 'fel'] as const) r.raad.stel(h.id, wat, M0.per[h.id]?.[wat] ?? -1); } await B.stijlBinnen(); } else if (!spel.showcase || spel.w.tel > 20 || spel.r.start !== 1) { await wacht('De hoofdstad ontwaakt'); zetSpel(Spel.nieuw('stad', 7)); } else zetSpel(spel);
  } catch (e) { console.error(e); $('#laden').classList.add('uit'); alert('Dit spel kon niet worden geladen.'); return; }
  B.teken(spel.w, .016, cam.doel, cam.afstand); $('#laden').classList.add('uit'); speel();
}

// ─── Weer en klank ───
/** Laat de buien overtrekken. In het menu en op de foto's is het altijd mooi. */
function weersomslag(dt: number, loopt: boolean) {
  const vast = WEERSOORTEN[P.get('weer') ?? '']; if (loopt && !menu) weerT += dt; const d = vast ?? (I.weer && !menu && !P.has('vast') ? weerOp(weerT, spel.w.seed, spel.w.jaarT) : HELDER), f = vast ? 1 : 1 - Math.exp(-dt / 2.2); for (const k of Object.keys(W0) as (keyof Weer)[]) W0[k] += (d[k] - W0[k]) * f; B.k.weer = W0; B.straat.regen = W0.regen;
}
/** Vertelt de klankwereld wat er rond de camera is. */
function buiten(dt: number, vecht: boolean) {
  const r = spel.r, w = spel.w, d = cam.doel; if (KW.flits) { KW.flits = 0; B.k.flits = 1; } if (!G.klinkt && !W0.onweer) return; troepT -= dt; if (troepT <= 0) { troepT = .5; troepen = []; if (B.legers && !vecht) for (const g of B.legers.groepen.values()) if (Math.hypot(g.x - d.x, g.z - d.z) < 900) troepen.push({ x: g.x, z: g.z, vloot: g.l.vloot, loopt: g.plek.loopt, n: g.F.length, paard: troepLijst(g.l.troep).some(([e]) => eenheid(e).klasse === 'ruiter') }); G.voorraad(); }
  const v = r.d.vorstVan(0)?.id ?? -1; if (v !== vorst) { if (vorst >= 0 && v >= 0 && !menu) KW.treur(18); vorst = v; }
  const pr = r.prov[r.v.C.provincie(d.x, d.z)], b: Buiten = { steden: vecht ? [] : r.v.stedenKlaar(d.x, d.z, 1500), straat: vecht ? null : B.elders ?? B.straat, troepen, weer: W0, nacht: I.middag ? 0 : B.k.nacht, uur: I.middag ? 10 + (w.uur % 8) : w.uur, jaarT: w.jaarT, oproer: pr && !pr.zee ? Math.max(pr.onrust / GRENS, pr.id === r.thuis.id ? B.stad.taf?.T.onrust ?? 0 : 0) : 0, pauze: !menu && spel.pauze }; KW.stap(dt, { x: d.x, z: d.z, afstand: cam.afstand, yaw: cam.yaw }, b);
}

// ─── Hoofdlus ───
function lus(nu: number) {
  if (kapot) return; requestAnimationFrame(lus); const ms = Math.max(0, nu - laatst); laatst = nu; if (document.hidden) return; const dt = Math.min(.1, ms / 1000), teken = !(window as { STIL?: boolean }).STIL; tijd += dt; V.leeft(() => cam.stand);
  if (slag) { V.doe('slag', () => slag!.stap(dt), () => slagNood?.()); if (!slag) return; V.doe('camera', () => cam.stap(dt)); if (teken) V.doe('beeld', () => B.teken(B.wereld, slag!.pauze ? 0 : dt, cam.doel, cam.afstand), () => terugval('beeld')); V.doe('klank', () => buiten(dt, true)); regel(ms); return; }
  const w = spel.w;
  V.doe('spel', () => { if (menu) { cam.yaw += dt * .018; w.dagklok(dt * .5); } else if (ui?.dicht !== false) spel.stap(dt, stand === 'laag' ? 6 : 8); });
  const loopt = menu || !spel.pauze; V.doe('straat', () => { B.straat.beleg = spel.r.beleg; B.stad.beleg = !!spel.r.beleg; if (loopt) B.straten(dt * (menu ? 1 : Math.min(2, spel.snelheid)), cam.doel, Math.min(420, Math.max(70, cam.afstand * 1.1))); });
  V.doe('camera', () => { bios?.stap(dt); cam.stap(dt); }); if (!menu) V.doe('gereedschap', () => tools.stap(), nieuwBedien); V.doe('weer', () => weersomslag(dt, loopt)); if (teken) V.doe('beeld', () => { B.teken(w, loopt ? dt : 0, cam.doel, cam.afstand); bios?.naBeeld(doek); }, () => terugval('beeld')); if (!menu) { V.doe('plaatjes', () => foto.stap()); V.doe('schermen', () => ui?.stap(dt, tijd), nieuwBedien); } V.doe('klank', () => buiten(dt, false));
  for (const g of w.gebeurtenissen) { if (g.soort === 'maand') maandBewaren = true; else if (g.soort === 'bres' && !menu) B.legers?.beleg.val(g.x!, g.z!); else if (g.soort === 'storm' && !menu && Math.hypot(g.x! - cam.doel.x, g.z! - cam.doel.z) < 700) G.strijd('s-hoorn', .7); } w.gebeurtenissen.length = 0; if (!menu) opTijd(); regel(ms);
}
/** Bewaart vanzelf: bij een nieuwe maand en anders elke drie kwart minuut, nooit terwijl je een vinger op het scherm hebt. Een nieuw rijk wordt na een paar tellen al vastgelegd. */
function opTijd() { const t = performance.now(), d = t - laatsteBewaring; if (bezig || cam.aantalVingers || t - invoer < 700 || !(laatsteBewaring < 0 ? t + laatsteBewaring > 4000 : d > 30000 && (maandBewaren || d > 45000 && (!spel.pauze || invoer > laatsteBewaring)))) return; maandBewaren = false; void bewaar('auto').catch(() => { laatsteBewaring = t; }); }
/** De knoppen of het gereedschap blijven haperen: bouw ze opnieuw op, het rijk zelf loopt gewoon door. */
function nieuwBedien() { const p = spel.pauze; bios?.stop(); ui?.weg(); ui = null; tools?.ruimOp(); tools = new Gereedschap(spel, B, cam, doek); speel(); spel.pauze = p; }

/** Tijdperk uit de adresbalk, om direct in een later jaar te kijken. */ const begin = (n: number) => Math.min(STARTJAREN.length - 1, Math.max(n, Math.floor(+(P.get('eeuw') ?? n)) || n));
async function start() {
  zetIconen(); try { B = new Beeld(doek, './', Q); } catch { $('#laden p').textContent = 'Dit apparaat ondersteunt geen WebGL 2, en dat heeft het spel nodig.'; return; }
  const bk = $('#laden i'); await Promise.all([B.laad(f => { bk.style.width = `${4 + f * 88}%`; }), document.fonts.load('20px Marcellus').catch(() => {})]); $('#laden p').textContent = 'De stad wordt gebouwd'; await new Promise(k => setTimeout(k, 30));
  meet(); foto = new Plaatjes(B); const hervat = V.middenIn && V.vallen < 5 && !['speel', 'dorp', 'slag', 'eeuw'].some(k => P.has(k)), verder = hervat || P.has('verder') ? await haal('auto').catch(() => undefined) : undefined; if (verder) V.hervat(); if (verder) zetSpel(Spel.van(verder), hervat && V.vorig!.camera && V.vorig!.op > verder.op - 2000 ? V.vorig!.camera : verder.camera); else zetSpel(P.has('dorp') ? Spel.nieuw('dorp', +(P.get('seed') ?? 7), undefined, undefined, undefined, begin(0)) : Spel.nieuw('stad', +(P.get('seed') ?? 7), undefined, undefined, undefined, begin(1))); await B.stijlBinnen(); addEventListener('resize', meet); document.addEventListener('visibilitychange', () => { if (document.hidden && !menu) void bewaar('auto').catch(() => {}); }); B.teken(spel.w, .016, cam.doel, cam.afstand);
  if (P.has('slag')) { Object.assign(L0, { soort: P.get('slag') || 'veld', kant: P.has('verdedig') ? 'verdedig' : 'aanval', groot: P.get('groot') ?? 'middel', tijdperk: +(P.get('tijdperk') ?? 1), vijand: +(P.get('vijand') ?? 1) }); await losseSlag(L0); } else if (verder) { history.replaceState(null, '', location.pathname); speel(); laatsteBewaring = performance.now(); if (V.net) ui!.toast('info', 'oog', 'Je speelt verder waar je was', V.vallen > 2 ? 'Je toestel had weer te weinig geheugen. Het beeld staat nu een stand lager; in de instellingen kies je zelf.' : 'Je toestel had te weinig geheugen. Het beeld is nu iets lichter.'); } else if (P.has('speel')) speel(); else await toonMenu(); laatst = performance.now(); requestAnimationFrame(lus); $('#laden').classList.add('uit'); void B.haalSpullen(); setTimeout(() => { if (B.q.tex === 'hoog' && !zuinig) void B.verfijn().catch(e => console.warn('scherpe texturen overgeslagen', e)); }, 1500); geladen = true;
}
void start().catch(e => mislukt(e, 'Er ging iets mis bij het laden.'));

// ─── Vangnet ───
/** Laden mislukt of beeld weggevallen: zeg wat er misging en geef een uitweg, ook als juist deze stand het probleem is. */
function mislukt(e: unknown, tekst: string, verder = false) {
  console.error(e); const l = $('#laden'), n = ({ ultra: 'hoog', hoog: 'midden', midden: 'laag', laag: null } as const)[stand], p = $('#laden p'), k = document.createElement('small'), rij = document.createElement('nav'); l.classList.remove('uit'); l.querySelector('nav')?.remove(); p.textContent = tekst; k.textContent = `${stand} · ${String((e as Error)?.message ?? e).slice(0, 140)}`; p.append(k);
  const ga = () => { const q = new URLSearchParams(location.search); q.delete('stand'); if (verder) q.set('verder', ''); location.href = `${location.pathname}?${q}`; }, kn = (t: string, c: string, f: () => void) => { const b = document.createElement('button'); b.className = `kn ${c}`; b.textContent = t; b.onclick = f; rij.append(b); };
  kn(verder ? 'Verder spelen' : 'Opnieuw proberen', 'goud', verder ? ga : () => location.reload()); if (n) kn(`Start op ${n[0].toUpperCase()}${n.slice(1)}`, '', () => { I.kwaliteit = n; bewaarI(); ga(); }); l.append(rij);
}
/** Het beeld is weggevallen (op een telefoon meestal te weinig geheugen): bewaar het spel, laad alleen het beeld opnieuw en ga verder op dezelfde plek. Blijft het gebeuren, dan kiest de speler. */
async function terugval(reden: string) {
  if (kapot) return; kapot = true; const speelt = !!spel && !menu, n = V.gevallen(); if (speelt) { for (let i = 0; bezig && i < 20; i++) await new Promise(k => setTimeout(k, 100)); await bewaar('auto').catch(() => {}); } if (!geladen || n > 4) { mislukt(reden, speelt ? 'Het beeld viel weg, waarschijnlijk door te weinig geheugen. Je spel is bewaard.' : 'Het beeld viel weg, waarschijnlijk door te weinig geheugen.', speelt); return; }
  $('#laden p').textContent = 'Het beeld wordt hersteld'; $('#laden').classList.remove('uit'); const q = new URLSearchParams(location.search); for (const k of ['speel', 'dorp', 'slag', 'eeuw', 'verder']) q.delete(k); if (speelt) q.set('verder', ''); location.replace(`${location.pathname}?${q}`);
}
doek.addEventListener('webglcontextlost', e => { e.preventDefault(); if (document.hidden) document.addEventListener('visibilitychange', () => void terugval('videokaart gestopt'), { once: true }); else void terugval('videokaart gestopt'); });
