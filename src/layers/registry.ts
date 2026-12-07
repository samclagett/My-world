// Finds every layer automatically: any src/layers/<name>/index.ts that default-exports a LayerDefinition.
import type { LayerDefinition } from './types';
import { CATEGORIES, type CategoryId } from './categories';

const modules = import.meta.glob<{ default: LayerDefinition }>('./*/index.ts', { eager: true });

export const LAYERS: LayerDefinition[] = Object.values(modules)
  .map((m) => m.default)
  .filter(Boolean)
  .sort((a, b) => a.name.localeCompare(b.name));

export const LAYERS_BY_ID = new Map(LAYERS.map((l) => [l.id, l]));

// Layers whose data file hasn't been built yet (a new source that hasn't run, or failed on its first run)
// are hidden, so the menu never offers something that can't load. Set at start-up from data/layers/manifest.json.
let available: Set<string> | null = null;
export function setAvailableLayers(ids: Iterable<string>) {
  available = new Set(ids);
}
export function availableLayers(): LayerDefinition[] {
  return available ? LAYERS.filter((l) => available!.has(l.id)) : LAYERS;
}

export function layersByCategory(): { category: (typeof CATEGORIES)[number]; layers: LayerDefinition[] }[] {
  return CATEGORIES.map((category) => ({
    category,
    layers: availableLayers().filter((l) => l.category === (category.id as CategoryId)),
  }));
}
