import type { Goed } from '../core/goederen';
import { clamp, lerp } from '../core/math';
import { Rng } from '../core/rng';
import { EIND, JAREN, TIJDPERKEN } from '../core/tijdperken';
import type { Gebeurtenis, Keuze } from './gebeurtenissen';
import type { Huis, Rijk } from './rijk';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// DE TIJDLIJN: van de hoge middeleeuwen tot de eerste fabrieken, 1254 tot 1830
// Op vaste jaren gebeurt er iets dat iedereen raakt, met een keuze die jaren doorwerkt. Wie een nieuw tijdperk
// ingaat voordat de kalender zover is, kan de generaties ertussen laten verstrijken: de familie, de andere vorsten
// en hun steden gaan mee, en de kroniek vertelt wat er in die jaren gebeurde.
// ════════════════════════════════════════════════════════════════════════════════════
type Veld = keyof Wereld['mult'];
/** Iets dat jaren doorwerkt, zoals een staatslening of een misoogst. */
export interface Lopend { id: string; naam: string; icoon: string; /** Maandnummer waarop het ophoudt. */ tot: number; m: Partial<Record<Veld, number>>; leger?: number; goed: boolean }
export interface Mijlpaal extends Gebeurtenis { jaar: number; /** Hoe de kroniek het later vertelt. */ kort: string }
const humeur = (w: Wereld, d: number) => { const B = w.burgers; for (let i = 1; i <= B.top; i++) if (B.huis[i]) B.humeur[i] = clamp(B.humeur[i] + d, 0, 100); };
const band = (r: Rijk, d: number, wie: (h: Huis) => boolean = () => true) => { for (const h of r.vorsten()) if (wie(h)) h.relatie = clamp(h.relatie + d, -100, 100); };
const goud = (n: number, m: Partial<Record<Goed, number>> = {}) => (w: Wereld) => w.heeft(n, m);
const M = (jaar: number, id: string, icoon: string, titel: string, tekst: string, kort: string, keuzes: Keuze[] = [], als: Mijlpaal['als'] = () => true): Mijlpaal => ({ jaar, id, icoon, titel, tekst, kort, keuzes, als });
const F = (id: string, naam: string, icoon: string, jaren: number, m: Lopend['m'], goed = true, leger = 0) => (r: Rijk) => r.tl.zet({ id, naam, icoon, tot: r.w.maandNr + Math.round(jaren * 12), m, goed, ...(leger ? { leger } : {}) });

