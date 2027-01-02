// ════════════════════════════════════════════════════════════════════════════════════
// GEDEELDE SHADERS
// Eén licht- en atmosfeermodel voor alles. Bewust geen MeshStandardMaterial: zon, hemellicht,
// ingebakken occlusie, natte/besneeuwde vlakken en nevel in ~70 instructies, zodat het ook op een
// goedkope telefoon-GPU vlot loopt. Kleuren zijn lineair; de nabewerking zit in uitvoer().
// ════════════════════════════════════════════════════════════════════════════════════

export const UNIFORMS_GLSL = /* glsl */`
uniform vec3 uZon, uZonKl, uHemel, uGrond, uNevel, uGloed, uOog;
uniform vec4 uMist;      // dichtheid, hoogteval, nevelsterkte zon, belichting
uniform vec4 uSeizoen;   // sneeuw, herfst, nat, bloei
uniform vec4 uZicht;     // waar de camera naar kijkt (xyz) en tot welke afstand bomen wijken
uniform vec4 uTijd;      // seconden, wind, nacht (0-1), wolkenschaduw
uniform vec4 uWeer;      // bewolkt, regen, nat, sneeuwval
uniform highp sampler2DShadow uDiepte0; uniform highp sampler2DShadow uDiepte1;
uniform mat4 uSch0, uSch1; uniform vec4 uSchP; // texel0, texel1, sterkte, bias
uniform vec4 uSchM; // straal dichtbij, midden x, midden z, breedte van de verre kaart (0 = uit)
#ifdef ULTRA
uniform highp sampler2D uBlok0, uBlok1; uniform vec4 uSchB; // diepte van het dichtstbijzijnde vlak; meters per diepte (2x) en per kaartbreedte (2x)
#endif
uniform highp sampler2D uRuis; uniform mediump sampler2D uLicht; uniform float uKaart; uniform vec4 uVuur[4];
/** Kringen van vallende druppels op water en in plassen: geeft een schuine stand voor de normaal. */
vec2 kring(vec2 p, float t) { vec2 i = floor(p), f = fract(p) - .5; float h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), q = fract(t * 1.25 + h), r = length(f += (vec2(h, fract(h * 17.)) - .5) * .5), w = r - q * .42; return f / max(r, .001) * sin(w * 70.) * smoothstep(.075, 0., abs(w)) * (1. - q) * step(r, .48); }
uniform mediump sampler2D uBlik; uniform vec4 uBlikV; uniform float uBlikA; // land waar niemand van ons kijkt: zie mist.ts
// Warm schijnsel van ramen en fakkels bij nacht, per plek op de kaart.
float gStad = 1.; // deel van de straatverlichting dat dit punt haalt (daken krijgen weinig)
/** Het flakkerende schijnsel van wat er brandt: 's nachts ver over de grond, overdag alleen vlak erbij. */
vec3 vuurlicht(vec3 w) { float s = 0.; for (int i = 0; i < 4; i++) { vec4 v = uVuur[i]; if (v.w <= 0.) break; vec2 d = (w.xz - v.xy) / v.z; float q = dot(d, d); if (q < 1.) s += v.w * (1. - q) * (1. - q) / (1. + 9. * q) * (.84 + .16 * sin(uTijd.x * (7. + float(i) * 1.7) + v.x) * sin(uTijd.x * 4.3 + v.y)); } return vec3(1., .4, .095) * s / (1. + .3 * s) * (1. - .45 * uSeizoen.x); }
vec3 straatlicht(vec3 w) { return uTijd.z < .02 ? vec3(0.) : vec3(1., .5, .17) * texture(uLicht, w.xz / uKaart + .5).r * uTijd.z * 1.5 * gStad; }
vec3 stadslicht(vec3 w) { return uVuur[0].w > 0. ? straatlicht(w) + vuurlicht(w) * mix(.07, 1., uTijd.z) : straatlicht(w); }
`;

