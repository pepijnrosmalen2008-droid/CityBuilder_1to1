import type { Eenheid } from '../core/eenheden';

// ════════════════════════════════════════════════════════════════════════════════════
// STRIJDSHADER: vechtbewegingen, ruiters, tuig en schepen, en kleding in de huiskleuren
// Mens en ruiter: iB = (schaal, houding*2 + kant + zaad, fase, daad*2 + voortgang)
// Tuig:           iB = (schade, kant + zaad, hoek van arm of slag van de ram, gerolde meters)
// Schip:          iB = (schade, kant + zaad, helling, 1000 + riemfase)
// ════════════════════════════════════════════════════════════════════════════════════

/** Hoe een eenheid zijn wapen draagt; gelijk aan de nummers in de shader. */
export const HOUDING = { zwaard: 0, speer: 1, piek: 2, boog: 3, buks: 4, lans: 5, groot: 6, vrij: 7 } as const;
/** Wat de figuur doet: lopen of staan, slaan, schieten, vallen, juichen, wapen geveld. */
export const DOET = { loop: 0, slag: 1, schiet: 2, dood: 3, juich: 4, geveld: 5 } as const;
export interface Uiterlijk { model: string; houding: number; mens: boolean }
export const UITERLIJK: Record<Eenheid, Uiterlijk> = {
  speer: { model: 's-speer', houding: 1, mens: true }, zwaard: { model: 's-zwaard', houding: 0, mens: true }, piek: { model: 's-piek', houding: 2, mens: true }, garde: { model: 's-garde', houding: 6, mens: true }, monnik: { model: 's-monnik', houding: 7, mens: true },
  boog: { model: 's-boog', houding: 3, mens: true }, kruisboog: { model: 's-kruisboog', houding: 4, mens: true }, haakbus: { model: 's-haakbus', houding: 4, mens: true }, musket: { model: 's-musket', houding: 4, mens: true },
  verkenner: { model: 's-verkenner', houding: 5, mens: true }, ridder: { model: 's-ridder', houding: 5, mens: true }, boogruiter: { model: 's-boogruiter', houding: 3, mens: true }, dragonder: { model: 's-dragonder', houding: 4, mens: true },
  leeuwenwacht: { model: 's-leeuwenwacht', houding: 0, mens: true }, ordebroeder: { model: 's-ordebroeder', houding: 0, mens: true }, bijlman: { model: 's-bijlman', houding: 6, mens: true }, langboog: { model: 's-langboog', houding: 3, mens: true }, zeesoldaat: { model: 's-zeesoldaat', houding: 4, mens: true }, drakenridder: { model: 's-drakenridder', houding: 5, mens: true },
  ram: { model: 't-ram', houding: 7, mens: false }, katapult: { model: 't-katapult', houding: 7, mens: false }, blijde: { model: 't-blijde', houding: 7, mens: false }, bombarde: { model: 't-bombarde', houding: 7, mens: false }, veldkanon: { model: 't-veldkanon', houding: 7, mens: false },
  galei: { model: 'v-galei', houding: 7, mens: false }, kogge: { model: 'v-kogge', houding: 7, mens: false }, transport: { model: 'v-transport', houding: 7, mens: false }, brander: { model: 'v-brander', houding: 7, mens: false }, karveel: { model: 'v-karveel', houding: 7, mens: false }, kraak: { model: 'v-kraak', houding: 7, mens: false }, linie: { model: 'v-linie', houding: 7, mens: false },
};

