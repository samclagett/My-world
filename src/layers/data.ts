// Loads layer data files and builds scales. Files are cached after the first load.
import { scaleLinear, scaleLog, scaleSqrt } from 'd3-scale';
import type { LayerDefinition, LayerFile, LoadedLayer } from './types';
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
    domain = [quantile(pos, 0.02), quantile(pos, 0.98)];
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

export function loadLayer(def: LayerDefinition): Promise<LoadedLayer> {
  let p = cache.get(def.id);
  if (!p) {
    p = fetch(dataUrl(def.dataFile))
      .then((r) => {
        if (!r.ok) throw new Error(`Couldn't load ${def.name} (${r.status})`);
        return r.json() as Promise<LayerFile>;
      })
      .then((data) => {
        const entries = Object.entries(data.values)
          .map(([iso, [value, year]]) => ({ iso, value, year }))
          .filter((e) => Number.isFinite(e.value));
        const scaleValues = data.events ? data.events.map((e) => e.value) : entries.map((e) => e.value);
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
        };
      });
    p.catch(() => cache.delete(def.id));
    cache.set(def.id, p);
  }
  return p;
}
