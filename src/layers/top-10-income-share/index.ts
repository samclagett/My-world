import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'top-10-income-share',
  name: 'Income share of the richest 10%',
  shortName: 'Top 10% share',
  category: 'poverty-wealth',
  description:
    'Share of all income (or spending) that goes to the richest tenth of people. If income were shared equally it would be 10%.',
  source: { name: 'World Bank Poverty and Inequality Platform', url: 'https://data.worldbank.org/indicator/SI.DST.10TH.10' },
  dataFile: 'layers/top-10-income-share.json',
  updateFrequency: 'yearly',
  unit: '% of income',
  style: 'choropleth',
  scale: { type: 'linear', domain: [20, 50], palette: PALETTES.gold },
  higherIsBetter: false,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
  yearTolerance: 8,
});
