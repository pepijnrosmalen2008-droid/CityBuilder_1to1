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
uniform vec4 uZicht;     // waar de camera naar kijkt (xyz) en tot welke afstand daken en bomen wijken
uniform vec4 uTijd;      // seconden, wind, nacht (0-1), wolkenschaduw
uniform highp sampler2DShadow uDiepte0; uniform highp sampler2DShadow uDiepte1;
uniform mat4 uSch0, uSch1; uniform vec4 uSchP; // texel0, texel1, sterkte, bias
uniform vec4 uSchM; // straal dichtbij, midden x, midden z, breedte van de verre kaart (0 = uit)
uniform highp sampler2D uRuis; uniform mediump sampler2D uLicht; uniform float uKaart;
// Warm schijnsel van ramen en fakkels bij nacht, per plek op de kaart.
float gStad = 1.; // deel van de straatverlichting dat dit punt haalt (daken krijgen weinig)
vec3 stadslicht(vec3 w) { return uTijd.z < .02 ? vec3(0.) : vec3(1., .5, .17) * texture(uLicht, w.xz / uKaart + .5).r * uTijd.z * 1.5 * gStad; }
`;

export const LICHT_GLSL = /* glsl */`
/** Wat vlak voor de camera hangt lost op, zodat je nooit tegen een dak aan kijkt. */
float wijkGrens(vec3 w) { vec3 k = normalize(uZicht.xyz + vec3(0., 1., 0.) - uOog), v = w - uOog; return uZicht.w * mix(1., 1.75, smoothstep(22., 9., uZicht.w) * smoothstep(5.5, 2., length(v - k * dot(v, k)))); } // recht voor het kijkpunt wijkt meer
bool inDeWeg(vec3 w) { float d = distance(w, uOog); if (d > uZicht.w * 1.75 || w.y < uZicht.y + 2.5) return false; float g = wijkGrens(w); return d < g && fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) > smoothstep(g * .62, g, d); }
float schLees(highp sampler2DShadow t, vec3 p, float tx) {
#if SCHADUW_ZACHT == 1
  vec2 o = vec2(.75, .25) * tx; return (texture(t, vec3(p.xy + vec2(-o.x, -o.y), p.z)) + texture(t, vec3(p.xy + vec2(o.y, -o.x), p.z)) + texture(t, vec3(p.xy + vec2(o.x, o.y), p.z)) + texture(t, vec3(p.xy + vec2(-o.y, o.x), p.z))) * .25;
#else
  return texture(t, p);
#endif
}
float schVer(vec3 w, vec3 n, float nl) { vec3 q = (uSch1 * vec4(w + n * uSchP.y * (1.1 + nl * 2.), 1.)).xyz; if (any(lessThan(q.xy, vec2(.002))) || any(greaterThan(q.xy, vec2(.998)))) return 1.; return schLees(uDiepte1, vec3(q.xy, q.z - uSchP.w), uSchP.y / uSchM.w); }
float schaduw(vec3 w, vec3 n) {
  float d = distance(w.xz, uSchM.yz), nl = clamp(1. - dot(n, uZon), 0., 1.), s = 1.;
  if (d < uSchM.x) { vec3 p = (uSch0 * vec4(w + n * uSchP.x * (1.1 + nl * 2.), 1.)).xyz; s = schLees(uDiepte0, vec3(p.xy, p.z - uSchP.w), uSchP.x / (uSchM.x * 2.3)); float f = smoothstep(uSchM.x * .86, uSchM.x, d); if (f > 0.) s = mix(s, uSchM.w > .5 ? schVer(w, n, nl) : 1., f); }
  else if (uSchM.w > .5) s = schVer(w, n, nl);
  return mix(1., s, uSchP.z);
}
// Trage schaduwen van overdrijvende wolken.
float wolkSch(vec3 w) { vec2 p = (w.xz + uZon.xz / max(uZon.y, .25) * (260. - w.y) + vec2(uTijd.x * 5., uTijd.x * 2.)) / 1500.; float n = texture(uRuis, p).r * .62 + texture(uRuis, p * 2.7 + .37).r * .38; return 1. - uTijd.w * smoothstep(.5, .66, n); }
vec3 hemel(vec3 n) { return mix(uGrond, uHemel, n.y * .5 + .5); }
// Nevel met hoogteval en gloed rond de zon.
vec3 nevel(vec3 k, vec3 w) {
  vec3 v = w - uOog; float L = length(v); v /= L; float h = max(uMist.y, 1e-4), b = v.y * h; float dik = uMist.x * exp(-max(0., uOog.y) * h) * (abs(b) > 1e-5 ? (1. - exp(-L * b)) / b : L);
  float f = 1. - exp(-max(0., dik)); float g = pow(max(dot(v, uZon), 0.), 7.); vec3 nk = mix(uNevel, uGloed, clamp(g * uMist.z, 0., 1.)); return mix(k, nk, clamp(f, 0., .985));
}
vec3 aces(vec3 x) { x *= .72; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 naarSrgb(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, vec3(0.)), vec3(.41667)) - .055, step(.0031308, c)); }
// Toonwaarde en kleurzweem: warme lichten, koele schaduwen, lichte verzadiging.
vec4 uitvoer(vec3 k) {
#if HDR == 1
  k = min(k, vec3(60.)); return vec4(k / (1. + max(k.r, max(k.g, k.b))), 1.); // samengedrukt; effect.ts vouwt het weer open
#else
  k = aces(k * uMist.w); float l = dot(k, vec3(.2126, .7152, .0722)); k = mix(vec3(l), k, 1.09); k += (vec3(.012, .004, -.012) * smoothstep(.35, .9, l) + vec3(-.006, .0, .012) * (1. - smoothstep(0., .3, l))); return vec4(naarSrgb(clamp(k, 0., 1.)), 1.);
#endif
}
`;

export const LAGEN_GLSL = /* glsl */`
uniform mediump sampler2DArray uKl; uniform mediump sampler2DArray uNo;
vec3 leesN(vec4 t) { vec3 n; n.xy = vec2(t.g, t.a) * 2. - 1.; n.z = sqrt(max(.05, 1. - dot(n.xy, n.xy))); return n; }
`;

/** Rechtstreekse zon + hemel + eenvoudige glans. */
export const SHADE_GLSL = /* glsl */`
vec3 belicht(vec3 alb, vec3 n, vec3 ng, float ao, float sch, float ruw, vec3 w) {
  float nl = max(dot(n, uZon), 0.); vec3 v = normalize(uOog - w), h = normalize(v + uZon); float nh = max(dot(n, h), 0.); float e = mix(90., 6., ruw); float sp = pow(nh, e) * (e + 2.) * .04 * (1. - ruw) * .6; vec3 dir = uZonKl * nl * sch;
  vec3 terug = uZonKl * uGrond * .16 * max(-n.y * .5 + .5, 0.); float a2 = ao * ao; vec3 amb = hemel(n) * mix(vec3(a2), vec3(ao), alb * .6 + .4) + terug * ao + stadslicht(w) * ao; return alb * (dir * mix(1., ao, .35) + amb) + dir * sp;
}
`;
export const PREC = 'precision highp float; precision highp int; precision mediump sampler2DArray; precision highp sampler2DShadow;\n';
