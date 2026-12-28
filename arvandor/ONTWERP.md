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
| Andere vorsten | Schatkist, bouwplannen, groeiende steden, eigen tijdperk | `simulatie/stadsbouw`, `simulatie/nederzetting` |
| Oorlog | Opleiding, legers, vloten, belegering, blokkade, oorlogen tussen alle huizen, veldslagen | `core/eenheden`, `simulatie/oorlog`, `simulatie/slag` |

**Je ziet waarom.** Tik op een huis en het noemt wat het mist ("geen waterput in de buurt", "markt te ver lopen") en waarom het niet doorgroeit. Kaartlagen tonen bereik, grondwaarde, tevredenheid en vruchtbaarheid.

**Wegen en poorten.** Waar een weg de stadsmuur kruist komt een poort, en nergens anders. Regels die `scripts/test/wegen.ts` bewaakt:
- Een poort staat recht op zijn weg en op een vlak stuk muur; wegen lopen nooit door een toren of muurhoek. Een muur die een weg te schuin of op een hoek raakt, mag je niet leggen en het spel zegt waarom.
- 's Nachts, bij een beleg en als de stormklok luidt gaan de poorten dicht. Wie door een dichte poort wilde, keert om en zoekt een andere route.
- Elk gebouw in de hoofdstad ligt aan het wegennet, ook visserijen en scheepswerf aan het water (`ontsluit` in `simulatie/steden.ts`).

**Gemengde simulatie.** De inwoners bestaan als rijen getallen. Alleen wie rond de camera onderweg is, krijgt een lichaam en een route. Daardoor kost een stad van 30.000 mensen nauwelijks meer dan een dorp.

## Tijd
De klok staat los van het beeld: 10 tellen per seconde, 300 tellen per maand. Een snelle telefoon en een trage laptop beleven precies hetzelfde. Snelheden: pauze, 1x, 3x, 8x. Zelfde landschapsgetal en zelfde keuzes geven hetzelfde verloop (`npm test` controleert dat).

## Opbouw van de code
```
src/core        bouwstenen: kaart, wegen, kavels, gebouwen, inwoners, toeval met zaad
src/simulatie   de wereld, het rijk, steden en legers in het land, gebeurtenissen, leven op straat, beginsteden
src/spel.ts     één lopend spel met vaste klok      src/opslag.ts  bewaren in de browser (IndexedDB)
src/render      eigen shaders op three.js           src/ui         interface      src/gereedschap.ts  muis en vingers
bak/            maakt textuurreeksen en modellen klaar (draait alleen als er iets aan verandert)
```
`core`, `simulatie`, `spel` en `opslag` mogen niets weten van three.js, het scherm of de interface. `scripts/check-kern.mjs` bewaakt dat bij elke build.

## Oorlog
**Eén wereld, twee rekenlagen.** `simulatie/oorlog.ts` beslist wie waarheen trekt en wie wie tegenkomt; `simulatie/veldtocht.ts` geeft elk leger en elke vloot een echte plek in het landschap. Ontmoeten twee vijanden elkaar, dan kies je: zelf het bevel voeren, de maarschalk laten beslissen, een vesting insluiten of wijken. Zelf vechten gebeurt op de plek zelf (`simulatie/slag`), met de stad, de velden en de zee eromheen; daarna loopt het spel daar gewoon door.

**Eenheden** staan in `core/eenheden.ts`. Elke soort heeft een gebouw, prijs, tegenstander die hij verslaat en een die hem verslaat:
- Burcht: speerdragers, garde, veldmonniken. Kazerne: zwaardvechters, piekeniers. Schietbaan: boog, kruisboog, haakbus.
- Stal: lichte ruiterij, ridders, bogenruiters. Werkplaats: stormram, katapult, blijde, bombarde.
- Scheepswerf: galei, oorlogskogge, transportschip, brander, oorlogskarveel, kraak.

**Op zee.** Vloten varen van zee naar zee. Een vijandelijke vloot voor je haven blokkeert de handel. Soldaten in het ruim landen op een vijandelijke kust. Branders ontbranden bij een schip en ook als ze vlakbij worden geraakt.

**Belegeren.** Na twaalf dagen bouwt een leger zonder tuig zelf een stormram. Een belegerde vesting verliest garnizoen door honger. Bij een aanval op je hoofdstad vecht je in je eigen straten; soldaten achter huizen zie je als silhouet in hun huiskleur.

**Een getal, twee manieren.** De snelle uitslag (`berekenSlag`) en het slagveld gebruiken dezelfde eigenschappen. `node scripts/draai.mjs scripts/test/slag.ts counters` vergelijkt ze per koppel.

