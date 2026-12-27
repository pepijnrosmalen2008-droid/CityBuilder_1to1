import { Beeld } from './render/beeld';
import { StadCamera } from './render/camera';
import { Kwaliteit, Stand } from './render/kern';
import { Gereedschap } from './gereedschap';
import { Geluid } from './geluid';
import { Bewaard, Plek, haal, lijst } from './opslag';
import { Spel } from './spel';
import { DRUKTE } from './simulatie/straat';
import { MAANDEN } from './simulatie/wereld';
import { getal, ic, schild, veilig, zetIconen } from './ui/basis';
import { Plaatjes } from './ui/plaatjes';
import { UI } from './ui/ui';

// ════════════════════════════════════════════════════════════════════════════════════
// ARVANDOR: laden, beginscherm, hoofdlus en zelfregelende beeldkwaliteit
// ════════════════════════════════════════════════════════════════════════════════════
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!, P = new URLSearchParams(location.search), doek = $<HTMLCanvasElement>('#doek'), tik = matchMedia('(pointer: coarse)').matches;
interface Instel { kwaliteit: Stand | 'auto'; middag: boolean; geluid: boolean; auto: Stand | null }
const I: Instel = { kwaliteit: 'auto', middag: true, geluid: true, auto: null }; try { Object.assign(I, JSON.parse(localStorage.getItem('arvandor') ?? '{}')); } catch { /* zonder opslag spelen we gewoon met de standaard */ }
const bewaarI = () => { try { localStorage.setItem('arvandor', JSON.stringify(I)); } catch { /* idem */ } };
/** Eerste schatting van wat dit apparaat aankan; de hoofdlus stelt daarna bij. */
function schat(): Stand { if (I.auto) return I.auto; const c = document.createElement('canvas').getContext('webgl2'), x = c?.getExtension('WEBGL_debug_renderer_info'), g = String(c && x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); c?.getExtension('WEBGL_lose_context')?.loseContext(); const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 4, k = navigator.hardwareConcurrency || 4; if (/SwiftShader|llvmpipe|Mali-(4|T|G5[12])|Adreno.*\b[345]\d\d\b|PowerVR/i.test(g) || mem <= 2 || k <= 3) return 'laag'; if (!tik && /NVIDIA|GeForce|RTX|Radeon (RX|Pro)|Apple M\d/i.test(g) && mem >= 8) return 'hoog'; return 'midden'; }
const stand: Stand = (P.get('stand') as Stand | null) ?? (I.kwaliteit === 'auto' ? schat() : I.kwaliteit), Q: Kwaliteit = Beeld.kwaliteit(stand), vast = P.has('vast'); if (P.has('kaal')) Q.hdr = false; if (tik && stand !== 'hoog') Q.dpr = stand === 'laag' ? 1.1 : 1.6;
const G = new Geluid(); G.aan = I.geluid;

let B: Beeld, cam: StadCamera, spel: Spel, tools: Gereedschap, ui: UI | null = null, foto: Plaatjes, menu = true, laatst = 0, tijd = 0, bezig = false, laatsteBewaring = 0, maandBewaren = false;
const F = { ms: 25, n: 0, traag: 0, vlot: 0 };

function meet() { B.maat(innerWidth, innerHeight, devicePixelRatio || 1); }
/** Houdt het spel vloeiend: eerst minder beeldpunten, dan minder detail ver weg. */
function regel(ms: number) {
  if (ms > 200) return; F.ms += (ms - F.ms) * .06; if (vast || ++F.n < 45) return; if (F.ms > 31) { F.traag++; F.vlot = 0; } else if (F.ms < 19) { F.vlot++; F.traag = 0; } else F.traag = F.vlot = 0;
  if (F.traag > 40) { F.traag = 0; F.n = 0; if (B.hdr?.hoek && B.schaal < .85) B.hdr.hoek = false; else if (B.schaal > .62) { B.schaal = Math.max(.6, B.schaal - .1); meet(); } else if (B.q.lod > .5) B.q.lod *= .84; else if (I.kwaliteit === 'auto' && stand !== 'laag') { I.auto = stand === 'hoog' ? 'midden' : 'laag'; bewaarI(); } }
  else if (F.vlot > 240) { F.vlot = 0; F.n = 0; if (B.schaal < 1) { B.schaal = Math.min(1, B.schaal + .08); meet(); } else if (B.q.lod < Beeld.kwaliteit(stand).lod) B.q.lod *= 1.1; }
}