export const STRIJD_VS = (zadel: number) => /* glsl */`
#ifndef KANTEN
#define KANTEN 2
#endif
uniform vec3 uHuis[KANTEN * 3]; // per kant: kleur, tweede kleur, en het nummer van het volk
vec3 huisKleur(int i) { return uHuis[int(mod(iB.y, float(KANTEN))) * 3 + i]; }
int volkVan() { return int(huisKleur(2).x + .5); }
void wapper(inout vec3 q, inout vec3 nn, float w, float s) { float t = uTijd.x, f = sin(t * 2.6 + q.x * 1.7 + q.y * 1.1 + s) + .5 * sin(t * 4.3 + q.x * 3.1 + s * 2.); q.z += f * w * .16; q.x += f * w * .03; nn.x += f * w * .12; }
#if MENS == 1
// Stand van een arm: schouder naar voren, elleboog, en de helling van wat hij vasthoudt (nul = vlak vooruit).
vec3 stoot(vec3 a, vec3 b, float p) { return mix(a, b, smoothstep(.12, .46, p) * (1. - smoothstep(.56, .98, p))); }
vec3 armRe(int h, int d, float p, float s) {
  vec3 rust = h == 1 ? vec3(.3, 1.1, 1.53) : h == 2 ? vec3(.35, 1.2, 1.5) : h == 3 ? vec3(.12, .5, 0.) : h == 4 ? vec3(.35, 1.35, .95) : h == 5 ? vec3(.12, 1.15, 1.42) : h == 6 ? vec3(.3, 1.35, 1.3) : vec3(.15, 1.05, 1.1);
  vec3 klaar = h == 1 ? vec3(-.2, 1.05, .05) : h == 2 ? vec3(-.15, 1.15, .02) : h == 3 ? vec3(.5, 1.1, 0.) : h == 4 ? vec3(.85, 1.15, 0.) : h == 5 ? vec3(-.2, 1.3, .0) : h == 6 ? vec3(.8, 1.35, 2.1) : vec3(.55, 1.35, 1.75);
  if (d == 5) return klaar;
  if (d == 1) { if (h == 1 || h == 2 || h == 5) return stoot(klaar, h == 2 ? vec3(.5, .6, -.02) : vec3(.75, .35, -.04), p); vec3 hoog = vec3(2.45, 1.2, 3.5), laag = vec3(.8, .25, -.5); return mix(mix(mix(klaar, hoog, smoothstep(0., .34, p)), laag, smoothstep(.36, .54, p)), klaar, smoothstep(.68, 1., p)); }
  if (d == 2) { if (h == 3) { vec3 grijp = vec3(1.35, .35, 0.), trek = vec3(1.05, 2.05, 0.); return mix(mix(mix(vec3(-.3, 2.2, 0.), grijp, smoothstep(0., .2, p)), trek, smoothstep(.22, .5, p)), vec3(.9, 1.6, 0.), smoothstep(.56, .7, p)); } float aan = smoothstep(0., .22, p) * (1. - smoothstep(.72, 1., p)), terug = smoothstep(.5, .54, p) * (1. - smoothstep(.56, .72, p)); return mix(rust, klaar + vec3(-.12, .1, .22) * terug, aan); }
  if (d == 4) return vec3(2.65 + .3 * sin(uTijd.x * 7. + s * 9.), .35, 2.5);
  if (d == 3) return vec3(1.3 * p, .5, h > 2 && h < 6 ? 0. : 1.5 * p * (sin(s * 40.) > 0. ? 1. : -1.));
  return rust;
}
vec3 armLi(int h, int d, float p, float s) {
  if (h == 3) { vec3 rust = vec3(.12, .35, .4), aan = vec3(1.5, .06, 1.5708); return d == 2 ? mix(rust, aan, smoothstep(0., .2, p) * (1. - smoothstep(.8, 1., p))) : d == 5 ? mix(rust, aan, .45) : d == 4 ? vec3(2.6, .3, 1.57) : d == 3 ? vec3(-.9 * p, .3, .4) : rust; }
  if (h == 2) { vec3 r = d == 0 ? vec3(.75, 1.35, 0.) : vec3(.95, .7, 0.); return d == 4 ? vec3(2.5, .4, 0.) : r; }
  if (h == 4) { vec3 aan = vec3(1.2, .5, 0.), rust = vec3(.75, 1.15, 0.); return d == 2 ? mix(rust, aan, smoothstep(0., .22, p) * (1. - smoothstep(.72, 1., p))) : d == 5 ? aan : d == 4 ? vec3(2.6, .3, 0.) : rust; }
  if (h == 6) { vec3 r = armRe(6, d, p, s); return vec3(r.x + .12, max(r.y - .25, .1), 0.); }
  if (d == 4) return vec3(1.9, .8, 0.); if (d == 3) return vec3(-.6 * p, .4, .2);
  if (d == 1) return vec3(.55, 1.05, .0); if (d == 5) return vec3(.6, 1.05, .0);
  return vec3(.28, 1.15, 0.);
}
void strijder(inout vec3 q, inout vec3 nn, float deel, float w, float s) {
  float t = uTijd.x; int h = int(iB.y / float(KANTEN)), d = int(iB.w * .5); float p = iB.w - float(d) * 2., f = iB.z, tem = d == 0 || d == 5 ? p : 0.; bool ruiter = deel > 28.5, beest = ruiter || (deel < 8.5 && h > 2 && !(deel > 1.5 && deel < 2.5));
  float vecht = d == 0 || d == 3 || d == 4 ? 0. : 1. - tem, sp = sin(s * 40.) > 0. ? 1. : -1.;
  if (deel > 1.5 && deel < 2.5) { wapper(q, nn, w, s); return; }
  if (deel < 8.5) { // Paard: draf of galop, knikkende hals, wapperend dek.
    float gal = smoothstep(.62, .9, tem), schok = .075 * tem * sin(f * 1. + .6);
    if (deel > 2.5 && deel < 6.5) { float z0 = deel < 4.5 ? .55 : -.7, o = deel < 3.5 ? 0. : deel < 4.5 ? mix(3.14, .55, gal) : deel < 5.5 ? mix(3.14, 2.7, gal) : mix(0., 3.2, gal), a = f + o, slag = (.32 + .34 * gal) * tem; q.z -= z0; knik(q, nn, w * .5, (deel < 4.5 ? 1.25 : .9) * tem * max(0., sin(a - 1.9)) * smoothstep(w * .5 + .05, w * .5 - .05, q.y)); knik(q, nn, w, -slag * cos(a) + (vecht > .5 && deel < 4.5 ? -.12 * max(0., sin(t * 3. + s * 9. + o)) : 0.)); q.z += z0; }
    else if (deel > 6.5 && deel < 7.5) { q.z -= .62; knik(q, nn, w, -.08 + .1 * tem * sin(f + 1.1) + .16 * gal + .06 * sin(t * .7 + s * 8.) * (1. - tem)); q.z += .62; }
    else if (deel > 7.5) { q.z -= w * w * (.1 * tem + .05 * tem * sin(f + q.z * 3.)); q.x += w * (.035 * sin(f + q.z * 4. + s) * tem + .014 * sin(t * 1.4 + q.z * 5. + s)); }
    if (deel < 2.5 || deel > 6.5) { knik(q, nn, 1.1, -.055 * tem * cos(f + .4)); q.y += schok; }
  } else {
    if (ruiter) { deel -= 20.; q.y -= ZADELHOOGTE; }
    float loop = ruiter ? 0. : tem, stil = 1. - loop, pas = cos(f) * loop, laag = ruiter ? 0. : .05 * vecht; bool twee = h == 2 || h == 4 || h == 6;
    float tw = .1 * pas + .03 * stil * sin(t * .5 + s * 5.); if (d == 1) tw += h == 1 || h == 2 || h == 5 ? -.35 + .75 * smoothstep(.12, .46, p) * (1. - smoothstep(.56, .98, p)) : -.55 * smoothstep(0., .34, p) + 1.15 * smoothstep(.36, .54, p) - .6 * smoothstep(.68, 1., p); if (d == 2 && h == 3) tw -= .55 * smoothstep(0., .2, p) * (1. - smoothstep(.8, 1., p));
    float buk = (d == 1 ? .1 + .16 * smoothstep(.3, .5, p) * (1. - smoothstep(.6, 1., p)) : d == 5 ? .12 : 0.) + .1 * loop + (ruiter ? .16 * tem : 0.);
    if (deel < 9.5) { draai(q, nn, tw * smoothstep(.56, .8, q.y / w)); knik(q, nn, .95, buk * smoothstep(.93, 1.15, q.y)); }
    else if (deel < 11.5) { bool li = deel < 10.5; float z = li ? f : f + 3.1416, kn = w * .52, st = vecht * (li ? 1. : -1.); knik(q, nn, kn, (.95 * loop * max(0., sin(z - 2.6)) + vecht * (li ? .3 : .12)) * smoothstep(kn + .05, kn - .05, q.y)); knik(q, nn, w, -.5 * loop * cos(z) - (li ? .34 : -.22) * vecht); }
    else if (deel < 15.5 || deel > 18.5) {
      bool re = deel < 13.5 ? deel > 12.5 : deel < 15.5 ? deel > 14.5 : deel < 19.5, ding = deel > 18.5, hand = deel > 13.5; vec3 a = re ? armRe(h, d, p, s) : armLi(h, d, p, s); a.x += (re ? -.1 : .1) * pas + .02 * sin(t * 1.3 + s * 11.); float el = w * .814;
      if (ruiter && !re && h != 3) a = vec3(.45, 1.05, 0.); float ver = hand ? 1. : smoothstep(el + .04, el - .28, q.y);
      if (ding) { q.z -= .045; knik(q, nn, .82, -(a.z + buk - a.x - a.y)); q.z += .045; }
      knik(q, nn, el, -a.y * (hand ? 1. : smoothstep(el + .05, el - .05, q.y))); knik(q, nn, w, -a.x); if (twee) q.x += (re ? .1 : -.31) * ver; else if (re && d == 2 && h == 3) q.x += .16 * ver;
      draai(q, nn, tw); knik(q, nn, .95, buk);
    }
    else if (deel < 16.5) { draai(q, nn, .3 * sin(t * .37 + s * 9.) * smoothstep(-.2, .5, sin(t * .23 + s * 4.)) * (1. - vecht) + tw * .4); knik(q, nn, w, buk * .4); knik(q, nn, .95, buk); }
    else if (deel < 17.5) { float z = q.x > 0. ? 1. : -1., b = smoothstep(.02, .14, abs(q.x)); q.z += w * ((.21 * pas + .13 * vecht) * z * b); q.y += w * .03 * abs(pas) * b; q.x += w * (.014 * sin(f * 2.) * loop + .05 * vecht * z); }
    else { draai(q, nn, tw * (1. - w)); q.z -= w * (.16 * loop + .04 * loop * sin(f * 2. + q.x * 5.) + .014 * sin(t * 1.3 + q.x * 5. + s)); knik(q, nn, .95, buk * (1. - w)); }
    if (ruiter) { q.y += ZADELHOOGTE + .075 * tem * sin(f + .2); } else { q.y -= .06 * loop * cos(f) * cos(f) + laag; if (d == 4) q.y += .16 * max(0., sin(t * 7. + s * 9.)); }
  }
  if (d == 3) { float g = min(1., p * 1.08), v = g * g * (1. + .12 * sin(min(1., p) * 3.1416)); if (beest) { float a = 1.45 * v * sp, c = cos(a), sn = sin(a); q.xy = mat2(c, -sn, sn, c) * q.xy; nn.xy = mat2(c, -sn, sn, c) * nn.xy; q.y += .3 * v; } else { draai(q, nn, (fract(s * 3.7) - .5) * 1.6 * v); knik(q, nn, 0., 1.5 * v * sp); q.y += .13 * v; } }
}
void beweeg(inout vec3 q, inout vec3 nn, float deel, float w) { strijder(q, nn, deel, w, fract(iB.y) * 6.2832); }
#else
// Tuig en schepen.
void kantel(inout vec3 q, inout vec3 nn, float y, float h) { mat2 R = mat2(cos(h), sin(h), -sin(h), cos(h)); vec2 a = R * vec2(q.y - y, q.z); q.y = a.x + y; q.z = a.y; nn.yz = R * nn.yz; }
void beweeg(inout vec3 q, inout vec3 nn, float deel, float w) {
  float s = fract(iB.y) * 6.2832, t = uTijd.x; bool schip = iB.w > 900.;
  if (deel > 1.5 && deel < 2.5) wapper(q, nn, w * (schip ? 1.4 : 1.), s);
  else if (deel > 2.5 && deel < 3.5) kantel(q, nn, w, iB.z);
  else if (deel > 4.5 && deel < 5.5 && schip) { float ph = iB.w - 1000., e = q.x > 0. ? 1. : -1., uit = max(0., abs(q.x) - 2.7); q.z += sin(ph) * .34 * uit; q.y += max(0., cos(ph)) * .26 * uit; }
  else if (deel > 5.5) q.z += iB.z;
  if (schip) { float r = iB.z + .022 * sin(t * .8 + s), c = cos(r), sn = sin(r); q.xy = mat2(c, -sn, sn, c) * q.xy; nn.xy = mat2(c, -sn, sn, c) * nn.xy; kantel(q, nn, 0., .014 * sin(t * .63 + s * 2.) - abs(iB.z) * .3); }
}
#endif
`.replace(/ZADELHOOGTE/g, zadel.toFixed(3));

