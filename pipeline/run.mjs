// Fetch, clean and write every layer's data file to /data/layers.
// Usage: node pipeline/run.mjs            (all layers)
//        node pipeline/run.mjs co2-per-capita gdp-per-capita
// A failing source never deletes the existing file: the app keeps showing the last good data.
import layers from './layers.config.mjs';
import { buildLayerFile, writeJson, readJson, today } from './lib/util.mjs';

const only = process.argv.slice(2);
const selected = only.length ? layers.filter((l) => only.includes(l.id)) : layers;
const manifest = (await readJson('layers/manifest.json')) ?? { layers: {} };
let failures = 0;

for (const layer of selected) {
  const t0 = Date.now();
  console.log(`▶ ${layer.id}`);
  try {
    const { rows, meta } = await layer.fetch();
    const file = buildLayerFile({
      id: layer.id,
      unit: layer.unit,
      source: { ...layer.source, published: meta.published ?? null, citation: meta.citation ?? null },
      rows,
      maxYear: layer.maxYear,
      fromYear: layer.fromYear,
      notes: layer.notes,
    });
    await writeJson(`layers/${layer.id}.json`, file);
    manifest.layers[layer.id] = { latestYear: file.latestYear, updated: file.updated, countries: file.countries, ok: true };
    console.log(`  ✓ ${file.countries} countries, latest year ${file.latestYear} (${Date.now() - t0}ms)`);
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
