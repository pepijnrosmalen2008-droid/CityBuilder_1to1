# Arvandor

Middeleeuwse stadsbouwer in de browser: bouw straat voor straat een stad en leid het rijk van 1254 tot 1500. Speelbaar op telefoon, tablet en computer, zonder installatie. Staat los van [Stadbouwer](../web), het moderne spel in `web/`.

```
npm install
npm run dev      # http://localhost:5180
npm test         # simulatie en regels (enkele seconden); met `-- --scherm` ook de bediening in een echte browser
npm run build    # controle van types en opbouw, daarna dist/
```

- [`ONTWERP.md`](ONTWERP.md): spelontwerp, opbouw van de code en het prestatiebudget.
- [`BRONNEN.md`](BRONNEN.md): herkomst en licenties van foto's, iconen en letters.
- Publiceren gaat vanzelf bij een push naar `main` (`.github/workflows/web-pages.yml`), in de map `arvandor/` van de site.

Handige adressen tijdens het ontwikkelen: `?speel` (hoofdstad, zonder menu), `?speel&dorp&seed=11`, `?stand=laag|midden|hoog`, `?vast` (geen automatische kwaliteit), `?kaal` (Hoog zonder lichteffecten, om te vergelijken).
