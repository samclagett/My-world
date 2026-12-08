import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'deforestation-palm-pulp',
  name: 'Deforestation in palm oil and paper pulp exports',
  shortName: 'Palm & pulp deforestation',
  category: 'trade-flows',
  description:
    'Rainforest cleared for oil palm and pulpwood plantations in Indonesia, traced to the countries that import the palm oil and pulp. Each arc is the hectares of clearing (10-year total) linked to that trade. Tap a country to see its share.',
  source: { name: 'Trase (Stockholm Environment Institute and Global Canopy)', url: 'https://trase.earth/open-data' },
  dataFile: 'layers/deforestation-palm-pulp.json',
  updateFrequency: 'yearly',
  unit: 'hectares',
  style: 'flows',
  scale: { type: 'log', palette: PALETTES.flowForest },
  higherIsBetter: false,
  labelTop: 4,
  timeSeries: true,
  yearTolerance: 0,
  flowText: { out: 'Exports carry', in: 'Imports carry', verbOut: 'buyers', verbIn: 'sources', valueNoun: 'ha of deforestation in its imports', totalNoun: 'ha of deforestation in traded palm oil and pulp' },
});
