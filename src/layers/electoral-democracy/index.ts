import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatIndex } from '../format';

export default defineLayer({
  id: 'electoral-democracy',
  name: 'Electoral democracy',
  shortName: 'Democracy',
  category: 'politics',
  description:
    'How democratic a country is, from 0 to 1: free and fair elections, freedom of speech and association, and votes for everyone. Scored each year by hundreds of country experts.',
  source: { name: 'V-Dem Institute, via Our World in Data', url: 'https://ourworldindata.org/grapher/electoral-democracy-index' },
  dataFile: 'layers/electoral-democracy.json',
  updateFrequency: 'yearly',
  unit: 'index (0–1)',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 0.9], palette: PALETTES.politics },
  higherIsBetter: true,
  format: formatIndex,
  labelTop: 3,
  timeSeries: true,
});
