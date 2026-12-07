import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatIndex } from '../format';

export default defineLayer({
  id: 'human-rights-index',
  name: 'Human rights protection',
  shortName: 'Human rights',
  category: 'human-rights',
  description:
    'How well people are free from government violence (torture, political killings) and free to speak, move and worship, from 0 to 1. Scored each year by country experts.',
  source: { name: 'V-Dem Institute, via Our World in Data', url: 'https://ourworldindata.org/grapher/human-rights-index-vdem' },
  dataFile: 'layers/human-rights-index.json',
  updateFrequency: 'yearly',
  unit: 'index (0–1)',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 1], palette: PALETTES.rights },
  higherIsBetter: true,
  format: formatIndex,
  labelTop: 3,
  timeSeries: true,
});
