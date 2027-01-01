import * as THREE from 'three';
import { HALF, Kaart, MAAT, N, Rand, STAP } from '../core/kaart';
import { clamp, smoothstep } from '../core/math';
import { Kern, naarGpu } from './kern';
import { laagNr, MAAT as TM, Laag } from './lagen';
import { LAGEN_GLSL, LICHT_GLSL, PREC, RUIS_GLSL, SHADE_GLSL, UNIFORMS_GLSL } from './shaders';
import type { Texturen } from './texturen';

// ════════════════════════════════════════════════════════════════════════════════════
// TERREIN
// Hoogte staat in een textuur; één rooster van 32 x 32 vakken wordt per tegel (96 tot 768 m) gebruikt,
// dus het hele land is één tekenopdracht. Ondergrond (gras, bos, aarde, rots, kassei) komt uit een
// masker per 3 m, met ruis verstoord zodat de overgangen natuurlijk lopen.
// ════════════════════════════════════════════════════════════════════════════════════

const V = (n: number) => n.toFixed(3), Lg = (l: Laag) => laagNr(l).toFixed(1);
export const GROND_GLSL = RUIS_GLSL + /* glsl */`
#ifdef ULTRA
#define BOSLICHT mix(vec3(1.72, 1.6, 1.4), vec3(1.25, 1.7, .85), smoothstep(.45, .7, r2.b * .6 + r.r * .4)) // bladstrooisel, met plekken mos
#else
#define BOSLICHT 1.45
#endif
uniform mediump sampler2D uInfo; uniform mediump sampler2D uMasker; uniform vec4 uRooster; // aan, x, z, straal
vec3 lt(float l, vec2 uv, vec2 dx, vec2 dy) { vec3 t = textureGrad(uKl, vec3(uv, l), dx, dy).rgb; return t * t; }
/** Zelfde foto, maar elk stuk grond pakt een ander deel ervan: wo kiest twee verschuivingen en hoe ze mengen. Alleen in de overgang wordt er twee keer gelezen. */
vec4 gO; float gF; void legStand(vec4 r, vec4 ma) { float l = (r.a * .8 + ma.g * .5) * 9., i = floor(l), f = l - i; gO = vec4(sin(vec2(3., 7.) * i), sin(vec2(3., 7.) * (i + 1.))) * 3.; gF = smoothstep(.32, .68, f); }
vec3 los(float l, vec2 uv, vec2 dx, vec2 dy) { vec3 k = vec3(0.); if (gF < .999) k += lt(l, uv + gO.xy, dx, dy) * (1. - gF); if (gF > .001) k += lt(l, uv + gO.zw, dx, dy) * gF; return k; }
float losG(float l, vec2 uv, float mip) { float k = 0.; if (gF < .999) k += textureLod(uKl, vec3(uv + gO.xy, l), mip).g * (1. - gF); if (gF > .001) k += textureLod(uKl, vec3(uv + gO.zw, l), mip).g * gF; return k; }
struct Grond { vec3 k; vec3 n; float ao; float ruw; }; float gAkker = 0., gKroon = 0.;
uniform sampler2D uRijk; uniform vec4 uRijkV; uniform vec2 uRijkA;
/** Van hoog gezien: de grenzen van de vorstendommen, in de kleur van elk huis (rgb = kleur, a = afstand tot de grens). */
vec3 rijkKleur(vec3 k, vec2 xz) { if (uRijkA.x < .01) return k; vec4 q = texture(uRijk, (xz - uRijkV.xy) * uRijkV.zw); if (q.r + q.g + q.b < .02) return k; float d = q.a * 700.; vec3 c = q.rgb * q.rgb * 1.15; float g = dot(k, vec3(.35, .55, .1)); k = mix(k, c * (.35 + g * 3.2), uRijkA.x * (.16 + .44 * exp(-d / (uRijkA.y * 7.)))); return mix(k, c * .75, uRijkA.x * .92 * smoothstep(uRijkA.y * 1.25, uRijkA.y * .7, d)); }
#ifdef WIJD
/** Waar akkers mogen liggen (door de wijde wereld ingevuld). */ float akkerBij(vec2 xz);
struct Kavel { vec2 f; vec2 mid; float e; float h; float heg; float t; bool lang; };
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); } float h2(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
/** Grens i op een lijn met stukken van 1, elk een eigen eind verschoven: geen twee stroken even breed. x = nummer, y = plek van de ondergrens, z = bovengrens. */
vec3 strook(float y, float z, float speling) { float i = floor(y), a = i + (h1(i + z) - .5) * speling, b; if (y < a) { i -= 1.; b = a; a = i + (h1(i + z) - .5) * speling; } else { b = i + 1. + (h1(i + 1. + z) - .5) * speling; if (y >= b) { i += 1.; a = b; b = i + 1. + (h1(i + 1. + z) - .5) * speling; } } return vec3(i, a, b); }
/** In welke akker ligt dit punt? Het land valt uiteen in gebieden van een paar honderd meter; elk gebied is ooit door één dorp verdeeld: lange smalle stroken, blokken of grote kampen, in zijn eigen richting. */
Kavel verkavel(vec2 xz) { /* flauwe bochten: akkers volgen het land, geen kustlijn */ vec2 buig = 46. * sin(xz.yx / vec2(331., 287.) + vec2(1.3, .4)) + 15. * sin(xz.yx / vec2(103., 88.) + xz / vec2(417., 379.)), p = xz + buig, g = floor(p / 560.), id = g; float d1 = 1e9, d2 = 1e9; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = g + vec2(float(i), float(j)), o = (c + .12 + .76 * vec2(h2(c), h2(c + 37.3))) * 560. - p; float q = dot(o, o); if (q < d1) { d2 = d1; d1 = q; id = c; } else if (q < d2) d2 = q; }
  float hg = h2(id + 11.7), hs = h2(id + 71.9), a = hg * 3.1416, ca = cos(a), sa = sin(a); mat2 R = mat2(ca, sa, -sa, ca); vec2 m = hs < .38 ? vec2(205., 36.) : hs < .74 ? vec2(118., 84.) : vec2(176., 122.); m *= .82 + .4 * h2(id + 5.1); vec2 k = R * p / m; vec3 y = strook(k.y, hg * 91., .62); float kort = .62 + .8 * h1(y.x * 3.7 + hs * 50.); vec3 x = strook(k.x / kort + h1(y.x + hg * 17.) * 7., y.x * 7.3 + hs * 31., .55); float x0 = (x.y - h1(y.x + hg * 17.) * 7.) * kort * m.x, x1 = (x.z - h1(y.x + hg * 17.) * 7.) * kort * m.x; vec2 q = k * m;
  Kavel v; v.f = vec2(q.x - x0, q.y - y.y * m.y); v.e = min(min(v.f.x, x1 - q.x), min(v.f.y, y.z * m.y - q.y)); float rand = (sqrt(d2) - sqrt(d1)) * .5; v.e = min(v.e, rand); v.lang = x1 - x0 > (y.z - y.y) * m.y; float hc = h2(vec2(x.x, y.x) + id * 3.); v.t = h1(hc * 97.); v.h = fract(hc * .7 + hg * 5.); v.heg = rand < 9. ? 5.2 : hs < .38 ? (hc < .14 ? 2.4 : 0.) : hg < .25 ? 0. : hc < .3 ? 0. : 2. + 2.4 * hc; v.mid = vec2(x0 + x1, (y.y + y.z) * m.y) * .5 * R - buig; return v; }
#endif
Grond grond(vec3 w, vec3 ng, vec4 m, float ao) {
  vec4 ma = macro(w.xz), r = ruisA(w.xz), r2 = ruisB(w.xz); legStand(r, ma); float d = distance(w, uOog); r2 = mix(r2, r.gbar, smoothstep(350., 1500., d)); vec2 dx = dFdx(w.xz), dy = dFdy(w.xz); vec2 g1 = w.xz / ${V(TM.gras)}; mat2 q = mat2(.8, .6, -.6, .8); vec2 g2 = q * w.xz / ${V(TM.weide * 1.7)};
  vec3 a = los(${Lg('gras')}, g1, dx / ${V(TM.gras)}, dy / ${V(TM.gras)}), b = los(${Lg('weide')}, g2, dx / ${V(TM.weide * 1.7)}, dy / ${V(TM.weide * 1.7)}); float dr = droogte(ma, r, r2); vec3 k = mix(a, b, clamp(dr * .8 + .1, 0., 1.)); float gr = dot(k, vec3(.3, .6, .1));
  k = mix(k, gr * mix(vec3(.92, 1.16, .42), vec3(1.42, 1.24, .56), dr), .55) * mix(.8, 1.18, r.b * .45 + ma.g * .55) * mix(.86, 1.14, r2.r) * mix(vec3(.9, 1., .86), vec3(1.1, 1., 1.08), ma.b); // van fris naar droog groen
  // Zelfde foto, veel groter: pollen en plekken die ook van honderden meters zichtbaar blijven.
  if (d > 14.) { float c1 = losG(${Lg('weide')}, Ra * w.zx / 37., clamp(log2(d / 60.) + 2., 0., 7.)), c2 = losG(${Lg('gras')}, Rb * w.xz / 143., clamp(log2(d / 240.) + 2., 0., 7.)); k *= mix(1., clamp(.42 + c1 * 1.55, .55, 1.6), .62 * smoothstep(14., 70., d) * (1. - smoothstep(300., 1400., d))) * mix(1., clamp(.5 + c2 * 1.35, .6, 1.5), .5 * smoothstep(60., 400., d) * (1. - .9 * smoothstep(900., 3000., d))); }
  float ruw = .95, nm = 0., kw = 0.; vec2 nuv = g1;
  float wb = smoothstep(.32, .68, m.g + (r2.r - .5) * .5); if (wb > .01) k = mix(k, los(${Lg('bos')}, w.xz / ${V(TM.bos)}, dx / ${V(TM.bos)}, dy / ${V(TM.bos)}) * BOSLICHT, wb);
  float stl = 1. - ng.y, oever = 1. - smoothstep(.35, 1.35, w.y + (r2.b - .5) * 1.1 + (r.g - .5) * .8), wa = max(smoothstep(.34, .62, m.r + (r2.g - .5) * .55), smoothstep(.12, .24, stl + (r2.b - .5) * .12) * (1. - wb) * .75); if (wa > .01 || oever > .01) { vec3 e = los(${Lg('aarde')}, w.xz / ${V(TM.aarde)}, dx / ${V(TM.aarde)}, dy / ${V(TM.aarde)});
#ifdef ULTRA
    /* Aangestampte grond is nooit egaal: steentjes, vochtige plekken en sprieterige randen. */ { vec3 st = lt(${Lg('grind')}, q * w.xz / 3.1, dx / 3.1, dy / 3.1); vec4 r4 = texture(uRuis, w.zx / 7.3); e = mix(e, st * vec3(1.02, .92, .78), smoothstep(.42, .7, r4.r * .6 + r2.a * .4) * .75); e *= mix(1.12, .68, smoothstep(.45, .75, r2.r * .5 + r4.b * .5)); { /* gras en onkruid dat terugkomt waar niemand loopt */ vec4 r5 = texture(uRuis, w.xz / 19. + .4); wa *= 1. - smoothstep(.5, .62, r5.g * .75 + r2.b * .25 + (gr - .08) * .8) * smoothstep(1., .8, m.r) * .85; } e *= vec3(.9, .95, 1.04); wa = clamp(wa + (.5 - smoothstep(.02, .16, gr)) * .35 * wa * (1. - wa) * 4., 0., 1.); ruw = mix(ruw, .8, wa * smoothstep(.55, .75, r2.r)); }
#endif
    k = mix(k, e, wa); 
#ifdef ULTRA
    /* Oever: zand met kiezelbanken, onderaan donker van het water. */ if (oever > .01) { vec2 kp = w.xz / ${V(TM.kiezel)}; float nt = smoothstep(.62, .02, w.y + (r2.r - .5) * .4), pv = smoothstep(.42, .6, r2.g * .5 + r.b * .25 + .3 * smoothstep(1., .1, abs(w.y - .3))); vec3 za = vec3(.37, .305, .21) * mix(.8, 1.14, r2.r) * mix(.72, 1.18, smoothstep(.05, .26, e.g)); if (pv > .01) za = mix(za, los(${Lg('kiezel')}, kp, dx / ${V(TM.kiezel)}, dy / ${V(TM.kiezel)}) * mix(.95, 1.25, r.g), pv); za = mix(za, e, .5 * smoothstep(.55, 1.2, w.y)); za *= mix(vec3(1.), vec3(.4, .39, .37), nt); k = mix(k, za, oever); ruw = mix(ruw, mix(.9, .34, nt), oever); kw = pv * step(.5, oever); if (kw > .5) nuv = kp; }
#else
    k = mix(k, vec3(.4, .33, .225) * mix(.84, 1.12, r2.r) * mix(.8, 1.14, smoothstep(.05, .26, e.g)) * mix(.46, 1., smoothstep(-.35, .7, w.y + (r2.g - .5) * .35)), oever);
#endif
    if (kw < .5) nuv = mix(g1, w.xz / ${V(TM.aarde)}, step(.5, wa)); }
  float wr = max(smoothstep(.17, .3, stl + (r2.r - .5) * .16), smoothstep(.4, .7, m.b + (r2.a - .5) * .5)); vec3 wx = dFdx(w) / ${V(TM.rots)}, wy = dFdy(w) / ${V(TM.rots)}; if (wr > .01) { /* rots van drie kanten geprojecteerd en zacht gemengd, zodat er geen naden of scherven ontstaan */ vec3 p = w / ${V(TM.rots)}, an = abs(ng); float bo = smoothstep(.62, .86, an.y + (r2.g - .5) * .16); vec3 ro = vec3(0.); if (bo > .01) ro += los(${Lg('rots')}, q * p.xz, q * wx.xz, q * wy.xz) * bo; if (bo < .99) { float zij = smoothstep(-.16, .16, an.x - an.z + (r2.b - .5) * .1); vec3 z1 = zij > .01 ? los(${Lg('rots')}, p.zy, wx.zy, wy.zy) : vec3(0.), z2 = zij < .99 ? los(${Lg('rots')}, p.xy, wx.xy, wy.xy) : vec3(0.); ro += mix(z2, z1, zij) * (1. - bo); } /* van ver: lagen en vlekken op bergmaat in plaats van steeds dezelfde steen */ float ver = smoothstep(120., 900., d); if (ver > .01) { float lg = texture(uRuis, vec2((w.x + w.z) / 870. + r.b * .3, w.y / 61. + ma.r)).g; ro = mix(ro, mix(ro, vec3(.2, .19, .17), .7) * mix(.62, 1.36, lg), ver * .8); } ro *= mix(.7, 1.12, r.g) * mix(vec3(.94, .97, 1.05), vec3(1.08, 1., .9), ma.b) * mix(vec3(1.), vec3(.82, .92, .72), smoothstep(.5, .75, r2.a) * smoothstep(.55, .8, an.y)); k = mix(k, ro, wr); }
  if (m.a > .02) { float wp = smoothstep(.42, .55, m.a + (r2.g - .5) * .25); k = mix(k, lt(${Lg('kassei')}, w.xz / ${V(TM.kassei)}, dx / ${V(TM.kassei)}, dy / ${V(TM.kassei)}), wp); nm = wp; nuv = mix(nuv, w.xz / ${V(TM.kassei)}, step(.5, wp)); ruw = mix(ruw, .72, wp); }
  vec3 n = ng;
#if NORMAAL == 1
  if (d < 160.) { float lg = nm > .5 ? ${Lg('kassei')} : wa > .5 ? ${Lg('aarde')} : ${Lg('gras')};
#ifdef ULTRA
    if (nm < .5) { if (kw > .5) lg = ${Lg('kiezel')}; else if (wa < .5 && wb > .5) { lg = ${Lg('bos')}; nuv = w.xz / ${V(TM.bos)}; } }
#endif
    vec3 t = leesN(texture(uNo, vec3(nuv, lg))); n = normalize(vec3(ng.x + t.x * .9, ng.y, ng.z + t.y * .9)); n = normalize(mix(n, ng, smoothstep(70., 160., d))); }
#endif
#ifdef WIJD
  /* Akkerland: elk dorp heeft zijn eigen verkaveling (richting, maat en gewassen) en een akker ligt er helemaal of helemaal niet. */ if (gAkker > .02) { Kavel kv = verkavel(w.xz); float ak = smoothstep(.44, .56, akkerBij(kv.mid)) * smoothstep(.02, .3, gAkker + (r2.g - .5) * .2); if (ak > .01) { vec2 f = kv.f; float h = kv.h, e = kv.e, jt = uSeizoen.z, rk = .5 + .5 * cos((kv.lang ? f.y : f.x) * 4.2) * (1. - smoothstep(60., 380., d)), groei = smoothstep(.14, .25, jt) * (1. - smoothstep(.66, .7, jt)), rijp = smoothstep(.32, .46, jt), stop = smoothstep(.66, .7, jt) * (1. - smoothstep(.86, .94, jt));
    vec3 br = los(${Lg('aarde')}, w.xz / ${V(TM.aarde)}, dx / ${V(TM.aarde)}, dy / ${V(TM.aarde)}) * .8, gn = mix(vec3(.07, .11, .028), vec3(.165, .17, .05), fract(h * 23.7) * .75 + r.b * .25), go = mix(vec3(.36, .24, .085), vec3(.46, .33, .13), r2.b), gw = h < .34 ? mix(gn, go, rijp) : h < .5 ? gn : h < .62 ? br : h < .78 ? mix(gn * 1.1, go * vec3(1.08, 1.05, 1.2), rijp) : k; float an = step(.78, h); vec3 v = mix(br, gw * mix(.7, 1.08, rk), max(an, h > .5 && h < .62 ? 1. : groei)); v = mix(v, vec3(.27, .2, .1) * mix(.75, 1.1, rk), stop * (1. - an) * .8); v *= mix(.84, 1.14, kv.t); k = mix(k, v, ak * smoothstep(.6, 2.6, e + (r2.b - .5) * 1.4)); k = mix(k, vec3(.034, .052, .018), ak * smoothstep(kv.heg, kv.heg * .4, e + (r2.a - .5) * 3.) * step(.5, kv.heg) * .85 * mix(1., .42, smoothstep(500., 2600., d))); ruw = .95; } }
  k = mix(k, vec3(.72, .77, .84), smoothstep(250., 390., w.y + (r.g - .5) * 170.) * smoothstep(.5, .85, ng.y + (r2.b - .5) * .3));
#endif
  /* Waar de bomen te ver staan om te tekenen, kleurt het kroondak de grond. */ if (gKroon > .01) { vec4 rk = mix(texture(uRuis, Ra * w.zx / 67.), r, .55); vec3 boom = mix(vec3(.026, .046, .015), vec3(.066, .088, .026), clamp(r2.r * .4 + (ma.b - .5) * 1.5 + .3, 0., 1.)) * mix(.75, 1.3, rk.b * .5 + ma.g * .5) * mix(vec3(1.), vec3(1.9, 1.15, .5), uSeizoen.y * .8); float zw = smoothstep(1500., 6000., d) * .2, kd = smoothstep(.3 - zw, .6 + zw, m.g + (r2.b - .5) * .4) * gKroon; k = mix(k, boom, kd * .92); n = normalize(n + vec3(rk.r - .5, 0., rk.g - .5) * 1.5 * kd); }
  // Jaargetijden: herfst dor, winter wit.
  k = mix(k, k * vec3(1.2, .96, .62), uSeizoen.y * .55 * (1. - wr)); if (uSeizoen.x > .01) k = mix(k, vec3(.74, .79, .87) * mix(.95, 1.03, r2.g), sneeuwdek(ma, r.g, r2.r - m.r * .5, ng, w.y, m.g) * .96);
  return Grond(k, n, ao, ruw);
}
/** Bouwraster rond de muis. */
vec3 rooster(vec3 k, vec3 w) { if (uRooster.x < .01) return k; float f = uRooster.x * (1. - smoothstep(uRooster.w * .55, uRooster.w, distance(w.xz, uRooster.yz))); if (f < .01 || w.y < .4) return k; /* hoogtelijnen: dun om de 2 m, dik om de 10 m */ float a = fwidth(w.y), d1 = abs(fract(w.y / 2. - .5) - .5) * 2., d2 = abs(fract(w.y / 10. - .5) - .5) * 10.; float l1 = (1. - smoothstep(a * .5, a * 1.4, d1)) * (1. - smoothstep(.16, .42, a)), l2 = (1. - smoothstep(a * .9, a * 2., d2)) * (1. - smoothstep(1., 2.6, a)); return mix(k, vec3(1., .93, .74), max(l1 * .22, l2 * .48) * f); }
`;
const VS = PREC + UNIFORMS_GLSL + /* glsl */`
in vec3 position; in vec3 iT; uniform highp sampler2D uHoogte; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW;
void main() { vec2 xz = iT.xy + position.xz * iT.z; ivec2 t = clamp(ivec2((xz + ${V(HALF)}) / ${V(STAP)} + .5), ivec2(0), ivec2(${N - 1})); float h = texelFetch(uHoogte, t, 0).r - position.y * iT.z * .05; vW = vec3(xz.x, h, xz.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + SHADE_GLSL + GROND_GLSL + /* glsl */`
in vec3 vW; out vec4 uit; uniform vec2 uKroon;
void main() { vec2 uv = (vW.xz + ${V(HALF)}) / ${V(MAAT + STAP)} + ${V(.5 / N)}; gKroon = smoothstep(uKroon.x, uKroon.y, distance(vW, uOog)); vec4 i = texture(uInfo, uv); vec3 n; n.xz = i.rg * 2. - 1.; n.y = sqrt(max(.04, 1. - dot(n.xz, n.xz))); vec4 ms = texture(uMasker, uv); Grond g = grond(vW, n, ms, i.a); float sch = schaduw(vW, n);
#ifdef ULTRA
  /* Zonnevlekken onder de bomen: het bladerdak laat hier en daar licht door. */ if (ms.g > .2 && gKroon < 1.) { vec2 wd = vec2(sin(uTijd.x * .5), cos(uTijd.x * .37)) * .12; float q = texture(uRuis, (vW.xz + wd) / 9.1).r * .62 + texture(uRuis, (vW.zx - wd) / 2.9).g * .38; sch = max(sch, smoothstep(.56, .7, q) * .62 * smoothstep(.2, .55, ms.g) * (1. - gKroon)); }
#endif
  vec3 k = belicht(g.k, g.n, n, g.ao, sch * wolkSch(vW), g.ruw, vW); uit = uitvoer(nevel(rooster(rijkKleur(k, vW.xz), vW), vW)); }`;
const BVS = PREC + UNIFORMS_GLSL + `in vec3 position; in vec3 normal; in vec2 m; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW; out vec3 vN; out vec2 vM; void main() { vW = position; vN = normal; vM = m; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const BFS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + SHADE_GLSL + GROND_GLSL + /* glsl */`
in vec3 vW; in vec3 vN; in vec2 vM; out vec4 uit;
void main() { vec3 n = normalize(vN); float ru = ruisA(vW.xz).b, bos = smoothstep(.35, .6, vM.x + (ru - .5) * .5); Grond g = grond(vW, n, vec4(0., bos, vM.y, 0.), 1. - bos * .25); vec3 boom = mix(vec3(.028, .05, .016), vec3(.062, .085, .024), ruisB(vW.xz).r) * mix(vec3(1.), vec3(1.9, 1.15, .5), uSeizoen.y * .8); g.k = mix(g.k, boom, bos * .85); if (uSeizoen.x > .01) g.k = mix(g.k, vec3(.55, .6, .68), uSeizoen.x * bos * .4); g.k = mix(g.k, vec3(.72, .77, .84), smoothstep(470., 700., vW.y + (ru - .5) * 260. + (macro(vW.xz).g - .5) * 200.) * smoothstep(.45, .85, n.y + (ru - .5) * .3)); vec3 k = belicht(g.k, g.n, n, g.ao, wolkSch(vW), 1., vW); uit = uitvoer(nevel(k, vW)); }`;

export class Terrein {
  hoogteT: THREE.DataTexture; infoT: THREE.DataTexture; maskT: THREE.DataTexture; private info = new Uint8Array(N * N * 4); private mask = new Uint8Array(N * N * 4); private ao = new Float32Array(N * N).fill(1); mat: THREE.RawShaderMaterial; matB: THREE.RawShaderMaterial; u: Record<string, THREE.IUniform>; private geo: THREE.InstancedBufferGeometry; private inst: THREE.InstancedBufferAttribute; tegels = 0; raster: number; dieptemat: THREE.RawShaderMaterial; private geoS: THREE.InstancedBufferGeometry;
  /** Tekent een laag van het masker opnieuw binnen een gebied (door de stad ingevuld). */
  schilder: (r: Rand, zet: (x: number, z: number, kanaal: 0 | 1 | 2 | 3 | 4, v: number) => void, ao: (x: number, z: number, v: number) => void) => void = () => {};
  /** Alleen op Ultra: waar geen sprieten mogen staan (wegen, akkers, gebouwen). Halverwege de waarde ligt precies de rand. */
  private vrij: Uint8Array | null = null; private vrijT: THREE.DataTexture | null = null;
  constructor(private k: Kern, t: Texturen, readonly kaart: Kaart) {
    const f = (d: Float32Array | Uint8Array, fl: boolean) => { const x = new THREE.DataTexture(d as never, N, N, fl ? THREE.RedFormat : THREE.RGBAFormat, fl ? THREE.FloatType : THREE.UnsignedByteType); x.minFilter = fl ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; x.magFilter = fl ? THREE.NearestFilter : THREE.LinearFilter; x.generateMipmaps = !fl; x.unpackAlignment = 1; x.needsUpdate = true; return x; };
    this.hoogteT = f(kaart.h, true); this.infoT = f(this.info, false); this.maskT = f(this.mask, false); this.u = { uHoogte: { value: this.hoogteT }, uInfo: { value: this.infoT }, uMasker: { value: this.maskT }, uKl: t.U.uKl, uNo: t.U.uNo, uRooster: { value: new THREE.Vector4() }, uKroon: { value: new THREE.Vector2(1e8, 2e8) }, uRijk: { value: null }, uRijkV: { value: new THREE.Vector4() }, uRijkA: { value: new THREE.Vector2() } }; if (k.q.ultra) { this.vrij = new Uint8Array(N * N); const x = this.vrijT = new THREE.DataTexture(this.vrij, N, N, THREE.RedFormat, THREE.UnsignedByteType); x.minFilter = x.magFilter = THREE.LinearFilter; x.unpackAlignment = 1; x.needsUpdate = true; this.u.uVrij = { value: x }; }
    const n = this.raster = k.q.stand === 'laag' ? 16 : 32; const g = this.geo = new THREE.InstancedBufferGeometry(), p: number[] = [], ix: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i / n, 0, j / n); const q = (a: number, b: number, c: number, d: number) => ix.push(a, b, c, a, c, d); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; if ((i + j) & 1) q(a, a + n + 1, a + n + 2, a + 1); else ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const rok = (v: (i: number) => number, om: boolean) => { const o = p.length / 3; for (let i = 0; i <= n; i++) { const a = v(i) * 3; p.push(p[a], 1, p[a + 2]); } for (let i = 0; i < n; i++) { const a = v(i), b = v(i + 1); if (om) q(a, b, o + i + 1, o + i); else q(b, a, o + i, o + i + 1); } }; rok(i => i, false); rok(i => n * (n + 1) + i, true); rok(i => i * (n + 1), true); rok(i => i * (n + 1) + n, false);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(900 * 3), 3); this.inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', this.inst);
    this.mat = k.mat({ vs: VS, fs: FS, u: this.u }); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 5; k.scene.add(m);
    // Voor de verre schaduwkaart: het hele land in 64 grove tegels.
    this.dieptemat = k.mat({ vs: VS, fs: PREC + 'out vec4 uit; void main() { uit = pakDiep(gl_FragCoord.z); }', u: this.u, kant: THREE.DoubleSide }); this.geoS = new THREE.InstancedBufferGeometry(); this.geoS.setAttribute('position', g.getAttribute('position')); if (k.q.hdr || n < 32) this.geoS.setIndex(g.index); else { /* voor de schaduwkaart is een half zo fijn raster genoeg */ const s2: number[] = [], M = n + 1; for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) { const a = j * M + i; s2.push(a, a + 2 * M, a + 2 * M + 2, a, a + 2 * M + 2, a + 2); } this.geoS.setIndex(s2); } const s: number[] = []; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) s.push(i * 384 - HALF, j * 384 - HALF, 384); this.geoS.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(s), 3)); this.geoS.instanceCount = 64; const ms = new THREE.Mesh(this.geoS, this.dieptemat); ms.frustumCulled = false; k.sch[1].add(ms);
    this.matB = k.mat({ vs: BVS, fs: BFS, u: this.u }); if (kaart.veld) this.buiten(); this.alles();
  }
  private buiten() {
    const as: number[] = []; for (let x = -HALF; x <= HALF; x += 96) as.push(x); for (let s = 100, x = HALF; x < 9800; s = Math.min(230, s * 1.1)) { x += s; as.push(x); as.unshift(-x); } const n = as.length, p = new Float32Array(n * n * 3), nn = new Float32Array(n * n * 3), m = new Float32Array(n * n * 2), ix: number[] = [], K = this.kaart; const h = (x: number, z: number) => K.natuur(x, z);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = as[i], z = as[j]; if (Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1) continue; const y = h(x, z), e = Math.max(12, Math.hypot(x, z) * .012); p.set([x, y, z], k * 3); const a = (h(x + e, z) - y) / e, b = (h(x, z + e) - y) / e, l = Math.hypot(a, 1, b); nn.set([-a / l, 1 / l, -b / l], k * 3); m[k * 2] = Math.max(K.bosKans(x, z, y), Math.hypot(x, z) > 3000 ? smoothstep(30, 90, y) * (1 - smoothstep(260, 420, y)) * .8 : 0); m[k * 2 + 1] = smoothstep(260, 420, y); }
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { if (as[i] >= -HALF && as[i + 1] <= HALF && as[j] >= -HALF && as[j + 1] <= HALF) continue; const a = j * n + i; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('m', new THREE.BufferAttribute(m, 2)); g.setIndex(ix); const q = new THREE.Mesh(g, this.matB); q.frustumCulled = false; q.renderOrder = 6; this.k.scene.add(q);
  }

  // ─── Textuur bijwerken ───
  private reken(i0: number, j0: number, i1: number, j1: number) {
    const h = this.kaart.h, I = this.info, M = this.mask, K = this.kaart, ao = this.ao, vr = this.vrij; if (vr) this.vrijT!.needsUpdate = true; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i; if (vr) vr[k] = 0; M[k * 4] = M[k * 4 + 2] = M[k * 4 + 3] = 0; const x = i * STAP - HALF, z = j * STAP - HALF, v = K.vakBij(x, z); M[k * 4 + 1] = K.bos[v]; ao[k] = 1 - .3 * K.bos[v] / 255; }
    const r: Rand = { x0: i0 * STAP - HALF, z0: j0 * STAP - HALF, x1: i1 * STAP - HALF, z1: j1 * STAP - HALF }; const idx = (x: number, z: number) => { const i = Math.round((x + HALF) / STAP), j = Math.round((z + HALF) / STAP); return i < i0 || i > i1 || j < j0 || j > j1 ? -1 : j * N + i; }; this.schilder(r, (x, z, c, v) => { const k = idx(x, z); if (k < 0) return; if (c === 4) { if (vr) vr[k] = Math.max(vr[k], v * 255); } else M[k * 4 + c] = Math.max(M[k * 4 + c], v * 255); }, (x, z, v) => { const k = idx(x, z); if (k >= 0) ao[k] = Math.min(ao[k], v); });
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i, a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(N - 1, j + 1), dx = (h[j * N + b] - h[j * N + a]) / ((b - a) * STAP), dz = (h[d * N + i] - h[c * N + i]) / ((d - c) * STAP), l = Math.hypot(dx, 1, dz); I[k * 4] = (-dx / l * .5 + .5) * 255; I[k * 4 + 1] = (-dz / l * .5 + .5) * 255; I[k * 4 + 2] = clamp(.5 - h[k] / 16, 0, 1) * 255; I[k * 4 + 3] = clamp(ao[k], 0, 1) * 255; }
  }
  /** Hoe kaal de grond is door paden, erven of kasseien (0-1). */
  /** Alleen op Ultra: ligt hier een weg, akker of gebouw (0-1)? */
  vrijBij(x: number, z: number) { const i = Math.round((x + HALF) / STAP), j = Math.round((z + HALF) / STAP); return !this.vrij || i < 0 || j < 0 || i >= N || j >= N ? 0 : this.vrij[j * N + i] / 255; }
  kaal(x: number, z: number) { const i = Math.round((x + HALF) / STAP), j = Math.round((z + HALF) / STAP); if (i < 0 || j < 0 || i >= N || j >= N) return 1; const k = (j * N + i) * 4; return Math.max(this.mask[k], this.mask[k + 2], this.mask[k + 3]) / 255; }
  alles() { this.reken(0, 0, N - 1, N - 1); this.hoogteT.needsUpdate = this.infoT.needsUpdate = this.maskT.needsUpdate = true; }
  /** Alleen het gewijzigde stuk naar de GPU. */
  gebied(r: Rand) {
    const c = (v: number, op: boolean) => clamp(op ? Math.ceil((v + HALF) / STAP) + 2 : Math.floor((v + HALF) / STAP) - 2, 0, N - 1), i0 = c(r.x0, false), i1 = c(r.x1, true), j0 = c(r.z0, false), j1 = c(r.z1, true); this.reken(i0, j0, i1, j1); naarGpu(this.k.r, [[this.hoogteT, this.kaart.h], [this.infoT, this.info], [this.maskT, this.mask]], N, i0, j0, i1 - i0 + 1, j1 - j0 + 1);
  }

  // ─── Tegels kiezen ───
  /** Tijdens het grondwerk ligt het raster fijner, zodat je precies ziet wat de kwast doet. */ fijn = false;
  kies(fr: THREE.Frustum, oog: THREE.Vector3) {
    let n = 0; const a = this.inst.array as Float32Array, box = new THREE.Box3(), f = this.raster === 16 ? 1.1 : (this.k.q.hdr ? 1.35 : 1.15) * Math.min(1.35, this.k.q.lod) * (this.fijn ? 1.55 : 1), klein = this.fijn && this.raster === 16 ? 48 : 96; const ga = (x: number, z: number, s: number) => { const mx = x + s / 2, mz = z + s / 2, y = this.kaart.hoogte(mx, mz); box.min.set(x, y - s * .3 - 20, z); box.max.set(x + s, y + s * .3 + 30, z + s); if (!fr.intersectsBox(box)) return; const d = Math.hypot(Math.max(0, Math.abs(oog.x - mx) - s / 2), Math.max(0, oog.y - y), Math.max(0, Math.abs(oog.z - mz) - s / 2)); if (s > klein && d < s * f) { const q = s / 2; ga(x, z, q); ga(x + q, z, q); ga(x, z + q, q); ga(x + q, z + q, q); return; } if (n < 900) { a[n * 3] = x; a[n * 3 + 1] = z; a[n * 3 + 2] = s; n++; } };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) ga(i * 768 - HALF, j * 768 - HALF, 768); this.tegels = this.geo.instanceCount = n; this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, n * 3); this.inst.needsUpdate = true;
  }
}
