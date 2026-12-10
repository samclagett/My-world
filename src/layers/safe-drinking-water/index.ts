import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'safe-drinking-water',
  name: 'Safe drinking water',
  shortName: 'Safe water',
  category: 'water-sanitation',
  description:
    'Share of people who have clean drinking water at home, available when needed and free from contamination ("safely managed" water).',
  source: { name: 'WHO/UNICEF Joint Monitoring Programme, via World Bank', url: 'https://data.worldbank.org/indicator/SH.H2O.SMDW.ZS' },
  dataFile: 'layers/safe-drinking-water.json',
  updateFrequency: 'yearly',
  unit: '% of people',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 100], palette: PALETTES.water },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
