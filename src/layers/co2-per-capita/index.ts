import { interpolateRgbBasis } from 'd3-interpolate';
import { defineLayer } from '../types';

export default defineLayer({
  id: 'co2-per-capita',
  name: 'CO₂ emissions per person',
  shortName: 'CO₂ per person',
  category: 'environment',
  description:
    'Tonnes of carbon dioxide each person emits per year from fossil fuels and industry, on average. Land-use change (like deforestation) is not included.',
  source: { name: 'Global Carbon Budget, via Our World in Data', url: 'https://ourworldindata.org/co2-emissions' },
  dataFile: 'layers/co2-per-capita.json',
  updateFrequency: 'yearly',
  unit: 't CO₂ / person',
  style: 'extruded',
  scale: {
    type: 'sqrt',
    domain: [0, 20],
    palette: interpolateRgbBasis(['#2a1846', '#7a1f5c', '#d8433a', '#ff8a2a', '#ffe27a']),
  },
  higherIsBetter: false,
  labelTop: 4,
  timeSeries: true,
  gapFill: 'similar',
});
