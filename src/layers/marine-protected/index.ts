import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'marine-protected',
  name: 'Protected seas',
  shortName: 'Protected seas',
  category: 'biodiversity-oceans',
  description:
    'Share of a country\'s territorial waters that are marine protected areas. Landlocked countries have no data.',
  source: { name: 'UNEP-WCMC World Database on Protected Areas, via World Bank', url: 'https://data.worldbank.org/indicator/ER.MRN.PTMR.ZS' },
  dataFile: 'layers/marine-protected.json',
  updateFrequency: 'yearly',
  unit: '% of territorial waters',
  style: 'choropleth',
  scale: { type: 'sqrt', domain: [0, 60], palette: PALETTES.ocean },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  yearTolerance: 5,
});
