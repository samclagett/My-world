import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'unemployment',
  name: 'Unemployment',
  shortName: 'Unemployment',
  category: 'economics',
  description:
    'Share of people who want a job and are looking for one, but don\'t have one (modelled estimates from the International Labour Organization).',
  source: { name: 'International Labour Organization (ILO), via World Bank', url: 'https://data.worldbank.org/indicator/SL.UEM.TOTL.ZS' },
  dataFile: 'layers/unemployment.json',
  updateFrequency: 'yearly',
  unit: '% of labour force',
  style: 'choropleth',
  scale: { type: 'sqrt', domain: [0, 25], palette: PALETTES.heat },
  higherIsBetter: false,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
