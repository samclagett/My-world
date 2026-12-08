// The issue network (see network.json): how issues cause and affect each other.
// Category links are the big picture (and the bridge to Synergy in Phase 6); layer links join two data
// layers, so the app can show a country's causes and effects with real numbers and check the pattern in the data.
import network from './network.json';
import type { CategoryId } from '../layers/categories';

export interface NetworkLink { from: CategoryId; to: CategoryId; label: string }

export interface LayerLink {
  from: string;
  to: string;
  /** Expected direction across countries: +1 both rise together, -1 one rises as the other falls. */
  sign: 1 | -1;
  label: string;
  /** 'global': acts on the whole planet (CO₂ → warming), so no country-by-country pattern is expected. */
  scope?: 'global';
}

const links = network.links as NetworkLink[];
export const LAYER_LINKS = network.layerLinks as LayerLink[];

/** Links into and out of a category: its causes and its effects. */
export function relatedCategories(id: CategoryId) {
  return {
    causes: links.filter((l) => l.to === id),
    effects: links.filter((l) => l.from === id),
  };
}

/** Links into and out of a data layer. */
export function layerLinks(id: string) {
  return {
    causes: LAYER_LINKS.filter((l) => l.to === id),
    effects: LAYER_LINKS.filter((l) => l.from === id),
  };
}
