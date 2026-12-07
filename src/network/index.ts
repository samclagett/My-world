// The issue network (see network.json). Phase 4 builds "why" links on top of this.
import network from './network.json';
import type { CategoryId } from '../layers/categories';

export interface NetworkLink { from: CategoryId; to: CategoryId; label: string }

const links = network.links as NetworkLink[];

/** Links into and out of a category: its causes and its effects. */
export function relatedCategories(id: CategoryId) {
  return {
    causes: links.filter((l) => l.to === id),
    effects: links.filter((l) => l.from === id),
  };
}
