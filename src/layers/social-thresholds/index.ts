import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatWhole } from '../format';

export default defineLayer({
  id: 'social-thresholds',
  name: 'Social needs met (doughnut)',
  shortName: 'Social needs met',
  category: 'environment-vs-welfare',
  description:
    'How many of 11 basic social needs a country meets: life satisfaction, healthy life, nutrition, sanitation, income, energy, education, social support, democracy, equality and jobs. The inner ring of the “doughnut”: 11 means no one is falling short on any of them.',
  source: { name: 'University of Leeds, A Good Life For All (Fanning et al. 2022)', url: 'https://goodlife.leeds.ac.uk/' },
  dataFile: 'layers/social-thresholds.json',
  updateFrequency: 'yearly',
  unit: 'of 11 needs met',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 11], palette: PALETTES.health },
  higherIsBetter: true,
  format: formatWhole,
  labelTop: 0,
  timeSeries: true,
});
