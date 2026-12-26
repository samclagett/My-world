import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

// No `higherIsBetter`: more victims found can mean more trafficking or better police work, so it isn't good or bad.
export default defineLayer({
  id: 'trafficking-victims',
  name: 'Organised crime: human trafficking victims found',
  shortName: 'Trafficking victims found',
  category: 'organised-crime',
  description:
    'People that police and other authorities identified as victims of human trafficking in a year, for every 100,000 people. Trafficking is one of organised crime’s main trades. This counts victims found, not all victims: a high number often means a country looks harder, and a low one can mean nobody is looking.',
  source: { name: 'UN Office on Drugs and Crime (UNODC), via the UN SDG Global Database', url: 'https://unstats.un.org/sdgs/dataportal' },
  dataFile: 'layers/trafficking-victims.json',
  updateFrequency: 'yearly',
  unit: 'per 100,000 people',
  style: 'choropleth',
  scale: { type: 'sqrt', palette: PALETTES.crime },
  labelTop: 3,
  timeSeries: true,
  yearTolerance: 4,
});
