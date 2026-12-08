# Notes for Claude Code

Sam doesn't hand-code; explain any manual steps in plain, numbered instructions.
The full product plan: "My World: Project Plan" (https://claude.ai/artifact/7QR9wrYK5c8ev5eosdJkuN).

- Free tools and free data only. Only reliable, numbers-based sources. Every layer must show its source and data year.
- Phone performance matters: test at phone size, keep effects behind the quality setting in `src/globe/performance.ts`.
- New layer = `pipeline/layers.config.mjs` entry + `src/layers/<id>/index.ts` (default export `defineLayer({...})`).
  The globe engine (`src/globe/engine.ts`) should not need changes for a new layer.
  Shared colour ramps are in `src/layers/palettes.ts`. Layers with no built data file (per `data/layers/manifest.json`) are hidden.
- Event layers (`kind: 'events'` in the config, `style: 'events'` in the layer) are points at exact places, refreshed every 6 h by refresh-events.yml.
- Flow layers (`kind: 'flows'` in the config, `style: 'flows'` in the layer) are animated arcs between countries.
  Pipeline adapters return `{ flows: [{from, to, year, value}], totals? }`; `buildFlowFile` packs them small.
  `refreshDays` in the config skips slow sources (UN Comtrade: ~100 requests/hour, no key) while still fresh;
  `node pipeline/run.mjs --force` or naming the layer re-fetches. The Refresh data workflow takes the same args.
- Time slider: `src/layers/time.ts` derives a year's view of a layer from its `series` (colour scale stays fixed).
  Set `timeSeries: true`, and `yearTolerance` for survey data measured every few years.
- Country codes: ISO3 as used by Natural Earth `ADM0_A3` (Kosovo = KOS). Aliases live in `pipeline/lib/util.mjs`.
- Pipeline scripts are plain Node ESM with no dependencies. A failing source must never delete existing data.
- The repo is `samclagett/My-world` (capital M). Vite `base` is `./` so the site works at any path.
- No Supabase for now: Sam's free Supabase project slots are full. Saved views use `LocalViewStore`; a future
  store must implement `ViewStore` in `src/features/saved-views/types.ts`.
- Phase 4 (understanding): `data/insights.json` (built by `pipeline/build-insights.mjs` at the end of every
  run) holds each country-level layer's latest value and a ~2000 baseline; compare, progress and why links
  read only that file. Why links come from `layerLinks` in `src/network/network.json` (sign = expected
  direction across countries; checked live with a rank correlation). Progress/planet tabs draw stand-in
  layers on the globe (`progressLayer`, `planetLayer`); threads use `engine.setThreads`.
- Doughnut data: University of Leeds xlsx (read by `pipeline/lib/xlsx.mjs`), also writes `data/doughnut.json`.
