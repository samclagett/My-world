import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'urban-population',
  name: 'Living in cities',
  shortName: 'Urban share',
  category: 'demographics',
  description:
    'Share of people living in urban areas, as each country defines them.',
  source: { name: 'UN World Urbanization Prospects, via World Bank', url: 'https://data.worldbank.org/indicator/SP.URB.TOTL.IN.ZS' },
  dataFile: 'layers/urban-population.json',
  updateFrequency: 'yearly',
  unit: '% of people',
  style: 'choropleth',
  scale: { type: 'linear', domain: [10, 100], palette: PALETTES.people },
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
