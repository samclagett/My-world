// Fetch, clean and write every layer's data file to /data/layers.
// Usage: node pipeline/run.mjs            (all layers; slow sources with refreshDays are skipped while still fresh)
//        node pipeline/run.mjs co2-per-capita gdp-per-capita
//        node pipeline/run.mjs --events     (only the live event layers, run every few hours)
//        node pipeline/run.mjs --force      (also re-fetch slow sources that are still fresh)
// A failing source never deletes the existing file: the app keeps showing the last good data.
import layers from './layers.config.mjs';
import { buildLayerFile, buildEventsFile, buildFlowFile, writeJson, readJson, today } from './lib/util.mjs';
import { countryAt } from './lib/geo.mjs';
import { buildInsights } from './build-insights.mjs';
import { updateEventHistory, updateTradeHistory } from './lib/history.mjs';
import { comtradeImportsYear } from './lib/sources.mjs';

const args = process.argv.slice(2);
const eventsOnly = args.includes('--events');
const force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));
const selected = layers.filter((l) => (only.length ? only.includes(l.id) : !eventsOnly || l.kind === 'events'));
const manifest = (await readJson('layers/manifest.json')) ?? { layers: {} };
let failures = 0;

for (const layer of selected) {
  const t0 = Date.now();
  // Slow sources (thousands of requests) only refresh every few weeks; their data changes once a year anyway.
  const prev = manifest.layers[layer.id];
  if (layer.refreshDays && !force && !only.includes(layer.id) && prev?.ok && prev.updated && Date.now() - Date.parse(prev.updated) < layer.refreshDays * 86_400_000) {
    console.log(`▶ ${layer.id}: still fresh (checked ${prev.updated}), skipped`);
    continue;
  }
  console.log(`▶ ${layer.id}`);
  try {
    const result = await layer.fetch();
    const { meta } = result;
    const source = { ...layer.source, published: meta.published ?? null, citation: meta.citation ?? null };
    const file = layer.kind === 'events'
      ? await buildEventsFile({ id: layer.id, unit: layer.unit, source, events: result.events, notes: layer.notes, minEvents: layer.minEvents, countryAt })
      : layer.kind === 'flows'
        ? buildFlowFile({ id: layer.id, unit: layer.unit, source, flows: result.flows, totals: result.totals, notes: layer.notes, fromYear: layer.fromYear, maxYear: layer.maxYear })
        : buildLayerFile({
      id: layer.id,
      unit: layer.unit,
      source,
      rows: result.rows,
      regions: result.regions,
      maxYear: layer.maxYear,
      fromYear: layer.fromYear,
      notes: layer.notes,
    });
    await writeJson(`layers/${layer.id}.json`, file);
    if (layer.history) console.log(`  history: ${await updateEventHistory(file, layer.history)} days`);
    manifest.layers[layer.id] = { latestYear: file.latestYear, updated: file.updated, countries: file.countries, ok: true };
    console.log(`  ✓ ${file.events ? `${file.events.length} events, ` : ''}${file.flows ? `${Object.keys(file.flows.years).length} years of flows, ` : ''}${file.countries} countries, latest year ${file.latestYear} (${Date.now() - t0}ms)`);
  } catch (err) {
    // A live event source (like GDACS) can be down for a few hours. While its last good data is under a day old,
    // that's only a warning, so the run doesn't fail. If it stays down for over a day, the run fails as before.
    const lastGood = layer.kind === 'events' && prev?.updated ? Date.parse(prev.updated) : NaN;
    const stillFresh = Date.now() - lastGood < 24 * 3_600_000;
    if (!stillFresh) failures++;
    manifest.layers[layer.id] = { ...(manifest.layers[layer.id] ?? {}), ok: false, lastError: String(err.message ?? err), lastAttempt: today() };
    console.error(`  ✗ ${layer.id}: ${err.stack ?? err}`);
    if (stillFresh) console.log(`::warning::${layer.id} couldn't refresh (${err.message ?? err}). Kept its data from ${prev.updated}; the run only fails if this lasts over a day.`);
  }
}

// Past years for the commodity trade layers, whose flows only cover the latest year.
if (!eventsOnly) {
  try {
    const h = await updateTradeHistory(comtradeImportsYear);
    if (h) console.log(`▶ trade history: ${h.years} years, ${h.panel} importers reported every year`);
  } catch (err) { console.log(`::warning::Trade history is incomplete (${err.message ?? err}). The next run asks for the missing years.`); }
}

manifest.generated = today();
await writeJson('layers/manifest.json', manifest);
// The summary file for compare, progress and why links (not needed after an events-only refresh).
if (!eventsOnly) {
  try { await buildInsights(); console.log('▶ insights.json rebuilt'); }
  catch (err) { failures++; console.error(`  ✗ insights: ${err.stack ?? err}`); }
}
if (failures) {
  console.error(`${failures} layer(s) failed. Existing data files were kept.`);
  process.exitCode = 1;
}