/** Alles wat op een vast jaar gebeurt. Zonder keuzes is het alleen een merkteken op de balk. */
export const TIJDLIJN: Mijlpaal[] = [
  M(1262, 'raad', 'aanzien', 'De steden willen meepraten', 'Ridders en kooplui staan samen in de grote zaal, wat al vreemd genoeg is. Ze betalen belasting, zeggen ze, dus willen ze ook horen waar het geld blijft.', 'De steden kregen een stem in de raad.', [
    { tekst: 'Geef ze een zetel in de raad', gevolg: '10 jaar: belasting −6%, tevredenheid +4%', doe: (_, r) => F('raad', 'Steden in de raad', 'aanzien', 10, { belasting: -.06, tevreden: .04 })(r) },
    { tekst: 'De kroon regeert alleen', gevolg: '+6 aanzien, bewoners ontevreden', doe: w => { w.aanzien += 6; humeur(w, -6); } }]),
  M(1284, 'munt', 'goud', 'Een eigen gouden munt', 'In het zuiden betalen ze met gouden munten die overal worden aangenomen. De muntmeester heeft een stempel laten snijden met jouw hoofd erop. Het lijkt redelijk.', 'De eerste gouden munt van het rijk werd geslagen.', [
    { tekst: 'Sla zuivere munten', gevolg: '−350 goud, 12 jaar handel +12%', kan: goud(350), doe: (w, r) => { w.betaal('Munt', 350); F('munt', 'Zuivere munt', 'goud', 12, { handel: .12 })(r); } },
    { tekst: 'Meng er koper door', gevolg: '+650 goud, 10 jaar handel −10%', doe: (w, r) => { w.ontvang('Munt', 650); F('munt', 'Slechte munt', 'goud', 10, { handel: -.1 }, false)(r); } },
    { tekst: 'Laat het bij zilver', gevolg: 'Geen gevolg', doe: () => {} }]),
  M(1315, 'regens', 'voedsel', 'De grote regens', 'Het regent al sinds Pasen. Het graan rot op het veld en in het zuiden eten ze het zaaigoed op.', 'Twee natte zomers brachten overal honger.', [
    { tekst: 'Koop graan van ver', gevolg: '−400 goud, +500 graan, 2 jaar voedsel −18%', kan: goud(400), doe: (w, r) => { w.betaal('Inkoop', 400); w.stop('graan', 500); F('regens', 'Natte zomers', 'voedsel', 2, { voedsel: -.18 }, false)(r); } },
    { tekst: 'Graaf sloten met iedereen die kan', gevolg: '1 jaar voedsel −18% en bouwen −30%', doe: (_, r) => F('regens', 'Sloten graven', 'voedsel', 1, { voedsel: -.18, bouw: -.3 }, false)(r) },
    { tekst: 'Bid om zon', gevolg: '2,5 jaar voedsel −18%', doe: (_, r) => F('regens', 'Natte zomers', 'voedsel', 2.5, { voedsel: -.18 }, false)(r) }]),
  M(1347, 'zwartedood', 'pest', 'De Zwarte Dood', 'Schepen brengen meer mee dan lading.', 'De Zwarte Dood nam een op de drie.'),
  M(1378, 'pausen', 'geloof', 'Twee pausen', 'Er zijn er nu twee, en ze hebben elkaar uit de kerk gezet. Allebei sturen ze een brief waarin staat dat jij de ware kent.', 'De kerk had twee hoofden tegelijk.', [
    { tekst: 'Kies de paus van de vrome huizen', gevolg: 'Vrome vorsten +15, de rest −4', doe: (_, r) => { band(r, 15, h => h.aard === 'vroom'); band(r, -4, h => h.aard !== 'vroom'); } },
    { tekst: 'Kies wie het meeste betaalt', gevolg: '+500 goud, vrome vorsten −15', doe: (w, r) => { w.ontvang('Geschenken', 500); band(r, -15, h => h.aard === 'vroom'); } },
    { tekst: 'Schrijf ze allebei een nette brief', gevolg: '+3 aanzien', doe: w => { w.aanzien += 3; } }]),
  M(1408, 'winter', 'winter', 'De lange winter', 'De rivier ligt dicht tot aan zee. Kinderen vinden het prachtig. De bakkers niet.', 'De rivier vroor dicht en bleef maanden dicht.', [
    { tekst: 'Open de houtschuren', gevolg: '−180 hout, bewoners blij', kan: goud(0, { hout: 180 }), doe: w => { w.stop('hout', -180); humeur(w, 6); } },
    { tekst: 'Houd een markt op het ijs', gevolg: '−150 goud, 1 jaar handel +10%, gezondheid −4%', kan: goud(150), doe: (w, r) => { w.betaal('Feesten', 150); r.vier('feest', 'de markt op het ijs', undefined, 2); F('winter', 'Markt op het ijs', 'winter', 1, { handel: .1, gezondheid: -.04 })(r); } },
    { tekst: 'Het gaat vanzelf over', gevolg: '2 jaar voedsel −10%, gezondheid −5%', doe: (_, r) => F('winter', 'Strenge winters', 'winter', 2, { voedsel: -.1, gezondheid: -.05 }, false)(r) }]),
  M(1455, 'pers', 'boek', 'Een boek uit een machine', 'Een goudsmid laat een blad zien dat hij niet heeft geschreven maar gedrukt. Hij heeft er nog honderdtachtig, precies dezelfde. De kopiisten staan bleek in de deuropening.', 'Boeken kwamen voortaan uit een pers.', [
    { tekst: 'Laat iedereen drukken', gevolg: '15 jaar onderzoek +18%, tevredenheid −1%', doe: (_, r) => F('pers', 'Vrije drukpers', 'boek', 15, { kennis: .18, tevreden: -.01 })(r) },
    { tekst: 'Alleen met een zegel van de kroon', gevolg: '15 jaar onderzoek +8%, belasting +3%', doe: (_, r) => F('pers', 'Drukken met zegel', 'boek', 15, { kennis: .08, belasting: .03 })(r) },
    { tekst: 'Verbied het ding', gevolg: 'Vrome vorsten +12, 10 jaar onderzoek −12%', doe: (_, r) => { band(r, 12, h => h.aard === 'vroom'); F('pers', 'Verbod op drukken', 'boek', 10, { kennis: -.12 }, false)(r); } }]),
  M(1492, 'nieuwewereld', 'e-karveel', 'Land achter de horizon', 'Een schipper zweert dat hij aan de overkant van de oceaan is geweest. Hij heeft een vogel bij zich die terugpraat, en hij wil drie schepen.', 'Schepen vonden land aan de overkant van de oceaan.', [
    { tekst: 'Betaal zijn drie schepen', gevolg: '−1100 goud, 20 jaar handel +20%, een nieuwe kust op de kaart', kan: goud(1100), doe: (w, r) => { w.betaal('Verre handel', 1100); w.aanzien += 12; F('nieuwewereld', 'Handel op de nieuwe wereld', 'e-karveel', 20, { handel: .2 })(r); r.vr.weet.suiker = 2; r.vr.band.suiker ??= 52; r.vr.versie++; } },
    { tekst: 'Koop alleen zijn kaarten', gevolg: '−300 goud, +160 kennis, een gerucht over een nieuwe kust', kan: goud(300), doe: (w, r) => { w.betaal('Verre handel', 300); w.kennis += 160; r.vr.hoor('suiker'); } },
    { tekst: 'Houd de vogel, stuur de man weg', gevolg: '+2 aanzien', doe: w => { w.aanzien += 2; } }]),
  M(1517, 'stellingen', 'kerk', 'Een brief op de kerkdeur', 'Een monnik heeft vijfennegentig bezwaren op de deur gespijkerd. De spijkers waren goedkoop, de gevolgen niet. Binnen een maand is elke zin overal gelezen.', 'De kerk viel uiteen, en de vorsten kozen partij.', [
    { tekst: 'Houd vast aan het oude geloof', gevolg: 'Vrome vorsten +18, provincies onrust +8, 10 jaar onderzoek −6%', doe: (_, r) => { band(r, 18, h => h.aard === 'vroom'); for (const p of r.landen(0)) p.onrust = Math.min(90, p.onrust + 8); F('stellingen', 'Het oude geloof', 'kerk', 10, { kennis: -.06 }, false)(r); } },
    { tekst: 'Laat de nieuwe leer toe', gevolg: 'Vrome vorsten −20, 15 jaar onderzoek +12%, +800 goud kerkbezit', doe: (w, r) => { band(r, -20, h => h.aard === 'vroom'); w.ontvang('Kerkbezit', 800); F('stellingen', 'De nieuwe leer', 'kerk', 15, { kennis: .12 })(r); } },
    { tekst: 'Ieder zijn eigen geloof', gevolg: 'Alle banden −4, 15 jaar tevredenheid +4%', doe: (_, r) => { band(r, -4); F('stellingen', 'Vrijheid van geloof', 'kerk', 15, { tevreden: .04 })(r); } }]),
  M(1568, 'beurs', 'economie', 'De eerste beurs', 'Kooplui verhandelen haring die nog zwemt en graan dat nog groeit, op een plein met een galerij eromheen. Niemand heeft de haring gezien.', 'Kooplui handelden voortaan ook in wat er nog niet was.', [
    { tekst: 'Bouw ze een galerij', gevolg: '−900 goud, 15 jaar handel +15%', kan: goud(900), doe: (w, r) => { w.betaal('Bouw', 900); F('beurs', 'De beurs', 'economie', 15, { handel: .15 })(r); } },
    { tekst: 'Hef belasting op elke koop', gevolg: '15 jaar belasting +6%, handel −5%', doe: (_, r) => F('beurs', 'Belasting op de beurs', 'economie', 15, { belasting: .06, handel: -.05 })(r) },
    { tekst: 'Verbied handel in lucht', gevolg: '+4 aanzien, bewoners gerust', doe: w => { w.aanzien += 4; humeur(w, 3); } }]),
  M(1618, 'dertigjaar', 'leger', 'Een oorlog die niet ophoudt', 'Ver weg gooiden ze drie bestuurders uit een raam. Sindsdien vecht iedereen, en huurlingen trekken ook door landen die niet meedoen.', 'Dertig jaar lang trokken er legers door het land.', [
    { tekst: 'Bewaak de grens en blijf erbuiten', gevolg: '−1200 goud, 8 jaar handel +12%', kan: goud(1200), doe: (w, r) => { w.betaal('Garnizoenen', 1200); F('dertigjaar', 'Neutraal in de lange oorlog', 'schild', 8, { handel: .12 })(r); } },
    { tekst: 'Verkoop wapens aan beide kanten', gevolg: '+2200 goud, −60 wapens, alle banden −8', kan: goud(0, { wapens: 60 }), doe: (w, r) => { w.stop('wapens', -60); w.ontvang('Wapenhandel', 2200); band(r, -8); } },
    { tekst: 'Laat de huurlingen maar komen', gevolg: '6 jaar belasting −8%, onrust +10, leger +5%', doe: (_, r) => { for (const p of r.landen(0)) p.onrust = Math.min(90, p.onrust + 10); F('dertigjaar', 'Plunderende huurlingen', 'leger', 6, { belasting: -.08 }, false, .05)(r); } }]),
  M(1636, 'tulpen', 'plantsoen', 'Een bol voor een huis', 'Voor één tulpenbol is gisteren een grachtenhuis betaald. Vandaag vraagt iemand er twee. De tuinman van de burcht heeft er een stuk of dertig.', 'Een bloembol kostte even meer dan een huis.', [
    { tekst: 'Verkoop de tuin van de burcht', gevolg: '+1400 goud, de tuinman neemt ontslag', doe: w => { w.ontvang('Verkoop', 1400); w.aanzien = Math.max(0, w.aanzien - 3); } },
    { tekst: 'Koop erbij, het gaat nog hoger', gevolg: '−1000 goud, een gok', kan: goud(1000), doe: (w, r) => { w.betaal('Tulpen', 1000); if (r.tl.gok() < .4) { w.ontvang('Tulpen', 2900); w.meld('goed', 'plantsoen', 'Op tijd verkocht', 'De bollen brachten 2900 goud op. Een week later wilde niemand ze meer.'); } else w.meld('let', 'plantsoen', 'De tulpen zijn niets meer waard', 'De inleg is weg. Ze bloeien wel mooi.'); } },
    { tekst: 'Laat waarschuwingen aanplakken', gevolg: 'Bewoners bezorgd, daarna 6 jaar belasting +4%', doe: (w, r) => { humeur(w, -3); F('tulpen', 'Nuchtere kooplui', 'plantsoen', 6, { belasting: .04 })(r); } }]),
  M(1666, 'stadsbrand', 'vuur', 'Een stad in de as', 'Aan de overkant van de zee is een hele hoofdstad afgebrand. Het begon bij een bakker. De raad vraagt of het hier ook kan, en kijkt naar de strodaken.', 'Een grote stad overzee brandde af, en overal kwamen bouwregels.', [
    { tekst: 'Voortaan bouwen we in steen', gevolg: '−1400 goud, −250 steen, 15 jaar tevredenheid +4%', kan: goud(1400, { steen: 250 }), doe: (w, r) => { w.betaal('Bouw', 1400, { steen: 250 }); F('stadsbrand', 'Steden van steen', 'steen', 15, { tevreden: .04 })(r); } },
    { tekst: 'Koop brandspuiten', gevolg: '−600 goud, bewoners gerust', kan: goud(600), doe: w => { w.betaal('Stadsdiensten', 600); humeur(w, 7); for (const g of w.gebouwen.values()) if (g.staat === 'brand') g.vuur = .05; } },
    { tekst: 'Wij hebben betere bakkers', gevolg: 'Bewoners bezorgd', doe: w => humeur(w, -4) }]),
  M(1687, 'appel', 'kennis', 'De man met de appel', 'Een geleerde zegt te weten waarom de maan niet valt. Het staat in een boek dat niemand begrijpt en dat iedereen wil hebben.', 'Een geleerde legde uit waarom de maan niet valt.', [
    { tekst: 'Sticht een academie', gevolg: '−1500 goud, 20 jaar onderzoek +22%', kan: goud(1500), doe: (w, r) => { w.betaal('Geleerden', 1500); w.aanzien += 10; F('appel', 'De koninklijke academie', 'kennis', 20, { kennis: .22 })(r); } },
    { tekst: 'Nodig hem uit aan tafel', gevolg: '−200 goud, +450 kennis', kan: goud(200), doe: w => { w.betaal('Hofhouding', 200); w.kennis += 450; } },
    { tekst: 'De maan is nooit een probleem geweest', gevolg: 'Geen gevolg', doe: () => {} }]),
  M(1709, 'koudste', 'winter', 'De koudste winter', 'Vogels vallen bevroren uit de lucht en de wijn barst uit de vaten. De molens staan stil in het ijs.', 'De koudste winter die iemand zich kon heugen.', [
    { tekst: 'Deel brood uit bij de kerken', gevolg: '−300 brood, bewoners blij', kan: goud(0, { brood: 300 }), doe: w => { w.stop('brood', -300); humeur(w, 9); } },
    { tekst: 'Betaal wie zaaigoed bewaart', gevolg: '−700 goud, 1 jaar voedsel −15%', kan: goud(700), doe: (w, r) => { w.betaal('Armenzorg', 700); F('koudste', 'Bevroren akkers', 'winter', 1, { voedsel: -.15 }, false)(r); } },
    { tekst: 'Wacht op de dooi', gevolg: '2 jaar voedsel −22%', doe: (_, r) => F('koudste', 'Bevroren akkers', 'winter', 2, { voedsel: -.22 }, false)(r) }]),
  M(1734, 'koffie', 'vermaak', 'Het koffiehuis', 'In het koffiehuis bij de markt drinken ze iets zwarts en praten ze over jou. Hardop, en tot diep in de nacht.', 'In de koffiehuizen werd over alles gepraat, ook over de kroon.', [
    { tekst: 'Laat ze praten', gevolg: '15 jaar onderzoek +12%, tevredenheid +2%, provincies onrust +5', doe: (_, r) => { for (const p of r.landen(0)) p.onrust = Math.min(90, p.onrust + 5); F('koffie', 'Koffiehuizen', 'vermaak', 15, { kennis: .12, tevreden: .02 })(r); } },
    { tekst: 'Belasting op elke kop', gevolg: '+900 goud, 10 jaar belasting +4%', doe: (w, r) => { w.ontvang('Accijns', 900); F('koffie', 'Accijns op koffie', 'vermaak', 10, { belasting: .04 })(r); } },
    { tekst: 'Sluit ze', gevolg: 'Bewoners boos, provincies rustiger', doe: (w, r) => { humeur(w, -9); for (const p of r.landen(0)) p.onrust = Math.max(0, p.onrust - 12); } }]),
  M(1755, 'aardbeving', 'puin', 'De aarde beeft', 'Een havenstad in het zuiden is in zes minuten verdwenen: eerst de aarde, toen de zee, toen het vuur. Overlevenden vragen om hulp.', 'Een havenstad verdween in zes minuten.', [
    { tekst: 'Stuur schepen vol voedsel', gevolg: '−1500 goud, −250 graan, alle banden +12, +10 aanzien', kan: goud(1500, { graan: 250 }), doe: (w, r) => { w.betaal('Geschenken', 1500, { graan: 250 }); band(r, 12); w.aanzien += 10; } },
    { tekst: 'Neem hun kooplui op', gevolg: '10 jaar handel +12%', doe: (_, r) => F('aardbeving', 'Gevluchte kooplui', 'schip', 10, { handel: .12 })(r) },
    { tekst: 'Laat voor ze bidden', gevolg: 'Vrome vorsten +6', doe: (_, r) => band(r, 6, h => h.aard === 'vroom') }]),
  M(1776, 'machine', 'techniek', 'Het ding in de mijn', 'Het sist, het stampt en het pompt in een uur leeg waar veertig man een week over doen. De veertig man zijn ook komen kijken.', 'Een stoommachine pompte de mijnen leeg.', [
    { tekst: 'Zet er een in elke mijn', gevolg: '−2600 goud, −120 ijzer, 20 jaar winning +25%, tevredenheid −2%', kan: goud(2600, { ijzer: 120 }), doe: (w, r) => { w.betaal('Machines', 2600, { ijzer: 120 }); F('machine', 'Stoom in de mijnen', 'techniek', 20, { winning: .25, tevreden: -.02 })(r); } },
    { tekst: 'Laat geleerden hem uit elkaar halen', gevolg: '−600 goud, +800 kennis', kan: goud(600), doe: w => { w.betaal('Geleerden', 600); w.kennis += 800; } },
    { tekst: 'Beloof de mannen dat hij weggaat', gevolg: 'Bewoners blij, 8 jaar winning −8%', doe: (w, r) => { humeur(w, 8); F('machine', 'Zonder machines', 'techniek', 8, { winning: -.08 }, false)(r); } }]),
  M(1789, 'plein', 'onrust', 'Het volk op het plein', 'Het begon met brood. Nu gaat het over rechten, en over wie die eigenlijk uitdeelt. Er staan er duizenden, en de garde vraagt wat ze moet doen.', 'Het volk eiste rechten, en overal wankelden tronen.', [
    { tekst: 'Teken een grondwet', gevolg: '20 jaar tevredenheid +7%, belasting −8%, provincies veel rustiger', doe: (w, r) => { humeur(w, 10); for (const p of r.landen(0)) p.onrust = Math.max(0, p.onrust - 25); F('plein', 'De grondwet', 'brief', 20, { tevreden: .07, belasting: -.08 })(r); } },
    { tekst: 'Koop brood voor iedereen', gevolg: '−3000 goud, bewoners blij', kan: goud(3000), doe: w => { w.betaal('Armenzorg', 3000); humeur(w, 12); } },
    { tekst: 'Laat het plein leegvegen', gevolg: 'Bewoners woedend, 10 jaar tevredenheid −6%, leger +6%', doe: (w, r) => { humeur(w, -18); F('plein', 'Het geveegde plein', 'onrust', 10, { tevreden: -.06 }, false, .06)(r); } }]),
  M(1804, 'keizer', 'kroon', 'Iemand kroont zichzelf', 'Een generaal heeft de kroon uit de handen van de bisschop gepakt en hem zelf opgezet. Zijn leger staat overal, en zijn gezant staat in jouw zaal.', 'Een generaal kroonde zichzelf en zette de kaart op zijn kop.', [
    { tekst: 'Sluit je aan bij de bond tegen hem', gevolg: '−2000 goud, alle banden +12, 8 jaar leger +8%', kan: goud(2000), doe: (w, r) => { w.betaal('Garnizoenen', 2000); band(r, 12); F('keizer', 'De grote bond', 'schild', 8, {}, true, .08)(r); } },
    { tekst: 'Leer van zijn wetten', gevolg: '12 jaar belasting +8%, bouwen +10%, alle banden −6', doe: (_, r) => { band(r, -6); F('keizer', 'Eén wetboek', 'brief', 12, { belasting: .08, bouw: .1 })(r); } },
    { tekst: 'Betaal hem en hoop', gevolg: '−3500 goud, −4 aanzien', kan: goud(3500), doe: w => { w.betaal('Schatting', 3500); w.aanzien = Math.max(0, w.aanzien - 4); } }]),
  M(1816, 'zomerloos', 'voedsel', 'Het jaar zonder zomer', 'De zon is rood en geeft geen warmte. Aan de andere kant van de wereld is een berg ontploft, maar dat hoort men hier pas over een jaar.', 'Een jaar zonder zomer.', [
    { tekst: 'Koop graan waar het nog is', gevolg: '−2500 goud, +900 graan, 1 jaar voedsel −25%', kan: goud(2500), doe: (w, r) => { w.betaal('Inkoop', 2500); w.stop('graan', 900); F('zomerloos', 'Zonder zomer', 'voedsel', 1, { voedsel: -.25 }, false)(r); } },
    { tekst: 'Aardappels, overal', gevolg: '1 jaar voedsel −12%, bewoners mopperen', doe: (w, r) => { humeur(w, -4); F('zomerloos', 'Aardappels eten', 'voedsel', 1, { voedsel: -.12 }, false)(r); } }]),
  M(1825, 'rails', 'wegen', 'IJzeren rails', 'Op twee strepen ijzer trekt een ketel op wielen dertig wagens vol kolen, sneller dan een paard kan lopen. De koeien geven nog steeds melk, dat is al onderzocht.', 'De eerste trein reed, en de koeien gaven gewoon melk.', [
    { tekst: 'Leg de eerste lijn', gevolg: '−6000 goud, −400 ijzer, handel +30% en winning +15%', kan: goud(6000, { ijzer: 400 }), doe: (w, r) => { w.betaal('Bouw', 6000, { ijzer: 400 }); w.aanzien += 25; F('rails', 'De eerste spoorlijn', 'wegen', 40, { handel: .3, winning: .15 })(r); } },
    { tekst: 'Eerst zien of het blijft', gevolg: 'Geen gevolg', doe: () => {} }]),
];
export const mijlpaal = (id: string) => TIJDLIJN.find(q => q.id === id) ?? null;

