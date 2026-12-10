import { interpolateRgbBasis } from 'd3-interpolate';
import { defineLayer } from '../types';
import { formatMoney } from '../format';

export default defineLayer({
  id: 'gdp-per-capita',
  name: 'GDP per person',
  shortName: 'GDP per person',
  category: 'economics',
  description:
    'The value of everything a country produces in a year, divided by its population. Adjusted for prices in each country (PPP) and for inflation, so countries and years compare fairly. In international dollars at 2021 prices.',
  source: { name: 'World Bank, World Development Indicators', url: 'https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.KD' },
  dataFile: 'layers/gdp-per-capita.json',
  updateFrequency: 'yearly',
  unit: 'int. $ / person',
  style: 'bars',
  scale: {
    type: 'log',
    domain: [1000, 120000],
    palette: interpolateRgbBasis(['#1f5f4a', '#2fbf71', '#b8f05a', '#fff3a0']),
  },
  higherIsBetter: true,
  format: formatMoney,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