function zetSpel(s: Spel, c?: Bewaard['camera']) {
  ui?.weg(); ui = null; tools?.ruimOp(); spel = s; B.begin(s.w); B.altijdMiddag = I.middag; if (cam) cam.t = s.w.kaart; else cam = new StadCamera(B.k.cam, doek, s.w.kaart); cam.volg = null; tools = new Gereedschap(s, B, cam, doek); if (c) cam.zet(c.x, c.z, c.afstand, c.yaw * 57.2958, c.pitch * 57.2958); else { const b = [...s.w.gebouwen.values()].find(g => g.type === 'kasteel') ?? s.begin; if (s.showcase) cam.zet(b.x * .55, b.z * .55 + 60, 540, 28, 24); else cam.zet(s.begin.x - 6, s.begin.z - 34, 250, 24, 25); }
}
function speel() { menu = false; $('#begin')?.classList.add('uit'); setTimeout(() => $('#begin')?.remove(), 500); ui = new UI(spel, tools, cam, foto, { bewaar, menu: () => { void bewaar('auto').catch(() => {}).then(() => { ui?.weg(); ui = null; tools.kies({ soort: 'kies' }); toonMenu(); }); }, instelling, geluid: n => G.speel(n), stand: () => ({ kwaliteit: I.kwaliteit, middag: I.middag, geluid: I.geluid, fps: 1000 / F.ms, schaal: B.schaal, opdrachten: B.stats.opdrachten, driehoeken: B.stats.driehoeken, telMs: spel.telMs }) }); ui.straat = l => B.straat.beschrijf(l); ui.kamp = () => B.straat.kamp; spel.pauze = false; cam.eenVingerPannen(); (window as unknown as Record<string, unknown>).A = { B, spel, cam, ui, tools }; }
async function bewaar(p: Plek) { if (bezig) return; bezig = true; try { await spel.bewaar(p, cam.stand); laatsteBewaring = performance.now(); } finally { bezig = false; } }
function instelling(n: string, v: string) {
  if (n === 'middag') { I.middag = v === 'ja'; B.altijdMiddag = I.middag; } else if (n === 'geluid') { I.geluid = v === 'ja'; G.zet(I.geluid); } else if (n === 'kwaliteit' && v !== I.kwaliteit) { I.kwaliteit = v as Stand; I.auto = null; bewaarI(); void bewaar('auto').then(() => { const u = new URL(location.href); u.search = '?verder'; location.href = u.href; }, () => ui?.toast('gevaar', 'nee', 'Bewaren lukte niet, dus het beeld blijft zoals het is')); return; } bewaarI();
}

// ─── Beginscherm ───
const wacht = (t: string) => new Promise<void>(k => { const l = $('#laden'); l.querySelector('p')!.textContent = t; l.classList.remove('uit'); requestAnimationFrame(() => setTimeout(k, 60)); });
async function toonMenu(nieuw = false) {
  menu = true; $('#begin')?.remove(); const L = await lijst(), d = document.createElement('div'); d.id = 'begin'; const knop = (doe: string, i: string, t: string, s: string, k = '') => `<button class="grootknop ${k}" data-m="${doe}">${ic(i)}<div><b>${t}</b><span>${s}</span></div></button>`; const auto = L.find(q => q.plek === 'auto') ?? L[0];
  d.innerHTML = `<div class="menu">${schild('#2f5596', 'leeuw', 'groot')}<h1>Arvandor</h1>${nieuw ? `<p>Een burcht, een rivier en een handvol gezinnen. De rest is aan jou.</p><div class="veld"><label>Naam van het rijk<input id="m-naam" maxlength="18" value="Arvandor" autocomplete="off"></label><label>Naam van de vorst<input id="m-vorst" maxlength="18" value="Reinoud" autocomplete="off"></label></div><div class="veld"><label>Landschap (getal)<input id="m-zaad" inputmode="numeric" maxlength="6" value="${1 + Math.floor(Math.random() * 9999)}" autocomplete="off"></label></div>${knop('dorp', 'kavels', 'Sticht het dorp', 'Lente 1254, met uitleg bij je eerste stappen', 'eerst')}<button class="terug" data-m="terug">Terug</button>` : `<p>Bouw een middeleeuwse stad, straat voor straat, en leid het rijk van 1254 tot 1500.</p>${auto ? knop('laad:' + auto.plek, 'kroon', 'Verder spelen', `${veilig(auto.naam)}, ${MAANDEN[auto.maand]} ${auto.jaar} · ${getal(auto.bewoners)} inwoners`, 'eerst') : ''}${knop('stad', 'kasteel', 'Regeer de hoofdstad', 'Een grote stad met burcht, muren en havens', auto ? '' : 'eerst')}${knop('nieuw', 'kavels', 'Sticht een nieuw rijk', 'Begin klein en leer het spel stap voor stap')}${L.filter(q => q !== auto).map(q => knop('laad:' + q.plek, 'bewaar', `${veilig(q.naam)}, ${q.jaar}`, `${q.plek === 'auto' ? 'Automatisch bewaard' : 'Plek ' + (1 + 'abc'.indexOf(q.plek))} · ${getal(q.bewoners)} inwoners`)).join('')}<div class="voet">Iconen van game-icons.net (CC BY 3.0), foto's van Poly Haven en ambientCG (CC0).</div>`}</div>`; document.body.append(d);
  d.addEventListener('click', e => { const k = (e.target as Element).closest<HTMLElement>('[data-m]')?.dataset.m; if (k) { G.speel('klik'); void kiesMenu(k, d); } });
}
async function kiesMenu(k: string, d: HTMLElement) {
  if (k === 'nieuw') return void toonMenu(true); if (k === 'terug') return void toonMenu(); const [a, p] = k.split(':'), v = (id: string, s: string) => d.querySelector<HTMLInputElement>('#' + id)?.value.trim() || s;
  try {
    if (a === 'laad') { await wacht('Je rijk wordt wakker'); const b = await haal(p as Plek); if (!b) throw new Error('leeg'); zetSpel(Spel.van(b), b.camera); } else if (a === 'dorp') { await wacht('Het eerste dorp wordt gebouwd'); zetSpel(Spel.nieuw('dorp', Math.abs(parseInt(v('m-zaad', '7'), 10)) || 7, v('m-naam', 'Arvandor'), v('m-vorst', 'Reinoud'))); } else if (!spel.showcase || spel.w.tel > 20) { await wacht('De hoofdstad ontwaakt'); zetSpel(Spel.nieuw('stad', 7)); } else zetSpel(spel);
  } catch (e) { console.error(e); $('#laden').classList.add('uit'); alert('Dit spel kon niet worden geladen.'); return; }
  B.teken(spel.w, .016, cam.doel, cam.afstand); $('#laden').classList.add('uit'); speel();
}

