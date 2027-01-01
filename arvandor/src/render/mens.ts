// ════════════════════════════════════════════════════════════════════════════════════
// BEWEGING VAN MENSEN (shader)
// De pas komt uit gangmetingen bij echte mensen (heup, knie en enkel als som van golven). De romp zakt
// en rijst met het been dat op de grond staat, dus voeten zweven niet en schuiven niet.
// Wie stilstaat rust op één been, kijkt om zich heen en wisselt af en toe van houding; wie praat gebaart;
// wie werkt slaat of schept met zijn gereedschap; wie iets draagt houdt het ook echt vast.
//
// Per instantie: iB.z = fase van de pas (0 = linkerhiel neer), iB.w = wat hij doet:
//   0 stil · 0 tot 1 lopen (hoe lang de pas is) · boven 1,2 rennen · -1 werken · -2 in gesprek
// Onderdelen in groep 2 van de spullen (`als(2, plek)`), voor iedereen gelijk:
//   1 schep en 2 hamer (alleen tijdens het werk) · 3 staf of stok in de rechterhand · 4-5 aan de linkerarm
//   · 6 op de rechterschouder · 7 op de rug, met banden. Groep 3, plek 5 en hoger = mantel.
// Een arm draagt in `gloed` welke van die plekken dit figuur echt heeft (bit 0-4 = plek 3-7, bit 5 = mantel,
// bit 6 = houdt de handen liever voor zich).
// ════════════════════════════════════════════════════════════════════════════════════

/** Fase per meter bij een volle pas van een volwassene; deel door tempo en maat. */
export const PASMAAT = 5.05;
/** Waarden voor iB.w. */
export const DOET = { stil: 0, werkt: -1, praat: -2, juicht: -4, rent: 1.6 } as const;