**Bevelen in de gewone weergave.** Je stuurt legers en vloten overal in de wereld, op elke zoom, met `Oorlog.beveel` (types `plek`, `prov`, `jaag`, `bij`):
- Klik of sleep een kader met shift om te kiezen, rechtsklik om te sturen: naar een plek, een stad, achter een vijandelijk leger aan of samen met een eigen leger. Bij de muis staat vooraf wat er gebeurt, met de kans op winst.
- Op een telefoon kies je een leger in de balk onderaan of in het veld en tik je de grond aan. Tik je een vijand aan, dan vraagt een kaartje eerst om je bevel.
- Staan blijven, naar huis, splitsen en samenvoegen staan als knoppen op het kaartje van het leger. Treffen twee vijanden elkaar buiten een stad, dan is het een slag in het open veld.
- `scripts/test/bevel.ts` bewaakt de regels, `scripts/test/leger.mjs` speelt het met echte muis- en vingerbewegingen na (`npm test -- --scherm`).

**Andere huizen** voeren ook onderling oorlog, sluiten vrede en varen met eigen vloten. `scripts/test/oorlog.ts <zaad> <maanden>` speelt dat zonder beeld na.

## Open wereld
Het hele land van de landkaart bestaat ook in 3D. Je zoomt van je eigen straat uit tot heel het rijk, zonder laadscherm.
- **Land** (`core/continent.ts`): hoogte, kust, rivieren, bos en akkers voor alle provincies, afgeleid van dezelfde landkaart (`core/landkaart.ts`). Ligt de stad daar aan zee, dan ligt ze dat ook in het spel. Het speelveld van 3 bij 3 km sluit naadloos aan.
- **Steden** (`simulatie/nederzetting.ts`): elke provincie heeft een eigen stadje, verbonden door rijkswegen (karrenpaden met bruggen). Een stadje is een rijtje stappen (`Provincie.bouw`, een letter per stap: huis, straat, boerderij, kazerne, muur, burcht). Wie dezelfde stappen herhaalt krijgt precies hetzelfde stadje, dus alleen dat rijtje hoeft bewaard te worden.
- **Vorsten bouwen zelf** (`simulatie/stadsbouw.ts`): elk huis int belasting en zet die om in bouwwerken, per stadje één tegelijk. Je ziet de steigers, de muur die rondgroeit en het bedrijf buiten de poort. Kazernes, schietbanen, stallen en werkplaatsen bepalen hoe groot hun leger mag worden, muren hoe sterk een stad staat. Een volgroeid huis gaat een eigen tijdperk in, hooguit één voor op dat van jou. Bij een beleg ligt het werk stil, na een verovering brandt een deel van de huizen af en bouwt de nieuwe heer verder. In je eigen provincies groeit het dorp vanzelf en bouw je de vesting op jouw kosten.
- **Overal bouwen** (`core/lappen.ts`, `simulatie/buurland.ts`): alles waar jouw banier wappert is bouwgrond. Rond een bouwplaats komt een lap fijne grond van 768 m, zodat funderingen en akkers daar net zo netjes liggen als in de stad. Wat je in een provincie bouwt gaat mee als die van eigenaar wisselt.
- **Legers en vloten** (`simulatie/veldtocht.ts`, `render/legers.ts`): ze kamperen bij een stad, liggen voor anker en trekken zichtbaar over de weg of over zee. Schuift een kamp op, dan loopt het leger erheen. Tik een leger aan en tik of klik rechts op een stad, streek of zee om het te sturen.
- **Slagen** krijgen een `Toneel`: opstelling, richting en doel in het echte landschap. Een beleg speelt rond de muren van die stad, een landing op het strand van die provincie, een zeeslag bij de ankerplaats.
- **Aansluitingen.** Rijkswegen beginnen waar een straat van de stad echt de rand van het speelveld raakt, ze volgen het land en worden erin uitgevlakt. `scripts/test/land.ts` bewaakt dat er geen sprong in de grond, geen los wegeinde en geen klif langs een pad is.
- **Grond zonder patroon** (`render/shaders.ts`). Eén grote vlekkenkaart ligt over 41 km en herhaalt zich dus nergens in het rijk: droog, licht, tint en waar sneeuw blijft liggen. De fijne ruis komt uit twee gedraaide lagen met maten die nooit op elkaar uitkomen. Sneeuw smelt eerst op zuidhellingen en op lage, open grond, en elke plek doet dat op zijn eigen moment.
- **Beeld** (`render/wijd.ts`): ver land gebruikt een grover raster en vlakke blokken voor huizen; pas dichtbij verschijnen de echte gebouwen.
- **Oude spellen** houden het land waarmee ze begonnen (`land: 1` in het opgeslagen spel); hun kust ligt net buiten het speelveld.

`scripts/test/buren.ts` laat de vorsten acht jaar bouwen en bewaakt dat alles groeit, niets door elkaar of in het water staat en na laden alles op dezelfde plek terugkomt. `scripts/test/wereld.ts` bewaakt dat elke stad droog staat, elk leger op het land en elke vloot op zee is, niemand verspringt en elke slag in het echte landschap wordt beslist.

