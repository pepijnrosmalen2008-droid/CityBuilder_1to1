import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { Bouwer, occlusie } from './bouwer';
import { MODELLEN } from './modellen';
import './modellen2';
import './mensen';
import './oorlog';
import './modellen3';
import './ophaalbrug';
import './reiziger';
import './belegen';
import './latertijd';
import './stijlen';
import './pracht';
import './kleding';
import './vervoer';
import './volken';
import './landstreek';
import './tafereel';
import './palissade';
import './torens';
import type { Bibliotheek, ModelInfo } from '../src/render/lagen';

const f16 = (v: number) => { const s = v < 0 ? 0x8000 : 0; v = Math.abs(v); if (v < 6.1e-5) return s | Math.round(v / 5.96e-8); if (v > 65504) return s | 0x7bff; const e = Math.floor(Math.log2(v)); const m = Math.round((v / 2 ** e - 1) * 1024); return m === 1024 ? s | ((e + 16) << 10) : s | ((e + 15) << 10) | m; };
/**
 * Alle modellen in één bestand: positie int16 x4 (w = zwaaigewicht of draaihoogte), normaal int8 x3 + occlusie,
 * uv half-float x2, extra uint8 x4 (laag, bewegend deel, tint, gloed) = 20 bytes per hoekpunt. Index uint32.
 */
