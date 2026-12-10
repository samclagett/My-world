import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'women-in-work',
  name: 'Women in the workforce',
  shortName: 'Women working',
  category: 'gender-equality',
  description:
    'Share of women aged 15 and over who work or are looking for work (modelled estimates from the International Labour Organization).',
  source: { name: 'International Labour Organization (ILO), via World Bank', url: 'https://data.worldbank.org/indicator/SL.TLF.CACT.FE.ZS' },
  dataFile: 'layers/women-in-work.json',
  updateFrequency: 'yearly',
  unit: '% of women 15+',
  style: 'choropleth',
  scale: { type: 'linear', domain: [10, 80], palette: PALETTES.gender },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
