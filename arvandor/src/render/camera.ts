import * as THREE from 'three';
import type { Kaart } from '../core/kaart';
import { LK } from '../core/landkaart';

/** Stadscamera zoals in Cities: Skylines: draaipunt op het maaiveld, zoomen tot op straatniveau,
 *  pannen sneller naarmate je verder weg bent. WASD/pijlen of middelste knop = pannen,
 *  Q/E of rechts slepen = draaien, R/F of rechts slepen verticaal = kantelen, wiel = zoomen. */
export class StadCamera {
  doel = new THREE.Vector3(0, 0, 0);
  yaw = THREE.MathUtils.degToRad(30);
  pitch = THREE.MathUtils.degToRad(48);
  afstand = 620;
  private doelAfstand = 520;
  private toetsen = new Set<string>();
  private sleep: { knop: number; x: number; y: number } | null = null;
  minAfstand = 6; maxAfstand = 1700;
  /** Mag één vinger de kaart schuiven? (niet tijdens zones schilderen) */
  eenVingerPannen: () => boolean = () => true;
  /** Toetsen die het gereedschap nu zelf gebruikt (Move It: pijltjes, Q/E). */
  negeer: (toets: string) => boolean = () => false;
  /** Op het slagveld is de rechterknop voor bevelen; draaien gaat dan met Alt, Q/E of twee vingers. */
  rechtsVrij = false;
  private vingers = new Map<number, { x: number; y: number }>();
  /** Bovenkant van wat hier staat (gebouw, muur), met een helling eromheen. De camera komt daar nooit onder: gebouwen zijn massief. */
  hinder: (x: number, z: number, /** Alleen het gebouw zelf, zonder helling. */ echt?: boolean) => number = () => -1e3; private op = 0; private til = 0; private voet = 0; /** Volgt een bewegend doel. */ volg: (() => { x: number; z: number } | null) | null = null; private vlucht: { x: number; z: number; a: number; t: number; x0: number; z0: number; a0: number; y0: number; dy: number } | null = null;
  /** Vliegt in ruim een seconde naar een plek. */
  naar(x: number, z: number, afstand = Math.min(this.afstand, 260), /** Kijkrichting aan het eind; zonder blijft hij gelijk. */ yaw = this.yaw) { this.volg = null; const d = (yaw - this.yaw) % (Math.PI * 2); this.vlucht = { x, z, a: afstand, t: 0, x0: this.doel.x, z0: this.doel.z, a0: this.afstand, y0: this.yaw, dy: d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d }; }
  /** Bioscoopstand: precies hier, maar wel om gebouwen heen. */
  film(x: number, z: number, afstand: number, yaw: number, pitch: number) { this.vlucht = null; this.volg = null; this.doel.x = x; this.doel.z = z; this.afstand = this.doelAfstand = afstand; this.yaw = yaw; this.pitch = pitch; }
  get stand() { return { x: this.doel.x, z: this.doel.z, afstand: this.afstand, yaw: this.yaw, pitch: this.pitch }; }
  /** Aantal vingers op het scherm (voor het gereedschap). */
  get aantalVingers() { return this.vingers.size; }
  private laatLos() { this.vingers.clear(); this.gebaar = null; this.sleep = null; }