export class Tijdlijn {
  lopend: Lopend[] = []; /** Mijlpalen die geweest zijn, beleefd of overgeslagen. */ gehad: string[] = []; /** Wat er van bewaard blijft: jaar, icoon en zin. */ kroniek: [number, string, string][] = []; klaar = false; /** Plek op de ranglijst toen de tijdlijn ophield. */ plek = 0; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x71a9); }
  private get w() { return this.r.w; }
  gok() { return this.rng.next(); }
  /** Wat voor het begin van dit spel ligt, is geschiedenis. */
  begin() { this.gehad = TIJDLIJN.filter(q => q.jaar < this.w.jaar).map(q => q.id); }
  zet(l: Lopend) { this.lopend = this.lopend.filter(q => q.id !== l.id); this.lopend.push(l); this.r.versie++; }
  stad(m: Wereld['mult']) { for (const l of this.lopend) { for (const k in l.m) m[k as Veld] += l.m[k as Veld]!; if (l.leger) this.r.legerMult += l.leger; } }
  schrijf(jaar: number, icoon: string, tekst: string) { this.kroniek.push([jaar, icoon, tekst]); this.kroniek.sort((a, b) => a[0] - b[0]); if (this.kroniek.length > 120) this.kroniek.splice(0, this.kroniek.length - 120); }
  /** De eerstvolgende mijlpaal. */
  volgende() { return TIJDLIJN.find(q => !this.gehad.includes(q.id)) ?? null; }

  maand() {
    const { w, r } = this; const weg = this.lopend.filter(l => l.tot <= w.maandNr); if (weg.length) { this.lopend = this.lopend.filter(l => l.tot > w.maandNr); for (const l of weg) w.meld('info', l.icoon, `Voorbij: ${l.naam.toLowerCase()}`, l.goed ? 'Het voordeel is uitgewerkt.' : 'De last is van onze schouders.'); r.versie++; }
    const q = this.volgende(); if (q && w.jaar >= q.jaar) { if (!q.keuzes.length || w.jaar > q.jaar + 12 || !q.als(w, r)) this.boek(q); else if (!r.keuze && (w.jaar > q.jaar || w.maand >= q.id.length % 7 + 2)) { this.boek(q); r.stel(q); } }
    if (!this.klaar && w.jaar >= EIND) this.slot();
  }
  private boek(q: Mijlpaal) { this.gehad.push(q.id); this.schrijf(q.jaar, q.icoon, q.kort); this.r.versie++; }
  /** 1830: de geschiedschrijvers maken de balans op. Daarna mag je gewoon verder regeren. */
  private slot() { const r = this.r, L = r.k.ranglijst(); this.klaar = true; this.plek = L.findIndex(q => !q.h.id) + 1; this.schrijf(EIND, 'kroon', this.plek === 1 ? `${this.w.naam} stond bovenaan in de geschiedenisboeken.` : `${L[0].h.naam} stond bovenaan in de geschiedenisboeken.`); r.k.sluitTijd(this.plek === 1); r.versie++; }

  // ─── De generaties laten verstrijken ───
  /** Naar welk jaar de kalender kan, of 0. */
  doel() { const n = JAREN[this.r.tijdperk]; return this.w.jaar < n ? n : 0; }
  magSpringen(): string | null { const { r } = this; if (!this.doel()) return 'De kalender is al zover'; if (r.o.teBeslissen.length || r.o.strijden.some(s => s.wij >= 0)) return 'Er wordt nog gevochten'; if (r.beleg || r.landen(0).some(p => r.o.belegeraars(p).length)) return 'Er ligt een vijand voor een van onze steden'; if (r.vorsten().some(h => h.band === 'oorlog' && r.landen(h.id).length)) return 'Sluit eerst vrede. In oorlog kijkt niemand vooruit'; return null; }
  /** Van dit jaar naar het begin van het tijdperk. De stad blijft staan zoals ze is; mensen en vorsten wisselen. */
  spring(): string | null {
    const f = this.magSpringen(); if (f) return f; const { w, r } = this, van = w.jaar, naar = this.doel(), jaren = naar - van, oud = w.vorst; w.begin += jaren;
    for (const q of TIJDLIJN) if (q.jaar < naar && !this.gehad.includes(q.id)) this.boek(q); if (van < 1347 && naar > 1352 && !r.gehad.includes('zwartedood')) r.gehad.push('zwartedood');
    for (const a of r.vorsten()) for (const b of r.vorsten()) if (a.id < b.id && r.o.isVijand(a.id, b.id)) r.o.vrede(a.id, b.id); const tel = r.d.generaties(van, naar); for (const h of r.vorsten()) { r.raad.vergeet(h); h.relatie = Math.round(lerp(h.relatie, r.st.bandDoel(h), .6)); h.eeuw = Math.max(h.eeuw ?? 0, this.rng.next() < .25 ? r.tijdperk - 1 : r.tijdperk); h.goud = Math.max(h.goud ?? 0, 900); }
    r.b.groei(clamp(Math.round(jaren / 9), 3, 14)); for (const p of r.prov) p.onrust *= .3; this.lopend = []; const erf = Math.round(clamp(w.saldo * 14, 0, 1200 + r.tijdperk * 900)); if (erf > 0) w.ontvang('Nalatenschap', erf); w.aanzien += 8;
    this.schrijf(naar, 'kroon', `${w.vorst} ${w.naam === r.huizen[0].naam ? '' : 'van ' + w.naam + ' '}begon te regeren. De ${TIJDPERKEN[r.tijdperk].toLowerCase()} brak aan.`.replace('  ', ' ')); w.meld('goed', 'klok', `${jaren} jaar later`, `${oud} en ${tel === 1 ? 'de volgende vorst rusten' : `${tel} andere vorsten rusten`} in de kerk. Nu regeert ${r.huizen[0].titel.toLowerCase()} ${w.vorst}.${erf > 0 ? ` In de schatkamer ligt ${erf} goud extra.` : ''}`); r.gevels(9); r.herreken(); r.versie++; w.versie++; return null;
  }
  naarJson() { return { lopend: this.lopend, gehad: this.gehad, kroniek: this.kroniek, klaar: this.klaar, plek: this.plek }; }
  vanJson(j?: ReturnType<Tijdlijn['naarJson']>) { this.rng = new Rng(this.w.seed ^ 0x71a9 ^ this.w.tel); if (!j) { this.begin(); return; } Object.assign(this, { lopend: j.lopend, gehad: j.gehad, kroniek: j.kroniek, klaar: j.klaar, plek: j.plek ?? 0 }); }
}
