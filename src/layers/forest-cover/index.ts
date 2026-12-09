import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'forest-cover',
  name: 'Forest cover',
  shortName: 'Forest cover',
  category: 'environment',
  description:
    'Share of each country\'s land area covered by forest (trees taller than 5 metres on at least half a hectare). Falling numbers mean deforestation.',
  source: { name: 'UN Food and Agriculture Organization (FAO), via World Bank', url: 'https://data.worldbank.org/indicator/AG.LND.FRST.ZS' },
  dataFile: 'layers/forest-cover.json',
  updateFrequency: 'yearly',
  unit: '% of land area',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 80], palette: PALETTES.forest },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'region',
});
