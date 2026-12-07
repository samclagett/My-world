// Fetch, clean and write every layer's data file to /data/layers.
// Usage: node pipeline/run.mjs            (all layers)
//        node pipeline/run.mjs co2-per-capita gdp-per-capita
//        node pipeline/run.mjs --events     (only the live event layers, run every few hours)
// A failing source never deletes the existing file: the app keeps showing the last good data.
import layers from './layers.config.mjs';
import { buildLayerFile, buildEventsFile, writeJson, readJson, today } from './lib/util.mjs';
import { countryAt } from './lib/geo.mjs';

const args = process.argv.slice(2);
const eventsOnly = args.includes('--events');
const only = args.filter((a) => !a.startsWith('--'));
const selected = layers.filter((l) => (only.length ? only.includes(l.id) : !eventsOnly || l.kind === 'events'));
const manifest = (await readJson('layers/manifest.json')) ?? { layers: {} };
let failures = 0;

for (const layer of selected) {
  const t0 = Date.now();
  console.log(`▶ ${layer.id}`);
  try {
    const result = await layer.fetch();
    const { meta } = result;
    const source = { ...layer.source, published: meta.published ?? null, citation: meta.citation ?? null };
    const file = layer.kind === 'events'
      ? await buildEventsFile({ id: layer.id, unit: layer.unit, source, events: result.events, notes: layer.notes, minEvents: layer.minEvents, countryAt })
      : buildLayerFile({
      id: layer.id,
      unit: layer.unit,
      source,
      rows: result.rows,
      maxYear: layer.maxYear,
      fromYear: layer.fromYear,
      notes: layer.notes,
    });
    await writeJson(`layers/${layer.id}.json`, file);
    manifest.layers[layer.id] = { latestYear: file.latestYear, updated: file.updated, countries: file.countries, ok: true };
    console.log(`  ✓ ${file.events ? `${file.events.length} events, ` : ''}${file.countries} countries, latest year ${file.latestYear} (${Date.now() - t0}ms)`);
  } catch (err) {
    failures++;
    manifest.layers[layer.id] = { ...(manifest.layers[layer.id] ?? {}), ok: false, lastError: String(err.message ?? err), lastAttempt: today() };
    console.error(`  ✗ ${layer.id}: ${err.stack ?? err}`);
  }
}

manifest.generated = today();
await writeJson('layers/manifest.json', manifest);
if (failures) {
  console.error(`${failures} layer(s) failed. Existing data files were kept.`);
  process.exitCode = 1;
}
