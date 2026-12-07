import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'population',
  name: 'Population',
  shortName: 'Population',
  category: 'demographics',
  description:
    'Number of people living in each country, counting everyone regardless of legal status or citizenship.',
  source: { name: 'UN World Population Prospects and national statistics, via World Bank', url: 'https://data.worldbank.org/indicator/SP.POP.TOTL' },
  dataFile: 'layers/population.json',
  updateFrequency: 'yearly',
  unit: 'people',
  style: 'bars',
  scale: { type: 'log', domain: [100000, 1500000000], palette: PALETTES.people },
  showTotal: true,
  labelTop: 4,
  timeSeries: true,
});
