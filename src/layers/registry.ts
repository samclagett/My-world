// Finds every layer automatically: any src/layers/<name>/index.ts that default-exports a LayerDefinition.
import type { LayerDefinition } from './types';
import { CATEGORIES, type CategoryId } from './categories';

const modules = import.meta.glob<{ default: LayerDefinition }>('./*/index.ts', { eager: true });

export const LAYERS: LayerDefinition[] = Object.values(modules)
  .map((m) => m.default)
  .filter(Boolean)
  .sort((a, b) => a.name.localeCompare(b.name));

export const LAYERS_BY_ID = new Map(LAYERS.map((l) => [l.id, l]));

export function layersByCategory(): { category: (typeof CATEGORIES)[number]; layers: LayerDefinition[] }[] {
  return CATEGORIES.map((category) => ({
    category,
    layers: LAYERS.filter((l) => l.category === (category.id as CategoryId)),
  }));
}
