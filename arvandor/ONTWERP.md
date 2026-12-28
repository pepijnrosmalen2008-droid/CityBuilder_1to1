# Spelontwerp Arvandor

## Idee
Je bent vorst van Arvandor. Je tekent straten, wijst kavels aan en plaatst de bijzondere gebouwen zelf; huizen en werkplaatsen groeien vanzelf op plekken waar dat klopt. Buiten je stad ligt een land met vijf andere vorstenhuizen. De tijd loopt van lente 1254 tot 1500, door de hoge en late middeleeuwen naar de renaissance.

Twee manieren om te beginnen:
- **Regeer de hoofdstad**: een ommuurde stad met burcht, bruggen, havens en ruim 26.000 inwoners.
- **Sticht een nieuw rijk**: een gehucht aan een rivier, met opdrachten die je stap voor stap wegwijs maken.

## Acht systemen, één wereld
Alle systemen lezen en schrijven dezelfde `Wereld` (`src/simulatie/wereld.ts`). Geen systeem houdt een eigen kopie bij.

| Systeem | Wat het doet | Waar |
|---|---|---|
| Bouwen | Wegen recht of met bocht, bruggen, kavels schilderen, gebouwen, muren met torens en poorten, slopen, steigers | `core/wegen`, `core/kavels`, `gereedschap` |
| Stad | Elke inwoner bestaat: naam, leeftijd, huis, werk. Hut, ambachtshuis, burgerhuis, patriciërshuis | `core/burgers`, `simulatie/wereld` |
| Verkeer | Voetgangers, karren, wachtronden en schepen met routes over het echte wegennet | `simulatie/straat` |
| Ruimte | Grondwaarde en ligging: vruchtbare grond, rots, erts, bos, water, uitzicht | `core/kaart` |
| Voorzieningen | Water, markt, geloof, vermaak, zorg, onderwijs, veiligheid, elk met bereik | `core/gebouwen` |
| Economie | Ketens (graan, meel, brood; wol, laken; ijzer, gereedschap), belasting, handel met onder- en bovengrens | `core/goederen`, `simulatie/wereld` |
| Omgeving | Vier seizoenen, sneeuw, oogst, bosgroei, brand, ziekte | `simulatie/wereld`, `render` |
| Rijk | Provincies, verdragen, huwelijken, techniek, tijdperken, hofkeuzes, doelen | `simulatie/rijk`, `simulatie/gebeurtenissen` |
| Oorlog | Opleiding, legers, vloten, belegering, blokkade, oorlogen tussen alle huizen, veldslagen | `core/eenheden`, `simulatie/oorlog`, `simulatie/slag` |

**Je ziet waarom.** Tik op een huis en het noemt wat het mist ("geen waterput in de buurt", "markt te ver lopen") en waarom het niet doorgroeit. Kaartlagen tonen bereik, grondwaarde, tevredenheid en vruchtbaarheid.

**Gemengde simulatie.** De inwoners bestaan als rijen getallen. Alleen wie rond de camera onderweg is, krijgt een lichaam en een route. Daardoor kost een stad van 30.000 mensen nauwelijks meer dan een dorp.

## Tijd
De klok staat los van het beeld: 10 tellen per seconde, 300 tellen per maand. Een snelle telefoon en een trage laptop beleven precies hetzelfde. Snelheden: pauze, 1x, 3x, 8x. Zelfde landschapsgetal en zelfde keuzes geven hetzelfde verloop (`npm test` controleert dat).

## Opbouw van de code
```
src/core        bouwstenen: kaart, wegen, kavels, gebouwen, inwoners, toeval met zaad
src/simulatie   de wereld, het rijk, gebeurtenissen, leven op straat, beginsteden
src/spel.ts     één lopend spel met vaste klok      src/opslag.ts  bewaren in de browser (IndexedDB)
src/render      eigen shaders op three.js           src/ui         interface      src/gereedschap.ts  muis en vingers
bak/            maakt textuurreeksen en modellen klaar (draait alleen als er iets aan verandert)
```
`core`, `simulatie`, `spel` en `opslag` mogen niets weten van three.js, het scherm of de interface. `scripts/check-kern.mjs` bewaakt dat bij elke build.

