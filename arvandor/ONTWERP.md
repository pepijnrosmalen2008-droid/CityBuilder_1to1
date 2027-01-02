# Spelontwerp Arvandor

## Idee
Je bent vorst van Arvandor. Je tekent straten, wijst kavels aan en plaatst de bijzondere gebouwen zelf; huizen en werkplaatsen groeien vanzelf op plekken waar dat klopt. Buiten je stad ligt een land met vijf andere vorstenhuizen. De tijd loopt van lente 1254 tot 1830, van de hoge middeleeuwen tot de eerste fabrieken.

Twee manieren om te beginnen:
- **Regeer de hoofdstad**: een ommuurde stad met burcht, bruggen, havens en ruim 26.000 inwoners.
- **Sticht een nieuw rijk**: een gehucht aan een rivier, met opdrachten die je stap voor stap wegwijs maken.

Beide kunnen in elk tijdperk beginnen: 1254 (alleen het dorp), 1360, 1450, 1540, 1660 of 1760. Je kiest ook waar je volk vandaan komt (zie *Zes volken*).

## Zevenentwintig systemen, één wereld
Alle systemen lezen en schrijven dezelfde `Wereld` (`src/simulatie/wereld.ts`). Geen systeem houdt een eigen kopie bij.

| Systeem | Wat het doet | Waar |
|---|---|---|
| Bouwen | Wegen recht of met bocht, bruggen, kavels schilderen, gebouwen, muren met torens en poorten, slopen, steigers | `core/wegen`, `core/kavels`, `gereedschap` |
| Stad | Elke inwoner bestaat: naam, leeftijd, huis, werk. Hut, ambachtshuis, burgerhuis, patriciërshuis | `core/burgers`, `simulatie/wereld` |
| Verkeer | Voetgangers, karren, wachtronden en schepen met routes over het echte wegennet | `simulatie/straat` |
| Ruimte | Grondwaarde en ligging: vruchtbare grond, rots, erts, bos, water, uitzicht | `core/kaart` |
| Voorzieningen | Water, markt, geloof, vermaak, zorg, onderwijs, veiligheid, elk met bereik | `core/gebouwen` |
| Economie | Ketens (graan, meel, brood; wol, laken; ijzer, gereedschap), belasting, handel met onder- en bovengrens | `core/goederen`, `simulatie/wereld` |
| Markt | Koers per goed die meebeweegt met onze handel, schaarste, oorlog en seizoen | `simulatie/markt` |
| Het hof | Families van alle zes huizen: leeftijd, kunde, karakter, huwelijk, opvolging, aanspraken | `simulatie/dynastie`, `ui/hofpaneel` |
| Koers | Bij elk nieuw tijdperk één blijvende keuze uit drie, met een eigen daad | `simulatie/koers` |
| Standen | Adel, kerk, burgers en boeren: macht, gunst, voorrechten, landdag, verzet | `simulatie/standen`, `ui/standenpaneel` |
| Verre reizen | Negen kusten, schepen met een kapitein, handelsposten, verre waren, andere huizen overzee | `simulatie/verreis`, `simulatie/reisverhalen`, `ui/reispaneel` |
| Voorvallen | Brieven en keuzes die bij hun eeuw horen, soms met een staartje jaren later | `simulatie/voorvallen` |
| Raadsheer | Kijkt naar het hele rijk en zegt wat eerst moet, met een knop erheen | `simulatie/raadsheer` |
| Tijdlijn | Zes tijdperken, gebeurtenissen op hun jaar, generaties laten verstrijken, de balans van 1830 | `core/tijdperken`, `simulatie/tijdlijn`, `ui/tijdpaneel` |
| Omgeving | Vier seizoenen, sneeuw, oogst, bosgroei, brand, ziekte | `simulatie/wereld`, `render` |
| Rijk | Provincies, verdragen, huwelijken, techniek, tijdperken, hofkeuzes, doelen | `simulatie/rijk`, `simulatie/gebeurtenissen` |
| Andere vorsten | Een aanpak per rijk, een rol en plattegrond per stad, bouwen tegen onze prijzen | `simulatie/bouwplan`, `simulatie/stadsbouw`, `simulatie/stadsvormen`, `simulatie/nederzetting` |
| Speurders | Wat andere vorsten van ons weten: verkenners, onthouden forten, omwegen | `simulatie/speurders` |
| De raad | Plannen van vorsten, gezanten met eisen, onderhandelen, leenmannen, een bond, huurlingen, tegenstand | `simulatie/raad`, `simulatie/huurlingen` |
| Levend rijk | Voorraden, karavanen, koopvaarders, belasting, onrust, opstand, proviand | `simulatie/handel`, `simulatie/staatkunde`, `simulatie/proviand` |
| Treffens | Gevechten die meteen in de wereld spelen, te land en op zee | `simulatie/treffen`, `render/gevecht` |
| Beleg | Muurdelen die breken, palissades, de burcht slopen, uithongeren, moed, overgave | `simulatie/beleg` |
| Zicht | Mist over land waar niemand van ons kijkt, geruchten die ouder worden, verkenners, hinderlagen, seinvuren | `simulatie/zicht`, `render/mist` |
| Forten | Sterke plekken in het veld die de weg versperren | `simulatie/forten` |
| Grond | Aders die opraken, dieper graven, ertszoekers, zilver | `simulatie/grond` |
| Volken | Zes volken met eigen voordelen, een eigen soldaat en een eigen gebouw | `core/volk`, `simulatie/afkomst` |
| Oorlog | Opleiding, legers, vloten, blokkade, oorlogen tussen alle huizen, veldslagen | `core/eenheden`, `simulatie/oorlog`, `simulatie/slag` |

**Je ziet waarom.** Tik op een huis en je ziet het huishoudboekje, de bewoners, wat hun humeur drukt en waarom het niet doorgroeit. Kaartlagen tonen bereik, grondwaarde, humeur, huur, werk en ziekte.

**Wegen en poorten.** Waar een weg de stadsmuur kruist komt een poort, en nergens anders. Regels die `scripts/test/wegen.ts` bewaakt:
- Een poort staat recht op zijn weg en op een vlak stuk muur; wegen lopen nooit door een toren of muurhoek. Een muur die een weg te schuin of op een hoek raakt, mag je niet leggen en het spel zegt waarom.
- 's Nachts, bij een beleg en als de stormklok luidt gaan de poorten dicht. Wie door een dichte poort wilde, keert om en zoekt een andere route.
- Elk gebouw in de hoofdstad ligt aan het wegennet, ook visserijen en scheepswerf aan het water (`ontsluit` in `simulatie/steden.ts`).

**Gemengde simulatie.** De inwoners bestaan als rijen getallen. Alleen wie rond de camera onderweg is, krijgt een lichaam en een route. Daardoor kost een stad van 30.000 mensen nauwelijks meer dan een dorp.

## Tijd
De klok staat los van het beeld: 10 tellen per seconde, 300 tellen per maand. Een snelle telefoon en een trage laptop beleven precies hetzelfde. Snelheden: pauze, 1x, 3x, 8x en 20x; bij gevaar valt 20x vanzelf terug naar 1x. Zelfde landschapsgetal en zelfde keuzes geven hetzelfde verloop (`npm test` controleert dat).

## Tijdlijn: van 1254 tot 1830
Zoals in Europa Universalis loopt er een kalender onder het hele spel. Een stad groeit in maanden en een tijdlijn in eeuwen; de sprong verbindt die twee. Staat in `simulatie/tijdlijn.ts`, de jaren in `core/tijdperken.ts`.

| Tijdperk | Vanaf | Nieuw |
|---|---|---|
| Hoge middeleeuwen | 1254 | het dorp, speer en boog, ridders, de eerste schepen |
| Late middeleeuwen | 1350 | kathedraal, universiteit, kruisboog, blijde |
| Renaissance | 1450 | drukkerij, haakbus, bombarde, kraak |
| Tijd van ontdekkingen | 1540 | handelscompagnie, musketiers, veldkanon, bastions |
| Verlichting | 1660 | sterrenwacht, dragonders, linieschip, staatsbank |
| Vroege industrie | 1760 | hoogoven, spinnerij, stoommachine, kanalen |

- **Generaties laten verstrijken.** Wie eerder klaar is dan de kalender mag bij een nieuw tijdperk de jaren ertussen laten voorbijgaan. De stad blijft staan; vorsten, erfgenamen en banden schuiven door en je leest wat er in de tussentijd gebeurde. Blijven kan ook, en later springen via Rijk, Tijd. Het kan niet tijdens een oorlog, een gevecht of een beleg.
- **Tweeëntwintig gebeurtenissen** hebben een vast jaar: de Zwarte Dood, een boek uit een machine, land achter de horizon, het jaar zonder zomer, ijzeren rails. Elk raakt alle huizen, vraagt een keuze en werkt een tijd door in voedsel, handel, kennis of leger.
- **De andere vorsten** stappen op dezelfde kalender over. Hun legers wisselen mee: het aandeel speren, bogen en ridders loopt per tijdperk terug (`UIT` in `core/eenheden.ts`) en musketten, dragonders en veldkanonnen nemen het over. Wat jij opleidt bepaal je zelf.
- **1830** is de eindstreep. De geschiedschrijvers leggen alle huizen naast elkaar; daarna mag je zolang doorregeren als je wilt. Het is de vierde weg naar de overwinning.
- `scripts/test/tijdlijn.ts <regels|start|spring|mijlpaal|opslag|eind>` bewaakt dit: starten in elk jaar, elke keuze van elke gebeurtenis, springen zonder dat iets stukgaat en hetzelfde verloop na laden.

### De stad verandert mee
Net als in Age of Empires zie je aan de huizen in welke tijd je leeft. Er zijn vier bouwstijlen (`core/stijl.ts`):

| Stijl | Vanaf | Zo ziet het eruit |
|---|---|---|
| Middeleeuws | 1254 | Vakwerk, leem, riet en leien |
| Renaissance | 1360 bij de rijken, 1450 overal | Baksteen met banden van zandsteen, trapgevels, kruisramen met luiken |
| Classicistisch | 1540 bij de rijken, 1660 overal | Hals- en klokgevels met stenen krullen, vazen en slingers, schuiframen met luiken, stoepen, olielantaarns |
| Vroege industrie | 1760 | Baksteen in rood, oker, bruin en roze, mansardedaken, erkers, balkons en pilasters, gaslantaarns |

- **Straat voor straat.** Een nieuw tijdperk verbouwt de stad niet in een klap. De rijkste huizen beginnen meteen, de rest volgt maand voor maand; na ongeveer anderhalf jaar is iedereen om. Een huis staat een maand in de steigers. Een op de tien vakwerkhuizen blijft altijd staan.
- **Wie nu bouwt, bouwt modern.** Nieuwe huizen en bedrijven lopen iets voor op de rest en vallen nooit terug.
- **Steen brandt slechter.** In een huis van baksteen slaat brand half zo vaak toe en over. Dat is in te lezen bij Bouwstijl in het infopaneel van elk huis.
- **De andere vorsten** volgen hun eigen tijdperk: aan een stad op de kaart zie je hoe ver ze zijn.
- **Geen huis zonder gezicht.** Elke gevel krijgt een eigen kleur steen, een top, een deuromlijsting en iets wat uitsteekt: een erker, balkon, luifel of uithangbord (`bak/sier.ts`). Vlakke beige blokken komen niet meer voor.
- **Zelfde maat.** Elk gebouw heeft per stijl een eigen model op dezelfde kavel, dus er schuift niets in de straat. Molens, mijnen en wat pas later is uitgevonden houden hun gezicht.

**Schaduw houdt kleur.** Straat en overkant kaatsen zonlicht terug op gevels in de schaduw, en de filmcurve heeft een zachte voet: rode baksteen blijft overdag rood in plaats van blauwzwart. 's Nachts blijft de koele zweem. Het lichte model van een huis heeft rondom ramen, ook op de begane grond achter, en in het verste model blijven de geschilderde kozijnen wit.

**Kerken, burcht en stadsmuur** (`bak/pracht.ts`) gaan mee, elk in één keer en in deze volgorde: raadhuis, kazerne, universiteit, haven, kapel, wachttoren, kerk, burcht, kathedraal.

| | Renaissance | Classicistisch | Vroege industrie |
|---|---|---|---|
| Kerk | Baksteen, trapgevels, een toren met uispitsen | Hoge boogramen, een zuilenportaal, een toren van tempeltjes | Tempelfront onder een slanke witte spits |
| Kathedraal | Het gotische schip krijgt een ribkoepel | Een nieuw gebouw: koepel op een kring van zuilen, twee klokkentorens | Zuilenfront en een koperen koepel |
| Burcht | Versterkt huis, Slot of Koningsslot met vier vleugels | Landhuis, Paleis of Koninklijk paleis met voorhof en tuin | Hetzelfde met zuilen en lichte muren |
| Stadsmuur | Baksteen op een voet van natuursteen, ronde torens met geschut | Schuine wal met gras, bastions met punten en kanonnen | Een wal om op te wandelen: hek, lantaarns, buxus, paviljoens |
| Poort | Twee torens met een trapgevel ertussen | Fronton en klokkentorentje | Triomfboog met zuilen |

