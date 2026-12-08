import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatWhole } from '../format';

export default defineLayer({
  id: 'planetary-boundaries',
  name: 'Planetary boundaries crossed (doughnut)',
  shortName: 'Boundaries crossed',
  category: 'environment-vs-welfare',
  description:
    'How many of 6 planetary boundaries a country crosses, if everyone on Earth used resources the way its people do: CO₂ emissions, phosphorus, nitrogen, land use, ecological footprint and material footprint. The outer ring of the “doughnut”: 0 means living within the planet’s means.',
  source: { name: 'University of Leeds, A Good Life For All (Fanning et al. 2022)', url: 'https://goodlife.leeds.ac.uk/' },
  dataFile: 'layers/planetary-boundaries.json',
  updateFrequency: 'yearly',
  unit: 'of 6 boundaries crossed',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 6], palette: PALETTES.heat },
  higherIsBetter: false,
  format: formatWhole,
  labelTop: 0,
  timeSeries: true,
});
