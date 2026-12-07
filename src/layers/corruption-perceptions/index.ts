import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'corruption-perceptions',
  name: 'Clean government (Corruption Perceptions Index)',
  shortName: 'Corruption index',
  category: 'politics',
  description:
    'How corrupt the public sector is seen to be by experts and businesspeople, from 0 (highly corrupt) to 100 (very clean).',
  source: { name: 'Transparency International, via Our World in Data', url: 'https://ourworldindata.org/grapher/ti-corruption-perception-index' },
  dataFile: 'layers/corruption-perceptions.json',
  updateFrequency: 'yearly',
  unit: 'score (0–100)',
  style: 'choropleth',
  scale: { type: 'linear', domain: [10, 90], palette: PALETTES.politics },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
});