## Oorlog
**Twee lagen.** Op de landkaart (`simulatie/oorlog.ts`) verplaats je legers en vloten. Ontmoeten twee vijanden elkaar, dan kies je: zelf het bevel voeren, de maarschalk laten beslissen, een vesting insluiten of wijken. Zelf vechten opent het slagveld (`simulatie/slag`); de uitslag gaat terug naar het rijk.

**Eenheden** staan in `core/eenheden.ts`. Elke soort heeft een gebouw, prijs, tegenstander die hij verslaat en een die hem verslaat:
- Burcht: speerdragers, garde, veldmonniken. Kazerne: zwaardvechters, piekeniers. Schietbaan: boog, kruisboog, haakbus.
- Stal: lichte ruiterij, ridders, bogenruiters. Werkplaats: stormram, katapult, blijde, bombarde.
- Scheepswerf: galei, oorlogskogge, transportschip, brander, oorlogskarveel, kraak.

**Op zee.** Vloten varen van zee naar zee. Een vijandelijke vloot voor je haven blokkeert de handel. Soldaten in het ruim landen op een vijandelijke kust. Branders ontbranden bij een schip en ook als ze vlakbij worden geraakt.

**Belegeren.** Na twaalf dagen bouwt een leger zonder tuig zelf een stormram. Een belegerde vesting verliest garnizoen door honger. Bij een aanval op je hoofdstad vecht je in je eigen straten; soldaten achter huizen zie je als silhouet in hun huiskleur.

**Een getal, twee manieren.** De snelle uitslag (`berekenSlag`) en het slagveld gebruiken dezelfde eigenschappen. `node scripts/draai.mjs scripts/test/slag.ts counters` vergelijkt ze per koppel.

**Andere huizen** voeren ook onderling oorlog, sluiten vrede en varen met eigen vloten. `scripts/test/oorlog.ts <zaad> <maanden>` speelt dat zonder beeld na.

## Beeld
- Gescande foto's van echte materialen in gecomprimeerde textuurreeksen (KTX2), in twee maten.
- Eigen modellen met ingebakken schaduw en drie detailniveaus, getekend als instanties: alle huizen van één soort zijn één tekenopdracht.
- Bomen dichtbij als model, verder weg als opname uit 64 richtingen; veraf staan er minder en bredere bomen, zodat het bos even dicht oogt.
- Mensen zijn echte figuren met gezicht, handen, plooien en gewrichten: man, vrouw, kind, monnik, soldaat, edelman en edelvrouw (`bak/mensen.ts`). Hoofddeksel, haar, baard, kleding, huidskleur en wat iemand draagt volgen uit het zaad; één model geeft zo honderden verschillende mensen in dezelfde tekenopdracht.
- Op Hoog komt daar gloed bij rond zon, ramen, vuur en schittering op het water, plus zachte schaduw in hoeken (`src/render/effect.ts`). Laag en Midden tekenen rechtstreeks en betalen daar niets voor.
- Lage gouden zon, blauwe nevel, wolkenschaduw, zachte schaduwen, seizoenen en nacht met verlichte ramen.

## Prestatiebudget
| Stand | Bedoeld voor | Driehoeken in beeld | Tekenopdrachten |
|---|---|---|---|
| Laag | oude telefoon, kantoorlaptop | tot 0,3 miljoen | tot 130 |
| Midden | telefoon of laptop uit het midden- en budgetsegment | tot 0,45 miljoen | tot 130 |
| Hoog | losse videokaart, nieuwe Mac | tot 1,5 miljoen | tot 250 |

`node scripts/meet.mjs "stand=midden&vast&speel"` meet dit per camerastand. Verdere maatregelen:
- De scherpte daalt vanzelf tot 60% als beelden te lang duren en komt terug als er ruimte is. Blijft het traag, dan vervalt op Hoog eerst de hoekschaduw, dan gaat het detail omlaag en daarna de stand.
- Bij een stilstaande camera gaan er geen lijsten naar de videokaart; schaduwkaarten worden alleen vernieuwd als het nodig is, nooit twee in één beeld.
- Een slag op Midden toont hooguit 440 figuren en blijft onder 100 opdrachten en 0,43 miljoen driehoeken, ook in je eigen stad. De slagsimulatie kost 1 tot 3 ms per tel.
- De simulatie van een stad met 30.000 inwoners kost ongeveer 1 ms per tel, dus 10 ms per seconde op normale snelheid.