export const MENS_VS = /* glsl */`
#if STRIJD == 1
int volkVan();
#else
const int VOLKSHOED[10] = int[10](3, 4, 6, 7, 1, 5, 0, 3, 4, 5);
#endif
const float GREEP[4] = float[4](1013.7, 757.3, 1291.1, 457.9);
int plek(int g) { return int(fract(fract(iB.y) * GREEP[g]) * 8.); }
bool werkt() { return iB.w < -.5 && iB.w > -1.5; }
/** Draagt deze persoon dit onderdeel? Code = groep (2 bits), eerste plek (3), aantal plekken min één (3). */
bool draagt(float code) {
  int c = int(code + .5); if (c == 0) return true; int g = c >> 6, lo = (c >> 3) & 7, k = plek(g);
#if STRIJD == 1
  if (g == 0) k = volkVan(); // bij strijders zegt plek 0 bij welk volk iets hoort
#else
  if (g == 0 && iB.y >= 1.) { float z = fract(fract(iB.y) * 613.3); int v = int(iB.y); if (z < .6) k = VOLKSHOED[(v - 1) * 2 + (z < .3 ? 0 : 1)]; } // in elke streek draagt men andere hoofddeksels
  if (g == 2) { if (werkt()) k = k < 4 ? 1 : 2; else if (k < 3) k = 0; }
#endif
  return k >= lo && k <= lo + (c & 7);
}
#if STRIJD == 0
/** Zijwaarts kantelen om het punt (x, y). */
void zwaai(inout vec3 q, inout vec3 nn, float x, float y, float h) { mat2 R = mat2(cos(h), sin(h), -sin(h), cos(h)); vec2 a = R * vec2(q.x - x, q.y - y); q.x = a.x + x; q.y = a.y + y; nn.xy = R * nn.xy; }
/** Heup naar voren, knie en enkel op fase z van de pas. */
vec3 pasBeen(float z) {
  float c = cos(z), s = sin(z), c2 = 2. * c * c - 1., s2 = 2. * s * c, c3 = c * c2 - s * s2, s3 = s * c2 + c * s2, c4 = 2. * c2 * c2 - 1., s4 = 2. * s2 * c2;
  return vec3(.1163 + .3569 * c - .1315 * s - .0584 * c2 - .0077 * s2,
    max(0., .4075 - .0712 * c - .3461 * s - .2252 * c2 + .1603 * s2 - .0077 * c3 + .0511 * s3 - .0142 * c4 + .007 * s4),
    -.0096 + .0057 * c + .1143 * s - .01 * c2 - .1365 * s2 - .0454 * c3 + .0324 * s3 + .0337 * c4 - .0194 * s4);
}
/** Hoe ver het laagste punt van de voet onder de heup zit. */
float reik(vec3 b) { float p = b.x - b.y + b.z, sp = sin(p); return .4416 * cos(b.x) + .3934 * cos(b.x - b.y) + .085 * cos(p) + max(.055 * sp, -.12 * sp); }
/** Hoe ver het been op hoogte y naar voren staat; daar duwt de rok tegenaan. */
float beenZ(vec3 b, float y) { return y > .478 ? max(0., .92 - y) * sin(b.x) : .442 * sin(b.x) + (.478 - y) * sin(b.x - b.y); }
/** Arm buigen: schouder naar voren, schouder opzij, onderarm naar binnen, elleboog. e = 1 links, -1 rechts. */
void armBuig(inout vec3 q, inout vec3 nn, float e, vec4 a, float w, bool heel) {
  float el = w * .814, x0 = e * w * .137, d = heel ? 1. : smoothstep(w - .02, w - .16, q.y); knik(q, nn, el, -a.w * (heel ? 1. : smoothstep(el + .06, el - .05, q.y)));
  q.x -= x0; draai(q, nn, -e * a.z * d); q.x += x0; zwaai(q, nn, x0, w, e * a.y); knik(q, nn, w, -a.x);
}
/** Houdingen van wie stilstaat. */
vec4 houding(int i, bool re) {
  if (i == 1) return vec4(-.48, .56, .93, 1.17);
  if (i == 2) return re ? vec4(.02, .05, .2, .24) : vec4(-.48, .56, .93, 1.17);
  if (i == 3) return vec4(-.11, .09, .91, re ? 1.14 : 1.2);
  if (i == 4) return re ? vec4(.17, -.15, 1.2, 1.37) : vec4(.02, -.1, 1.18, 1.32);
  if (i == 5) return re ? vec4(.54, -.12, 1.02, 2.14) : vec4(.05, -.08, 1.22, 1.24);
  if (i == 6) return vec4(-.28, .21, .76, 1.27);
  return vec4(re ? .0 : .05, .05, .22, re ? .3 : .2);
}
const int POSE[8] = int[8](0, 1, 2, 0, 4, 5, 6, 3); const int KALM[8] = int[8](0, 3, 0, 3, 6, 3, 5, 0);
vec4 rustArm(int m, bool re, float t, float s) {
  float u = t * .041 + s * 1.7, k = floor(u), f = smoothstep(.93, 1., fract(u)); bool kalm = (m & 64) != 0 || ((m & 32) != 0 && plek(3) > 4);
  int a = int(fract((k + s) * .7549) * 8.), b = int(fract((k + 1. + s) * .7549) * 8.); return mix(houding(kalm ? KALM[a] : POSE[a], re), houding(kalm ? KALM[b] : POSE[b], re), f);
}
void mensBeweeg(inout vec3 q, inout vec3 nn, float deel, float w, float s, float merk) {
  float t = uTijd.x, f = iB.z, tem = clamp(iB.w, 0., 1.), stil = 1. - tem, ren = smoothstep(1.15, 1.5, iB.w); bool wk = werkt(), pr = iB.w < -1.55, jui = iB.w < -3.5; float pm = clamp(-iB.w - 1.6, 0., 1.); int m = int(merk + .5);
  float cf = cos(f), sf = sin(f), adem = sin(t * 1.55 + s * 7.);
  // ── Benen ──
  float kant = wk ? 0. : smoothstep(-.35, .35, sin(t * .11 + s * 5.)); // op welk been hij rust
  vec3 bl = pasBeen(f) * tem, br = pasBeen(f + 3.14159) * tem;
  if (ren > 0.) { bl.xy *= 1. + .3 * ren; br.xy *= 1. + .3 * ren; bl.y += .3 * ren; br.y += .3 * ren; bl.x += .12 * ren; br.x += .12 * ren; }
  if (stil > .01) { float r = stil * .9; if (wk) { bl += vec3(.34, .3, -.04); br += vec3(-.2, .12, .32); } else { bl += r * kant * vec3(.16, .32, .16); br += r * (1. - kant) * vec3(.16, .32, .16); } }
  float dy = max(reik(bl), reik(br)) - .92 + .055 * ren * abs(sin(f + .5));
  // ── Romp: meedraaien, over het standbeen hangen, en bij het lopen iets voorover ──
  float slag = 0., p6 = fract(f / 6.2832); bool schep = plek(2) < 4; if (wk) slag = schep ? .5 - .5 * cos(f * .75) : smoothstep(0., .55, p6) * (1. - smoothstep(.62, .74, p6));
  float dr = .11 * cf * tem + stil * (.05 * sin(t * .33 + s * 5.)) + (wk ? schep ? .35 * (slag - .4) : -.18 * slag : 0.), opz = .021 * sin(f - .35) * tem + stil * (wk ? 0. : .026 * (1. - 2. * kant)), rol = -.028 * sin(f - .35) * tem - stil * (wk ? 0. : .035 * (1. - 2. * kant)), buig = .035 * tem + .17 * ren + (wk ? schep ? .28 + .3 * slag : .3 - .2 * slag : pr ? .03 * sin(t * .9 + s * 3.) : 0.);
  // Armen en hoofd hangen aan de romp.
  if (deel > 11.5 && deel < 15.5 || deel > 18.5) {
    bool ding = deel > 18.5, re = ding ? deel < 19.5 : deel < 13.5 ? deel > 12.5 : deel > 14.5; float e = re ? -1. : 1., zw = (re ? cf : -cf); int d2 = plek(2); vec4 a;
    if (wk) a = schep ? re ? mix(vec4(-.39, .28, .56, 1.78), vec4(-.25, .26, .5, 1.6), slag) : mix(vec4(.4, -.22, .4, .06), vec4(.55, -.2, .4, .16), slag) : re ? mix(vec4(.82, -.1, .1, .08), vec4(1.8, .4, .24, 1.52), slag) : vec4(.71, -.12, .19, .3);
    else {
      vec4 gaan = vec4(.02 + .33 * zw + .3 * zw * ren, .05 + .03 * ren, .22 + .3 * ren, .26 + .2 * max(zw, 0.) + 1.15 * ren);
      vec4 staan = pr ? mix(rustArm(m, re, t, s), mix(vec4(-.02, .07, .12, 1.21), vec4(.23, .1, .3, 1.53), .5 + .5 * sin(t * (re ? 2.3 : 1.7) + s * 9.)), pm * smoothstep(-.1, .5, sin(t * .55 + s * 6.)) * (re ? 1. : .8 * smoothstep(-.2, .4, sin(t * .31 + s * 4.)))) : stil > .01 ? rustArm(m, re, t, s) : gaan;
      if (jui) { float ta = t * (4.2 + 1.6 * fract(s * 7.)) + s * 31., op = .5 + .5 * sin(ta + (re ? 0. : 1.1)), wil = smoothstep(-.55, .1, sin(t * .43 + s * 17.)) * (re || fract(s * 13.) > .45 ? 1. : .12); staan = mix(staan, mix(vec4(2.1, .28, .1, 1.25), vec4(2.72, .22, .05, .28), op), wil); }
      a = mix(staan, gaan, tem);
      if (d2 > 2) { bool heeft = ding || ((m >> (d2 - 3)) & 1) == 1 || (d2 == 3 && (m & 128) != 0); float wip = .03 * sin(f * 2. + 1.) * tem + .012 * adem; if (heeft) { if (d2 == 3 && re) a = (ding ? w < .95 : (m & 128) != 0) ? vec4(.02 + .1 * zw * tem, .09, .1, .12) : vec4(.05 + .13 * cos(f * .5) * tem, .04, -.04, 1.01 + wip); else if ((d2 == 4 || d2 == 5) && !re) a = vec4(-.05 + .07 * zw * tem, .18, -.05, 1.28 + wip); else if (d2 == 6 && re) a = vec4(.81 + wip, .13, .5, 2.17); else if (d2 == 7) a = vec4(-.26 + wip, .19, .62, 2.21); } }
    }
    if (ding) { bool arm = w > .95 && w < 1.1; vec3 P = arm ? vec3(e * .25, w, .008) : vec3(e * .262, .82, .045), P0 = P, z = vec3(0., 1., 0.); armBuig(P, z, e, a, 1.385, true); if (wk) { q -= P0; float h = schep ? -.12 * slag : mix(.12, -2.4, slag); mat2 R = mat2(cos(h), sin(h), -sin(h), cos(h)); q.yz = R * q.yz; nn.yz = R * nn.yz; q += P; } else { float h = .05 * sin(f * 2.) * tem + .012 * sin(t * 1.3 + s); q -= P0; q.z += q.y * h; q += P; } }
    else armBuig(q, nn, e, a, w, deel > 13.5);
    draai(q, nn, dr); zwaai(q, nn, 0., .98, rol); knik(q, nn, .95, buig); q.x += opz;
  }
  else if (deel < 9.5) { draai(q, nn, dr * smoothstep(.56, .8, q.y / w)); zwaai(q, nn, 0., .98, rol); knik(q, nn, .95, buig * smoothstep(.93, 1.12, q.y)); q.x += opz; q.z += .005 * adem * smoothstep(1.05, 1.25, q.y) * smoothstep(1.5, 1.36, q.y); }
  else if (deel < 11.5) {
    bool li = deel < 10.5; vec3 b = li ? bl : br; float kn = w * .52, en = w * .092, sm = 1. - q.y / w; knik(q, nn, en, -b.z * smoothstep(en + .035, en - .015, q.y)); knik(q, nn, kn, b.y * smoothstep(kn + .06, kn - .06, q.y)); knik(q, nn, w, -b.x);
    q.x += opz * (1. - sm) - (li ? 1. : -1.) * .03 * tem * sm;
  }
  else if (deel < 16.5) {
    float rond = stil * .85 + .12, kijk = (.55 * sin(t * .31 + s * 9.) * smoothstep(-.2, .5, sin(t * .23 + s * 4.)) + .12 * sin(t * .83 + s * 2.)) * rond * (wk ? .15 : pr ? .35 : 1.), nik = .03 * sin(t * .6 + s * 3.) * stil + (wk ? .4 - .15 * slag : pr ? .07 * sin(t * 2.1 + s * 9.) * smoothstep(0., .6, sin(t * .55 + s * 6. + 2.5)) : 0.) - .4 * buig * (wk ? 0. : 1.);
    zwaai(q, nn, 0., w, (pr ? .07 * sin(t * .7 + s * 5.) : .035 * sin(t * .27 + s * 6.)) * stil - rol * .7); knik(q, nn, w, nik); draai(q, nn, dr * (wk ? 1. : .25) + kijk); zwaai(q, nn, 0., .98, rol); knik(q, nn, .95, buig); q.x += opz;
  }
  else if (deel < 17.5) {
    float b = smoothstep(-.11, .11, q.x), v = smoothstep(-.1, .1, q.z), dz = mix(beenZ(br, q.y), beenZ(bl, q.y), b); q.z += w * dz * (dz > 0. ? mix(.25, .85, v) : mix(.7, .25, v)); q.x += opz * (1. - .6 * w) + w * .016 * sin(f * 2. + q.z * 3.) * tem; q.z += w * (.01 * sin(t * 1.1 + q.x * 4. + s) - .02 * tem * sin(f * 2. + .6)); q.y += w * .05 * abs(dz);
  }
  else { draai(q, nn, dr * (1. - w)); zwaai(q, nn, 0., .98, rol * (1. - w)); knik(q, nn, .95, buig * (1. - w)); q.x += opz * (1. - w) + w * .012 * sin(f + q.y * 3.) * tem; q.z -= w * (.1 * tem + .12 * ren + .028 * tem * sin(f * 2. + q.x * 5.) + .014 * sin(t * 1.3 + q.x * 5. + s)); }
  q.y += dy;
}
#endif
`;