  constructor(private cam: THREE.PerspectiveCamera, dom: HTMLElement, public t: Kaart) {
    addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (!(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && !this.negeer(k)) this.toetsen.add(k); });
    addEventListener('keyup', e => this.toetsen.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.toetsen.clear());
    dom.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { /* De eerste vinger: wat er nog stond, is ooit ongemerkt verdwenen. */ if (e.isPrimary) this.laatLos(); this.vingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { dom.setPointerCapture(e.pointerId); } catch { /* alweer weg */ } return; }
      if (e.button === 0 && !e.shiftKey && this.eenVingerPannen()) { this.sleep = { knop: 0, x: e.clientX, y: e.clientY }; return; } if (this.rechtsVrij && e.button === 2 && !e.altKey) return; if (e.button === 1 || e.button === 2) { this.sleep = { knop: e.altKey ? 2 : e.button, x: e.clientX, y: e.clientY }; dom.setPointerCapture(e.pointerId); }
    });
    const los = (e: PointerEvent) => { if (e.pointerType === 'touch') { this.vingers.delete(e.pointerId); if (this.vingers.size < 2) this.gebaar = null; return; } if (this.sleep && (e.button === this.sleep.knop || this.rechtsVrij)) this.sleep = null; };
    dom.addEventListener('pointerup', los);
    dom.addEventListener('pointercancel', los);
    /* Meldingen, een ander tabblad of een veeg vanaf de rand: het toestel zegt dan niet altijd dat de vinger weg is. */ const weg = () => this.laatLos(), over = (e: TouchEvent) => { if (!e.touches.length) this.laatLos(); }; addEventListener('blur', weg); document.addEventListener('visibilitychange', weg); dom.addEventListener('touchend', over); dom.addEventListener('touchcancel', over);
    dom.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') { this.aanraak(e); return; }
      if (!this.sleep) return;
      const dx = e.clientX - this.sleep.x, dy = e.clientY - this.sleep.y;
      this.sleep.x = e.clientX; this.sleep.y = e.clientY;
      if (this.sleep.knop === 0 && !(e.buttons & 1)) { this.sleep = null; return; }
      if (this.sleep.knop === 2) {
        this.yaw -= dx * 0.005;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, THREE.MathUtils.degToRad(10), THREE.MathUtils.degToRad(88));
      } else {
        // Grijpen: de grond beweegt mee met de muis.
        this.schuifScherm(e.clientX - dx, e.clientY - dy, e.clientX, e.clientY);
      }
    });
    dom.addEventListener('contextmenu', e => e.preventDefault());
    dom.addEventListener('wheel', e => {
      e.preventDefault();
      this.doelAfstand = THREE.MathUtils.clamp(this.doelAfstand * Math.pow(1.0015, e.deltaY), this.minAfstand, this.maxAfstand);
    }, { passive: false });
  }

  /** Gebaar met twee vingers: wordt na een paar pixels vastgezet op één soort, zodat knijpen niet ook kantelt. */
  private gebaar: { soort: 'zoom' | 'draai' | 'kantel' | 'schuif' | null; start: Map<number, { x: number; y: number }> } | null = null;

  /** Aanraakgebaren: één vinger schuift, twee vingers knijpen (zoom), draaien, kantelen of schuiven. */
  private aanraak(e: PointerEvent) {
    const oud = this.vingers.get(e.pointerId);
    if (!oud) return;
    const nieuw = { x: e.clientX, y: e.clientY };
    const lijst = [...this.vingers.entries()];
    if (lijst.length === 1) {
      this.gebaar = null;
      if (this.eenVingerPannen()) this.schuifScherm(oud.x, oud.y, nieuw.x, nieuw.y);
    } else if (lijst.length >= 2) {
      const [a, b] = lijst;
      const andere = a[0] === e.pointerId ? b[1] : a[1];
      const andereId = a[0] === e.pointerId ? b[0] : a[0];
      if (!this.gebaar || !this.gebaar.start.has(e.pointerId) || !this.gebaar.start.has(andereId)) {
        this.gebaar = { soort: null, start: new Map([[e.pointerId, { ...oud }], [andereId, { ...andere }]]) };
      }
      const g = this.gebaar;
      const dOud = Math.hypot(oud.x - andere.x, oud.y - andere.y), dNieuw = Math.hypot(nieuw.x - andere.x, nieuw.y - andere.y);
      const hOud = Math.atan2(oud.y - andere.y, oud.x - andere.x), hNieuw = Math.atan2(nieuw.y - andere.y, nieuw.x - andere.x);
      let dh = hNieuw - hOud; if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI;
      if (!g.soort) {
        // Soort bepalen uit de totale beweging sinds het begin van het gebaar.
        const s1 = g.start.get(e.pointerId)!, s2 = g.start.get(andereId)!;
        const d0 = Math.hypot(s1.x - s2.x, s1.y - s2.y), d1 = Math.hypot(nieuw.x - andere.x, nieuw.y - andere.y);
        let hoek = Math.atan2(nieuw.y - andere.y, nieuw.x - andere.x) - Math.atan2(s1.y - s2.y, s1.x - s2.x);
        if (hoek > Math.PI) hoek -= 2 * Math.PI; if (hoek < -Math.PI) hoek += 2 * Math.PI;
        const m1 = { x: nieuw.x - s1.x, y: nieuw.y - s1.y }, m2 = { x: andere.x - s2.x, y: andere.y - s2.y };
        const zoom = Math.abs(d1 - d0), draai = Math.abs(hoek) * d0 / 2;
        const samen = m1.y * m2.y > 0 && Math.abs(m1.y) > Math.abs(m1.x) && Math.abs(m2.y) > 4;
        const verschuif = Math.hypot((m1.x + m2.x) / 2, (m1.y + m2.y) / 2);
        const max = Math.max(zoom, draai, verschuif);
        if (max > 14) g.soort = zoom === max ? 'zoom' : draai === max ? 'draai' : samen ? 'kantel' : 'schuif';
      }
      const dy = (nieuw.y - oud.y) / 2;
      switch (g.soort) {
        case 'zoom':
          // Iets gevoeliger dan 1:1, zodat je met één knijpbeweging ver komt.
          if (dOud > 10 && dNieuw > 10) this.doelAfstand = THREE.MathUtils.clamp(this.doelAfstand * Math.pow(dOud / dNieuw, 1.6), this.minAfstand, this.maxAfstand);
          this.schuifScherm(oud.x / 2 + andere.x / 2, oud.y / 2 + andere.y / 2, nieuw.x / 2 + andere.x / 2, nieuw.y / 2 + andere.y / 2);
          break;
        case 'draai': this.yaw += dh; break;
        case 'kantel': this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.005, THREE.MathUtils.degToRad(10), THREE.MathUtils.degToRad(88)); break;
        case 'schuif': this.schuifScherm(oud.x / 2 + andere.x / 2, oud.y / 2 + andere.y / 2, nieuw.x / 2 + andere.x / 2, nieuw.y / 2 + andere.y / 2); break;
      }
    }
    this.vingers.set(e.pointerId, nieuw);
  }

  /** Zoomen met een knop (factor < 1 = dichterbij). */
  zoomStap(factor: number) { this.doelAfstand = THREE.MathUtils.clamp(this.doelAfstand * factor, this.minAfstand, this.maxAfstand); }

  /** Grondpunt (vlak op doelhoogte) onder schermpunt (x, y). */
  private grondOnder(x: number, y: number): THREE.Vector3 | null {
    this.cam.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), this.cam);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.doel.y), p) ? p : null;
  }

  /** Grijpen: het grondpunt onder (x0, y0) komt onder (x1, y1) te liggen. */
  private schuifScherm(x0: number, y0: number, x1: number, y1: number) {
    this.volg = null;
    const a = this.grondOnder(x0, y0), b = this.grondOnder(x1, y1);
    if (a && b && a.distanceTo(b) < this.afstand * 3) { this.doel.x += a.x - b.x; this.doel.z += a.z - b.z; this.pasToe(); return; }
    this.schuif(x1 - x0, y1 - y0);
  }

  private schuif(dx: number, dy: number) {
    const s = this.afstand / Math.max(400, innerHeight) * 0.8;
    const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), r = new THREE.Vector3(f.z, 0, -f.x);
    // Grijpen: de grond volgt je vinger.
    this.doel.addScaledVector(r, -dx * s).addScaledVector(f, -dy * s);
  }


  /** Hoe ver je mag kijken: het hele rijk, of op een los slagveld alleen dat veld. */
  private binnenGrens() { const C = this.t.wijd, g = 1500, k = THREE.MathUtils.clamp; this.maxAfstand = C ? 8200 : 1700; this.doel.x = C ? k(this.doel.x, C.wx(4), C.wx(LK.b - 4)) : k(this.doel.x, -g, g); this.doel.z = C ? k(this.doel.z, C.wz(4), C.wz(LK.h - 4)) : k(this.doel.z, -g, g); }

  zet(x: number, z: number, afstand: number, yawGraden?: number, pitchGraden?: number) {
    this.doel.set(x, this.t.hoogte(x, z), z);
    this.afstand = this.doelAfstand = afstand;
    if (yawGraden !== undefined) this.yaw = THREE.MathUtils.degToRad(yawGraden);
    if (pitchGraden !== undefined) this.pitch = THREE.MathUtils.degToRad(pitchGraden);
    this.til = this.voet = this.op = 0; this.ontwijk(9); this.pasToe();
  }

  stap(dt: number) {
    const k = this.toetsen;
    const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), r = new THREE.Vector3(f.z, 0, -f.x);
    const v = new THREE.Vector3();
    // Camera kijkt in de richting -f (van achter het doel), dus vooruit = -f.
    if (k.has('w') || k.has('arrowup')) v.sub(f);
    if (k.has('s') || k.has('arrowdown')) v.add(f);
    if (k.has('d') || k.has('arrowright')) v.add(r);
    if (k.has('a') || k.has('arrowleft')) v.sub(r);
    if (v.lengthSq() > 0) this.doel.addScaledVector(v.normalize(), dt * THREE.MathUtils.clamp(this.afstand * 1.1, 25, 5200));
    if (k.has('q')) this.yaw += dt * 1.4;
    if (k.has('e')) this.yaw -= dt * 1.4;
    if (k.has('r')) this.pitch = Math.min(THREE.MathUtils.degToRad(88), this.pitch + dt * 0.8);
    if (k.has('f')) this.pitch = Math.max(THREE.MathUtils.degToRad(10), this.pitch - dt * 0.8);
    if (v.lengthSq() > 0 || this.sleep || this.vingers.size) { this.vlucht = null; if (v.lengthSq() > 0) this.volg = null; }
    if (this.vlucht) { const q = this.vlucht; q.t = Math.min(1, q.t + dt / 1.3); const e = q.t * q.t * (3 - 2 * q.t); this.doel.x = q.x0 + (q.x - q.x0) * e; this.doel.z = q.z0 + (q.z - q.z0) * e; if (q.dy) this.yaw = q.y0 + q.dy * e; this.doelAfstand = this.afstand = q.a0 + (q.a - q.a0) * e; if (q.t >= 1) this.vlucht = null; }
    if (this.volg) { const p = this.volg(); if (p) { this.doel.x += (p.x - this.doel.x) * Math.min(1, dt * 4); this.doel.z += (p.z - this.doel.z) * Math.min(1, dt * 4); } else this.volg = null; }
    this.binnenGrens(); if (this.afstand > 1500) { const min = THREE.MathUtils.degToRad(10 + 46 * Math.min(1, (this.afstand - 1500) / 4200)); if (this.pitch < min) this.pitch += (min - this.pitch) * Math.min(1, dt * 5); }
    this.doel.y += (Math.max(0, this.t.hoogte(this.doel.x, this.doel.z)) - this.doel.y) * Math.min(1, dt * 6);
    this.afstand += (this.doelAfstand - this.afstand) * Math.min(1, dt * 10);
    this.ontwijk(dt);
    this.pasToe();
  }

  /** Gebouwen zijn massief, dus de camera gaat eromheen. Zou hij erin zitten, dan kantelt hij tot je je plek weer ziet; is wat je bekijkt hoger dan de camera (een kasteel), dan draait hij om het dak. Wie je volgt blijft altijd in beeld. */
  private ontwijk(dt: number) {
    let til = 0, voet = 0; if (this.afstand < 420) {
      const hoog = Math.sin(this.pitch) * this.afstand, ver = Math.cos(this.pitch) * this.afstand, raak = this.hinder(this.doel.x + Math.sin(this.yaw) * ver, this.doel.z + Math.cos(this.yaw) * ver) + 1.5 > this.doel.y + hoog, top = raak && !this.volg ? this.hinder(this.doel.x, this.doel.z) - this.doel.y : 0;
      if (top > hoog * .9) voet = top; else if (raak || (this.volg && this.afstand < 160) || this.muurVoor(hoog, ver)) til = this.vrijZicht();
    }
    if (til) this.til = Math.max(this.til, this.pitch); else if (this.til < this.pitch + .01) this.til = 0; if (this.til) this.til += ((til || this.pitch) - this.til) * Math.min(1, dt * (til > this.til ? 3 : 1.6)); this.voet += (voet - this.voet) * Math.min(1, dt * 4); if (Math.abs(voet - this.voet) < .02) this.voet = voet;
  }

  /** Staat er een huis vlak voor de lens, zodat je alleen nog dak of muur ziet? */
  private muurVoor(hoog: number, ver: number): boolean {
    if (this.afstand > 120) return false; const sx = Math.sin(this.yaw), sz = Math.cos(this.yaw); for (let r = 1; r < Math.min(12, ver * .7); r += 1.6) { const d = ver - r; if (this.hinder(this.doel.x + sx * d, this.doel.z + sz * d, true) > this.doel.y + 1.4 + (hoog - 1.4) * d / ver) return true; } return false;
  }

  /** De kanteling waarbij niets tussen de camera en het midden van het beeld staat. */
  private vrijZicht(): number {
    const N = 20, A = this.afstand, D = Math.cos(this.pitch) * A, sx = Math.sin(this.yaw), sz = Math.cos(this.yaw), y = this.doel.y, y0 = y + (this.volg ? 1.4 : Math.max(1.4, this.hinder(this.doel.x, this.doel.z, true) - y + .6)), h: number[] = []; for (let i = 1; i <= N; i++) h.push(this.hinder(this.doel.x + sx * D * i / N, this.doel.z + sz * D * i / N, true) + .6);
    let p = this.pitch; for (; p < 1.42; p += .04) { const ver = Math.cos(p) * A, hel = (y + Math.sin(p) * A - y0) / ver; if (h.every((q, i) => { const d = D * (i + 1) / N; return d > ver + 2 || q < y0 + hel * Math.min(d, ver); })) break; } return Math.min(1.42, p + .03);
  }

  private pasToe() {
    const pitch = Math.max(this.pitch, this.til), cp = Math.cos(pitch);
    const pos = new THREE.Vector3(this.doel.x + Math.sin(this.yaw) * cp * this.afstand, this.doel.y + this.voet + Math.sin(pitch) * this.afstand, this.doel.z + Math.cos(this.yaw) * cp * this.afstand);
    const hoog = pos.y; // Nooit in een gebouw of onder de grond: de camera schuift er soepel overheen.
    const bouw = this.hinder(pos.x, pos.z), grond = Math.max(this.t.hoogte(pos.x, pos.z) + 2, 2, bouw + 1.5), tekort = Math.max(0, grond - pos.y);
    this.op += (tekort - this.op) * (tekort > this.op ? .35 : .12); if (Math.abs(tekort - this.op) < .05) this.op = tekort; pos.y = Math.max(pos.y + this.op, Math.max(this.t.hoogte(pos.x, pos.z), 0) + 1.6, bouw + 1.2);
    // Moet de camera ergens overheen, dan kijkt hij naar het dak in het midden van je scherm en niet naar de grond eronder.
    const kijk = this.doel.clone(), lift = pos.y - hoog; kijk.y += this.voet; if (lift > .05 && !this.volg) kijk.y += Math.min(lift, Math.max(0, this.hinder(this.doel.x, this.doel.z) - kijk.y));
    this.cam.position.copy(pos);
    this.cam.lookAt(kijk);
  }
}
