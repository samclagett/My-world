// W2GAFA: What To Give A F*** About. The categories the layer menu is grouped by.
// Order here is the order in the menu. A category with no layers yet shows as "coming soon".
export const CATEGORIES = [
  { id: 'now', name: 'Now: current events', color: '#ff6b6b' },
  { id: 'environment', name: 'Environment', color: '#4ade80' },
  { id: 'biodiversity-oceans', name: 'Biodiversity & Oceans', color: '#22d3ee' },
  { id: 'water-sanitation', name: 'Water & Sanitation', color: '#38bdf8' },
  { id: 'energy', name: 'Energy', color: '#facc15' },
  { id: 'hunger-food', name: 'Hunger & Food', color: '#fb923c' },
  { id: 'natural-disasters', name: 'Natural Disasters', color: '#f97316' },
  { id: 'wars-conflict', name: 'Wars & Conflict', color: '#f43f5e' },
  { id: 'refugees-migration', name: 'Refugees & Migration', color: '#e879f9' },
  { id: 'economics', name: 'Economics', color: '#a3e635' },
  { id: 'poverty-wealth', name: 'Poverty & Wealth', color: '#fbbf24' },
  { id: 'demographics', name: 'Demographics', color: '#818cf8' },
  { id: 'politics', name: 'Politics', color: '#60a5fa' },
  { id: 'human-rights', name: 'Human Rights', color: '#f472b6' },
  { id: 'gender-equality', name: 'Gender Equality', color: '#c084fc' },
  { id: 'health', name: 'Medicine & Health', color: '#2dd4bf' },
  { id: 'education', name: 'Education', color: '#93c5fd' },
  { id: 'homelessness', name: 'Homelessness', color: '#fda4af' },
  { id: 'incarceration', name: 'Incarceration', color: '#cbd5e1' },
  { id: 'organised-crime', name: 'Organised Crime', color: '#ef4444' },
  { id: 'trade-flows', name: 'Trade & Resource Flows', color: '#fcd34d' },
  { id: 'environment-vs-welfare', name: 'Environment vs Human Welfare', color: '#86efac' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];
export type Category = (typeof CATEGORIES)[number];
