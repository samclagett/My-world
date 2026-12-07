// One entry per data layer. To add a layer's data: add an entry here and a matching folder in src/layers.
import { owidGrapher, owidCo2, worldBank } from './lib/sources.mjs';

const currentYear = new Date().getUTCFullYear();

export default [
  {
    id: 'co2-per-capita',
    unit: 't CO₂ per person',
    source: {
      name: 'Global Carbon Budget, via Our World in Data',
      url: 'https://github.com/owid/co2-data',
      licence: 'CC BY 4.0',
    },
    fetch: () => owidCo2('co2_per_capita'),
    notes: 'Fossil fuel and industry emissions (excludes land-use change), territorial basis.',
  },
  {
    id: 'population-density',
    unit: 'people per km²',
    source: {
      name: 'UN World Population Prospects, via Our World in Data',
      url: 'https://ourworldindata.org/grapher/population-density',
      licence: 'CC BY 4.0',
    },
    fetch: () => owidGrapher('population-density'),
    // OWID includes UN projections to 2100. We only want estimates up to now.
    maxYear: currentYear - 1,
  },
  {
    id: 'conflict-deaths',
    unit: 'deaths',
    source: {
      name: 'Uppsala Conflict Data Program (UCDP), via Our World in Data',
      url: 'https://ourworldindata.org/grapher/deaths-in-armed-conflicts-by-country',
      licence: 'CC BY 4.0',
    },
    fetch: () => owidGrapher('deaths-in-armed-conflicts-by-country'),
    // The current year is preliminary and only partly covered, so we show the last full year.
    maxYear: currentYear - 1,
    notes: 'Best estimate of combatant and civilian deaths from fighting in state-based, non-state and one-sided violence, by the country where they occurred.',
  },
  {
    id: 'gdp-per-capita',
    unit: 'int. $ per person (PPP, constant 2021 prices)',
    source: {
      name: 'World Bank, World Development Indicators',
      url: 'https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.KD',
      licence: 'CC BY 4.0',
    },
    fetch: () => worldBank('NY.GDP.PCAP.PP.KD'),
  },
];
