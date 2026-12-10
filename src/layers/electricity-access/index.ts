import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'electricity-access',
  name: 'Access to electricity',
  shortName: 'Electricity access',
  category: 'energy',
  description:
    'Share of people who have electricity at home.',
  source: { name: 'World Bank, IEA, IRENA, UN Statistics Division and WHO (SDG 7 tracking), via World Bank', url: 'https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS' },
  dataFile: 'layers/electricity-access.json',
  updateFrequency: 'yearly',
  unit: '% of people',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 100], palette: PALETTES.energy },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
