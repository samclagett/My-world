# My World

A 3D interactive globe for understanding the state of the world. Stack data layers (environment,
conflict, demographics, economics and more) and watch them as animated infographics on the globe.

**Live site:** https://samclagett.github.io/My-world/ (once GitHub Pages is switched on, see below)

Built with [Globe.gl](https://globe.gl) on [Three.js](https://threejs.org), Vite and TypeScript.
Hosted free on GitHub Pages. Data is refreshed weekly by GitHub Actions. Every layer shows its
source and the year of its data.

## Layers so far

| Layer | Shown as | Source |
| --- | --- | --- |
| CO₂ emissions per person | country colour + height | Global Carbon Budget, via Our World in Data |
| Population density | country colour | UN World Population Prospects, via Our World in Data |
| Deaths in armed conflicts | pulsing hotspots | Uppsala Conflict Data Program (UCDP), via Our World in Data |
| GDP per person (PPP) | glowing towers | World Bank, World Development Indicators |

All four sources are free, need no account, and are licensed CC BY 4.0. Country shapes are from
Natural Earth (public domain). Phases 2 and 3 added many more (open the Layers menu for the full list).

### Crime and slavery

| Layer | What it shows | Source |
| --- | --- | --- |
| Trafficking victims found | victims of human trafficking identified by the authorities, per 100,000 people, by country and year. Not how many there are: finding more can mean looking harder, so it has no good or bad end | UNODC, via the UN SDG Global Database (free to share with credit) |
| Modern slavery | estimated people in forced labour or forced marriage per 1,000 people, 2021. One estimate for each of five world regions, not for each country | ILO, Walk Free and IOM, Global Estimates of Modern Slavery (CC BY 4.0) |

### Flows (animated arcs between countries)

| Layer | What streams | Source | Years |
| --- | --- | --- | --- |
| Refugee flows | people, from the country they fled to the country sheltering them | UNHCR Refugee Data Finder | 1990 to latest |
| Trade in goods | US$, from seller to buyer | IMF International Trade in Goods (IMTS) | 2000 to latest |
| Oil, gas and coal / Metal ore / Grain / Soybean and oil seed trade | US$, from seller to buyer | UN Comtrade (imports as reported by buyers) | latest year |

| Deforestation in soy and beef exports | hectares of forest clearing (5-year total), Brazil → importers | Trase (SEI and Global Canopy) | years both datasets cover |
| Deforestation in palm oil and pulp exports | hectares (10-year total), Indonesia → importers | Trase | years both datasets cover |

Tap a country to see only its flows, with its biggest partners labelled. Refugee and goods-trade
flows follow the time slider. UN Comtrade's free API allows about 100 requests an hour, so the
commodity layers ask the biggest importers first and only refresh every 25 days.

## Using it

- **Layers** button: turn layers on and off. Stack as many as you like. Only one layer can colour
  the countries at a time; if you add a second, the earlier one switches to towers (tap its legend
  to swap them).
- **Tap a country** to fly to it and see its numbers, rank and trend in the sidebar.
- **History chart** (top of every layer's card): tap or drag along it to see any year's statistics. The globe,
  the time slider and the other charts move to that year too. Arrow keys work as well. Live layers show each day
  instead, and the commodity trade layers show yearly imports while their arcs stay on the latest year.
- **Zoom in** and the sidebar shows whichever country is in the middle of the screen.
- **How it connects** (under a country's numbers): each layer's causes and effects from the issue
  network, the country's own number on the linked issue, and whether the pattern holds across every
  country in the data. **Similar places** draws glowing threads to the countries that sit closest on both.
- **Compare** (⇄ next to a country's name): pick a second country to see the two side by side.
- **Progress** tab: how many countries got better or worse on each measure since about 2000. Tap a
  measure to colour the globe by each country's change (green = better). Tap a country for its own list.
- **Planet vs people** tab: doughnut economics. Every country by how many of 11 social needs it meets
  and how many of 6 planetary boundaries it crosses (University of Leeds, Fanning et al. 2022, data to
  2015), with each country's own doughnut, plus a check with the latest data (CO₂ per person against
  life expectancy).
- **Saved views** (in the Layers panel) are stored in this browser. The address bar also always holds
  a link to the current view, so you can bookmark or share it.
- **Visual quality**: Auto turns off the heavier effects (glow, dotted land) on phones and slower
  devices, and drops to battery saver by itself if the frame rate struggles.
- On a phone or iPad: open the site in Safari → Share → **Add to Home Screen** to use it like an app.

## How it's organised

```
src/globe         globe engine, theme, performance mode
src/layers        one folder per layer (definition + style), plus the layer contract and registry
src/ui            layer menu, legends (with source + date), sidebar
src/features      saved views, shareable links, why links, compare, progress, planet vs people
src/network       network.json: how issues cause and affect each other
data              processed data the site loads (written by the pipeline); insights.json sums up
                  every layer in one small file for compare, progress and why links
pipeline          scripts that fetch and clean each source (run by GitHub Actions)
.github/workflows deploy.yml (publish the site) and refresh-data.yml (weekly data update)
```

### Adding a new layer

1. Add an entry to `pipeline/layers.config.mjs` saying where its data comes from.
2. Add a folder `src/layers/<layer-id>/index.ts` that describes it (name, category, source, style,
   colours). The menu, legend, sidebar and globe pick it up automatically.
3. Push. The **Refresh data** workflow fetches the data and commits it; **Deploy** publishes it.

## Running it on your own computer (optional)

You need [Node.js](https://nodejs.org) (LTS). Then:

```
npm install
npm run dev          # opens the site at http://localhost:5173
npm run pipeline     # re-fetch all layer data into /data
npm run build        # production build into /dist
```

## Saved state

Saved views are stored in the browser for now (`src/features/saved-views`). The storage sits behind
a small interface, so it can later point at a database (for example tables in an existing Supabase
project) without changing the rest of the app.
