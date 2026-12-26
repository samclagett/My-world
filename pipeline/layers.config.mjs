// One entry per data layer. To add a layer's data: add an entry here and a matching folder in src/layers.
// Event layers (kind: 'events') are points on the map instead of one number per country, and refresh every 6 hours.
// Optional fields: maxYear (drop later years, e.g. projections), fromYear (start of the time series, default 1990),
// refreshDays (slow sources: skip while the last good fetch is younger than this).
// history (event layers): keep a daily count in data/history: 'happened' = by the day it happened, 'current' = what's listed each day.
// Flow layers (kind: 'flows') are amounts moving between countries, drawn as animated arcs.
import { owidGrapher, owidCo2, owidGithub, worldBank, unhcrRefugees, usgsEarthquakes, gdacsEvents, unhcrRefugeeFlows, imfTradeFlows, comtradeFlows, traseDeforestationFlows, leedsDoughnut, nowEvents, unSdg, modernSlaveryEstimates } from './lib/sources.mjs';

const currentYear = new Date().getUTCFullYear();
// For sources that include projections or a partial current year.
const lastFullYear = currentYear - 1;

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

  // ---------- Phase 2 layers (one per line of the W2GAFA list where free, reliable data exists) ----------
  {
    id: 'forest-cover',
    unit: '% of land area',
    source: { name: 'UN Food and Agriculture Organization (FAO), via World Bank', url: 'https://data.worldbank.org/indicator/AG.LND.FRST.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('AG.LND.FRST.ZS'),
  },
  {
    id: 'temperature-anomaly',
    unit: '°C vs 1991–2020',
    source: { name: 'Copernicus Climate Change Service (ERA5), via Our World in Data', url: 'https://ourworldindata.org/grapher/annual-temperature-anomalies', licence: 'CC BY 4.0' },
    fetch: () => owidGrapher('annual-temperature-anomalies'),
    maxYear: lastFullYear,
    fromYear: 1950,
  },
  {
    id: 'protected-land',
    unit: '% of land area',
    source: { name: 'UNEP-WCMC World Database on Protected Areas, via World Bank', url: 'https://data.worldbank.org/indicator/ER.LND.PTLD.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('ER.LND.PTLD.ZS'),
  },
  {
    id: 'marine-protected',
    unit: '% of territorial waters',
    source: { name: 'UNEP-WCMC World Database on Protected Areas, via World Bank', url: 'https://data.worldbank.org/indicator/ER.MRN.PTMR.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('ER.MRN.PTMR.ZS'),
  },
  {
    id: 'red-list-index',
    unit: 'index (0–1)',
    source: { name: 'IUCN Red List and BirdLife International (UN SDG data), via Our World in Data', url: 'https://ourworldindata.org/grapher/red-list-index', licence: 'CC BY 4.0' },
    fetch: () => owidGrapher('red-list-index'),
  },
  {
    id: 'safe-drinking-water',
    unit: '% of people',
    source: { name: 'WHO/UNICEF Joint Monitoring Programme, via World Bank', url: 'https://data.worldbank.org/indicator/SH.H2O.SMDW.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SH.H2O.SMDW.ZS'),
  },
  {
    id: 'safe-sanitation',
    unit: '% of people',
    source: { name: 'WHO/UNICEF Joint Monitoring Programme, via World Bank', url: 'https://data.worldbank.org/indicator/SH.STA.SMSS.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SH.STA.SMSS.ZS'),
  },
  {
    id: 'water-stress',
    unit: '% of renewable water used',
    source: { name: 'UN Food and Agriculture Organization (FAO AQUASTAT), via World Bank', url: 'https://data.worldbank.org/indicator/ER.H2O.FWST.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('ER.H2O.FWST.ZS'),
  },
  {
    id: 'renewable-electricity',
    unit: '% of electricity',
    source: { name: 'Ember and Energy Institute, via Our World in Data', url: 'https://github.com/owid/energy-data', licence: 'CC BY 4.0' },
    fetch: () => owidGithub('energy', 'renewables_share_elec'),
  },
  {
    id: 'electricity-access',
    unit: '% of people',
    source: { name: 'World Bank, IEA, IRENA, UN Statistics Division and WHO (SDG 7 tracking), via World Bank', url: 'https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('EG.ELC.ACCS.ZS'),
  },
  {
    id: 'energy-per-person',
    unit: 'kWh per person',
    source: { name: 'Energy Institute and US EIA, via Our World in Data', url: 'https://github.com/owid/energy-data', licence: 'CC BY 4.0' },
    fetch: () => owidGithub('energy', 'energy_per_capita'),
  },
  {
    id: 'undernourishment',
    unit: '% of people',
    source: { name: 'UN Food and Agriculture Organization (FAO), via World Bank', url: 'https://data.worldbank.org/indicator/SN.ITK.DEFC.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SN.ITK.DEFC.ZS'),
  },
  {
    id: 'child-stunting',
    unit: '% of children under 5',
    source: { name: 'UNICEF, WHO and World Bank Joint Malnutrition Estimates, via World Bank', url: 'https://data.worldbank.org/indicator/SH.STA.STNT.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SH.STA.STNT.ZS'),
  },
  {
    id: 'military-spending',
    unit: '% of GDP',
    source: { name: 'Stockholm International Peace Research Institute (SIPRI), via World Bank', url: 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('MS.MIL.XPND.GD.ZS'),
  },
  {
    id: 'refugees-hosted',
    unit: 'refugees',
    source: { name: 'UN Refugee Agency (UNHCR) Refugee Data Finder', url: 'https://www.unhcr.org/refugee-statistics/', licence: 'CC BY 4.0' },
    fetch: () => unhcrRefugees('asylum'),
    // UNHCR publishes each year's figures mid-way through the next year.
    maxYear: lastFullYear,
  },
  {
    id: 'refugees-origin',
    unit: 'refugees',
    source: { name: 'UN Refugee Agency (UNHCR) Refugee Data Finder', url: 'https://www.unhcr.org/refugee-statistics/', licence: 'CC BY 4.0' },
    fetch: () => unhcrRefugees('origin'),
    // UNHCR publishes each year's figures mid-way through the next year.
    maxYear: lastFullYear,
  },
  {
    id: 'income-inequality',
    unit: 'Gini index (0–100)',
    source: { name: 'World Bank Poverty and Inequality Platform', url: 'https://data.worldbank.org/indicator/SI.POV.GINI', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SI.POV.GINI'),
  },
  {
    id: 'unemployment',
    unit: '% of labour force',
    source: { name: 'International Labour Organization (ILO), via World Bank', url: 'https://data.worldbank.org/indicator/SL.UEM.TOTL.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SL.UEM.TOTL.ZS'),
  },
  {
    id: 'inflation',
    unit: '% a year',
    source: { name: 'International Monetary Fund (IMF), via World Bank', url: 'https://data.worldbank.org/indicator/FP.CPI.TOTL.ZG', licence: 'CC BY 4.0' },
    fetch: () => worldBank('FP.CPI.TOTL.ZG'),
  },
  {
    id: 'extreme-poverty',
    unit: '% of people',
    source: { name: 'World Bank Poverty and Inequality Platform', url: 'https://data.worldbank.org/indicator/SI.POV.DDAY', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SI.POV.DDAY'),
  },
  {
    id: 'top-10-income-share',
    unit: '% of income',
    source: { name: 'World Bank Poverty and Inequality Platform', url: 'https://data.worldbank.org/indicator/SI.DST.10TH.10', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SI.DST.10TH.10'),
  },
  {
    id: 'population',
    unit: 'people',
    source: { name: 'UN World Population Prospects and national statistics, via World Bank', url: 'https://data.worldbank.org/indicator/SP.POP.TOTL', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SP.POP.TOTL'),
  },
  {
    id: 'urban-population',
    unit: '% of people',
    source: { name: 'UN World Urbanization Prospects, via World Bank', url: 'https://data.worldbank.org/indicator/SP.URB.TOTL.IN.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SP.URB.TOTL.IN.ZS'),
  },
  {
    id: 'fertility-rate',
    unit: 'births per woman',
    source: { name: 'UN World Population Prospects, via World Bank', url: 'https://data.worldbank.org/indicator/SP.DYN.TFRT.IN', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SP.DYN.TFRT.IN'),
  },
  {
    id: 'median-age',
    unit: 'years',
    source: { name: 'UN World Population Prospects, via Our World in Data', url: 'https://ourworldindata.org/grapher/median-age', licence: 'CC BY 4.0' },
    fetch: () => owidGrapher('median-age'),
    maxYear: lastFullYear,
  },
  {
    id: 'electoral-democracy',
    unit: 'index (0–1)',
    source: { name: 'V-Dem Institute, via Our World in Data', url: 'https://ourworldindata.org/grapher/electoral-democracy-index', licence: 'CC BY 4.0' },
    fetch: () => owidGrapher('electoral-democracy-index'),
  },
  {
    id: 'corruption-perceptions',
    unit: 'score (0–100)',
    source: { name: 'Transparency International, via Our World in Data', url: 'https://ourworldindata.org/grapher/ti-corruption-perception-index', licence: 'CC BY 4.0' },
    fetch: () => owidGrapher('ti-corruption-perception-index'),
  },
  {
    id: 'human-rights-index',
    unit: 'index (0–1)',
    source: { name: 'V-Dem Institute, via Our World in Data', url: 'https://ourworldindata.org/grapher/human-rights-index-vdem', licence: 'CC BY 4.0' },
    fetch: () => owidGrapher('human-rights-index-vdem'),
  },
  {
    id: 'women-in-parliament',
    unit: '% of seats',
    source: { name: 'Inter-Parliamentary Union (IPU), via World Bank', url: 'https://data.worldbank.org/indicator/SG.GEN.PARL.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SG.GEN.PARL.ZS'),
  },
  {
    id: 'women-in-work',
    unit: '% of women 15+',
    source: { name: 'International Labour Organization (ILO), via World Bank', url: 'https://data.worldbank.org/indicator/SL.TLF.CACT.FE.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SL.TLF.CACT.FE.ZS'),
  },
  {
    id: 'life-expectancy',
    unit: 'years',
    source: { name: 'UN World Population Prospects, via World Bank', url: 'https://data.worldbank.org/indicator/SP.DYN.LE00.IN', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SP.DYN.LE00.IN'),
  },
  {
    id: 'child-mortality',
    unit: 'deaths per 1,000 births',
    source: { name: 'UN Inter-agency Group for Child Mortality Estimation (UNICEF, WHO, World Bank, UN DESA), via World Bank', url: 'https://data.worldbank.org/indicator/SH.DYN.MORT', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SH.DYN.MORT'),
  },
  {
    id: 'maternal-mortality',
    unit: 'per 100,000 births',
    source: { name: 'WHO, UNICEF, UNFPA, World Bank and UN Population Division, via World Bank', url: 'https://data.worldbank.org/indicator/SH.STA.MMRT', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SH.STA.MMRT'),
  },
  {
    id: 'adult-literacy',
    unit: '% of adults',
    source: { name: 'UNESCO Institute for Statistics, via World Bank', url: 'https://data.worldbank.org/indicator/SE.ADT.LITR.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SE.ADT.LITR.ZS'),
  },
  {
    id: 'school-completion',
    unit: '% of children',
    source: { name: 'UNESCO Institute for Statistics, via World Bank', url: 'https://data.worldbank.org/indicator/SE.SEC.CMPT.LO.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('SE.SEC.CMPT.LO.ZS'),
  },
  {
    id: 'prison-population',
    unit: 'per 100,000 people',
    source: { name: 'World Prison Brief (ICPR, Birkbeck, University of London), via Our World in Data', url: 'https://ourworldindata.org/grapher/prison-population-rate', licence: 'CC BY 4.0' },
    fetch: () => owidGrapher('prison-population-rate'),
  },
  {
    id: 'homicide-rate',
    unit: 'per 100,000 people',
    source: { name: 'UN Office on Drugs and Crime (UNODC), via World Bank', url: 'https://data.worldbank.org/indicator/VC.IHR.PSRC.P5', licence: 'CC BY 4.0' },
    fetch: () => worldBank('VC.IHR.PSRC.P5'),
  },
  {
    id: 'trafficking-victims',
    unit: 'per 100,000 people',
    source: { name: 'UN Office on Drugs and Crime (UNODC), via the UN SDG Global Database', url: 'https://unstats.un.org/sdgs/dataportal', licence: 'Free to share with credit (UN Statistics Division)' },
    fetch: () => unSdg('VC_HTF_DETVR'),
    fromYear: 2003,
    notes: 'SDG indicator 16.2.2: victims detected by national authorities (all ages, men and women), against the population. Victims nobody finds aren’t counted, so it says as much about how hard a country looks as about how much trafficking there is.',
  },
  {
    id: 'modern-slavery',
    unit: 'per 1,000 people',
    source: { name: 'International Labour Organization (ILO), Walk Free and IOM, Global Estimates of Modern Slavery', url: 'https://www.ilo.org/publications/major-publications/global-estimates-modern-slavery-forced-labour-and-forced-marriage', licence: 'CC BY 4.0' },
    fetch: modernSlaveryEstimates,
    notes: 'Estimated from household surveys and other data for 2017 to 2021. Published for five world regions, so every country shows its region’s number, not its own.',
  },
  {
    id: 'trade-share',
    unit: '% of GDP',
    source: { name: 'World Bank and OECD national accounts', url: 'https://data.worldbank.org/indicator/NE.TRD.GNFS.ZS', licence: 'CC BY 4.0' },
    fetch: () => worldBank('NE.TRD.GNFS.ZS'),
  },
  // ---------- Flows: animated arcs between countries ----------
  {
    id: 'refugee-flows',
    kind: 'flows',
    unit: 'people',
    source: { name: 'UN Refugee Agency (UNHCR) Refugee Data Finder', url: 'https://www.unhcr.org/refugee-statistics/', licence: 'CC BY 4.0' },
    fetch: () => unhcrRefugeeFlows(),
    maxYear: lastFullYear,
    notes: 'Refugees under UNHCR mandate plus other people in need of international protection, by country of origin and country of asylum, at the end of each year.',
  },
  {
    id: 'trade-flows',
    kind: 'flows',
    unit: 'US$',
    source: { name: 'IMF International Trade in Goods by partner (IMTS, formerly Direction of Trade Statistics)', url: 'https://data.imf.org/', licence: 'Free to use with attribution (IMF terms)' },
    fetch: () => imfTradeFlows({ fromYear: 2000 }),
    fromYear: 2000,
    maxYear: lastFullYear,
    notes: 'Goods exports from each country to each partner, US dollars, free on board. Services are not included.',
  },
  {
    id: 'trade-fuels',
    kind: 'flows',
    unit: 'US$',
    source: { name: 'UN Comtrade (UN Statistics Division)', url: 'https://comtradeplus.un.org/', licence: 'Free to use with attribution (UN Comtrade terms)' },
    fetch: () => comtradeFlows('27'),
    refreshDays: 25,
    notes: 'Imports of HS chapter 27 (mineral fuels: crude oil, oil products, gas and coal), as reported by the importing country, cost including freight.',
  },
  {
    id: 'trade-ores',
    kind: 'flows',
    unit: 'US$',
    source: { name: 'UN Comtrade (UN Statistics Division)', url: 'https://comtradeplus.un.org/', licence: 'Free to use with attribution (UN Comtrade terms)' },
    fetch: () => comtradeFlows('26'),
    refreshDays: 25,
    notes: 'Imports of HS chapter 26 (metal ores, slag and ash: iron ore, copper, bauxite, lithium and more), as reported by the importing country.',
  },
  {
    id: 'trade-cereals',
    kind: 'flows',
    unit: 'US$',
    source: { name: 'UN Comtrade (UN Statistics Division)', url: 'https://comtradeplus.un.org/', licence: 'Free to use with attribution (UN Comtrade terms)' },
    fetch: () => comtradeFlows('10'),
    refreshDays: 25,
    notes: 'Imports of HS chapter 10 (cereals: wheat, rice, maize and other grains), as reported by the importing country.',
  },
  {
    id: 'trade-oilseeds',
    kind: 'flows',
    unit: 'US$',
    source: { name: 'UN Comtrade (UN Statistics Division)', url: 'https://comtradeplus.un.org/', licence: 'Free to use with attribution (UN Comtrade terms)' },
    fetch: () => comtradeFlows('12'),
    refreshDays: 25,
    notes: 'Imports of HS chapter 12 (oil seeds: mostly soybeans, also rapeseed and others), as reported by the importing country.',
  },
  // Commodity → deforestation (Trase). Large downloads (~1 GB in all), so only every 25 days.
  {
    id: 'deforestation-soy-beef',
    kind: 'flows',
    unit: 'hectares',
    source: { name: 'Trase (Stockholm Environment Institute and Global Canopy)', url: 'https://trase.earth/open-data', licence: 'CC BY 4.0' },
    fetch: () => traseDeforestationFlows({
      'brazil-soy': 'soy_deforestation_5_year_total_exposure',
      // Argentina soy is left out: Trase's data for it stops in 2019, which would cut every later year.
      'brazil-beef': 'cattle_deforestation_5_year_total_exposure',
    }),
    refreshDays: 25,
    maxYear: lastFullYear,
    notes: 'Deforestation exposure (5-year total) of soy and beef exports from Brazil, by importing country. Each shipment carries a share of the recent forest clearing for soy fields or cattle pasture in the places it was sourced from.',
  },
  {
    id: 'deforestation-palm-pulp',
    kind: 'flows',
    unit: 'hectares',
    source: { name: 'Trase (Stockholm Environment Institute and Global Canopy)', url: 'https://trase.earth/open-data', licence: 'CC BY 4.0' },
    fetch: () => traseDeforestationFlows({
      'indonesia-palm-oil': 'palm_oil_deforestation_10_year_total_exposure',
      'indonesia-wood-pulp': 'wood_pulp_deforestation_10_year_total_exposure',
    }),
    refreshDays: 25,
    maxYear: lastFullYear,
    notes: 'Deforestation exposure (10-year total) of palm oil and paper pulp exports from Indonesia, by importing country.',
  },
  // ---------- Environment vs human welfare (doughnut economics) ----------
  {
    id: 'social-thresholds',
    unit: 'of 11 social thresholds met',
    source: { name: 'University of Leeds, A Good Life For All Within Planetary Boundaries (Fanning et al. 2022, Nature Sustainability)', url: 'https://goodlife.leeds.ac.uk/', licence: 'Free to use with attribution (academic supplementary data)' },
    fetch: () => leedsDoughnut('social'),
    refreshDays: 60,
    notes: 'How many of 11 basic social needs a country meets (life satisfaction, healthy life, nutrition, sanitation, income, energy access, education, social support, democratic quality, equality, employment).',
  },
  {
    id: 'planetary-boundaries',
    unit: 'of 6 planetary boundaries crossed',
    source: { name: 'University of Leeds, A Good Life For All Within Planetary Boundaries (Fanning et al. 2022, Nature Sustainability)', url: 'https://goodlife.leeds.ac.uk/', licence: 'Free to use with attribution (academic supplementary data)' },
    fetch: () => leedsDoughnut('biophysical'),
    refreshDays: 60,
    notes: 'How many of 6 planetary boundaries a country crosses, scaled to its share of the world population (CO₂ emissions, phosphorus, nitrogen, land use, ecological footprint, material footprint).',
  },
  // ---------- Live events: points on the map, refreshed every 6 hours by refresh-events.yml ----------
  {
    id: 'earthquakes',
    kind: 'events',
    unit: 'magnitude',
    source: { name: 'U.S. Geological Survey (USGS) Earthquake Hazards Program', url: 'https://earthquake.usgs.gov/earthquakes/map/', licence: 'Public domain' },
    fetch: () => usgsEarthquakes(),
    history: 'happened',
    minEvents: 20, // there are always far more than 20 M4.5+ quakes in a month; fewer means the feed is broken
    notes: 'Earthquakes of magnitude 4.5 and above in the past 30 days.',
  },
  {
    id: 'disaster-alerts',
    kind: 'events',
    unit: 'alert level',
    source: { name: 'Global Disaster Alert and Coordination System (GDACS: UN OCHA and European Commission JRC)', url: 'https://www.gdacs.org/', licence: 'Free to use with attribution' },
    fetch: () => gdacsEvents(),
    history: 'current',
    minEvents: 1,
    notes: 'Current tropical cyclones, floods, volcanoes, droughts and wildfires, with GDACS alert levels.',
  },
  {
    id: 'now',
    kind: 'events',
    unit: 'level',
    source: { name: 'WHO Disease Outbreak News, GDACS and USGS', url: 'https://www.who.int/emergencies/disease-outbreak-news', licence: 'Free to use with attribution' },
    fetch: () => nowEvents(),
    history: 'current',
    minEvents: 1,
    notes: 'Curated current events only: WHO disease outbreak reports (past 45 days), GDACS orange and red disaster alerts, USGS significant earthquakes (past 30 days) and, once its appname is approved, ReliefWeb current disasters. No news feeds.',
  },
];
