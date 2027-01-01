// ─── Tikken ───
// Een telefoon geeft een klik pas door nadat het scherm intussen opnieuw getekend kan zijn, en dan komt hij nergens aan. Daarom werkt een knop hier zodra de vinger loslaat.
// Wie veegt om te schuiven, tikt niet: dan breekt de browser de aanraking zelf af.

/** Laat alles met `kies` binnen `el` reageren op een tik of klik. Geeft terug of er nu iets ingedrukt is. */
export function tikbaar(el: HTMLElement, kies: string, doe: (b: HTMLElement) => void, signal: AbortSignal): () => boolean {
  let druk = false, neer: { id: number; x: number; y: number; b: HTMLElement } | null = null, klaar = -1e9, op = { x: 0, y: 0 }, slik = false; const o = { signal }, knop = (t: EventTarget | null) => { const b = (t as Element | null)?.closest?.<HTMLElement>(kies) ?? null; return b && el.contains(b) && !(b as HTMLButtonElement).disabled ? b : null; };
  const los = () => { neer = null; setTimeout(() => { druk = false; }, 0); };
  el.addEventListener('pointerdown', e => { druk = true; slik = false; const b = e.pointerType === 'touch' ? knop(e.target) : null; neer = b && { id: e.pointerId, x: e.clientX, y: e.clientY, b }; }, o);
  addEventListener('pointerup', e => { const n = neer; los(); if (!n || e.pointerId !== n.id || Math.hypot(e.clientX - n.x, e.clientY - n.y) > 16) return; klaar = performance.now(); op = { x: e.clientX, y: e.clientY }; slik = true; doe(n.b); }, o); addEventListener('pointercancel', los, o); addEventListener('blur', los, o);
  /* De klik die de browser er nog achteraan stuurt, zou anders op het nieuwe scherm eronder landen. */ addEventListener('touchend', e => { if (slik && e.cancelable) e.preventDefault(); slik = false; }, { signal, passive: false });
  el.addEventListener('click', e => { if (performance.now() - klaar < 900 && Math.hypot(e.clientX - op.x, e.clientY - op.y) < 24) { e.preventDefault(); return; } const b = knop(e.target); if (b) doe(b); }, o); return () => druk;
}
