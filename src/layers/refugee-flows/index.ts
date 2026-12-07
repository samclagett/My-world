import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'refugee-flows',
  name: 'Refugee flows: where people fled to',
  shortName: 'Refugee flows',
  category: 'refugees-migration',
  description:
    'Where refugees from each country are living, at the end of each year. Arcs stream from the country people fled to the country sheltering them; brighter, thicker arcs are bigger groups. Includes refugees and others needing international protection (such as Venezuelans abroad). Tap a country to see only its flows.',
  source: { name: 'UN Refugee Agency (UNHCR) Refugee Data Finder', url: 'https://www.unhcr.org/refugee-statistics/' },
  dataFile: 'layers/refugee-flows.json',
  updateFrequency: 'yearly',
  unit: 'people',
  style: 'flows',
  scale: { type: 'log', palette: PALETTES.flowRefugee },
  higherIsBetter: false,
  labelTop: 4,
  timeSeries: true,
  yearTolerance: 0,
  flowText: { out: 'Fled to', in: 'Sheltering people from', verbOut: 'destinations', verbIn: 'origins', valueNoun: 'fled abroad', totalNoun: 'refugees worldwide' },
});
