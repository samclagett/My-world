import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'deforestation-soy-beef',
  name: 'Deforestation in soy and beef exports',
  shortName: 'Soy & beef deforestation',
  category: 'trade-flows',
  description:
    'Forest cleared for soy fields and cattle pasture in Brazil and Argentina, traced to the countries that import the soy and beef. Each arc is the hectares of recent clearing (5-year total) linked to that trade. Tap a country to see where its imports come from.',
  source: { name: 'Trase (Stockholm Environment Institute and Global Canopy)', url: 'https://trase.earth/open-data' },
  dataFile: 'layers/deforestation-soy-beef.json',
  updateFrequency: 'yearly',
  unit: 'hectares',
  style: 'flows',
  scale: { type: 'log', palette: PALETTES.flowForest },
  higherIsBetter: false,
  labelTop: 4,
  timeSeries: true,
  yearTolerance: 0,
  flowText: { out: 'Exports carry', in: 'Imports carry', verbOut: 'buyers', verbIn: 'sources', valueNoun: 'ha of deforestation in its imports', totalNoun: 'ha of deforestation in traded soy and beef' },
});
