// Proefopstelling voor schermafdrukken: ?stand=hoog en window.kijk(x, z, afstand, draai, kantel).
import * as THREE from 'three';
import { Beeld } from './render/beeld';
import { StadCamera } from './render/camera';
import type { Stand } from './render/kern';
import { Wereld } from './simulatie/wereld';
import { begindorp, hoofdstad } from './simulatie/steden';
const P = new URLSearchParams(location.search), doek = document.getElementById('d') as HTMLCanvasElement, B = new Beeld(doek, './', Beeld.kwaliteit((P.get('stand') ?? 'midden') as Stand)); const w = new Wereld(+(P.get('seed') ?? 7)); if (P.has('dorp')) begindorp(w); else hoofdstad(w);
const T = window as unknown as Record<string, unknown>; T.fout = []; const tE = console.error; console.error = (...a) => { (T.fout as string[]).push(a.join(' ').slice(0, 3000)); tE(...a); };
await B.laad(() => {}); B.begin(w); B.stad.volk = +(P.get('volk') ?? 0); B.maat(innerWidth, innerHeight, +(P.get('dpr') ?? 1)); const c = new StadCamera(B.k.cam, doek, w.kaart); T.THREE = THREE; T.w = w; T.B = B; T.kijk = (x: number, z: number, a: number, y: number, p: number, uur?: number, jaar?: number) => { if (uur !== undefined) { B.altijdMiddag = false; w.uur = uur; } if (jaar !== undefined) w.tel = Math.round((((jaar - .25) + 1) % 1) * 3600); c.zet(x, z, a, y, p); B.teken(w, .1, c.doel, a); for (let i = 0; i < 120; i++) B.straat.stap(i < 110 ? .05 : .2, c.doel, Math.max(80, a * .9), 1); B.teken(w, .1, c.doel, a); B.r.getContext().finish(); return JSON.stringify(B.stats); }; T.klaar = true;
