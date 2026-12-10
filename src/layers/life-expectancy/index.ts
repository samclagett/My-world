import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'life-expectancy',
  name: 'Life expectancy',
  shortName: 'Life expectancy',
  category: 'health',
  description:
    'How many years a baby born this year would live on average, if death rates stayed as they are now.',
  source: { name: 'UN World Population Prospects, via World Bank', url: 'https://data.worldbank.org/indicator/SP.DYN.LE00.IN' },
  dataFile: 'layers/life-expectancy.json',
  updateFrequency: 'yearly',
  unit: 'years',
  style: 'extruded',
  scale: { type: 'linear', domain: [50, 85], palette: PALETTES.health },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
