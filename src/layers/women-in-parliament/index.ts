import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'women-in-parliament',
  name: 'Women in parliament',
  shortName: 'Women MPs',
  category: 'gender-equality',
  description:
    'Share of seats in the national parliament (lower or single house) held by women.',
  source: { name: 'Inter-Parliamentary Union (IPU), via World Bank', url: 'https://data.worldbank.org/indicator/SG.GEN.PARL.ZS' },
  dataFile: 'layers/women-in-parliament.json',
  updateFrequency: 'yearly',
  unit: '% of seats',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 50], palette: PALETTES.gender },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
});
