import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'undernourishment',
  name: 'Undernourishment',
  shortName: 'Undernourished',
  category: 'hunger-food',
  description:
    'Share of people who don\'t regularly eat enough to lead a normal, active, healthy life. The FAO reports values under 2.5% as 2.5%.',
  source: { name: 'UN Food and Agriculture Organization (FAO), via World Bank', url: 'https://data.worldbank.org/indicator/SN.ITK.DEFC.ZS' },
  dataFile: 'layers/undernourishment.json',
  updateFrequency: 'yearly',
  unit: '% of people',
  style: 'extruded',
  scale: { type: 'sqrt', domain: [2.5, 50], palette: PALETTES.hunger },
  higherIsBetter: false,
  labelTop: 4,
  timeSeries: true,
  gapFill: 'similar',
});