/** Occlusie rekenen is het trage deel; ongewijzigde modellen komen uit de tussenopslag. */
function bewaard(map: string, wat: unknown[], reken: () => Float32Array): Float32Array { const f = `${map}/${createHash('sha1').update(JSON.stringify(wat)).digest('hex')}.ao`; if (existsSync(f)) { const b = readFileSync(f); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } const a = reken(); writeFileSync(f, new Uint8Array(a.buffer)); return a; }
/** Wat alleen op het slagveld nodig is, staat in een eigen pakket dat pas bij de eerste slag wordt geladen. */
const strijd = (n: string) => /^[stv]-|^(pijl|kei|puin)$/.test(n);
/** Spullen voor taferelen op straat, `d-…`, komen na het begin binnen. De palissade en de uitgebouwde torens komen met hetzelfde pakket mee. */
const tafereel = (n: string) => n.startsWith('d-') || n.startsWith('palissade') || /^wachttoren[234]/.test(n);
/** Gebouwen in de stijl van een latere eeuw heten `naam:stijl` en krijgen een pakket per stijl. */
const later = (n: string) => !tafereel(n) && (n.includes(':') || n.includes('@')), /** Bouwkunst van een ander volk heet `naam@volk`, met een pakket per volk. */ VOLKNR = (process.env.VOLK ?? '1,2,3,4,5').split(',').map(Number).filter(Boolean), STIJLNR = (process.env.STIJL ?? (process.env.VOLK ? '' : '1,2,3')).split(',').map(Number).filter(Boolean); /** Alleen de stijlen opnieuw bakken: STIJL=1,2 node bak/modellen.mjs <werkmap>. */ const LOS = !!process.env.STIJL || !!process.env.VOLK; /** Snel een vorm bekijken, zonder schaduw en zonder fijne modellen: RUW=1. */ const RUW = !!process.env.RUW;
/** Rekent alvast de occlusie van een deel van de modellen uit, zodat meerdere processen het werk verdelen. */
/** Eén pakket opnieuw: PAK=oorlog of PAK=tafereel. */ const ALLEEN = process.env.PAK, KIES: Record<string, (n: string) => boolean> = { oorlog: n => strijd(n), tafereel: n => tafereel(n) };
export function vooraf(i: number, n: number) { if (RUW) return; let z = 1, q = 0; const beurt = () => q++ % n === i; const opslag = new URL('./ao', import.meta.url).pathname; mkdirSync(opslag, { recursive: true }); for (const [naam, m] of Object.entries(MODELLEN)) { z++; if (m.mens && ALLEEN !== 'oorlog' || (LOS && !later(naam)) || (ALLEEN && !KIES[ALLEEN](naam))) continue; const a = [0, 1, 2].map(k => { const b = new Bouwer(k, z); m.f(b); return b; }); if (beurt()) for (const b of a) schaduw(opslag, m, b, a[0]); if (!FIJN(naam) && !LFIJN(naam)) continue; const b = new Bouwer(0, z); b.fijn = true; m.f(b); if (a[0].idx.length !== b.idx.length && beurt()) schaduw(opslag, m, b, b); } }
const schaduw = (opslag: string, m: { bereik?: number; grond?: boolean; mens?: boolean }, b: Bouwer, bron: { p: number[]; idx: number[] }) => RUW ? new Float32Array(b.p.length / 3).fill(.86) : bewaard(opslag, ['v1', b.p, b.n, b.aoVast, bron.p, bron.idx, m.bereik, m.grond, m.mens], () => occlusie(b, bron, m.bereik ?? 3, m.grond !== false, m.mens ? .012 : .05, m.mens ? 160 : 40));
export async function pak(werk: string, uit: string) { if (ALLEEN) return pakDeel(werk, uit, ALLEEN, KIES[ALLEEN], false); for (const st of STIJLNR) { await pakDeel('', uit, `stijl${st}`, n => later(n) && n.endsWith(`:${st}`), false); if (!RUW) await pakDeel('', uit, `fijn${st}`, n => later(n) && n.endsWith(`:${st}`) && LFIJN(n), false); } for (const v of process.env.STIJL && !process.env.VOLK ? [] : VOLKNR) { await pakDeel('', uit, `volk${v}`, n => n.endsWith(`@${v}`), false); if (!RUW) await pakDeel('', uit, `fijnvolk${v}`, n => n.endsWith(`@${v}`) && LFIJN(n), false); } if (LOS) return; await pakDeel(werk, uit, 'modellen', n => !strijd(n) && !tafereel(n) && !later(n), true); await pakDeel(werk, uit, 'oorlog', strijd, false); await pakDeel(werk, uit, 'tafereel', tafereel, false); /* fijne bomen voor stand Ultra */ if (existsSync(`${werk}/bomen-uit/fijn-eik.json`)) await pakDeel(werk, uit, 'bomen', () => false, true, 'fijn-'); /* huizen van dichtbij, stand Ultra */ await pakFijn(uit); /* ondergroei en stenen */ if (existsSync(`${werk}/natuur-uit/varen1.json`)) await pakDeel(werk, uit, 'natuur', () => false, false); }
/** Eén niveau per model, en alleen modellen waar het fijnste niveau echt iets toevoegt. */
const FIJN = (n: string) => !strijd(n) && !tafereel(n) && !later(n) && !MODELLEN[n].mens && !/^(kasteel[23]|universiteit|kathedraal|molen)/.test(n);
/** Van de latere stijlen krijgen huizen en kerken een fijn niveau; een paleis is van zichzelf al fijn genoeg. */ const LFIJN = (n: string) => later(n) && !MODELLEN[n].mens && !/^(kasteel|universiteit|kathedraal|haven|fort@|kar|koets|kogge|vissersboot)/.test(n);
const pakFijn = (uit: string) => pakDeel('', uit, 'fijn', FIJN, false);
async function pakDeel(werk: string, uit: string, bestand: string, mee: (n: string) => boolean, metBomen: boolean, voor = '') {
  const SCHAAL = 80, P: number[] = [], N: number[] = [], U: number[] = [], E: number[] = [], I: number[] = [], info: Record<string, ModelInfo> = {}; const t0 = Date.now(); const rap: string[] = [];
  const voeg = (naam: string, nivs: { p: number[]; n: number[]; uv: number[]; ex: number[]; w: number[]; ao: ArrayLike<number>; idx: number[]; flip: boolean }[]) => {
    let r = 0, h = 0, b = 0, d = 0, y0 = 0, a = 0; const niv = nivs.map((m, k) => {
      const v0 = P.length / 4, s = I.length, map = new Map<string, number>(), her = new Int32Array(m.p.length / 3); 
      for (let i = 0; i < m.p.length / 3; i++) {
        const x = m.p[i * 3], y = m.p[i * 3 + 1], z = m.p[i * 3 + 2]; if (k === 0) { r = Math.max(r, Math.hypot(x, y, z)); h = Math.max(h, y); y0 = Math.min(y0, y); b = Math.max(b, Math.abs(x) * 2); d = Math.max(d, Math.abs(z) * 2); if (y > 0 && y < 2.6 && Math.abs(x) < 4) a = Math.max(a, -z); }
        const q = [Math.round(x / SCHAAL * 32767), Math.round(y / SCHAAL * 32767), Math.round(z / SCHAAL * 32767), Math.round(Math.max(-1, Math.min(1, m.w[i] / 4)) * 32767)], n = [0, 1, 2].map(c => Math.round(m.n[i * 3 + c] * 127)).concat(Math.round((m.ao[i] * 2 - 1) * 127)), u = [f16(m.uv[i * 2]), f16(m.flip ? 1 - m.uv[i * 2 + 1] : m.uv[i * 2 + 1])], e = m.ex.slice(i * 4, i * 4 + 4);
        const sl = [...q, ...n, ...u, ...e].join(); let j = map.get(sl); if (j === undefined) { j = P.length / 4; map.set(sl, j); P.push(...q); N.push(...n); U.push(...u); E.push(...e); } her[i] = j;
      }
      for (let i = 0; i < m.idx.length; i += 3) { const [a, b2, c] = [her[m.idx[i]], her[m.idx[i + 1]], her[m.idx[i + 2]]]; if (a !== b2 && b2 !== c && a !== c) I.push(a, b2, c); }
      void v0; return { is: s, ic: I.length - s };
    });
    info[naam] = { niv, r: +r.toFixed(2), h: +h.toFixed(2), b: +b.toFixed(2), d: +d.toFixed(2), y0: +y0.toFixed(2), a: +a.toFixed(2) }; rap.push(`${naam} ${niv.map(q => q.ic / 3).join('/')}`);
  };
  let zaad = 1; const opslag = new URL('./ao', import.meta.url).pathname; mkdirSync(opslag, { recursive: true });
  for (const [naam, m] of Object.entries(MODELLEN)) {
    zaad++; if (!mee(naam)) continue; const fijn_ = bestand.startsWith('fijn'), maak = (n: number, fijn = false) => { const b = new Bouwer(n, zaad); b.fijn = fijn; m.f(b); return b; }; const B = fijn_ ? [maak(0, true)] : [0, 1, 2].map(n => maak(n)); if (fijn_ && B[0].idx.length === maak(0).idx.length) continue;
    // Mensen: wisselende spullen werpen geen ingebakken schaduw, want ze zijn er niet altijd.
    const vast = (b: Bouwer) => ({ p: b.p, idx: b.idx.filter((_, i, a) => b.ex[a[i - i % 3] * 4 + 3] === 0) });
    voeg(naam, B.map(b => { const bron = m.mens ? vast(b) : B[0]; return { p: b.p, n: b.n, uv: b.uv, ex: b.ex, w: b.w, ao: schaduw(opslag, m, b, bron), idx: b.idx, flip: true }; }));
  }
  const bomen: Record<string, unknown> = {};
  if (metBomen) for (const naam of ['eik', 'linde', 'wilg', 'spar', 'den']) {
    const f = `${werk}/bomen-uit/${voor}${naam}.json`; if (!existsSync(f)) { console.log('ontbreekt', naam); continue; } const t = JSON.parse(readFileSync(f, 'utf8'));
    voeg(naam, t.niv.map((m: { pos: number[]; nor: number[]; uv: number[]; ex: number[]; idx: number[] }) => { const n = m.pos.length / 3, ex: number[] = [], w: number[] = [], ao: number[] = []; for (let i = 0; i < n; i++) { ex.push(m.ex[i * 3 + 1], 0, 0, 0); ao.push(Math.max(.08, m.ex[i * 3])); w.push(m.ex[i * 3 + 2]); } return { p: m.pos, n: m.nor, uv: m.uv, ex, w, ao, idx: m.idx, flip: false }; }));
    bomen[naam] = { R: t.R, cen: t.cen, hoogte: t.hoogte, breed: t.breed };
  }
  if (bestand === 'natuur') for (const f of readdirSync(`${werk}/natuur-uit`).filter(f => f.endsWith('.json')).sort()) {
    const t = JSON.parse(readFileSync(`${werk}/natuur-uit/${f}`, 'utf8')) as { hard: boolean; niv: { pos: number[]; nor: number[]; uv: number[]; ex: number[]; ao?: number[]; idx: number[] }[] }, bron = { p: t.niv[0].pos, idx: t.niv[0].idx };
    voeg(f.slice(0, -5), t.niv.map(m => { const n = m.pos.length / 3, ex: number[] = [], w: number[] = [], doel = { p: m.pos, n: m.nor, aoVast: new Array(n).fill(-1) } as unknown as Bouwer; for (let i = 0; i < n; i++) { ex.push(m.ex[i * 3], m.ex[i * 3 + 1], 0, 0); w.push(m.ex[i * 3 + 2]); } return { p: m.pos, n: m.nor, uv: m.uv, ex, w, ao: m.ao ? m.ao.map(a => Math.max(.1, a)) : bewaard(opslag, ['n1', m.pos, m.nor, bron.p, bron.idx, t.hard], () => occlusie(doel, bron, t.hard ? 1.5 : .5, true, t.hard ? .03 : .008, 48)), idx: m.idx, flip: false }; }));
  }
  const vc = P.length / 4, ic = I.length, buf = new ArrayBuffer(vc * 20 + ic * 4); let o = 0;
  new Int16Array(buf, o, vc * 4).set(P); o += vc * 8; new Int8Array(buf, o, vc * 4).set(N); o += vc * 4; new Uint16Array(buf, o, vc * 2).set(U); o += vc * 4; new Uint8Array(buf, o, vc * 4).set(E); o += vc * 4; new Uint32Array(buf, o, ic).set(I);
  const bib: Bibliotheek & { bomen: unknown } = { schaal: SCHAAL, vc, ic, modellen: info, bomen };
  writeFileSync(uit + bestand + '.json', JSON.stringify(bib)); writeFileSync(uit + bestand + '.bin', new Uint8Array(buf));
  console.log(rap.join(' | ')); console.log(`${Object.keys(info).length} modellen, ${vc} hoekpunten, ${ic / 3} driehoeken, ${(buf.byteLength / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