- **De muur gaat vak voor vak.** De ring telt zestien vakken en de vestingbouwers werken de stad rond (`muurStijl`). Het vak dat aan de beurt is staat in de steigers. Aan het eind van elke verbouwing is de hele ring gelijk.
- **Aan de regels verandert niets.** De weergang ligt altijd op 7 m en de doorgang van de poort is altijd 5 m breed. Schutters, verkeer, sterkte, bressen en puin werken in elke eeuw hetzelfde; een kapotgeschoten muur is wel van het steen van zijn tijd.
- **Een bastion heeft ruimte nodig.** Het steekt acht meter uit. Loopt daar een weg, staat er een huis of is er water, dan komt er een smalle toren.
- **Pas laden als het nodig is.** Elke stijl is een los pakket van ongeveer 4 MB (`bak/stijlen.ts`, `public/bak/stijl1` tot `stijl3`, op Ultra ook `fijn1` tot `fijn3`). Tot het binnen is, blijft de oude gevel staan. Gevels met veel vormen gaan iets eerder over op het lichtere model (`Bieb.kort`).
- `scripts/test/stijl.ts <regels|stad|rijk|brand>` bewaakt de volgorde, de overgang, opslaan en laden, oude spellen en de andere steden.

### Zelf kiezen wat er blijft
Vernieuwen is geen plicht (`simulatie/erfgoed.ts`, `ui/gevelpaneel.ts`). Bij elk nieuw tijdperk vraagt het spel wat de stad doet; later kan dat bij Gevels onderaan in beeld.
- **De hele stad:** met de tijd mee, alles laten staan zoals het is, of alles in één stijl die je al kent. De stadsmuur kies je apart.
- **Een straat:** met de kwast kleur je gebouwen in de stijl die je wilt.
- **Eén gebouw:** in het infopaneel kies je Bewaren, Vrijgeven of terugbouwen in een oudere stijl. Terugbouwen kost goud en een tijd in de steigers.
- **Wat het doet:** gebouwen uit een vorige eeuw trekken reizigers, zolang er herbergen zijn om te slapen. Ze kosten meer onderhoud, oud hout brandt sneller en een oude muur houdt geschut een tiende slechter tegen per stijl die hij achterloopt.
- `scripts/test/erfgoed.ts <keuze|stad|geld>` bewaakt de keuzes, de kosten en het opslaan.

### Mensen, wagens en schepen per eeuw
Kleding en vervoer gaan per soort over (`modeVan` in `core/stijl.ts`). Het hof loopt voorop, dan de wacht, dan de burgers; de boerenkar en de vissersboot komen het laatst. In 1360 loopt nog iedereen middeleeuws.

| | Renaissance | Classicistisch | Vroege industrie |
|---|---|---|---|
| Man | Wambuis met pofmouwen, baret | Kniebroek, platte kraag, breedgerande hoed | Lange jas met vest, das, driekante steek |
| Vrouw | Rijglijf, open bovenrok, linnen huif | Jak met grote schouderdoek, wit schort | Gekruiste halsdoek, opgenomen rok, pofmuts |
| Hof | Mantel met bont, gouden keten, sluier | Molensteenkraag, kant, sjerp en degen | Gegalonneerde jas en pruik, hoepelrok en hoog kapsel |
| Wacht | Helm met kam, borstharnas, hellebaard | Leren kolder, sjerp, musket | Uniform met kruisriemen, geweer met bajonet |
| Wagen | Boerenwagen met ladders | Huifkar | Geverfde vrachtwagen |
| Koets | geen | Zware koets aan leren riemen | Lakkoets met glas, lantaarns en veren |
| Koopvaarder | Karveel met latijnzeil | Fluit met twee rijen zeilen | Driemaster met drie rijen zeilen en fokken |

- **Koetsen** rijden vanaf de zeventiende eeuw met twee paarden in draf tussen het hof, het raadhuis en de rijke huizen, hooguit drie tegelijk. Klik erop en je leest wie erin zit.
- De modellen staan in `bak/kleding.ts` en `bak/vervoer.ts` en zitten in het pakket van hun stijl. Tot dat binnen is, draagt iedereen zijn oude kleren.
- `scripts/test/mode.ts` bewaakt de volgorde, of elk model bestaat en hoe koetsen rijden.

## Zichtbare gevolgen
Wat er in de cijfers gebeurt, staat ook op straat. `simulatie/tafereel.ts` vraagt om de paar tellen hoe een stad ervoor staat en zet daar taferelen bij neer. Het rekent op vrije plekken, dus niemand staat in een muur.

| Oorzaak | Wat je ziet |
|---|---|
| Schuren vol of leeg | Zakken, balen, manden en planken bij de graanschuur en het pakhuis; kramen op de markt raken leeg |
| Honger | Lege kramen en een rij voor de bakker |
| Hout op | Koude schoorstenen en wachtende mensen bij de houtvoorraad |
| Geen werk | Dagloners wachten bij de poort en de werkplaatsen |
| Armoede | Bedelaars bij de kerk; deel je hulp uit, dan hangt er een soepketel |
| Te weinig woningen of hoge huur | Krotten buiten de poort |
| Onvrede | Een menigte met fakkels voor de burcht, de wacht ertegenover |
| Huwelijk, geboorte, kroning, mei, oogst | Meiboom met dansers, lange tafels en slingers |
| Overwinning | De troepen trekken door de stad naar de burcht |
| Dood van een vorst | Zwarte banieren en een rouwstoet naar de kerk |
| Oorlog of beleg | Versperringen, wapenrekken en vuurkorven bij de poorten |
| Pest | Rode kruizen naast de deuren van zieken, lege straten en een lijkkar |
| Verbond, handel, leenman | De vlag van dat huis naast die van jou |

- Een klein rond teken boven de stad wijst de plek aan. Tik erop en je leest de oorzaak, met een knop naar het venster waar je er iets aan doet.
- Andere steden volgen dezelfde regels met hun eigen voorraad, welvaart en onrust. Daar lopen nu ook mensen op straat zolang de camera er is.
- Kleine schommelingen verplaatsen niets: pas bij een echte verandering wordt een tafereel opnieuw gezet (`versie`). Nakijken kost hooguit een paar milliseconden.
- Raakt het hout bijna op, dan waarschuwt het spel twee keer: onder de 50 en onder de 12.
- `scripts/test/tafereel.ts` dwingt elke toestand af en kijkt of het tafereel er staat, uitleg heeft, niemand in een muur of in een ander staat, en weer verdwijnt.

## Geluid en weer
Elk geluid hoort bij iets dat er echt staat of loopt (`klankwereld.ts` rekent, `geluid.ts` speelt af).
- Geroezemoes op de markt, hamers in de smidse en de groeve, zagen in de timmerwerf, hoeven en karren op straat, golven aan zee, kerkklokken om zes uur, twaalf uur en zes uur 's avonds. Dichtbij helder, verderop doffer; klokken dragen het verst.
- Troepen op mars, beleg en strijd hoor je vanaf de plek waar ze zijn. Bij oproer hoor je de menigte.
- Buien trekken over (`core/weer.ts`): donkere lucht, regen, natte straten, soms onweer. Regen hoort bij het seizoen en houdt ook weer op. Weer is los uit te zetten bij Instellingen.
- `scripts/test/klank.ts` rekent na dat elk geluid een bron heeft en dat een lege wereld stil is. De opnamen zijn gecontroleerd op sterkte en klankbeeld; herkomst staat in `BRONNEN.md`.

## Interface: één ding tegelijk
- Er staat hooguit één venster open. Een paneel sluit de bouwbalk, een gebouw sluit het paneel, een bouwgroep sluit beide. In rust bedekt de interface 11% van een laptopscherm; dat was 28%.
- Kaartlagen en kavelvlakken horen bij het gereedschap waarmee je ze opende en verdwijnen als je het neerlegt. Een kaartlaag die je zelf kiest blijft staan tot je hem uitzet.
- **Bioscoopstand (C)** haalt alles weg en filmt wat er nu gebeurt: de burcht, een wandeling door een straat, de haven, een leger onderweg, een beleg (`ui/bioscoop.ts`). Slepen neemt de camera over, Foto bewaart het beeld.

### Leesbaar op de telefoon
- Geen letter onder 13 punten en geen knop smaller of lager dan 40 punten, staand en liggend, vanaf een scherm van 360 breed. Wie meer wil kiest bij Instellingen de grote letters.
- Waar de muis een naam laat zien, staat die op de telefoon er altijd bij: onder de tabbladen van een venster en onder de standen van de wegpen.
- De vier snelheidsknoppen zijn er één: tik door 1, 3, 8 en 20 keer.
- `scripts/test/leesbaar.mjs staand|liggend|klein|bureau [--lijst]` opent elk venster, elk tabblad en elke bouwgroep en meet letters, contrast, tikvlakken en afgekapte woorden (onderdeel van `npm test -- --scherm`).

## Wegen tekenen
De pen staat in `core/wegpen.ts`, los van beeld en muis, en werkt zoals in Cities: Skylines.
- **Zes standen:** recht, bocht (begin, buigpunt, eind), S-bocht, vloeiend (loopt door in de richting van de vorige weg), raster en ombouwen.
- **Vier vangopties**, elk aan of uit: bestaande wegen en kruispunten, hoeken van 15 graden, lengtes in hele kavels, en hulplijnen. Hulplijnen zijn het verlengde van een weg, de haakse lijn erop en de evenwijdige lijn met plaats voor twee rijen kavels.
- Naast de aanwijzer staan lengte, hoek, prijs en waarom iets niet kan. Een bocht wordt in korte stukken verdeeld waar hij scherp draait.
- Rechtsklik of Escape haalt het laatste punt weg; doortekenen gaat verder vanaf het eind.

**Bouwen op veroverd land.** Na een verovering liggen er kavels klaar langs de straten van de stad die er al stond, en langs de rijksweg. Losse gebouwen krijgen vanzelf een pad naar de dichtstbijzijnde weg. `scripts/test/veroverd.ts` bewaakt dat.

## Wegen op hellingen
Een weg ligt niet meer op het ruwe land, het land voegt zich naar de weg (`core/grond.ts`).
- De kaart bewaart twee lagen: het ruwe land en het land zoals je het ziet. Wegen en gebouwen zijn *vormers*: ze vragen grond op een bepaalde hoogte. Bij elke verandering wordt het stuk eromheen opnieuw opgebouwd uit het ruwe land en alle vormers samen. De volgorde van bouwen maakt dus niet uit, en na slopen ligt het land er weer zoals het was.
- Elke straat krijgt een rustig lengteprofiel: hooguit zijn maximale helling, afgeronde overgangen, en kruispunten die vlak liggen. Dwars op de weg ligt hij waterpas van rand tot rand. Ernaast loopt een talud naar het oude land.
- Huizen hebben hun drempel aan de straat. Verandert de hoogte van de straat, dan gaat het huis mee.
- Een spel dat bewaard is voordat dit bestond, wordt bij het openen één keer bijgewerkt: eerst de hoofdwegen, dan de straten, dan de huizen.
- Landwegen tussen de provincies worden gestreken: geen knikken meer, behalve waar een weg aftakt, in de bergen of bij een brug. Waar twee landwegen één baan delen liggen ze precies even hoog, zodat er in de aftakking geen trede zit.

`scripts/test/landschap.ts` meet knikken, scheefstand en de volgorde van bouwen (`weg`, `volgorde`, `stad`, `opslag`, `boeren`).

## Landschapsgereedschap
De knop Landschap vormt het land, zoals in Cities: Skylines (`simulatie/grondwerk.ts`, los van beeld en muis).
- **Zeven standen:** ophogen, afgraven, vlak maken, gladstrijken, helling (van punt naar punt), bos planten en rooien.
- **Kwast** van 12, 24, 42 of 70 meter en drie krachten. `[` en `]` maken hem kleiner en groter. Shift of de rechterknop doet het omgekeerde; bij vlak maken kiest de rechterknop de hoogte. Op een telefoon veeg je met één vinger en beweeg je de camera met twee.
- **Hoogtelijnen** verschijnen zolang je graaft: dun per twee meter, dik per tien.
- **Het kost iets.** Graven kost weinig goud en levert aarde op. Wie ophoogt gebruikt eerst die aarde en betaalt daarna voor elke kar van buiten.
- **Grenzen:** niet in andermans land, niet in de rivier of op de oever, niet tegen de stadsmuur. Taluds worden nooit steiler dan de grond kan dragen. Wegen en huizen in het stuk schuiven mee.
- **Terug en opnieuw** (Ctrl+Z, Ctrl+Y) tot 24 stappen, met land, bos en goud precies zoals het was.
- Is het ergens te steil voor een weg of gebouw, dan verwijst de melding naar dit gereedschap.

`scripts/test/landschap.ts schep` toetst de regels, `scripts/test/schep.mjs` de bediening met muis en vinger.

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
**Eén wereld, twee rekenlagen.** `simulatie/oorlog.ts` beslist wie waarheen trekt en wie wie tegenkomt; `simulatie/veldtocht.ts` geeft elk leger en elke vloot een echte plek in het landschap. Ontmoeten twee vijanden elkaar te velde of op zee, dan vechten ze meteen, daar, terwijl jij doorspeelt; zie *Vechten in de wereld*. Bij een bestorming van een stad of een landing kies je eerst: zelf het bevel voeren, de maarschalk laten beslissen, de vesting insluiten of wijken. Zelf vechten gebeurt op de plek zelf (`simulatie/slag`), met de stad, de velden en de zee eromheen; daarna loopt het spel daar gewoon door.

**Eenheden** staan in `core/eenheden.ts`. Elke soort heeft een gebouw, prijs, tegenstander die hij verslaat en een die hem verslaat:
- Burcht: speerdragers en garde. Kapel en kerk: veldmonniken. Kazerne: zwaardvechters, piekeniers. Schietbaan: boog, kruisboog, haakbus, musket.
- Stal: lichte ruiterij, ridders, bogenruiters, dragonders. Werkplaats: stormram, katapult, blijde, bombarde, veldkanon.
- Scheepswerf: galei, oorlogskogge, transportschip, brander, oorlogskarveel, kraak, linieschip.

