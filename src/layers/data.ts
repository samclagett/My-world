// Loads layer data files and builds scales. Files are cached after the first load.
import { scaleLinear, scaleLog, scaleSqrt } from 'd3-scale';
import type { Flow, LayerDefinition, LayerFile, LayerHistory, LoadedLayer } from './types';
import { formatNumber } from './format';

const cache = new Map<string, Promise<LoadedLayer>>();

export function dataUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i];
}

function buildScale(def: LayerDefinition, values: number[]): { t: (v: number) => number; domain: [number, number] } {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const type = def.scale.type;
  let domain: [number, number];
  if (def.scale.domain) domain = def.scale.domain;
  else if (type === 'log') {
    const pos = sorted.filter((v) => v > 0);
    domain = [quantile(pos, 0.02), quantile(pos, def.style === 'flows' ? 0.995 : 0.98)];
  } else domain = [Math.min(0, sorted[0] ?? 0), quantile(sorted, 0.97)];
  if (domain[1] <= domain[0]) domain = [domain[0], domain[0] + 1];

  const s =
    type === 'log'
      ? scaleLog().domain([Math.max(domain[0], 1e-9), domain[1]])
      : type === 'sqrt'
        ? scaleSqrt().domain(domain)
        : scaleLinear().domain(domain);
  s.range([0, 1]).clamp(true);
  return { t: (v: number) => (type === 'log' && v <= 0 ? 0 : s(v)), domain };
}

/** The flows for one year, unpacked, biggest first. */
export function flowsFor(data: LayerFile, year: number): Flow[] | undefined {
  const f = data.flows;
  const packed = f?.years[String(year)];
  if (!f || !packed) return undefined;
  const out: Flow[] = [];
  for (let i = 0; i + 2 < packed.length; i += 3) out.push({ from: f.codes[packed[i]], to: f.codes[packed[i + 1]], value: packed[i + 2] });
  return out.sort((a, b) => b.value - a.value);
}

/** The most recent year at or before `year` (within `tolerance` years) that has flows. */
export function flowYearAtOrBefore(data: LayerFile, year: number, tolerance = Infinity): number | undefined {
  if (!data.flows) return undefined;
  let best: number | undefined;
  for (const y of Object.keys(data.flows.years).map(Number)) if (y <= year && year - y <= tolerance && (best === undefined || y > best)) best = y;
  return best;
}

export function loadLayer(def: LayerDefinition): Promise<LoadedLayer> {
  let p = cache.get(def.id);
  if (!p) {
    // The history chart is an extra: without its file the layer still works.
    const history = def.historyFile
      ? fetch(dataUrl(def.historyFile)).then((r) => (r.ok ? (r.json() as Promise<LayerHistory>) : undefined)).catch(() => undefined)
      : undefined;
    p = fetch(dataUrl(def.dataFile))
      .then((r) => {
        if (!r.ok) throw new Error(`Couldn't load ${def.name} (${r.status})`);
        return r.json() as Promise<LayerFile>;
      })
      .then(async (data) => {
        const entries = Object.entries(data.values)
          .map(([iso, [value, year]]) => ({ iso, value, year }))
          .filter((e) => Number.isFinite(e.value));
        const flowYear = data.flows ? flowYearAtOrBefore(data, data.latestYear) : undefined;
        const flows = flowYear !== undefined ? flowsFor(data, flowYear) : undefined;
        // Flow layers scale by the size of the flows (the biggest few hundred), not by the country totals.
        const scaleValues = data.events
          ? data.events.map((e) => e.value)
          : flows
            ? flows.slice(0, 300).map((f) => f.value)
            : entries.map((e) => e.value);
        const { t, domain } = buildScale(def, scaleValues);
        const ranked = [...entries].sort((a, b) => b.value - a.value);
        const rank = new Map(ranked.map((e, i) => [e.iso, i + 1]));
        return {
          def,
          data,
          t,
          domain,
          color: (v: number) => def.scale.palette(t(v)),
          ranked,
          rank,
          format: def.format ?? formatNumber,
          flows,
          flowYear,
          history: await history,
        };
      });
    p.catch(() => cache.delete(def.id));
    cache.set(def.id, p);
  }
  return p;
}