/** Kledingkleuren van strijders: huiskleur, tweede kleur, wambuis en vacht. */
export const STRIJD_KL = /* glsl */`
#if STRIJD == 1
  int vk = volkVan(); if (c > 245.) return vec4(huisKleur(0) * (vk == 3 && c < 252. ? vec3(.62, .66, .5) : vec3(1.)) * licht, 0.);
  if (vk > 0) { if (c > 83. && c < 115.) return vec4(vk == 1 ? vec3(1.12, 1.15, 1.2) : vk == 2 ? vec3(1.2, 1., .68) : vk == 3 ? vec3(.5, .44, .34) : vk == 4 ? vec3(.86, .9, 1.) : vec3(.5, .47, .46), 2.); // glanzend, verguld, met leer bedekt, koel, zwart gesmeed
    if (c > 190. && c < 230.) return vec4((vk == 1 ? vec3(.4, .36, .28) : vk == 2 ? vec3(.5, .45, .34) : vk == 3 ? vec3(.12, .12, .065) : vk == 4 ? vec3(.3, .29, .28) : vec3(.2, .15, .1)) * licht, 0.);
    if (c > 115. && c < 140.) return vec4((vk == 1 ? vec3(.2, .16, .12) : vk == 2 ? vec3(.34, .29, .2) : vk == 3 ? vec3(.1, .08, .045) : vk == 4 ? vec3(.09, .085, .085) : vec3(.12, .085, .055)) * licht, 0.); }
  if (c > 230.) { float k = kans(97.3); return vec4(k < .34 ? vec3(.62, .42, .27) : k < .55 ? vec3(.34, .22, .15) : k < .72 ? vec3(.17, .14, .13) : k < .88 ? vec3(1.5, 1.38, 1.22) : vec3(.85, .6, .38), 4.); }
  if (c > 190.) { float h = kans(251.9); return vec4((h < .4 ? vec3(.33, .27, .18) : h < .7 ? vec3(.24, .18, .11) : vec3(.4, .36, .28)) * licht, 0.); }
  if (c > 165.) return vec4(huisKleur(1) * licht, 0.);
  if (c > 140.) { float h = kans(211.3); return vec4(h < .5 ? vec3(.17, .11, .07) : h < .75 ? vec3(.055, .05, .048) : vec3(.36, .34, .31), 0.); }
  if (c > 115.) { float h = kans(141.7); return vec4((h < .4 ? vec3(.16, .115, .07) : h < .7 ? vec3(.1, .085, .07) : vec3(.23, .19, .13)) * licht, 0.); }
#endif
`;
/** Roet, brandgaten en rottend hout bij schade. */
export const STRIJD_FS = /* glsl */`if (vE.y > 3.5 && vE.y < 4.5 && length(vU - vec2(.625, .875)) > .117) discard; float schade = clamp(vI.x, 0., 1.), gat = texture(uRuis, vL.xy / 5.3 + vL.z / 9.).g; if (vE.y > 1.5 && vE.y < 2.5 && gat < schade * .62 - .02) discard; float roet = mix(1., .3, smoothstep(1.02 - schade * .85, 1.2 - schade * .85, gat)) * mix(1., .8, schade);`;