// ─── Hoofdlus ───
function lus(nu: number) {
  requestAnimationFrame(lus); const ms = Math.max(0, nu - laatst); laatst = nu; if (document.hidden) return; const dt = Math.min(.1, ms / 1000); tijd += dt; const w = spel.w;
  if (menu) { cam.yaw += dt * .018; w.dagklok(dt * .5); } else if (ui?.dicht !== false) spel.stap(dt, stand === 'laag' ? 6 : 8);
  const loopt = menu || !spel.pauze; B.straat.beleg = spel.r.beleg; if (loopt) B.straat.stap(dt * (menu ? 1 : Math.min(2, spel.snelheid)), cam.doel, Math.min(420, Math.max(70, cam.afstand * 1.1)), 1);
  cam.stap(dt); if (!menu) tools.stap(); if (!(window as { STIL?: boolean }).STIL) B.teken(w, loopt ? dt : 0, cam.doel, cam.afstand); if (!menu) { foto.stap(); ui?.stap(dt, tijd); } G.stap(dt, cam.afstand, I.middag ? 1 : DRUKTE(w.uur), I.middag ? 0 : B.k.nacht);
  for (const g of w.gebeurtenissen) if (g.soort === 'maand') maandBewaren = true; w.gebeurtenissen.length = 0; if (maandBewaren && !menu && performance.now() - laatsteBewaring > 60000 && !cam.aantalVingers) { maandBewaren = false; void bewaar('auto').catch(() => { laatsteBewaring = performance.now(); }); } regel(ms);
}

async function start() {
  zetIconen(); try { B = new Beeld(doek, './', Q); } catch { $('#laden p').textContent = 'Dit apparaat ondersteunt geen WebGL 2, en dat heeft het spel nodig.'; return; }
  const bk = $('#laden i'); await Promise.all([B.laad(f => { bk.style.width = `${4 + f * 88}%`; }), document.fonts.load('20px Marcellus').catch(() => {})]); $('#laden p').textContent = 'De stad wordt gebouwd'; await new Promise(k => setTimeout(k, 30));
  meet(); foto = new Plaatjes(B); const verder = P.has('verder') ? await haal('auto').catch(() => undefined) : undefined; if (verder) zetSpel(Spel.van(verder), verder.camera); else zetSpel(P.has('dorp') ? Spel.nieuw('dorp', +(P.get('seed') ?? 7)) : Spel.nieuw('stad', +(P.get('seed') ?? 7))); addEventListener('resize', meet); document.addEventListener('visibilitychange', () => { if (document.hidden && !menu) void bewaar('auto').catch(() => {}); }); B.teken(spel.w, .016, cam.doel, cam.afstand);
  if (verder) { history.replaceState(null, '', location.pathname); speel(); } else if (P.has('speel')) speel(); else await toonMenu(); laatst = performance.now(); requestAnimationFrame(lus); $('#laden').classList.add('uit'); setTimeout(() => { if (stand === 'hoog') void B.verfijn(); }, 1500);
}
void start().catch(e => { console.error(e); $('#laden p').textContent = 'Er ging iets mis bij het laden. Ververs de pagina om het opnieuw te proberen.'; });
