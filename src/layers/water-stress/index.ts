import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'water-stress',
  name: 'Water stress',
  shortName: 'Water stress',
  category: 'water-sanitation',
  description:
    'Fresh water taken out each year for farms, industry and homes, as a share of the fresh water nature renews. Above 25% is stressed; above 100% means drawing down rivers and aquifers faster than they refill.',
  source: { name: 'UN Food and Agriculture Organization (FAO AQUASTAT), via World Bank', url: 'https://data.worldbank.org/indicator/ER.H2O.FWST.ZS' },
  dataFile: 'layers/water-stress.json',
  updateFrequency: 'yearly',
  unit: '% of renewable water used',
  style: 'extruded',
  scale: { type: 'log', domain: [1, 200], palette: PALETTES.heat },
  higherIsBetter: false,
  labelTop: 4,
  timeSeries: true,
  gapFill: 'region',
  yearTolerance: 5,
});
