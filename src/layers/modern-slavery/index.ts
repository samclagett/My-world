import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

// One estimate per world region, not per country (see `regions` in ../types).
export default defineLayer({
  id: 'modern-slavery',
  name: 'Modern slavery (estimate by world region)',
  shortName: 'Modern slavery',
  category: 'human-rights',
  description:
    'Estimated people in modern slavery (forced labour or forced marriage) in 2021, for every 1,000 people. These are estimates for five big world regions, not counts, and this source has no separate number for each country.',
  source: { name: 'International Labour Organization (ILO), Walk Free and IOM, Global Estimates of Modern Slavery', url: 'https://www.ilo.org/publications/major-publications/global-estimates-modern-slavery-forced-labour-and-forced-marriage' },
  dataFile: 'layers/modern-slavery.json',
  updateFrequency: 'yearly',
  unit: 'per 1,000 people',
  style: 'choropleth',
  scale: { type: 'linear', domain: [4, 11], palette: PALETTES.slavery },
  higherIsBetter: false,
  format: (v) => v.toFixed(1),
});
