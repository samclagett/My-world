import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'refugees-hosted',
  name: 'Refugees hosted',
  shortName: 'Refugees hosted',
  category: 'refugees-migration',
  description:
    'Number of refugees living in each country at the end of the year, having fled war or persecution elsewhere. Counts refugees under UNHCR\'s mandate (Palestinian refugees under UNRWA are counted separately and not included).',
  source: { name: 'UN Refugee Agency (UNHCR) Refugee Data Finder', url: 'https://www.unhcr.org/refugee-statistics/' },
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