export const LICHT_GLSL = /* glsl */`
float schLees(highp sampler2DShadow t, vec3 p, float tx) {
#if SCHADUW_ZACHT == 1
  vec2 o = vec2(.75, .25) * tx; return (texture(t, vec3(p.xy + vec2(-o.x, -o.y), p.z)) + texture(t, vec3(p.xy + vec2(o.y, -o.x), p.z)) + texture(t, vec3(p.xy + vec2(o.x, o.y), p.z)) + texture(t, vec3(p.xy + vec2(-o.y, o.x), p.z))) * .25;
#else
  return texture(t, p);
#endif
}
#ifdef ULTRA
/** Zachte schaduw: scherp bij de voet van een muur, steeds vager naarmate wat hem werpt verder weg is. */
float schZacht(highp sampler2DShadow t, highp sampler2D b, vec3 p, float diep, float breed, float tx, float nl) {
  float draai = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) * 6.2832, zoek = max(.9, 2.5 * tx) / breed, zs = 0., n = 0.;
  for (int i = 0; i < 9; i++) { float a = float(i) * 2.39996 + draai; float z = losDiep(textureLod(b, p.xy + vec2(cos(a), sin(a)) * sqrt(float(i) / 8.) * zoek, 0.)); if (z < p.z - .15 / diep) { zs += z; n++; } }
  float pen = n < .5 ? tx * 2.6 : clamp((p.z - zs / n) * diep * .03, tx * mix(2.6, 1.1, n / 9.), max(2.4, tx * 3.)), s = 0., z = p.z - (pen * min(1.6, nl / (1.06 - nl)) * .45) / diep; pen /= breed;
  /* helemaal in de zon of diep in de schaduw: vijf metingen zijn genoeg, alleen de overgang krijgt er twintig */ int m = n < .5 || n > 8.5 ? 5 : 20; for (int i = 0; i < m; i++) { float a = float(i) * 2.39996 + draai; s += texture(t, vec3(p.xy + vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / float(m)) * pen, z)); } return s / float(m);
}
#endif
float schVer(vec3 w, vec3 n, float nl) { vec3 q = (uSch1 * vec4(w + n * uSchP.y * (1.1 + nl * 2.), 1.)).xyz; if (any(lessThan(q.xy, vec2(.002))) || any(greaterThan(q.xy, vec2(.998))) || q.z > .997) return 1.;
#ifdef ULTRA
  return schZacht(uDiepte1, uBlok1, vec3(q.xy, q.z - uSchP.w), uSchB.y, uSchB.w, uSchP.y, nl);
#endif
  return schLees(uDiepte1, vec3(q.xy, q.z - uSchP.w), uSchP.y / uSchM.w); }
float schaduw(vec3 w, vec3 n) {
  float d = distance(w.xz, uSchM.yz), nl = clamp(1. - dot(n, uZon), 0., 1.), s = 1.;
  if (d < uSchM.x) { vec3 p = (uSch0 * vec4(w + n * uSchP.x * (1.1 + nl * 2.), 1.)).xyz; 
#ifdef ULTRA
    s = schZacht(uDiepte0, uBlok0, vec3(p.xy, p.z - uSchP.w), uSchB.x, uSchB.z, uSchP.x, nl);
#else
    s = schLees(uDiepte0, vec3(p.xy, p.z - uSchP.w), uSchP.x / (uSchM.x * 2.3));
#endif
    float f = smoothstep(uSchM.x * .86, uSchM.x, d); if (f > 0.) s = mix(s, uSchM.w > .5 ? schVer(w, n, nl) : 1., f); }
  else if (uSchM.w > .5) s = schVer(w, n, nl);
  return mix(1., s, uSchP.z);
}
// Trage schaduwen van overdrijvende wolken.
float wolkSch(vec3 w) { vec2 p = (w.xz + uZon.xz / max(uZon.y, .25) * (260. - w.y) + vec2(uTijd.x * 5., uTijd.x * 2.)) / 1500.; float n = texture(uRuis, p).r * .62 + texture(uRuis, p * 2.7 + .37).r * .38; return 1. - uTijd.w * smoothstep(.5, .66, n); }
#ifdef ULTRA
/** Hemellicht met richting: de kant van de zon is lichter en warmer, en zonlicht kaatst van de grond terug omhoog. */
vec3 hemel(vec3 n) { float z = dot(n, normalize(vec3(uZon.x, .15, uZon.z))) * .5 + .5; return (mix(uGrond * 1.15, uHemel, n.y * .5 + .5) + uGloed * z * z * .1) * 1.1 + uZonKl * uGrond * max(uZon.y, 0.) * (.5 - .5 * n.y) * .42; }
#else
vec3 hemel(vec3 n) { return mix(uGrond, uHemel, n.y * .5 + .5); }
#endif
// Nevel met hoogteval en gloed rond de zon. Land waar niemand van ons kijkt wordt eerst grauw en stil.
vec3 nevel(vec3 k, vec3 w) {
  if (uBlikA > .01) { float z = mix(1., texture(uBlik, (w.xz - uBlikV.xy) * uBlikV.zw).r, uBlikA); k = mix(dot(k, vec3(.26, .62, .12)) * vec3(.4, .46, .54), k, z); }
  vec3 v = w - uOog; float L = length(v); v /= L; float h = max(uMist.y, 1e-4), b = v.y * h; float dik = uMist.x * exp(-max(0., uOog.y) * h) * (abs(b) > 1e-5 ? (1. - exp(-L * b)) / b : L);
  
#ifdef ULTRA
  dik *= .42;
#endif
  float f = 1. - exp(-max(0., dik)); float g = pow(max(dot(v, uZon), 0.), 7.); vec3 nk = mix(uNevel, uGloed, clamp(g * uMist.z, 0., 1.)); return mix(k, nk, clamp(f, 0., .985));
}
/** Filmcurve met een zachte voet: donker hout en metselwerk in de schaduw houden tekening. */
vec3 aces(vec3 x) { x *= .72; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14) + x * .42 * exp(-x * 6.), 0., 1.); }
vec3 naarSrgb(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, vec3(0.)), vec3(.41667)) - .055, step(.0031308, c)); }
#ifdef ULTRA
/** Filmkorrel zoals een camera hem ziet (AgX): felle kleuren bleken uit in plaats van dicht te slaan, schaduwen houden tekening. */
vec3 agx(vec3 v) {
  v = mat3(.842479, .0423282, .0423757, .0784336, .8784686, .0784336, .0792237, .0791661, .879143) * max(v, vec3(1e-9)); v = clamp((log2(v) + 12.47393) / 16.5, 0., 1.); vec3 a = v * v, b = a * a; v = 15.5 * b * a - 40.14 * b * v + 31.96 * b - 6.868 * a * v + .4298 * a + .1191 * v - .00232;
  v = pow(max(v, vec3(0.)), vec3(1.38)); v = mix(vec3(dot(v, vec3(.2126, .7152, .0722))), v, 1.34); return clamp(mat3(1.196879, -.0528969, -.0529716, -.0980209, 1.151903, -.0980435, -.0990297, -.0989612, 1.151074) * v, 0., 1.);
}
#endif
// Toonwaarde en kleurzweem: warme lichten, koele schaduwen, lichte verzadiging.
vec4 uitvoer(vec3 k) {
#if HDR == 1
  k = min(k, vec3(60.)); return vec4(k / (1. + max(k.r, max(k.g, k.b))), 1.); // samengedrukt; effect.ts vouwt het weer open
#elif defined(ULTRA)
  return vec4(agx(k * uMist.w * vec3(1.36, 1.42, 1.53) * mix(mix(1., .84, smoothstep(.5, .85, uZon.y)), .76, uTijd.z)), 1.);
#else
  k = aces(k * uMist.w); float l = dot(k, vec3(.2126, .7152, .0722)); k = mix(vec3(l), k, 1.09); k += (vec3(.012, .004, -.012) * smoothstep(.35, .9, l) + vec3(-.006, .0, .012) * (1. - smoothstep(0., .3, l)) * mix(min(1., l * 7.), 1., uTijd.z)); return vec4(naarSrgb(clamp(k, 0., 1.)), 1.);
#endif
}
`;

