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

### Flows (animated arcs between countries)

| Layer | What streams | Source | Years |
| --- | --- | --- | --- |
| Refugee flows | people, from the country they fled to the country sheltering them | UNHCR Refugee Data Finder | 1990 to latest |
| Trade in goods | US$, from seller to buyer | IMF International Trade in Goods (IMTS) | 2000 to latest |
| Oil, gas and coal / Metal ore / Grain / Soybean and oil seed trade | US$, from seller to buyer | UN Comtrade (imports as reported by buyers) | latest year |

| Deforestation in soy and beef exports | hectares of forest clearing (5-year total), Brazil and Argentina → importers | Trase (SEI and Global Canopy) | years all three datasets cover |
| Deforestation in palm oil and pulp exports | hectares (10-year total), Indonesia → importers | Trase | years both datasets cover |

Tap a country to see only its flows, with its biggest partners labelled. Refugee and goods-trade
flows follow the time slider. UN Comtrade's free API allows about 100 requests an hour, so the
commodity layers ask the biggest importers first and only refresh every 25 days.

## Using it

- **Layers** button: turn layers on and off. Stack as many as you like. Only one layer can colour
  the countries at a time; if you add a second, the earlier one switches to towers (tap its legend
  to swap them).
- **Tap a country** to fly to it and see its numbers, rank and trend in the sidebar.
- **Zoom in** and the sidebar shows whichever country is in the middle of the screen.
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
src/features      saved views, shareable links (tours, compare etc. come later)
src/network       network.json: how issues cause and affect each other
data              processed data the site loads (written by the pipeline)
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
