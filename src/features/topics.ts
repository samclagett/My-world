// Your topics: the issues you care about. They decide which layers the world overview starts with and
// which measures the Progress tab shows first. Kept in this browser (localStorage), like saved views.
import { CATEGORIES, type CategoryId } from '../layers/categories';
import type { LayerDefinition } from '../layers/types';
import { esc } from '../ui/dom';

const KEY = 'myworld.topics';

/** The layer each topic starts with: the clearest single measure of it. */
const HEADLINE: Partial<Record<CategoryId, string>> = {
  now: 'now',
  environment: 'co2-per-capita',
  'biodiversity-oceans': 'red-list-index',
  'water-sanitation': 'safe-drinking-water',
  energy: 'renewable-electricity',
  'hunger-food': 'undernourishment',
  'natural-disasters': 'disaster-alerts',
  'wars-conflict': 'conflict-deaths',
  'refugees-migration': 'refugee-flows',
  economics: 'gdp-per-capita',
  'poverty-wealth': 'extreme-poverty',
  demographics: 'population-density',
  politics: 'electoral-democracy',
  'human-rights': 'human-rights-index',
  'gender-equality': 'women-in-parliament',
  health: 'life-expectancy',
  education: 'school-completion',
  incarceration: 'prison-population',
  'organised-crime': 'homicide-rate',
  'trade-flows': 'trade-flows',
  'environment-vs-welfare': 'social-thresholds',
};

export function loadTopics(): CategoryId[] | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const ids = JSON.parse(raw) as string[];
    return ids.filter((id): id is CategoryId => CATEGORIES.some((c) => c.id === id));
  } catch {
    return null;
  }
}

export function saveTopics(ids: CategoryId[]) {
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* private mode: topics last for this visit */ }
}

/** The layer a topic starts with (its headline layer, or its first available one). */
export function headlineLayer(cat: CategoryId, available: LayerDefinition[]): string | null {
  const own = available.filter((l) => l.category === cat);
  const h = HEADLINE[cat];
  return own.find((l) => l.id === h)?.id ?? own[0]?.id ?? null;
}

/** The topic picker card: every topic that has data, as toggles. */
export function topicPicker(chosen: CategoryId[], available: LayerDefinition[], first: boolean): string {
  const cats = CATEGORIES.filter((c) => available.some((l) => l.category === c.id));
  return `<section class="card topics-card">
    <h3>${first ? 'What do you want to explore?' : 'Your topics'}</h3>
    <p class="desc">${first ? 'Pick a few topics. Each one puts its main measure on the globe, and the Progress tab shows them first. You can change this any time.' : 'Tap to add or remove. Each topic puts its main measure on the globe.'}</p>
    <div class="topic-grid">${cats
      .map((c) => `<button class="topic${chosen.includes(c.id) ? ' on' : ''}" style="--cat:${c.color}" data-action="topic" data-id="${c.id}" aria-pressed="${chosen.includes(c.id)}"><span class="dot"></span>${esc(c.name)}</button>`)
      .join('')}</div>
    <div class="d-btns"><button class="btn" data-action="topics-done">${chosen.length ? 'Done' : first ? 'Skip for now' : 'Done'}</button></div>
  </section>`;
}

/** The slim row of chosen topics at the top of the overview. */
export function topicStrip(chosen: CategoryId[]): string {
  const cats = CATEGORIES.filter((c) => chosen.includes(c.id));
  return `<div class="topic-strip">${cats
    .map((c) => `<span class="chip" style="--cat:${c.color}"><span class="dot"></span>${esc(c.name)}</span>`)
    .join('')}<button class="chip edit" data-action="topics-edit">${cats.length ? 'Edit topics' : '+ Pick your topics'}</button></div>`;
}
