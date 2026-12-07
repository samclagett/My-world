import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'refugees-origin',
  name: 'Refugees who fled each country',
  shortName: 'Refugees from',
  category: 'refugees-migration',
  description:
    'Number of people from each country living abroad as refugees at the end of the year.',
  source: { name: 'UN Refugee Agency (UNHCR), via World Bank', url: 'https://data.worldbank.org/indicator/SM.POP.REFG.OR' },
  dataFile: 'layers/refugees-origin.json',
  updateFrequency: 'yearly',
  unit: 'refugees',
  style: 'rings',
  scale: { type: 'sqrt', domain: [0, 6000000], palette: PALETTES.refugee },
  higherIsBetter: false,
  minValue: 10000,
  showTotal: true,
  labelTop: 4,
  timeSeries: true,
});