export const LAGEN_GLSL = /* glsl */`
uniform mediump sampler2DArray uKl; uniform mediump sampler2DArray uNo;
vec3 leesN(vec4 t) { vec3 n; n.xy = vec2(t.g, t.a) * 2. - 1.; n.z = sqrt(max(.05, 1. - dot(n.xy, n.xy))); return n; }
`;

/** Afwisseling in de ondergrond die zich nergens herhaalt. uMacro ligt één keer over het hele rijk; de fijne ruis komt uit twee gedraaide lagen met maten die nooit op elkaar uitkomen. */
export const MACRO_BREED = 40960;
export const RUIS_GLSL = /* glsl */`
uniform sampler2D uMacro;
/** r droog, g licht, b tint, a waar sneeuw het langst blijft liggen. */
vec4 macro(vec2 p) { return texture(uMacro, p / ${MACRO_BREED.toFixed(1)} + .5); }
vec4 macroL(vec2 p) { return textureLod(uMacro, p / ${MACRO_BREED.toFixed(1)} + .5, 0.); }
const mat2 Ra = mat2(.8480, .5299, -.5299, .8480), Rb = mat2(.4540, -.8910, .8910, .4540);
vec4 meng2(vec4 a, vec4 b) { return clamp((a + b - 1.) * .74 + .5, 0., 1.); }
vec4 ruisA(vec2 p) { return meng2(texture(uRuis, Ra * p / 171.), texture(uRuis, Rb * p / 283. + .37)); }
vec4 ruisB(vec2 p) { return meng2(texture(uRuis, Rb * p / 22.3 + .11), texture(uRuis, Ra * p / 38.9)); }
float droogte(vec4 ma, vec4 r, vec4 r2) { return smoothstep(.3, .72, r.r * .42 + ma.r * .36 + r2.g * .22); }
/** Grasland is nergens hetzelfde: frisse weiden op natte grond, hooiland dat in de zomer geel wordt en na het maaien bleek, en heide op de arme plekken. Alles in grote vlekken zonder rechte randen. gr = helderheid van het gras. */
vec3 weide(vec3 k, float gr, vec2 p, float r, float r2) { vec4 q = macro(Rb * p * 3.3 + 1370.); float jt = uSeizoen.z, a = q.r + (r - .5) * .3 + (r2 - .5) * .16, h = q.b + (r2 - .5) * .3 + (r - .5) * .22, hooi = smoothstep(.54, .68, a), geel = smoothstep(.3, .44, jt) * (1. - .55 * smoothstep(.56, .6, jt)), hei = smoothstep(.62, .72, h) * (1. - hooi); k = mix(k, gr * vec3(.8, 1.2, .4), .55 * smoothstep(.5, .34, a)); k = mix(k, gr * mix(vec3(1.16, 1.34, .44), vec3(2.05, 1.62, .7), geel), hooi * .55); return mix(k, gr * mix(vec3(1.02, .86, .5), vec3(1.5, .82, 1.08), smoothstep(.54, .6, jt) * (1. - smoothstep(.7, .76, jt))) * .92, hei * .6); }
/** Hoeveel van de grond onder de sneeuw ligt (0-1). Hellingen op het zuiden en lage, open grond komen het eerst bloot; elke plek op zijn eigen moment. */
float sneeuwdek(vec4 ma, float grof, float fijn, vec3 n, float y, float bos) { float blijft = (ma.a - .5) * .62 + (grof - .5) * .42 + (fijn - .5) * .34 - n.z * .75 + smoothstep(24., 170., y) * .34 + bos * .1; return smoothstep(-.13, .15, uSeizoen.x * 1.9 - .92 + blijft * (1. - smoothstep(.82, 1., uSeizoen.x) * .75)) * smoothstep(0., .1, uSeizoen.x) * smoothstep(.42, .68, n.y + (fijn - .5) * .16); }
`;