## Kroon: opdrachten, tijdperken en overwinning
Staat in `simulatie/kroon.ts`; getest in `scripts/test/kroon.ts`.
- **Klik een gebouw, geef een opdracht.** Kazerne, schietbaan, stal, werkplaats en werf tonen bovenaan het paneel wat je er opleidt en wat er in de rij staat. De smidse verbetert wapens, pijlen, pantser en tuig in drie stappen; dat werkt door in de snelle uitslag en op het slagveld.
- **Een tijdperk ingaan is een keuze.** Vijf ontdekkingen maken het mogelijk, daarna betaal je in de burcht goud en grondstoffen. Wie wacht, gaat uiterlijk in 1350 en 1450 vanzelf mee.
- **Stormklok (B).** Iedereen rent naar huis, de poorten sluiten, wachters bezetten de doorgang en de burgerwacht telt ruim dubbel. Het werk ligt zolang stil en de stemming daalt.
- **Vijf relikwieën** liggen verspreid over de provincies en geven 40 goud per maand en aanzien.
- **Drie wegen naar de overwinning:** alles veroveren, een wereldwonder 36 maanden behouden, of alle relikwieën 24 maanden bezitten. De puntenlijst rechtsonder vergelijkt de huizen.
- **Sneltoetsen:** H burcht, B stormklok, N laatste bericht, punt het volgende bedrijf dat stilstaat (pas na anderhalve maand).

## Beeld
- Gescande foto's van echte materialen in gecomprimeerde textuurreeksen (KTX2), in twee maten.
- Eigen modellen met ingebakken schaduw en drie detailniveaus, getekend als instanties: alle huizen van één soort zijn één tekenopdracht.
- Bomen dichtbij als model, verder weg als opname uit 64 richtingen; veraf staan er minder en bredere bomen, zodat het bos even dicht oogt.
- Mensen zijn echte figuren met gezicht, handen, plooien en gewrichten: man, vrouw, kind, monnik, soldaat, edelman en edelvrouw (`bak/mensen.ts`). Hoofddeksel, haar, baard, kleding, huidskleur en wat iemand draagt volgen uit het zaad; één model geeft zo honderden verschillende mensen in dezelfde tekenopdracht.
- Op Hoog komt daar gloed bij rond zon, ramen, vuur en schittering op het water, plus zachte schaduw in hoeken (`src/render/effect.ts`). Laag en Midden tekenen rechtstreeks en betalen daar niets voor.
- Ultra gaat voor levensecht: schaduw die zachter wordt met de afstand, licht dat van muren en grond terugkaatst, spiegeling van de oever in het water, lichtbundels, echte grassprieten (`src/render/gras.ts`) en fijnere bomen met losse bladeren die alleen dan worden geladen.
- Lage gouden zon, blauwe nevel, wolkenschaduw, zachte schaduwen, seizoenen en nacht met verlichte ramen.

## Prestatiebudget
| Stand | Bedoeld voor | Driehoeken in beeld | Tekenopdrachten |
|---|---|---|---|
| Laag | oude telefoon, kantoorlaptop | tot 0,3 miljoen | tot 130 |
| Midden | telefoon of laptop uit het midden- en budgetsegment | tot 0,45 miljoen | tot 130 |
| Hoog | gewone laptop, nieuwe telefoon | tot 1,5 miljoen | tot 250 |
| Ultra | losse videokaart, nieuwe Mac; alleen als je hem zelf kiest | tot 1,8 miljoen | tot 250 |

Een beeld waarin ook een schaduwkaart ververst, mag op Midden kort tot 0,57 miljoen en 190 opdrachten (straatniveau in de hoofdstad). Laag en Midden gebruiken daarvoor een grover landschap en minder bomen.

`node scripts/meet.mjs "stand=midden&vast&speel"` meet dit per camerastand. Verdere maatregelen:
- De scherpte daalt vanzelf tot 60% als beelden te lang duren en komt terug als er ruimte is. Blijft het traag, dan vervalt op Hoog eerst de hoekschaduw, dan gaat het detail omlaag en daarna de stand.
- Bij een stilstaande camera gaan er geen lijsten naar de videokaart; schaduwkaarten worden alleen vernieuwd als het nodig is, nooit twee in één beeld.
- Een slag op Midden toont hooguit 440 figuren en blijft onder 100 opdrachten en 0,43 miljoen driehoeken, ook in je eigen stad. De slagsimulatie kost 1 tot 3 ms per tel.
- De open wereld blijft lichter dan de hoofdstad zelf: op Midden een leger van dichtbij 127 opdrachten en 0,22 miljoen driehoeken, het hele land in beeld 108 en 0,25 miljoen, een belegering 91 en 0,27 miljoen. Een volgroeide stad van een andere vorst (125 bouwstappen, 93 gebouwen) kost van 300 tot 400 meter 60 tot 70 opdrachten en 0,08 miljoen driehoeken.
- Een stad die groeit wordt hooguit één keer per zes beelden bijgewerkt en alleen als ze in de buurt is; ver weg rekent alleen de simulatie door (gemiddeld 0,03 tot 0,04 ms per tel voor het hele rijk).
- De simulatie van een stad met 30.000 inwoners kost ongeveer 1 ms per tel, dus 10 ms per seconde op normale snelheid.