/** Het wapenkleed: waar stof een wapen draagt, schildert de streek er haar eigen patroon op. `vR` = plek in rust, `vZ` = tweede kleur en volk. */
export const WAPEN_FS = /* glsl */`
  if (vZ.w > -.5 && vK.w < .5) {
    float d = vE.y > 28.5 ? vE.y - 20. : vE.y; bool sch = d > 18.5, paard = d < 8.5; vec2 s = sch ? vec2((vR.x - .33) * .853 - (vR.z - .17) * .523, vR.y - .93) : paard ? vec2(vR.z + .1, vR.y - 1.05) : vec2(vR.x, vR.y - 1.18);
    vec2 w = max(fwidth(s), vec2(1e-4)) * .7; float m = 0.; int v = int(vZ.w + .5);
    #define RAND(x, q) smoothstep(-(q), (q), (x))
    if (v == 0) m = sch ? RAND(.055 - abs(s.y), w.y) : paard ? 0. : RAND(.72 - vR.y, w.y) * RAND(vR.y - .63, w.y); // Rivierland: een baan, als water
    else if (v == 1) { float a = RAND(s.x, w.x), b = RAND(s.y + (sch ? 0. : .02), w.y); m = sch || paard ? a * (1. - b) + b * (1. - a) : a; } // Ridderland: gedeeld en gevierendeeld
    else if (v == 2) { float g = sch ? s.y / .15 : paard ? s.x / .34 : s.x / .115, q = fwidth(g); m = mix(RAND(.25 - abs(fract(g) - .5), q), .5, smoothstep(.35, .9, q)); } // Kustland: gestreept als een zeil
    else if (v == 3) { float h = s.y + abs(s.x) * 1.1; m = sch ? RAND(.05 - abs(h), w.y + w.x) : paard ? 0. : .8 * RAND(.03 - abs(vR.y - .66), w.y); } // Woudland: effen en donker, met een keper
    else if (v == 4) { float b = sch ? .05 : paard ? .075 : .036; m = 1. - max(RAND(b - abs(s.x), w.x) * (paard ? 1. : RAND(s.y + .42, w.y)), RAND(b - abs(s.y - (sch ? .03 : .08)), w.y) * (sch ? 1. : RAND((paard ? .42 : .15) - abs(s.x), w.x))); } // Ordeland: wit met een kruis
    else { vec2 g = s / (sch ? .15 : paard ? .3 : .1), q = fwidth(g); vec2 r = abs(fract(g * .5) - .5) * 2. - .5; float k = RAND(r.x, q.x), l = RAND(r.y, q.y); k = k * (1. - l) + l * (1. - k); m = mix(k, .5, smoothstep(.35, .9, max(q.x, q.y))) * (sch || paard ? 1. : RAND(.74 - vR.y, w.y)); } // Bergland: geruit
    alb *= mix(vec3(1.), vZ.rgb / max(vK.rgb, vec3(.004)), m); /* geverfde wol, geen lak */ alb = mix(vec3(dot(alb, vec3(.3, .59, .11))), alb, .8) * .86;
  }`;