/** Rechtstreekse zon + hemel + eenvoudige glans. */
export const SHADE_GLSL = /* glsl */`
/** Regen maakt alles donkerder en wat plat ligt ook glad. */
float natmaak(inout vec3 alb, inout float ruw, vec3 ng) { float v = uWeer.z * (1. - uSeizoen.x), p = v * smoothstep(.2, .85, ng.y); alb *= 1. - .15 * v - .3 * p; ruw = mix(ruw, ruw * .5, p); return p * smoothstep(.45, .2, ruw); }
#ifdef ULTRA
vec3 belicht(vec3 alb, vec3 n, vec3 ng, float ao, float sch, float ruw, vec3 w) {
  if (uWeer.z > .01) natmaak(alb, ruw, ng); vec3 v = normalize(uOog - w), h = normalize(v + uZon); float nl = max(dot(n, uZon), 0.), nv = max(dot(n, v), .04), nh = max(dot(n, h), 0.), vh = max(dot(v, h), 0.), a = max(ruw * ruw, .02), a2 = a * a, q = nh * nh * (a2 - 1.) + 1., D = a2 / (3.1416 * q * q), k = a * .5, G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.), F = .04 + .96 * pow(1. - vh, 5.);
  vec3 zon = uZonKl * (sch * 1.22); /* occlusie laat licht door dat van het vlak zelf terugkaatst: lichte steen wordt minder donker dan hout */ vec3 A = max(vec3(ao), ((ao * (2.0404 * alb - .3324) - (4.7951 * alb - .6417)) * ao + (2.7552 * alb + .6903)) * ao);
  float fa = .04 + max(0., 1. - ruw - .04) * pow(1. - nv, 5.); vec3 r = reflect(-v, n); return alb * (zon * nl * mix(1., ao, .25) + hemel(n) * A + stadslicht(w) * ao) + zon * nl * min(D * G * F * 3.1416, 8.) * .32 + hemel(r) * fa * ao * ao * (1.2 - ruw);
}
#else
vec3 belicht(vec3 alb, vec3 n, vec3 ng, float ao, float sch, float ruw, vec3 w) {
  float np = uWeer.z > .01 ? natmaak(alb, ruw, ng) : 0.; float nl = max(dot(n, uZon), 0.); vec3 v = normalize(uOog - w), h = normalize(v + uZon); float nh = max(dot(n, h), 0.); float e = mix(90., 6., ruw); float sp = pow(nh, e) * (e + 2.) * .04 * (1. - ruw) * .6; vec3 dir = uZonKl * nl * sch;
  /* straat en overkant kaatsen zon terug: zo houdt metselwerk in de schaduw zijn kleur */ vec3 terug = uZonKl * uGrond * .42 * max(uZon.y * .6 + .4, 0.) * max(-n.y * .5 + .5, 0.); float a2 = ao * ao; vec3 amb = hemel(n) * mix(vec3(a2), vec3(ao), alb * .6 + .4) + terug * ao + stadslicht(w) * ao; vec3 uk = alb * (dir * mix(1., ao, .35) + amb) + dir * sp; return np > .01 ? uk + uNevel * np * ao * (.03 + .42 * pow(1. - max(dot(n, v), 0.), 4.)) : uk;
}
#endif
`;
export const PREC = 'precision highp float; precision highp int; precision mediump sampler2DArray; precision highp sampler2DShadow;\n' + /* glsl */`
/** Diepte in vier kleurkanalen, voor het zoeken naar wat een schaduw werpt. */
vec4 pakDiep(float z) { vec4 e = fract(vec4(1., 255., 65025., 16581375.) * min(z, .9999999)); return e - e.yzww * vec4(1. / 255., 1. / 255., 1. / 255., 0.); } float losDiep(vec4 c) { return dot(c, vec4(1., 1. / 255., 1. / 65025., 1. / 16581375.)); }
`;
