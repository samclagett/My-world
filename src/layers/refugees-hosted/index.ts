import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'refugees-hosted',
  name: 'Refugees hosted',
  shortName: 'Refugees hosted',
  category: 'refugees-migration',
  description:
    'Number of refugees living in each country at the end of the year, having fled war or persecution elsewhere. Includes people under UNHCR\'s mandate (and Palestinian refugees under UNRWA).',
  source: { name: 'UN Refugee Agency (UNHCR), via World Bank', url: 'https://data.worldbank.org/indicator/SM.POP.REFG' },
  dataFile: 'layers/refugees-hosted.json',
  updateFrequency: 'yearly',
  unit: 'refugees',
  style: 'bars',
  scale: { type: 'log', domain: [1000, 4000000], palette: PALETTES.refugee },
  minValue: 1000,
  showTotal: true,
  labelTop: 4,
  timeSeries: true,
});
