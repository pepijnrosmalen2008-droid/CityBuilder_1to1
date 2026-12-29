import { Bouwer } from './bouwer';
import { HOOFD, RUG, Ring, S, haar, huid, kap, kl, mantel, r } from './mensen';
import { M } from './modellen';
import { ROK, R_, basis, gezicht, huisK, ros, slip, tweede, zadel, zitbeen } from './oorlog';

// ─── Reiziger te paard: priester, koopman, gezant of geleerde onderweg. Geen wapens; mantel en kaproen in de kleuren van het huis, reishoed, zadeltassen en een opgerolde deken ───
// Staat achteraan in de lijst, want het zaad van een model volgt uit zijn plek.
M('s-reiziger', B => {
  const T = huisK(B), leer = kl(B, 'leer'), vilt = { ...kl(B, 'bruin', 'kap'), ...HOOFD }; ros(B, 'half');
  // Bagage achter het zadel.
  for (const e of [1, -1]) { huid(B, [{ p: [e * .37, 1.42, -.52], a: .03, b: .13 }, { p: [e * .4, 1.36, -.52], a: .085, b: .17, f: 1 }, { p: [e * .405, 1.12, -.52], a: .095, b: .175 }, { p: [e * .39, 1.02, -.52], a: .04, b: .13 }] as Ring[], S(B, 10, 6, 4), leer); if (!B.niv) for (const z of [-.6, -.44]) B.balk([e * .47, 1.4, z], [e * .505, 1.14, z], .022, 'stof', { ...kl(B, 'brons', 'metaal') }); }
  huid(B, [{ p: [-.34, 1.62, -.5], a: 0, b: 0 }, { p: [-.33, 1.62, -.5], a: .085, b: .085 }, { p: [.33, 1.62, -.5], a: .085, b: .085 }, { p: [.34, 1.62, -.5], a: 0, b: 0 }] as Ring[], S(B, 10, 6, 4), tweede(B));
  zadel(B, () => {
    basis(B, { mouw: tweede(B), bies: leer, been: leer, rok: ROK, rokK: T, borst: T }, true); zitbeen(B, kl(B, 'wit', 'broek'), leer); slip(B, T); gezicht(B); if (B.niv < 2) haar(B);
    mantel(B, T, { ...RUG }, .84); if (B.niv < 2) kap(B, T, {});
    huid(B, [r(1.70, .1, .12, -.004, { f: 0 }), r(1.682, .205, .22, -.004, { plooi: .03 }), r(1.69, .207, .222, -.004, { plooi: .03, f: 0 }), r(1.712, .112, .132, -.004), r(1.79, .092, .11, -.008), r(1.835, .05, .06, -.01), r(1.842, 0, 0, -.01)], S(B, 16, 7, 5), { ...vilt, plooien: 5 });
  });
}, R_);