**Op zee.** Vloten varen van zee naar zee. Een vijandelijke vloot voor je haven blokkeert de handel. Soldaten in het ruim landen op een vijandelijke kust. Branders ontbranden bij een schip en ook als ze vlakbij worden geraakt.

**Belegeren.** Zie [Beleg](#beleg-muren-breken-of-uithongeren). Bij een aanval op je hoofdstad vecht je in je eigen straten; soldaten achter huizen zie je als silhouet in hun huiskleur.

**Een getal, twee manieren.** De snelle uitslag (`berekenSlag`) en het slagveld gebruiken dezelfde eigenschappen. `node scripts/draai.mjs scripts/test/slag.ts counters` vergelijkt ze per koppel.

**Bevelen in de gewone weergave.** Je stuurt legers en vloten overal in de wereld, op elke zoom, met `Oorlog.beveel` (types `plek`, `prov`, `jaag`, `bij`):
- Klik of sleep een kader met shift om te kiezen, rechtsklik om te sturen: naar een plek, een stad, achter een vijandelijk leger aan of samen met een eigen leger. Bij de muis staat vooraf wat er gebeurt, met de kans op winst.
- Op een telefoon kies je een leger in de balk onderaan of in het veld en tik je de grond aan. Tik je een vijand aan, dan vraagt een kaartje eerst om je bevel.
- Staan blijven, naar huis, splitsen en samenvoegen staan als knoppen op het kaartje van het leger. Treffen twee vijanden elkaar buiten een stad, dan is het een slag in het open veld.
- `scripts/test/bevel.ts` bewaakt de regels, `scripts/test/leger.mjs` speelt het met echte muis- en vingerbewegingen na (`npm test -- --scherm`).

**Vechten in de wereld** (`simulatie/treffen.ts`, `render/gevecht.ts`), zoals in Age of Empires: geen venster, geen laadscherm, geen aparte kaart.
- **Regels.** Een gevecht gaat in rondes van een tel of tien. Wie dichtbij genoeg is vecht mee, schutters eerder dan voetvolk; er vallen doden naar kracht, soort tegenstander, terrein, ervaring en moed. Wie in de flank wordt gepakt verliest sneller moed. Een slag duurt meestal een halve minuut, en de uitslag past bij de kans die vooraf bij de muis stond.
- **Bevelen werken door.** Wijs midden in het gevecht een ander doel aan, stuur er een tweede leger bij, trek je terug of laat de ruiterij om de vijand heen lopen. Een uitval komt echt uit de poort en gaat daar weer naar binnen.
- **Zelf leiden.** Neem je het bevel over, dan begint het slagveld met precies de troepen die er op dat moment nog staan.
- **Beeld.** Elke figuur zoekt zijn eigen tegenstander, ruiters komen het eerst aan, schutters blijven achter de linie, tuig en schepen schieten echt. Gevallenen blijven een halve minuut liggen en schepen zinken. Groene en rode balkjes laten zien hoe het met iedereen gaat, het bord erboven hoe het gevecht ervoor staat.
- **Tempo.** Begint er een groot eigen gevecht terwijl de tijd versneld loopt, dan zet het spel zichzelf terug op gewone snelheid.
- `scripts/test/treffen.ts <kans|spel|zee|lang> <zaad>` vergelijkt de uitslag met de kans, speelt hulp, flank, losmaken, uitval, vrede en bewaren na en laat het hele rijk vier jaar oorlog voeren. `scripts/test/rijksslag.mjs` neemt op het scherm het bevel over.

**De legerkaart** heeft vaste vakken op vaste plekken: bovenaan de soorten (klik er een om alleen die te kiezen), dan aanval, pantser, bereik, moreel, ervaring en proviand, en daaronder twaalf bevelen: houding, halt, opstelling, patrouille, kader, volgen en naar huis.

**Plunderaars** rijden naar de streek van de vijand, halen daar drie tot vijf maanden buit en gaan dan pas terug. Ze laten een leger dat stil in zijn kamp staat links liggen en vluchten voor wie echt op hen afkomt.

**Andere huizen** voeren ook onderling oorlog, sluiten vrede en varen met eigen vloten. `scripts/test/oorlog.ts <zaad> <maanden>` speelt dat zonder beeld na.

## Beleg: muren breken of uithongeren
Alles staat in `simulatie/beleg.ts` en geldt voor iedereen: voor ons, voor onze vijanden en tussen andere vorsten. Het beleg speelt in de wereld zelf; één tel is een tiende dag.

**Vier stappen.** Omsingelen, een bres slaan, de straten nemen, de burcht laten vallen. Pas dan wisselt de stad van heer.

1. **Muur.** Elk stuk muur, elke toren en elke poort heeft een eigen stevigheid (`Deel`). Het tuig slaat op één plek; jij kiest welke, op de kaart of door het stuk muur aan te klikken. Een stormram moet bij de muur staan, katapult, blijde en bombarde schieten er ook overheen op de burcht. Zonder tuig breekt een stenen muur niet; na twaalf dagen hebben de timmerlieden een stormram klaar.
2. **Bres.** Eén gat haalt 62% van het voordeel van de muur weg, drie gaten 84%. Een bestorming duurt twaalf tot dertig dagen. Het gevecht schuift van de bres naar de burcht en je kunt de aftocht blazen.
3. **Burcht.** Wie de straten verliest, trekt zich terug in de burcht (1.300, 3.200 of 5.200 punten). Hij brokkelt zichtbaar af en blijft daarna als ruïne staan tot hij herbouwd is.
4. **Uithongeren.** Met genoeg man (150 plus 45 per vestingtrap, plus een buitenmuur) zitten alle wegen dicht. De stad eet dan haar eigen schuren leeg. Een zeehaven blijft open tot er een oorlogsvloot voor ligt. Is het eten op, dan zakt de moed elke dag, lopen soldaten over en gaat onder de 14% de poort open. Onder de 36% geeft de stad toe als je de overgave eist.

**Moed** is de som van redenen, en die staan allemaal op de kaart: muren, aantallen, bressen, honger, verloren straten, hulp onderweg. Verdedigers steken 's nachts soms tuig in brand. De belegeraars eten het land kaal en moeten daarna van proviand leven.

**Schade blijft.** `wereld.breuk` onthoudt wat stuk is. Het stadsbeeld, het slagveld en een zelf geleide slag lezen en schrijven dezelfde schade. Na het beleg metselen bouwlieden de muur in de maanden erna weer dicht.

**Palissade: de goedkope muur.** Boomstammen met een punt, in een wal van aarde (modellen in `bak/palissade.ts`). Hij kost nog geen derde van het goud van een stenen muur en geen steen, alleen hout, en staat er veel sneller. Rond de eigen stad teken je hem net als een muur, in een andere provincie laat je hem met één knop om het stadje zetten. Hij houdt minder tegen: een leger hakt er met bijlen in een paar dagen doorheen, ook zonder stormram. Later ombouwen naar steen kan op dezelfde plek. Andere vorsten kiezen er ook voor als ze krap zitten of snel iets nodig hebben. `scripts/test/palissade.ts` bewaakt dit.

**Beeld** (`render/beleg.ts`, modellen in `bak/belegen.ts`): tuig dat laadt en schiet, stenen en pijlen in de lucht, schutters op de weergang, wachtposten met tenten rond een uitgehongerde stad, gevecht in de bres, rook, puin en een burcht die in rafels eindigt. Alles gaat in de tekenopdrachten van legers en muren; per stand is er een vast maximum aan mannen en stof.

## Brand, sloop en herstel
Gebouwen kunnen stuk, in onze stad en in elke andere stad op de kaart. `simulatie/brand.ts` regelt vuur, schade en herstel (`w.br`), `simulatie/brandschat.ts` wat legers aanrichten (`r.bs`), `simulatie/torens.ts` wat torens terugdoen (`r.tw`).

**Een leger op een huis.** Rechtsklik (of tik, en dan Ten aanval) op een gebouw van de vijand. De soldaten lopen erheen, gaan eromheen staan, hakken en gooien fakkels. Staat het goed in brand, dan nemen ze de buit mee en zijn ze vrij voor het volgende.
- Met de knop **Branden** gaat een leger zelf het rijtje af: alles binnen 290 meter, boerderijen en lichte huizen eerst.
- Een hut houdt 70 punten uit, een stenen huis 420, een kerk of raadhuis nog meer. Een man haalt er zo'n 0,3 per dag af, tuig veel meer. De kaart zegt vooraf hoeveel dagen het kost.
- Achter een muur is alles veilig tot er een gat in zit. Belegeraars mogen wel de voorstad aansteken (vinkje op de belegkaart), en met een katapult, blijde of bombarde vuur over de muur gooien. Wordt er in de straten gevochten, dan brandt het daar vanzelf.
- Het levert goud en brood op, maar kost aanzien. Meer dan zeven gebouwen in een maand valt ook andere vorsten op. Een verbrande stad is na de verovering ook voor de winnaar weinig waard: minder mensen, minder oogst.
- Vorsten doen het ook, naar hun karakter en hoe diep de haat zit. Plundertochten gaan echt naar een boerderij of groeve buiten de muur, en kiezen er een waar geen toren bij staat.

**Vuur.** Een brand begint klein, groeit naar hoe brandbaar het gebouw is (riet en hout 1, pannen en steen .5, een kerk .34) en vreet het op. Boven de helft springt hij over naar wat binnen vijftien meter staat. Putten, een wacht in de buurt en genoeg emmers houden hem klein; staat er een vijand binnen 170 meter, dan blust er niemand. Is er niets meer over, dan stort het in en smeult het na. Forten en de burcht vallen hierbuiten, die hebben hun eigen beleg.

**Herstel door de bewoners.** Wie zijn huis verliest slaapt bij de buren of in een tent op het erf. Zodra het is afgekoeld en veilig is ruimen ploegen het puin, halen hout en steen uit de schuur (45% van nieuwbouw) en zetten het gebouw terug.
- Het aantal ploegen groeit met de stad. Wie op de muur staat kan niet metselen.
- De volgorde is logisch: eten eerst als de schuur leegloopt, houthakkers als het hout op is, dan huizen waar mensen op wachten. Met **Eerst dit** zet je iets vooraan, met **Meteen bouwen** koop je de tijd af.
- Ligt iets na vier maanden nog in puin, dan trekken de bewoners weg.
- Andere steden doen hetzelfde, uit de voorraad van hun streek.
- Nieuwkomers kijken het eerst naar huizen die helemaal leegstaan, dus een herbouwde straat of een wijk op veroverd land vult zich snel.

**Wachttorens in vier standen** (`core/torens.ts`, modellen in `bak/torens.ts`). Torens schieten op elke vijand binnen hun bereik. Zonder wachters halen ze weinig uit, en een beschadigde toren schiet slechter.

| Stand | Goud | Vanaf | Bereik | Man per dag | Houdt uit |
|---|---|---|---|---|---|
| Wachttoren | bij de bouw | begin | 95 m | 0,5 | 420 |
| Versterkte toren | 190 | begin | 118 m | 1,1 | 800 |
| Donjon | 440 | tweede tijdperk | 142 m | 2 | 1.400 |
| Geschuttoren | 920 | vierde tijdperk | 225 m | 3,4 | 2.200 |

Elke stand ziet ook verder, maakt een grotere wijk veilig en heeft een eigen model. Een geschuttoren kan belegeringstuig stukschieten. Andere vorsten bouwen hun torens uit naar hun tijd en vesting. Wijs je een leger aan, dan zie je de kring van torens die erop schieten.

**Beeld** (`render/brand.ts`). Vlammen uit dak en ramen, rook met de wind mee, vonken, roet dat over de muren kruipt, gloeiende naden, een dak dat inzakt en daarna een zwarte ruïne. Sneeuw smelt op een brandend dak. 's Nachts verlichten de vier dichtstbijzijnde branden de straat en de gevels eromheen (`uVuur` in `shaders.ts`); brandt er niets, dan kost dat niets. Bewoners staan in een rij met emmers, daarna komen de steigers. De plekken waar vlammen uit slaan komen van de hoogtekaart van het model zelf: ze staan op de pannen en vlak voor de ramen, en vanaf de eerste vonk kruipt het vuur over het dak. Vuur wordt altijd over de rook heen getekend. Alle deeltjes zitten in één tekenopdracht, met een vast maximum per stand. Een straat met vijf brandende huizen kost op Laag hooguit 0,18 miljoen driehoeken en 84 opdrachten, op Midden 0,28 en 88, op Hoog 0,78 en 149; op Ultra komt er ten opzichte van dezelfde straat zonder brand 0,01 miljoen bij.

`scripts/test/brand.ts <stad|leger|muur|vijand|toren|zelfde>` bewaakt dit, ook dat bewaren en laden dezelfde uitkomst geeft.

## Zicht: wat je niet ziet, weet je niet
Elk huis ziet alleen wat zijn eigen mensen zien (`simulatie/zicht.ts`). Dat geldt ook voor de andere vorsten.
- **Wie kijkt er.** Eigen en bevriende grond is altijd open. Daarbuiten kijken troepen (620 meter), lichte ruiters (1.400), schepen (1.500), wachttorens en forten (1.050 en hoger op een heuvel verder), wagens onderweg en mensen met een ambt.
- **De rest is een bericht.** Je weet van een streek wat er het laatst van gezien is. Dat wordt elke maand vager: "garnizoen 120 tot 210, vier maanden geleden". Kansen op een overwinning krijgen dezelfde marge. Nooit gezien land bestaat uit geruchten.
- **Vreemde legers** verdwijnen uit beeld zodra niemand ze meer ziet. Op de kaart blijft een vervaagd teken staan op de plek waar ze het laatst waren.
- **Verkenners.** Tot dertig lichte ruiters rijden ongezien een vreemd land in, ook zonder oorlog. Met "Zelf verkennen" zoeken ze steeds de streek op waar we het minst van weten. Blijven ze lang op één plek, dan worden ze opgemerkt.
- **Verscholen.** Een leger dat stil in het bos staat, zien alleen verkenners. Wie erlangs trekt loopt in een hinderlaag.
- **Seinvuren.** Ziet een wachttoren of fort een vijandelijk leger komen, dan gaat het vuur van toren naar toren (hooguit 2.700 meter uit elkaar). De streek die gevaar loopt staat dan klaar en verdedigt beter.
- **In beeld.** Land uit het zicht is grauw in de 3D-wereld en op de landkaart. De mist kan uit bij de instellingen.

## Forten in het veld
Een fort (380 goud, 110 steen, 60 hout) mag overal in eigen land staan (`simulatie/forten.ts`).
- **Het verspert de weg** tot ongeveer 290 meter ver. Een vijandelijk leger dat erlangs wil, komt ervoor te liggen.
- **Drie keuzes voor de aanvaller.** Bestormen (na twaalf dagen zijn de ladders klaar, eerder kost het meer mannen), wachten tot de muur stuk is of het eten op, of erlangs glippen. Glippen kost mannen, en daarna komen er geen wagens met eten meer achteraan.
- **Verdedigen.** Er ligt vanzelf een kleine wacht. Een leger dat in de buurt staat, helpt mee. Na een aanval repareren de metselaars elke maand een stuk.
- **Eromheen.** Ken je het fort, dan kun je er met een boog omheen trekken (knop op het fort). Loopt er maar één weg, dan kan dat niet. De andere vorsten doen hetzelfde, als hun verkenners het fort gezien hebben.
- Wie de provincie heeft, heeft het fort, en je ziet het aan de vlag. De andere vorsten bouwen ze ook, langs de weg naar hun grens.

## Vorsten die eerst kijken
Een andere vorst ziet net zo weinig als wij (`simulatie/speurders.ts`).
- **Ruiters vooruit.** Voor een aanval stuurt hij een groep van twaalf lichte ruiters, uit een leger of voor 45 goud. Ze tellen de mannen op de muur en onthouden waar een fort staat. Zonder vers bericht (hooguit vijf maanden oud) schat hij, en hoe minder hij weet, hoe verder hij ernaast zit.
- **Vangen.** Alleen ruiterij is snel genoeg om ze te pakken. Lukt dat, dan weet hun heer niets en hoor jij voor welke stad ze kwamen.
- **Om je forten heen.** Kent hij een fort, dan trekt zijn leger eromheen, zolang dat niet te ver is. Een fort dat de enige weg bewaakt blijft dus het meest waard.

| Kunde | Verkenners | Langste omweg | Bijzonder |
|---|---|---|---|
| Rustig | geen | geen | loopt recht op een fort af |
| Gewoon | een groep, om de maand | 1,5 keer de weg | |
| Kundig | een groep, bijna altijd | 2 keer | |
| Meester | twee groepen | 2,6 keer | blijft uit het zicht van je torens |

`scripts/test/speur.ts <omweg|ruiters> [zaad]` bewaakt dit.

## De grond raakt op
Elke groeve en mijn heeft een ader van een bepaalde maat (`simulatie/grond.ts`). Een gemiddelde ader gaat bij vol werk zo'n vijftien jaar mee.
- **Tegen het einde** komt er steeds minder uit; een lege mijn geeft alleen gruis. De raadsheer waarschuwt op tijd.
- **Dieper graven** geeft weer jaren werk, maar beneden gebeuren meer ongelukken. Hoe diep het kan hangt van het tijdperk af: zonder pomp staat alles onder water.
- **De ertszoeker** loopt de heuvels af en zet een vlag waar hij iets vindt. Hij vindt niet altijd iets.
- **Zilver** ligt maar op een paar plekken. Een zilvermijn levert goud in plaats van spullen, en andere vorsten leven er ook van: een reden om juist die provincie te willen hebben.
- Waar gegraven is blijft de grond leeg. Slopen en opnieuw bouwen helpt niet.

## Zes volken
Bij het begin kies je waar je volk vandaan komt (`core/volk.ts`, `simulatie/afkomst.ts`). Elk volk heeft twee voordelen, één soldaat die niemand anders heeft en één eigen gebouw.

| Volk | Voordelen | Eigen soldaat | Eigen gebouw |
|---|---|---|---|
| Rivierland | sneller bouwen, meer belasting | Leeuwenwacht | Rijksmunt |
| Ridderland | sneller opleiden, sterker leger | Drakenridders | Toernooiveld |
| Kustland | meer handel, goedkopere schepen | Zeesoldaten | Koopmanshof |
| Woudland | hinderlagen, verder zien | Langboogschutters | Jachtslot |
| Ordeland | meer onderzoek, sterkere muren | Ordebroeders | Ordehuis |
| Bergland | meer winning, aders gaan langer mee | Bergbijlen | Bergsmederij |

De vijf andere vorsten zijn elk van een eigen volk en trekken ook met hun eigen soldaten op. Wie de hoofdstad van een ander volk inneemt, leert hun soldaat en hun gebouw erbij.

### Een eigen gezicht
Je ziet aan de huizen in welk koninkrijk je bent. De modellen staan per volk in een eigen pakket (`bak/landstreek.ts` → `public/bak/volk1…5.*`) en laden pas als je in de buurt komt; op Laag is er een lichtere versie.

| Volk | Bouwkunst |
|---|---|
| Rivierland | Vakwerk met pannen en leien |
| Ridderland | Lichte zandsteen en rood hout, hoge blauwe leien daken, hoektorentjes met een wimpel |
| Kustland | Witgekalkte muren met blauwe luiken, lage daken van terracotta, een uitkijk op het dak, koepels |
| Woudland | Donkere planken, hoge spaandaken met gekruiste koppen, staafkerken in lagen |
| Ordeland | Rode baksteen met witte nissen, vierkante torens, spitsen van groen koper |
| Bergland | Graniet beneden en balken boven, brede lage daken met keien erop, balkons, uivormige kerktorens |

Ook kleding, hoofddeksels, schilden, helmen en wapenkleden verschillen per volk. De maten van het grondvlak zijn gelijk, zodat kavels, wegen en muren voor elk volk kloppen.

`scripts/check-dicht.mjs volk1` tot en met `volk5` keurt ook deze modellen.


## Open wereld
Het hele land van de landkaart bestaat ook in 3D. Je zoomt van je eigen straat uit tot heel het rijk, zonder laadscherm.
- **Land** (`core/continent.ts`): hoogte, kust, rivieren, bos en grasland voor alle provincies, afgeleid van dezelfde landkaart (`core/landkaart.ts`). Ligt de stad daar aan zee, dan ligt ze dat ook in het spel. Het speelveld van 3 bij 3 km sluit naadloos aan.
- **Steden** (`simulatie/nederzetting.ts`): elke provincie heeft een eigen stadje, verbonden door rijkswegen (karrenpaden met bruggen). Een stadje is een rijtje stappen (`Provincie.bouw`, een letter per stap: huis, straat, boerderij, kazerne, muur, burcht). Wie dezelfde stappen herhaalt krijgt precies hetzelfde stadje, dus alleen dat rijtje hoeft bewaard te worden.
- **Vorsten bouwen zelf** (`simulatie/stadsbouw.ts`), volgens onze regels; zie *De andere vorsten bouwen als jij*. Je ziet de steigers, de muur die rondgroeit en het bedrijf buiten de poort. Kazernes, schietbanen, stallen en werkplaatsen bepalen hoe groot hun leger mag worden, muren hoe sterk een stad staat. Een volgroeid huis gaat een eigen tijdperk in, hooguit één voor op dat van jou. Bij een beleg ligt het werk stil, na een verovering brandt een deel van de huizen af en bouwt de nieuwe heer verder. In je eigen provincies groeit het dorp vanzelf en bouw je de vesting op jouw kosten.
- **Akkers horen bij een boerderij.** Nergens ligt een akker voor de sier: zonder boer is het land gras, heide of bos. Een boerderij krijgt tot drie akkers, een schaapskooi weiden. `landDeel` in `simulatie/wereld.ts` rekent hoeveel land een boer heeft (een gewone boerderij 0,43 hectare) en de oogst volgt daaruit: geen akkers, geen graan. Je ziet de akkers en de opbrengst al tijdens het plaatsen, een tik op een akker opent de boerderij, en met te weinig land kun je nieuwe akkers laten uitzetten. Een boerderij zonder ruimte mag je niet plaatsen, en akkers liggen nooit aan de andere kant van de stadsmuur. Andere rijken volgen dezelfde regel: hun graan komt van de boerderijen die er staan (`boerDeel` in `simulatie/bouwplan.ts`), en groeit de stad, dan bouwen ze er een bij. De akkers liggen buiten de muur: is een stad helemaal ingesloten, dan komt er geen oogst meer binnen. Van ver kleurt het gewas de grond op dezelfde plek. `scripts/test/akkers.ts` bewaakt dit.
- **Overal bouwen** (`core/lappen.ts`, `simulatie/buurland.ts`): alles waar jouw banier wappert is bouwgrond. Rond een bouwplaats komt een lap fijne grond van 768 m, zodat funderingen en akkers daar net zo netjes liggen als in de stad. Wat je in een provincie bouwt gaat mee als die van eigenaar wisselt.
- **Legers en vloten** (`simulatie/veldtocht.ts`, `render/legers.ts`): ze kamperen bij een stad, liggen voor anker en trekken zichtbaar over de weg of over zee. Schuift een kamp op, dan loopt het leger erheen. Tik een leger aan en tik of klik rechts op een stad, streek of zee om het te sturen.
- **Slagen** krijgen een `Toneel`: opstelling, richting en doel in het echte landschap. Een beleg speelt rond de muren van die stad, een landing op het strand van die provincie, een zeeslag bij de ankerplaats.
- **Aansluitingen.** Rijkswegen beginnen waar een straat van de stad echt de rand van het speelveld raakt, ze volgen het land en worden erin uitgevlakt. `scripts/test/land.ts` bewaakt dat er geen sprong in de grond, geen los wegeinde en geen klif langs een pad is.
- **Grond zonder patroon** (`render/shaders.ts`). Eén grote vlekkenkaart ligt over 41 km en herhaalt zich dus nergens in het rijk: droog, licht, tint en waar sneeuw blijft liggen. De fijne ruis komt uit twee gedraaide lagen met maten die nooit op elkaar uitkomen. Sneeuw smelt eerst op zuidhellingen en op lage, open grond, en elke plek doet dat op zijn eigen moment.
- **Beeld** (`render/wijd.ts`): ver land gebruikt een grover raster en vlakke blokken voor huizen; pas dichtbij verschijnen de echte gebouwen.
- **Oude spellen** houden het land waarmee ze begonnen (`land: 1` in het opgeslagen spel); hun kust ligt net buiten het speelveld.

`scripts/test/buren.ts` laat de vorsten acht jaar bouwen en bewaakt dat alles groeit, niets door elkaar of in het water staat en na laden alles op dezelfde plek terugkomt. `scripts/test/wereld.ts` bewaakt dat elke stad droog staat, elk leger op het land en elke vloot op zee is, niemand verspringt en elke slag in het echte landschap wordt beslist.

## De andere vorsten bouwen als jij
**Dezelfde prijs.** Een vorst betaalt voor een kazerne wat wij betalen: hetzelfde goud, hetzelfde hout, steen en ijzer, dezelfde bouwtijd (`stapKost` in `simulatie/bouwplan.ts`). Het goud gaat meteen uit zijn kist. De bouwstof komt met karren uit zijn eigen streken, of hij koopt hem bij tegen de marktprijs. Komt er niets, dan ligt het werk stil. Het stadspaneel laat zien wat er in aanbouw is en waar het op wacht, dus wie zijn aanvoer afsnijdt ziet zijn steden stilvallen.

**Geen vast lijstje.** Drie dingen bepalen wat er komt:
1. **De aanpak van het rijk**: volle schuren, zwaard voorop, dikke muren, volle beurzen, torens naar de hemel of veel volk. Hij past bij het karakter van de vorst en bij wat er in de wereld gebeurt, en verandert om de vijf tot tien jaar.
2. **De rol van de stad**: hofstad, graanstad, grensstad, marktstad, ambachtsstad, bisschopsstad of mijnstad, gekozen op grond, ligging en gevaar.
3. **Wat er nu mist**: volle huizen, te weinig eten, een vijand over de grens.

**Zeven plattegronden** (`simulatie/stadsvormen.ts`): een ronde vestingstad, rechte straten, stralen, een stad langs de doorgaande weg, een oude stad met kronkelstraten, een marktstad rond een plein en een stad met de burcht aan de rand. Elk met eigen maten en bochten. Buren hebben nooit dezelfde. Het land telt mee: in de bergen eerder kronkelstraten. Passen er geen huizen meer bij, dan groeit de stad alleen nog omhoog.

**Straten die ze zelf uitzetten** (`simulatie/uitleg.ts`). Is de eerste plattegrond vol, dan loopt een landmeter het stadje na zoals het er dan bij ligt. Hij zoekt waar nog een straat past waar mensen aan kunnen wonen, sluit die aan op wat er al ligt en laat er kavels langs uitzetten. De volgorde is logisch:
1. **Wonen binnen de muur**, zolang daar plek is.
2. **Daarna voor de poort**, langs de weg het land in.
3. **Grondstoffen buiten de muur**: houthakkers bij het bos, groeven en mijnen waar steen en ijzer in de grond zitten, schaapskooien op het gras, elk met een eigen karrenspoor naar de stad.

Hetzelfde stadje geeft altijd dezelfde straten, dus ook hiervan hoeft alleen het rijtje stappen bewaard te worden. `scripts/test/vormen.ts` laat elke plattegrond volledig doorgroeien en keurt of de huizen eerst binnen de muur staan, de grondstoffen erbuiten, en of elke nieuwe straat op de stad aansluit.

**Kunde** kies je bij een nieuw spel en onder Instellingen, voor alle rijken samen of per rijk. Ze staat los van hoe graag ze vechten.
| Kunde | Wat er verschilt | Bouwstappen in acht jaar (gemiddeld over drie landschappen) |
|---|---|---|
| Rustig | Een vijfde minder inkomen en bouwstof, spaart niet, kiest vaak verkeerd | 1.440 |
| Gewoon | Alles gelijk aan ons | 2.460 |
| Kundig | Zelfde inkomen, anderhalf keer zoveel handen in bos en groeve, meer bouwplaatsen tegelijk, weinig fouten | 3.050 |
| Meester | Twee vijfde meer inkomen, dubbel zoveel bouwstof, bijna geen fouten | 3.770 |

Bij Gewoon is alles gelijk aan ons; Kundig en Meester krijgen er dus ook echt iets bij, en dat staat er in het spel gewoon bij. `scripts/test/aanpak.ts <regels|verschil|tempo>` bewaakt de prijzen, de verschillen tussen steden en rijken en de volgorde van de standen; `scripts/test/vormen.ts` keurt elke plattegrond.

## Het levende rijk
Alles wat op de landkaart staat hangt economisch, politiek en militair aan elkaar. Drie bestanden, elk met één taak: `simulatie/handel.ts`, `simulatie/staatkunde.ts` en `simulatie/proviand.ts`.

**Handel.** Elke provincie maakt wat haar grond geeft, eet elke maand en heeft een eigen voorraad van tien waren. Wat ontbreekt bestelt ze waar het over is. Dat komt met een karavaan over de rijksweg of een koopvaarder over zee en rivier, en is dus een echte wagen of een echt schip dat je kunt volgen.
- Belasting reist mee: goud telt pas als de wagen binnen is. Verdragspartners sturen kooplui naar jouw markt.
- Een grens gaat dicht door oorlog, een embargo of kwaad bloed, een weg door een beleg, een vaarroute door een brug die voor dat huis dicht blijft. Wagens en schepen zoeken een andere route of keren om. Wie bij een embargo al onderweg was, komt er ook niet meer in: de lading gaat mee terug en niemand verdient eraan.
- Een halfvolle wagen blijft staan, behalve als er graan nodig is. Zo rijden er zo'n negentig tot honderd wagens tegelijk door het hele rijk (het plafond van 200 wordt niet gehaald). Goederen gaan pas van de voorraad af als de wagen echt vertrekt.
- Vijandelijke legers en vloten langs de route roven wat voorbijkomt. Ligt er een leger van de eigenaar naast, dan durven ze niet. In onrustige streken doen struikrovers hetzelfde.

**Politiek.** Onrust en banden zijn nooit een los getal. Ze kruipen elke maand naar een som van redenen, en die redenen staan in het paneel: belasting, te weinig eten, lege markt, garnizoen, vorige vorst, oorlogsmoeheid, handel die een huis aan ons verdient.
- Per streek kies je lichte, gewone of zware belasting.
- Loopt onrust boven 60, dan kunnen boeren naar de wapens grijpen. Ze verzamelen zich een maand buiten de stad en trekken dan op. Winnen ze, dan wordt de streek vrij; je kunt haar heroveren of je met geld verzoenen. Dat overkomt de andere vorsten ook.
- Een huis dat goed aan onze markt verdient valt ons minder snel aan. Een embargo raakt hun kist, en onze markt.

**Leger.** Een leger heeft proviand bij zich voor hooguit vier maanden, een vloot voor zes. In eigen streken eet het mee uit de schuren, in vijandelijk land plundert het, verder leeft het van proviandwagens. Zodra er minder dan 2,4 maand eten over is, vertrekt de eerste wagen; is de weg lang, dan volgt er elke maand een, tot er genoeg onderweg is om de reis te overbruggen. Is het op, dan zakt de moed en lopen er mannen weg. Een leger is dus te verslaan door zijn weg af te snijden.

**Zichtbaar.** De landkaart heeft vijf lagen: rijken, handel, eten, trouw en banden. Tik op een wagen of schip, op de kaart of in de wereld, en je ziet lading, herkomst, bestemming en hoe lang nog. Met één knop laat je hem onderscheppen of bewaken. Rijdt hij door het land van een vorst met wie je vrede hebt, dan wacht je leger hem op bij de laatste plek waar het mag komen.

`scripts/test/leef.ts` bewaakt dit: belasting telt pas bij aankomst, een vijand langs de weg rooft een wagen en eigen troepen ernaast beschermen hem, een embargo sluit de grens, belasting en honger sturen de onrust, een opstand is een echt leger, een afgesneden leger lijdt honger, en zeven jaar vrij spel loopt nergens uit de hand. `scripts/test/leefproef.ts <dorp|stad> <zaad> <jaren>` drukt de cijfers af om de balans bij te stellen. Hooguit 80 ritten tegelijk plus 30 voor legers en kooplui.

## Rivier en losse eenheden
- **Varen op de rivier.** Vloten en koopvaarders varen van zee de rivier op, langs de havens. Bruggen halen het val op zodra een schip aankomt en sluiten daarna; voetgangers en legers wachten. Een vijandelijke brug blijft dicht tot de bemanning zich erdoor hakt. `scripts/test/rivier.ts` bewaakt dat elk schip in het water blijft en langs de oever kan landen.
- **Elke eenheid los.** Klik één soldaat of schip, dubbelklik voor alles van die soort in beeld, sleep een kader met shift, bewaar groepen met Ctrl en een cijfer. Rechts slepen trekt een slaglinie. Wie een eigen bevel krijgt maakt zich los van het leger; Verzamelen roept iedereen terug. Op een telefoon staan soorten als knoppen en zet je met één knop slagveldbesturing aan. Regels in `simulatie/oorlog.ts`, bewaakt door `scripts/test/los.ts`.

## Bewoners: werk, loon, huur, ziekte en humeur
**Eén maat voor elk huis.** In een huis wonen meer gezinnen onder één dak (`DICHT` = 3 haardsteden): gemiddeld 26 tot 35 mensen. Dat geldt voor onze hoofdstad, onze andere stadjes en de steden van andere vorsten. Een vorst heeft dus precies zoveel volk als er huizen staan. Voor 10.000 inwoners zijn ongeveer 300 tot 365 huizen nodig. Werkplaatsen, voorzieningen en verbruik rekenen per haardstede, zodat een stad met minder huizen evenveel werk en voedsel nodig heeft als eerst. De plaatskaart toont huizen en mensen per huis. Zoekt meer dan een kwart van de mensen werk, dan komen er steeds minder nieuwe gezinnen; een stad groeit dus alleen door met werkplaatsen.

Alles staat in `simulatie/huishouden.ts`. Elk gezin (een huis) rekent één keer per maand af; elke inwoner komt elke 60 tellen langs voor werk, ziekte en humeur.

**De kring.** Werk geeft loon. Van het loon gaan eerst eten, brandhout en kruiden af, dan belasting en huur, en wat overblijft is spaargeld. Komt een gezin tekort, dan loopt de huurschuld op. Schuld en honger drukken het humeur en de gezondheid, wie zwak is wordt eerder ziek, en wie ziek is verdient niets. Een zieke ploeg levert ook minder, dus een griepgolf is te merken in de voorraad.

- **Loon** hangt af van het beroep, kennis, humeur en gezondheid. Thuis werken, moestuin en klussen (in de oogst meer dan in de winter) vullen aan. Wie werk zoekt weegt loon tegen afstand en gevaar; zijn de schuren leeg, dan trekt het voedselwerk.
- **Huur** hangt af van het soort huis, de buurt en hoeveel kamers het gezin gebruikt. Rijke gezinnen kopen hun huis en betalen alleen nog grondrente. Bij een schuld van zeven maanden moet een gezin eruit: naar een kleiner huis, of de stad uit.
- **Ziekten** hebben elk een oorzaak: koorts gaat van huis tot huis, buikloop komt van vuil water, longziekte van kou in de winter, gewond raak je in mijn en groeve, uitgeput van te weinig eten, en de pest. Een hospitaal verkort ze. Met de techniek Gilden krijgt een zieke half loon.
- **Humeur** is een som van redenen met een naam. Paneel en simulatie gebruiken dezelfde functie, dus wat je leest is wat er gebeurt.
- **Besluiten** (Bevolking, tab Wonen en Werk): huren laag, gewoon of hoog; schuld kwijtschelden, geduld of streng; armenzorg geen, brood, of brood en huur; werkdagen kort, gewoon of lang. Elk heeft een prijs. Drie hofbeslissingen (huurstaking, koorts, dagloon) komen vanzelf als het misgaat.

**In beeld.** Bevolking heeft de tabs Overzicht, Werk, Ambten, Wonen, Ziekte en Humeur. Een huis toont het huishoudboekje, een bewoner zijn werk, gezondheid en elke reden van zijn humeur (met een lijn van huis naar werk op de kaart), een werkplek wie er werkt en wie ziek thuis zit. Kaartlagen: huur, werk en ziekte.

`scripts/test/bewoners.ts` bewaakt dit: een gezin zonder werk raakt achter, wordt somber en ziek en moet eruit; armen zijn vaker ziek; zonder waterput meer buikloop; elk besluit doet wat het belooft; en een oud spel laadt gewoon. `scripts/test/volk.mjs` klikt de panelen na op muis en telefoon.

## Levende geschiedenis: een wereld die zichzelf redt
Ook als niemand iets doet, blijft het land in beweging. Vijf andere huizen groeien, drijven handel, vechten, splitsen en krijgen een nieuwe familie op de troon. De oorzaken hangen aan elkaar: oorlog sluit een grens, een dichte grens kost banen, minder werk maakt een stad onrustig, en een onrustige streek loopt bij de eerste wankele troonopvolging weg.

### Waarom de ene stad groot wordt en de andere leegloopt (`levensloop.ts`)
- **Hoe groot een stad kan worden** volgt uit haar plek: een haven aan een drukke route leeft van de handel, een bergstad van erts, een grensstad van soldij en een hofstad van haar vorst. Staan er meer huizen dan de stad kan dragen, dan valt er aan de rand af en toe een leeg.
- **Bloei** loopt van verval tot gouden jaren en beweegt langzaam. Het paneel van een stad noemt de redenen met hun gewicht.
- **De plek verandert**: een haven verzandt, een ader raakt op, een jaarmarkt trekt kooplui, een bos is kaal gekapt. Sommige keren horen bij een eeuw. Het effect houdt een generatie of langer aan.
- **Rampen**: de pest reist mee met de wagens, een stadsbrand legt een wijk in de as, en jaren als 1315, 1433 en 1816 geven in het hele land een slechte oogst.
- **Groeiwijze**: een havenstad of handelsstad groeit als lint langs de weg, een bergstad als dichte kern tegen de burcht, een boerenstad in losse buurten tussen de velden. Zo zien twee steden met evenveel huizen er toch anders uit.

### Wat generaties onthouden (`geheugen.ts`)
- Wie een streek verliest die lang van hem was, houdt 70 jaar een aanspraak. Kinderen en kleinkinderen willen haar terug, en ouderen in de streek praten nog over de vorige heer.
- Wrok en vriendschap tussen huizen gaan over op de erfgenamen en zijn pas na een halve eeuw gehalveerd. Boven de 42 zijn twee huizen erfvijanden.
- Sterft een vorst zonder erfgenaam, dan neemt een andere familie de troon en kan het rijk scheuren. Een gevallen huis kan later terugkeren in een streek die in opstand is.
- Een leenman blijft niet eeuwig trouw. Hoe langer de eed geleden is en hoe zwakker de heer, hoe groter de kans dat hij opzegt.
- Elke stad begint met een stichtingsverhaal en schrijft haar eigen geschiedenis: stadsrechten, een eerste muur of kerk, branden, belegeringen en nieuwe heren. Aan het eind van elk jaar wordt de hele kaart vastgelegd.

### Goede en slechte tijden (`conjunctuur.ts`)
- Kooplui kopen meer of minder naarmate ze **vertrouwen** hebben. Oorlogen, pest, slechte oogsten en vorsten die niet betalen knagen eraan. Zakt het onder 0,44, of gaat een vorst bankroet als het al wankelt, dan begint een handelscrisis. Daarna duurt het minstens elf jaar (na een bankroet vijf) voor er een nieuwe kan komen.
- **Legers kosten goud.** Wie langer vecht dan hij kan betalen leent, en wie niets meer kan lenen gaat bankroet. Zijn handelspartners verliezen mee. In vrede houdt een vorst daarom een kleiner leger aan (72%).
- **Werk** komt van werkplaatsen, boerderijen, havens en markten, en van de vraag. Bij het begin heeft bijna iedereen werk; wat een stad tekortkomt telt pas in de jaren erna mee.
- **Afhankelijkheid**: sluit een grote afnemer zijn grens, dan valt dat deel van de handel stil tot de kooplui na een jaar of drie andere wegen hebben gevonden.
- **Rijk en slecht bewaakt**: hoe meer mensen er op één soldaat leunen, vergeleken met de andere rijken, hoe aantrekkelijker een rijk wordt als doelwit. Een rustige speler met een kleine krijgsmacht krijgt zo ongeveer eens per zeven jaar een eis.

### Terrein, vermoeidheid en karakter (`veldgrond.ts`)
- **Hoger staan** geeft meer kracht en dekking, **achter water** telt 1,6 keer, een bos remt ruiters en schutters. Samen maakt dat een plek hooguit 2,5 keer zo sterk. De knop "Zoek goede grond" stuurt een leger naar de beste plek in de buurt; andere vorsten doen dat ook als ze tegen een sterker leger staan.
- **Vermoeidheid** loopt op door marcheren, belegeren en vechten, sneller in de winter en in de bergen. Een uitgeput leger slaat tot een derde zwakker. Rust in eigen land helpt het snelst.
- **Karakter**: de samenstelling maakt er een ridderleger, schuttersleger, muur van speren, snelle ruiterij of belegeringsleger van, elk met iets waar het goed en slecht tegen is. Wie vaker wint dan verliest krijgt een erenaam.
- **Overtocht**: voor een landing laden ze de ruimen vol en onderweg gaan ze op rantsoen, zodat een leger heelhuids aankomt.

### Burgers op de muur (`landweer.ts`)
Achter een palissade, muur of burcht kun je in oorlog vrijwilligers oproepen, hooguit 4,5% van de bewoners en nooit meer dan 640. Ze komen in een paar maanden bijeen, werken zolang niet, en wie valt komt niet terug. Duurt het te lang, dan balen de gezinnen. Andere steden hebben hetzelfde: achter steen vecht een groter deel mee dan achter hout, en alleen voor een heer die ze willen.

### De wereldkroniek
De kaartlaag "Vroeger" toont de grenzen, steden en vorsten van elk jaar, met een grafiek van de bevolking per rijk als tijdbalk. Slepen, de pijltjestoetsen of de afspeelknop laten de jaren voorbijgaan; een tik op een streek opent haar eigen geschiedenis. Economie heeft een tabblad "Tijden" met het vertrouwen en de redenen.

### Gemeten: 200 jaar zonder speler
| | zaad 7 | zaad 42 | zaad 103 | zaad 21 |
|---|---|---|---|---|
| Streek kreeg een andere heer | 31 keer | 36 | 71 | 27 |
| Ergens oorlog tussen vorsten | 54% van de maanden | 43% | 24% | 36% |
| Inwoners 1254 en 1454 | 17.000 en 101.000 | 17.000 en 103.000 | 18.000 en 108.000 | 17.000 en 108.000 |
| Kleinste en grootste stad in huizen | 25 en 139 | 22 en 177 | 31 en 142 | 22 en 170 |
| Streken per huis in 1454 | 8/10/2/2/1 | 1/1/5/9/7 | 10/4/1/1/6 | 1/3/8/10/1 |
| Zonder werk, gemiddeld per twintig jaar | 1,4 tot 4,6% | 1,5 tot 5,0% | 0,3 tot 4,7% | 1,4 tot 4,8% |

Geen enkel huis slokt het land op, en het is niet steeds hetzelfde rijk dat bovenaan staat (Lysoord, twee keer Oostmark en Valmeren). In de slechtste jaren heeft ruim een kwart van de steden meer dan 8% werklozen. Op een gewone computer duurt zo'n wereld van 200 jaar zonder beeld ongeveer twee minuten.

`scripts/test/eeuwen.ts` bewaakt dit: vier werelden van 62 jaar, de regels apart, en bewaren en laden. `scripts/test/kroniek.mjs` test de kaart, de tijdbalk en de panelen in een echte browser.

## De hoofdstad leeft naar dezelfde regels
Andere steden groeien, krimpen en vergeten. Onze eigen stad deed dat niet: ze groeide elk jaar door tot het maximum, een oorlog was thuis niet te merken en een volle schatkist lokte niemand. Deze regels trekken dat gelijk. Ze voegen weinig nieuws toe, ze verbinden vooral wat er al was.

### Hoeveel mensen de stad kan dragen (`stadslot.ts`)
- Een som in mensen, regel voor regel te lezen bij Bevolking, blad **Stad**: de eeuw, eigen akkers en vis, provincies (rustige provincies sturen meer), haven en handel, schoon water en hospitalen, een dichte muur. Slib, een blokkade, een crisis en een belegering gaan eraf.
- Vanaf 84% trekt de stad minder mensen, vanaf 106% niemand meer. Een overvolle stad wordt sneller ziek en mopperiger. De raadsheer zegt wat helpt.
- **De haven slibt dicht**, sneller bij veel verkeer. Helemaal dicht levert ze de helft minder op. Baggeren helpt een jaar of acht, een nieuwe vaargeul met kade een generatie.
- **Een wijkbrand** pakt met de wind mee tot veertig gebouwen (zie *Brand, sloop en herstel*). De kans hangt af van de drukte, de zomer, putten, de wacht en waar de huizen van gemaakt zijn. Twee maanden later kies je hoe het wordt opgebouwd: steen en pannen, brede straten, of zoals het was.
- **Slechte tijden komen binnen.** In een handelscrisis verdwijnt tot een derde van het werk in ambacht en handel. Werkverschaffing, lagere lasten voor de gilden, of wachten.
- **Een misoogst** van het land is ook onze misoogst: graan kopen, een vaste broodprijs, of teren op de schuren.

### Wat een oorlog thuis doet (`thuisfront.ts`)
- **Oorlogsmoeheid** kruipt naar een som van redenen: hoe lang het al duurt, gesneuvelden op de duizend inwoners, verloren land, een dichte haven, lege schuren. Een zege, een aanval op ons, de kerk en feesten halen er weer iets af.
- Een moe volk is minder tevreden, leidt trager op, maakt ons zwakker aan de onderhandelingstafel en laat op den duur ook de soldaten in vreemd land de moed verliezen. Vanaf 46 vraagt het volk om vrede. Een belofte helpt meteen, maar een gebroken woord blijft drie jaar hangen.
- **Een blokkade** legt haven, visserij en compagnie grotendeels stil, en zet dus ook mensen zonder werk.
- **Vluchtelingen** uit gevallen steden staan met karren voor de poort: binnenlaten, een kamp buiten de muur (te zien in de wereld), of de poort dicht houden.

### Wie rijk en zwak is krijgt bezoek
Een schatkist die ver boven de gewone uitgaven ligt weegt mee in wat andere vorsten willen (`Raad.kist`), en een rijke buur wekt jaloezie in de relatie. Wie spaart moet zich dus ook verdedigen. Gemeten met een speler die zeven tot acht jaar niets doet met een rijke stad:

| Tegenstand | Ultimatum en oorlog | Provincies kwijt |
|---|---|---|
| Vreedzaam (zaad 21) | geen | 0 |
| Gewoon (zaad 7, 42, 103) | elk één ultimatum en één oorlog | 2 |
| Meedogenloos (zaad 42) | twee ultimatums en twee oorlogen | 2, met een uitgeput volk en een overvolle stad |

Een speler die bouwt groeit in acht jaar van 78.000 naar 112.000 tot 116.000 inwoners en ziet de groei daarna afvlakken; met weinig provincies eerder dan met veel.

### Veroveren in een beter tempo
- **Wegen van eigen of bevriend land**: een kwart sneller, en half zo vermoeiend. Een leger komt niet meer uitgeput aan bij de buren.
- **IJlmars** (knop op de legerkaart): een derde sneller, maar bijna twee keer zo vermoeiend, en niet met belegeringstuig. Andere vorsten gebruiken hem om een belegerde stad te ontzetten.
- **Het lot van een veroverde stad**: oude rechten bevestigen (minder onrust, lichte belasting), een bezetting achterlaten (tachtig man op de muur), of laten plunderen (goud en moed, en iedereen onthoudt het).

`scripts/test/thuisfront.ts` test oorlog, stad, brand, mars en bewaren en laden.

## Opleiden, ambten en legers met een eigen wil
Het voorbeeld is Age of Empires, maar dan met een bevolking die echt bestaat. Een rekruut is geen los poppetje uit een gebouw: hij heeft een naam, een huis en werk dat blijft liggen.

**Elk gebouw leidt zelf op** (`simulatie/leerplaats.ts`, `core/eenheden.ts`). Kies een kazerne, schietbaan, stal, werkplaats, werf, burcht, kapel of kerk en bestel daar. Elk gebouw heeft een eigen rij en een eigen tempo; ook gebouwen buiten de hoofdstad doen mee.
- De mensen komen uit de stad: eerst wie geen werk heeft, dan wie het makkelijkst gemist kan worden, boeren het laatst. Ze lopen elke dag van huis naar de les. Je ziet hun namen in het paneel en hun lege plek in het bedrijf.
- **Verzamelpunt.** Rechtsklik met het gebouw gekozen (op een telefoon: Kies een plek). Verse troepen lopen daarheen, of sluiten zelf aan bij het leger dat je aanwijst.
- **Blijf opleiden** begint een nieuwe groep zodra de rij leeg is en er genoeg goud over is.
- Een deel van de soldij gaat naar het gezin. Sneuvelt iemand, dan rouwt het gezin en daalt het humeur in dat huis; zwaait hij af, dan komt hij terug naar huis en zoekt weer werk.

**Ambten** (`core/ambten.ts`, `simulatie/ambten.ts`). Uit kerk, hospitaal, school, markt, raadhuis, werkplaats en burcht komen mensen met een naam: priester, heelmeester, geleerde, koopman, rentmeester, gezant, bouwmeester en aanvoerder. Wat zo iemand doet hangt af van de plek waar je hem neerzet: in de stad, in een streek, aan een vreemd hof of bij een leger. Ze reizen echt over de weg en over zee, worden beter in hun vak, kosten loon, en kunnen gevangen worden genomen, vrijgekocht of verdreven. Andere huizen sturen hun mensen ook naar jou.

**Legers** (`simulatie/oorlog.ts`).
- **Ervaring** hoort bij de mensen: verse rekruten halen het gemiddelde omlaag, een aanvoerder laat ze sneller leren.
- **Houding**: aanvallen, standhouden of mijden. **Patrouille** tussen twee punten, of een **route** met meer punten (Shift en rechtsklik).
- **Blijf op sterkte** vult verliezen vanzelf aan uit het garnizoen, en anders door nieuwe mensen op te leiden.
- **Voorrang** per bedrijf (Bevolking, Werk) bepaalt wie als eerste zijn mensen houdt als er veel onder de wapenen gaan.

**Ware grootte.** Figuren, schepen, vaandels en golven houden op elke zoom dezelfde maat in de wereld. Van ver wordt een leger dus kleiner, en wijst een bord met wapen en aantal het aan. Golven liggen vast aan de zee en schuiven niet mee met de camera.

`scripts/test/leerplaats.ts` bewaakt opleiden, ambten, legers en dat hetzelfde spel hetzelfde verloopt; `scripts/test/leger.mjs muis|vinger opleiden` speelt het na op het scherm.

## De raad van vorsten: plannen, eisen en onderhandelen
In Age of Empires valt een tegenstander aan omdat er een klok afloopt. Hier heeft elke vorst één streven tegelijk, met een reden die je kunt lezen en kunt wegnemen. Staat in `simulatie/raad.ts`; de panelen in `ui/raadpaneel.ts`.

**Streven.** Land, een oud recht, een relikwie, schatting van een rijke stad, een wonder, handel of gewoon rust. Een vorst weegt welvaart, vestingen, de verhouding tussen de legers, de band, oorlogsmoeheid en zijn eigen aard. Hij begint alleen aan een plan waar zijn leger ook echt kan komen.

**Een oorlog in vier stappen.**
1. *Overleg.* Van buiten zie je hooguit een gerucht.
2. *Verzamelen.* De legers trekken echt naar de grens. Moet het over zee, dan bouwt het huis eerst een vloot met ruimte voor zijn soldaten.
3. *Eis.* Een gezant vraagt land of schatting. Je geeft toe, koopt af, betaalt per maand of weigert.
4. *Oorlog*, met het doelwit uit het plan.

In elke stap kan het omslaan: meer soldaten, een betere band of een bondgenoot, en de vorst laat het plan varen. Wat je ervan weet hangt af van je ogen ter plaatse: geruchten, kooplui, of een eigen gezant aan het hof.

**Onderhandelen.** Op tafel liggen provincies, goud, schatting en trouw. Elk punt heeft een prijs, en de ander heeft een ruimte die je met redenen erbij ziet: wie de oorlog wint, wie er moe van is, wie sterker staat. Past de prijs in de ruimte, dan is het een verdrag. In vrede kun je hetzelfde als eis stellen, maar daar kijken alle vorsten je op aan. Een vijand komt zelf ook met een voorstel; zeg je steeds nee en wint hij niets, dan staakt hij de oorlog uit zichzelf.

**Leenmannen** houden hun land, betalen elke maand en vechten mee waar hun heer vecht. Staat de heer zwak, dan zeggen ze op. **Een bond**: wie veel verovert maakt bang, en boven een grens sluiten de anderen zich aaneen. Tegen jou, maar ook tegen een ander, en dan vragen ze jou erbij. **Opstoken**: voor goud laat je de ene vorst de andere aanvallen; komt het uit, dan weet het doelwit wie er betaalde.

**Zij kunnen ook winnen.** Een vreemd wonder dat drie jaar staat, of alle relikwieën twee jaar in één hand, beslist het spel. Je krijgt ruim van tevoren bericht en kunt het tegenhouden.

**Hoe graag ze vechten** kies je bij een nieuw spel en onder Instellingen, ook halverwege en ook per rijk. Hoe goed ze bouwen en verkennen is een aparte keuze (*De andere vorsten bouwen als jij*).
| Stand | Wat je merkt | Eerste eis op zijn vroegst (hoofdstad / dorp) |
|---|---|---|
| Vredig | Ze vallen jou niet aan, elkaar wel | nooit |
| Gewoon | Wie zwak staat krijgt een gezant met eisen | maand 16 / 40 |
| Fel | Een vijfde meer soldaten, kortere aanloop, eerder een bond | maand 9 / 26 |
| Meedogenloos | Twee vijfde meer soldaten, en ze laten geen zwakte liggen | maand 5 / 16 |

**Slimmere legers** (`simulatie/oorlog.ts`). Legers van een huis vallen samen aan in plaats van druppelsgewijs. Ruiters gaan op plundertocht en keren met hun buit terug. Een belegerde stad krijgt ontzet. Restanten sluiten zich aan bij het hoofdleger, en een handvol mannen houdt geen beleg meer vol. Een invasievloot wacht thuis op het leger en kruist niet rond.

**Oorlogseconomie.** Zwaarden, harnassen en paarden zijn echte goederen. De smidse verdeelt haar ijzer over gereedschap en wapens (Economie, Smeden), de stal fokt paarden met graan, en beide gaan mee in de handel. Andere vorsten vullen hun legers ook uit hun eigen voorraad: wie zijn vijand van ijzer en paarden afsnijdt, ziet diens leger trager aansterken.

**Huurlingen** (`simulatie/huurlingen.ts`). Negen vrije compagnieën trekken langs herberg en haven. Ze zijn duur, geoefend en meteen klaar, en hun verlies laat thuis geen huis leeg achter. Betaal je niet, dan vertrekken ze of lopen ze over. Andere vorsten bieden op dezelfde bende.

`scripts/test/raad.ts <plan|tafel|leen|bond|leger|waar|zelfde>` bewaakt de regels; `scripts/test/leger.mjs muis|vinger raad` speelt de panelen na op het scherm.

## Kroon: opdrachten, tijdperken en overwinning
Staat in `simulatie/kroon.ts`; getest in `scripts/test/kroon.ts`.
- **Klik een gebouw, geef een opdracht.** Kazerne, schietbaan, stal, werkplaats en werf tonen bovenaan het paneel wat je er opleidt en wat er in de rij staat. De smidse verbetert wapens, pijlen, pantser en tuig in drie stappen; dat werkt door in de snelle uitslag en op het slagveld.
- **Een tijdperk ingaan is een keuze.** Vijf ontdekkingen maken het mogelijk, daarna betaal je in de burcht goud en grondstoffen. Wie wacht, gaat vanzelf mee als de kalender er is.
- **Stormklok (B).** Iedereen rent naar huis, de poorten sluiten, wachters bezetten de doorgang en de burgerwacht telt ruim dubbel. Het werk ligt zolang stil en de stemming daalt.
- **Vijf relikwieën** liggen verspreid over de provincies en geven 40 goud per maand en aanzien.
- **Vier wegen naar de overwinning:** alles veroveren, een wereldwonder 36 maanden behouden, alle relikwieën 24 maanden bezitten, of in 1830 bovenaan de ranglijst staan. De puntenlijst rechtsonder vergelijkt de huizen.
- **Sneltoetsen:** H burcht, B stormklok, N laatste bericht, punt het volgende bedrijf dat stilstaat (pas na anderhalve maand).

- **De oude kathedraal telt niet.** De hoofdstad begint met een kathedraal; die staat in `Wereld.oudWonder` en telt niet als wereldwonder. Wie zo wil winnen bouwt er zelf een. Doelen waar de hoofdstad bij het begin al aan voldoet vervallen zonder beloning.

## Het hof: familie, opvolging en aanspraken
Alle zes huizen hebben een familie die ouder wordt (`simulatie/dynastie.ts`). Daardoor verandert de politiek vanzelf: een vrome buurman kan een krijgshaftige zoon hebben.
- **Vier kunsten:** bestuur (belasting), krijgskunst (leger), welsprekendheid (banden) en geleerdheid (onderzoek). Wie op de troon zit telt mee voor het hele rijk. Kinderen erven aanleg van beide ouders, en je kiest waarin ze les krijgen tot ze zestien zijn.
- **Trekken** zoals taai, dapper, gul of wreed doen elk iets kleins en staan uitgelegd bij de persoon.
- **Dienen.** Een volwassen familielid kan rentmeester, aanvoerder, gezant of geleerde worden, zonder loon. Het losgeld is hoger en een aanvoerder kan sneuvelen.
- **Trouwen** gebeurt tussen echte mensen met hooguit vijftien jaar verschil. Het spel zegt vooraf wie er verhuist en wat de band wint. Kinderen uit zo'n huwelijk dragen het bloed van beide huizen: dat geeft een aanspraak op de troon als die leeg komt.
- **Opvolging.** Het oudste kind volgt op, of wie je zelf aanwijst. Is de erfgenaam nog een kind, dan regeert een regent en wankelt de troon: onrust in de provincies, leenmannen die de eed weigeren en buren die hun kans ruiken. Een kroningsfeest helpt. Sterft een huis uit, dan kiest de raad een nieuw.
- **Andere vorsten** krijgen bij een nieuwe heerser ook een nieuw karakter (`aard`), en daarmee andere plannen in de raad.
- De eigen vorst sterft niet in de eerste veertig maanden.

## De koers van het rijk
Bij elk nieuw tijdperk kies je één van drie wegen. Dat kan maar één keer en blijft de rest van het spel gelden (`simulatie/koers.ts`).

| Tijdperk | Weg | Goed voor | Kost | Daad |
|---|---|---|---|---|
| Late middeleeuwen | Gilden | werkplaatsen, handel | leger | Jaarmarkt |
| | Ridders | leger, opleiding | belasting | Toernooi |
| | Abdijen | rust, onderzoek | handel | Bedevaart |
| Renaissance | Handelsrijk over zee | handel, kooplui | jaloerse vorsten | Vloot naar het oosten |
| | Staand leger | soldij, leger | tevredenheid | Wapenschouw |
| | Vrije steden | belasting, bouwen | eigenzinnige provincies | Stadsrechten |
| Ontdekkingen | Compagnieën | handel, goud uit verre posten | tevredenheid | Aandelen |
| | Eén geloof | tevredenheid, rust | onderzoek | Zendelingen |
| | De vorst is de staat | belasting, leger | onrust in de provincies | Hofbal |
| Verlichting | Rede | onderzoek, gezondheid | band met vrome vorsten | Encyclopedie |
| | Heerser van de golven | handel, leger en vloot | trager bouwen | Vlootschouw |
| | Stem van het volk | tevredenheid, rust | belasting | Volksraad |
| Vroege industrie | Stoom | werkplaatsen, winning | gezondheid | Wereldtentoonstelling |
| | Wegen en water | handel, bouwen | onderhoud | Nieuwe vaart |
| | Eén volk, één vlag | leger, opleiden | banden met buren | Dienstplicht |

De andere vorsten kiezen ook, naar hun karakter. De hoofdstad begint als rijk van de gilden.

## De standen en de landdag
Vier standen kijken mee over je schouder (`simulatie/standen.ts`). Ze worden wakker als je stad 1.500 inwoners heeft; een hoofdstad begint ermee.
- **Macht.** De kroon, de adel, de kerk, de burgers en de boeren verdelen honderd punten. Provincies en soldaten maken de adel groter, kerken en een kathedraal de kerk, havens, markten, verdragen en de tijd zelf de burgers, boerderijen de boeren. Burcht, aanzien en raadhuis zijn voor de kroon. Boven 26 punten levert het gezag van de kroon extra belasting op, eronder kost het.
- **Gunst** loopt van 0 tot 100 en kruipt elke maand naar waar de redenen samen op uitkomen. Het venster toont elke reden met zijn getal. Een stand die machtig wordt en geen voorrecht heeft, neemt daar geen genoegen mee. Aan een keuze van een eeuw geleden is iedereen gewend: die telt nog voor zes tiende.
- **Wat gunst doet.** Boven 58 helpen ze, onder 42 werken ze tegen, zwaarder naarmate ze machtiger zijn: adel leger en opleiden, kerk rust en tevredenheid, burgers handel en ambacht, boeren oogst en bouwen. Blijft een stand maandenlang woedend, dan komt er verzet: toegeven, betalen of hard optreden.
- **Voorrechten.** Drie per stand, hooguit twee tegelijk. Elk geeft iets, kost iets, en vaak baalt een andere stand. Terugnemen kan alleen als de kroon sterker is, en het wordt onthouden.
- **Vragen.** Een tevreden stand kan iets voor je doen: leenmannen, een bijdrage, een lening met rente, herendiensten.
- **De landdag** komt elke vier jaar bijeen. Elke stand wil iets dat past bij hoe het rijk ervoor staat. Je belooft er één, of niemand iets. Woord houden en woord breken tellen jaren door.

## Verre reizen en posten
Aan de rand van de kaart liggen negen kusten, van de Barnsteenkust (1254) tot het Zuidland (1760). Eerst is er een gerucht, dan een vraagteken op de zeekaart, en pas als er iemand geweest is een naam (`simulatie/verreis.ts`).
- **Uitvaren.** Kies een tot vier schepen, een lading (ruilwaar, geschenken of kanonnen) en een kapitein met een kunde en een karakter. Het kost goud, hout en de lading zelf. Een reis duurt ongeveer tien maanden naar een buurkust en ruim twee jaar naar het Zuidland.
- **Echt in de wereld.** De schepen varen vanaf de kade over zee tot ze de kaart af zijn, en komen daar ook weer terug. Een vijand op die route kan ze nemen. Een blokkade houdt ze buiten.
- **Onderweg** schrijft de kapitein: storm, ziekte, kapers, muiterij, een onbekend eiland. Bij elke keuze staat wat het kost en hoe groot de kans is. Antwoord je niet, dan wacht het schip.
- **Handelsposten.** Wie een band opbouwt mag een post stichten: drie maten, een fort, en drie manieren van omgaan met de mensen die er al woonden. Knijpen levert meer op en eindigt in opstand. Andere huizen stichten ook posten, en twee posten op één kust kopen elkaars waren duurder.
- **Verre waren.** Specerijen, suiker, thee en katoen verkopen op de markt, en rijke huizen kopen ze voor aan tafel: dat brengt goud en tevredenheid. Katoen gaat naar de spinnerijen.
- **Maat.** Reizen en posten samen brengen een havenrijk 13 tot 25% van zijn inkomen. Het is een tweede been, geen goudmijn.

## Voorvallen en de raadsheer
- Naast de vaste hofbrieven zijn er 28 voorvallen die bij hun eeuw horen: een goudmaker, een bank die wil openen, de tulpenjaren, een luchtballon, wevers die machines breken. Ze komen twee tot zes keer per jaar, niet twee keer hetzelfde binnen dertig brieven. Sommige krijgen jaren later een vervolg.
- **De raadsheer** leest dezelfde cijfers als de panelen en zet ze op volgorde: eerst wat haast heeft (honger, schuld, een vorst die troepen verzamelt, een woedende stand), dan wat binnenkort knelt, dan kansen. Elk advies heeft een knop die je er meteen heen brengt. Elke eeuw heeft een eigen raadsheer. In beeld staat alleen het dringendste. Hebben mensen te weinig water, markt of zorg, dan weet hij waar een nieuw gebouw de meeste mensen helpt en zet het daar voor je klaar. Gaat er meer goud naar de markt dan er binnenkomt, dan zegt hij aan welk goed dat ligt.

## Tempo
- **Ontdekkingen zijn goedkoper als je ze kent.** Elk huis dat al een tijdperk verder is, haalt een deel van de prijs af, en een handelspartner of bondgenoot twee keer zoveel, samen hooguit de helft (`Rijk.prijsVan`). Achterlopen haal je zo in, vooroplopen blijft duur.
- **Kennis** komt van wie kan lezen, van scholen, kloosters en andere huizen met boeken, en van ontdekkingsreizen. Elke volgende school van hetzelfde soort voegt minder toe. Het tijdvenster toont waar het vandaan komt.
- **Het hof** heeft drie standen: sober, gewoon en groots. Groots kost een vijfde meer van het vaste inkomen en geeft elke maand aanzien en een tevreden adel; sober spaart hetzelfde bedrag en stoort ze.
- **Koop wat mist.** Wie bijna genoeg heeft voor een gebouw, een reis of een nieuw tijdperk, ziet een knop met wat de kooplui voor de rest vragen en koopt het in één keer (`Markt.koopTekort`).

## Markt
- Elk goed heeft een koers rond 100%. Verkopen drukt hem, kopen duwt hem op, en daarna kruipt hij terug naar wat het goed in het land waard is: schaarste, oorlog en het seizoen (`simulatie/markt.ts`). Veel van één ding maken loont dus steeds minder.
- Hoe groter de stad en hoe meer havens, hoe meer de markt kan hebben voor de prijs zakt.
- Vanzelf handelen stopt onder 42% (niet weggeven) en boven 170% (niet te duur inkopen). Zelf een partij verkopen of kopen kan altijd bij Economie, Markt.
- Steen, hout en ijzer voor de volgende burcht verkopen de kooplui niet vanzelf (`Wereld.bewaard`).

## Schatkist
- **Het hof leeft naar zijn inkomen.** Wat een stad zelf nodig heeft groeit mee: 700 goud per maand plus 130 per duizend inwoners (`Wereld.hofvrij`). Van de vaste inkomsten daarboven (gemiddeld over het laatste halfjaar) gaat een deel naar de hofhouding (`Wereld.hofdeel`): 30% bij een lege kist, tot 90% bij een volle. Ligt er meer dan ruim vier keer het eigen deel van de stad, dan verdwijnt van de rest elke maand een twaalfde aan feesten en leningen (`Wereld.hoflek`). Wie spaart voor een kerk of een burcht merkt er weinig van, wie op zijn goud blijft zitten wel.
- **Een speler die meespeelt.** `scripts/test/speler.ts` legt straten, bouwt, onderzoekt, trouwt en antwoordt op brieven met alleen wat een speler ook kan. `scripts/test/hof.ts spel` speelt zo zes jaar op drie landschappen en bewaakt de groei en de schatkist.
- **Soldij per soort.** Een speerdrager kost een half goud per maand, een ridder bijna vijf, een kraak ruim honderdzestig (`soldij` in `core/eenheden.ts`). Een groot leger is dus een keuze.
- **Maat.** Wie met de hoofdstad begint en niets doet, heeft na twee jaar 19.000 tot 24.000 goud. `scripts/test/schatkist.ts` bewaakt dat, samen met een gezonde start en een dorp dat zich redt.

## Beeld
- Gescande foto's van echte materialen in gecomprimeerde textuurreeksen (KTX2), in twee maten. Alle lagen van één reeks hebben dezelfde kanalen; een iPhone geeft texturen met en zonder doorzichtigheid een ander formaat en kan een gemengde reeks niet laden. `scripts/check-textuur.mjs` keurt dat bij elke test.
- Vangnet: ontbreekt een extra van Ultra, dan start het spel zonder. Wat er gebeurt als het beeld of de pagina tijdens het spelen wegvalt, staat bij Geheugen en storingen.
- Eigen modellen met ingebakken schaduw en drie detailniveaus, getekend als instanties: alle huizen van één soort zijn één tekenopdracht.
- Gebouwen zijn massief. Elk model is rondom dicht: de videokaart tekent geen achterkanten, dus één open vlak is een gat waar je doorheen kijkt. `scripts/check-dicht.mjs` bekijkt elk model op elk detailniveau van 36 kanten en keurt af boven 2% zichtbare achterkant (onderdeel van `npm test`). `--waar` noemt de vlakken die het gat maken.
- Een gebouw lost nooit op voor de camera en is nooit een holle schil. In aanbouw zakt alles boven de bouwhoogte naar die hoogte (`deksel` in `src/render/bieb.ts`): je ziet een plankenvloer op de muren, met een schaduw die meegroeit.
- De camera gaat om gebouwen heen (`ontwijk` in `src/render/camera.ts`). Hij gebruikt een hoogtekaart per model met een steile helling eromheen. Dreigt hij in een huis te komen, dan kantelt hij tot je weer vrij zicht hebt; bij een kasteel draait hij om het dak. Wie je volgt blijft in beeld.
- Een poort is een poortgebouw: anderhalve meter dikke wangen, een gewelfde doorgang van bijna zeven meter, een boog van hardsteen, een valhek van losse staven en twee eiken deuren van twintig centimeter dik. Muren en torens staan op een schuine voet met steunberen.
- Het land herhaalt zich niet. Grasland wisselt tussen verse wei, hooiland en heide, met losse bomen en bosjes ertussen; open plekken in het bos hebben een grillige rand. Elke boerderij verdeelt zijn land op een eigen manier: lange stroken, een groot blok met twee kleinere, of stroken langs de weg. Komt er iets op een akker te staan, dan schikt de akker in. Bossen zijn echte bossen met een rand, open plekken en vakken van één soort en leeftijd.
- Bomen dichtbij als model, verder weg als opname uit 64 richtingen; veraf staan er minder en bredere bomen, zodat het bos even dicht oogt.
- Mensen zijn echte figuren met gezicht, handen, plooien en gewrichten: man, vrouw, kind, monnik, soldaat, edelman en edelvrouw (`bak/mensen.ts`). Hoofddeksel, haar, baard, kleding, huidskleur en wat iemand draagt volgen uit het zaad; één model geeft zo honderden verschillende mensen in dezelfde tekenopdracht.
- **Lopen** (`src/render/mens.ts`): de hiel landt, de voet rolt af en de knie veert mee; heupen en schouders draaien tegen elkaar in, de armen zwaaien uit de elleboog en een rok of mantel volgt later. De pas hoort bij de meters die iemand echt aflegt, dus voeten glijden niet. Wie stilstaat verplaatst zijn gewicht, ademt en kijkt rond.
- **Leven op straat** (`src/simulatie/straat.ts`): mensen draaien en remmen geleidelijk, bekenden maken een praatje en gebaren, sommigen lopen samen op, kinderen spelen tikkertje en op de markt staan kringetjes. `scripts/test/straatleven.ts` meet draaien, glijden en gezelschap.
- **Paarden** zetten in stap hun benen één voor één neer, in draf twee aan twee, met buigende knieën. Elk paard heeft een eigen vacht; trekpaarden dragen een haam en strengen, losse paarden grazen.
- Op Hoog komt daar gloed bij rond zon, ramen, vuur en schittering op het water, plus zachte schaduw in hoeken (`src/render/effect.ts`). Laag en Midden tekenen rechtstreeks en betalen daar niets voor.
- Ultra gaat voor levensecht: schaduw die zachter wordt met de afstand, licht dat van muren en grond terugkaatst, spiegeling van de oever in het water, lichtbundels, echte grassprieten (`src/render/gras.ts`) en fijnere bomen met losse bladeren die alleen dan worden geladen.
- Dicht bij de camera krijgt Ultra een eigen huismodel (`bak/fijn.ts` → `public/bak/fijn.*`, 1.700 tot 15.000 driehoeken): balken die uit het pleister steken, luiken, bloembakken, deurbeslag, lantaarns, banken, klimop, golvende daken met losse pannen, rieten randen en kraagstenen onder de weergang. Het gewone model en het fijne delen hun basisvorm, dus er verspringt niets bij het wisselen. Dat gebeurt op 44 meter (`LF` in `src/render/bieb.ts`), en dichterbij als het toestel het zwaar heeft.
- De natuur op Ultra (`src/render/ondergroei.ts`, `bak/natuur.mjs`): varens, brandnetels, struiken, jonge sparren, stronken, omgevallen stammen, rotsen en takken uit CC0-scans, per vak rond de camera uitgezaaid volgens bos, bosrand, helling, oever en akker. Daarbij hooiland, bloemenvelden, rietkragen, kiezeloevers, zonnevlekken op de bosbodem, onkruid langs muren en akkers met echte voren.
- Achter de huizen staan op Ultra moestuinen, waslijnen, kippenhokken en haardhout (`bak/modellen3.ts`, geplaatst in `src/render/stad.ts`).
- De scherpe texturen (1024 pixels) en de fijne huizen laadt `verfijn()` in `src/render/beeld.ts` na, als het spel al loopt; op Hoog alleen de texturen.
- Lage gouden zon, blauwe nevel, wolkenschaduw, zachte schaduwen, seizoenen en nacht met verlichte ramen.

## Geheugen en storingen
Een telefoon sluit een pagina die te veel geheugen gebruikt zonder waarschuwing en laadt haar opnieuw. Daarom telt geheugen net zo zwaar als snelheid. `node scripts/geheugen.mjs "stand=ultra&speel"` telt alle buffers, texturen en beeldlagen op de videokaart en alles in het werkgeheugen, bij het laden en na een reis langs acht steden van andere volken; `HERLAAD=4` opent steeds een spel opnieuw en laat zien of er iets blijft hangen.

| Ultra, zelfde telefoonbeeld | Eerst | Nu |
|---|---|---|
| geladen | 870 MB | 377 MB |
| na een reis langs acht steden van alle volken | 1014 MB | 559 MB |

- **Modellen staan één keer in het geheugen.** Na het uploaden laat `src/render/bieb.ts` de kopie in het werkgeheugen los; alleen een grove versie blijft voor de camera. Alle instanties van een pakket delen dezelfde buffers.
- **Alleen wat je ziet.** Bouwkunst van een ander volk laadt pas binnen 2100 meter. Fijne huizen laden per pakket als je dichtbij komt; er blijven er hooguit vier in het geheugen (drie op een telefoon) en het pakket dat het langst uit beeld is, gaat als eerste weg.
- **Zuinige schaduwen.** Schaduwkaarten gebruiken 16 bits diepte en op een telefoon een kleinere maat. Op foto's voor en na is geen verschil te zien.
- **Inwoners groeien mee.** De lijsten van `src/core/burgers.ts` beginnen klein en groeien met de stad.

Valt er toch iets weg, dan speel je verder (`src/vangnet.ts`):
- Het spel bewaart elke maand en anders elke 45 seconden, nooit terwijl je vinger op het scherm staat.
- Stopt de videokaart of herstart de telefoon de pagina, dan opent het spel vanzelf weer op dezelfde plek, een stap zuiniger. Gebeurt het binnen twintig minuten vaker dan twee keer, dan gaat de stand één omlaag.
- Elk deel van de spellus is apart beschermd. Gaat er iets mis in de interface of in het beeld, dan lopen de andere delen door en bouwt het spel dat ene deel opnieuw op. De laatste storing staat onderaan bij de instellingen.

Tikken: er is één telling van de vingers op het scherm, in `src/render/camera.ts`. Breekt het toestel een aanraking af (een melding, een veeg vanaf de rand, een tweede hand), dan wist het spel die telling. Knoppen reageren via `src/ui/tik.ts`, ook als hun venster tijdens de tik ververst.

`scripts/test/tikken.mjs`, `tikslag.mjs` en `herstel.mjs` bewaken dit in een echte browser (`npm test -- --scherm`).

## Prestatiebudget
| Stand | Bedoeld voor | Driehoeken in beeld | Tekenopdrachten |
|---|---|---|---|
| Laag | oude telefoon, kantoorlaptop | tot 0,3 miljoen | tot 130 |
| Midden | telefoon of laptop uit het midden- en budgetsegment | tot 0,45 miljoen | tot 130 |
| Hoog | gewone laptop, nieuwe telefoon | tot 1,5 miljoen | tot 250 |
| Ultra | losse videokaart, nieuwe Mac of recente iPhone; alleen als je hem zelf kiest | tot 1,8 miljoen | tot 250 |

Een beeld waarin ook een schaduwkaart ververst, mag op Midden kort tot 0,57 miljoen en 190 opdrachten (straatniveau in de hoofdstad). Gemeten: hooguit 0,51 miljoen en 206 opdrachten, dat laatste alleen als het hele land in beeld is. Laag en Midden gebruiken daarvoor een grover landschap en minder bomen.

Gemeten op zes plekken op straat, gemiddeld: Laag 0,22 miljoen en 102 opdrachten, Midden 0,35 en 110, Hoog 1,04 en 185, Ultra 1,64 en 220. Landschap vormen kost op Midden 2 tot 4 ms per beeld extra.

`node scripts/meet.mjs "stand=midden&vast&speel"` meet dit per camerastand. Verdere maatregelen:
- De scherpte daalt vanzelf tot 60% als beelden te lang duren en komt terug als er ruimte is. Blijft het traag, dan vervalt op Hoog eerst de hoekschaduw, dan gaat het detail omlaag en daarna de stand.
- Bij een stilstaande camera gaan er geen lijsten naar de videokaart; schaduwkaarten worden alleen vernieuwd als het nodig is, nooit twee in één beeld.
- Een slag op Midden toont hooguit 440 figuren en blijft onder 100 opdrachten en 0,43 miljoen driehoeken, ook in je eigen stad. De slagsimulatie kost 1 tot 3 ms per tel.
- De open wereld blijft lichter dan de hoofdstad zelf: op Midden een leger van dichtbij 127 opdrachten en 0,22 miljoen driehoeken, het hele land in beeld 108 en 0,25 miljoen. Een beleg door duizend man van dichtbij kost op Laag 67 opdrachten en 0,09 miljoen driehoeken, op Midden 71 en 0,17 miljoen en op Hoog 156 en 0,74 miljoen; een belegerend leger krijgt daarvoor twee keer zoveel figuren (`DRUK` in `src/render/legers.ts`). Een volgroeide stad van een andere vorst (125 bouwstappen, 93 gebouwen) kost van 300 tot 400 meter 60 tot 70 opdrachten en 0,08 miljoen driehoeken.
- Een stad die groeit wordt hooguit één keer per zes beelden bijgewerkt en alleen als ze in de buurt is; ver weg rekent alleen de simulatie door (gemiddeld 0,03 tot 0,04 ms per tel voor het hele rijk).
- De mist kost één keer een klein raster (vakken van 96 meter) per beeld en één extra texel per beeldpunt; er komen geen tekenopdrachten bij.
- Wagens en schepen onderweg gaan in dezelfde tekenopdrachten als het straatleven. Laag bij de grond vervallen ze voorbij 600 meter, van hoog blijven ze zichtbaar en worden ze iets groter. Hun plek bijhouden kost minder dan 0,05 ms per beeld, de handel van het hele rijk ongeveer 0,1 ms per tel.
- **Een leger dat zijn weg zoekt mag het spel niet laten haperen.** Het zoeken begint aan de moeilijke kant (achter een muur of water), dus het hoeft nooit de halve wereld af. Raakt de gewone weg geen enkel fort, dan zoekt een vorst niet nog eens naar een omweg. Heen en terug is altijd dezelfde weg, wie er ook het eerst naar vroeg. De langste tel in tien jaar oorlog ging daarmee van 48 tot 81 ms naar 28 tot 48 ms; gemiddeld blijft het 0,2 ms.
- De simulatie van een stad met 30.000 inwoners kost ongeveer 1 ms per tel, dus 10 ms per seconde op normale snelheid.
