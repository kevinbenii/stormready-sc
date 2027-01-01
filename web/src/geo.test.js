import { describe, expect, it } from 'vitest'
import { haversineKm, sheltersWithin, windColor, escapeHtml, countiesToCsv, csvCell, countyReportStats, countyFromHash, countyHash, parseShareHash, stormFromHash, shareHash, groupHash, groupFromHash, groupNameFromHash, cleanGroupName, statewideReportStats, countyOptions, compareCounties, locationPoint, coefficientRows, stormCategory, stormSummary, stormResidents, stormCountiesCsv, stormFileSlug, rankCounties, stormsByDecade, stormsByMonth, stormsNear, stormFrequency, countyStormsCsv, groupStats, groupCsv, groupReportRows } from './geo.js'

describe('haversineKm', () => {
  it('Columbia to Charleston is about 170 km (straight line)', () => {
    const d = haversineKm(34.0007, -81.0348, 32.7765, -79.9311)
    expect(d).toBeGreaterThan(165)
    expect(d).toBeLessThan(176)
  })
  it('is zero for the same point', () => expect(haversineKm(33, -80, 33, -80)).toBe(0))
})

describe('sheltersWithin', () => {
  const shelters = [
    { name: 'far', lat: 34.9, lon: -82.4 },
    { name: 'near', lat: 32.8, lon: -79.95 },
    { name: 'mid', lat: 33.2, lon: -80.0 },
  ]
  it('filters by radius and sorts nearest first', () => {
    const r = sheltersWithin({ lat: 32.78, lng: -79.93 }, shelters, 60)
    expect(r.map((s) => s.name)).toEqual(['near', 'mid'])
  })
  it('respects the limit', () => {
    expect(sheltersWithin({ lat: 32.78, lng: -79.93 }, shelters, 1000, 1)).toHaveLength(1)
  })
})

describe('windColor', () => {
  it('maps category bands', () => {
    expect(windColor(120)).toBe('#7a0177')
    expect(windColor(70)).toBe('#e8590c')
    expect(windColor(null)).toBe('#888')
  })
})

describe('escapeHtml (tooltip XSS guard)', () => {
  it('neutralises markup', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;')
    expect(escapeHtml(`"'&`)).toBe('&quot;&#39;&amp;')
  })
  it('handles null', () => expect(escapeHtml(null)).toBe(''))
})

describe('countiesToCsv', () => {
  const features = [
    { properties: { fips: '45001', name: 'Low "One"', risk_prob: 0.1, risk_tier: 'Low', population: 100 } },
    { properties: { fips: '45019', name: '=HYPERLINK("x")', risk_prob: 0.9, risk_tier: 'Very high', population: 400000 } },
  ]
  it('writes a header and sorts by risk, highest first', () => {
    const lines = countiesToCsv(features).trim().split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0].startsWith('"FIPS","County"')).toBe(true)
    expect(lines[1].startsWith('"45019"')).toBe(true)
  })
  it('escapes quotes and neutralises formulas', () => {
    const csv = countiesToCsv(features)
    expect(csv).toContain('"Low ""One"""')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csvCell(-5)).toBe('-5')
    expect(csvCell('-cmd')).toBe(`"'-cmd"`)
    expect(csvCell(null)).toBe('')
    expect(csvCell(NaN)).toBe('')
  })
})

describe('countyReportStats', () => {
  const f = (fips, risk_prob, risk_tier, population) => ({ properties: { fips, risk_prob, risk_tier, population } })
  const features = [f('a', 0.2, 'Low', 100), f('b', 0.9, 'Very high', 300), f('c', 0.6, 'High', 100), f('d', 0.95, 'Very high', 500)]
  it('ranks by model probability, highest first', () => {
    expect(countyReportStats('d', features)).toMatchObject({ rank: 1, of: 4, sameTier: 2 })
    expect(countyReportStats('a', features).rank).toBe(4)
  })
  it('gives the share of state population', () => expect(countyReportStats('b', features).popShare).toBeCloseTo(0.3))
  it('returns null for an unknown county', () => expect(countyReportStats('zz', features)).toBeNull())
  it('handles zero population without dividing by zero', () => {
    expect(countyReportStats('a', [f('a', 0.1, 'Low', 0)]).popShare).toBe(0)
  })
})

describe('county share links', () => {
  const feats = [{ properties: { fips: '45019', name: 'Charleston' } }, { properties: { fips: '45045', name: 'Greenville' } }]
  it('finds the county named in the hash', () => expect(countyFromHash('#county=45019', feats).name).toBe('Charleston'))
  it('accepts a hash without the leading #', () => expect(countyFromHash('county=45045', feats).name).toBe('Greenville'))
  it('rejects unknown, malformed and injected values', () => {
    expect(countyFromHash('#county=99999', feats)).toBeNull()
    expect(countyFromHash('#county=4501', feats)).toBeNull()
    expect(countyFromHash('#county=45019<script>', feats)).toBeNull()
    expect(countyFromHash('', feats)).toBeNull()
    expect(countyFromHash(undefined, feats)).toBeNull()
    expect(countyFromHash('#county=45019', null)).toBeNull()
  })
  it('builds a hash only for a valid FIPS', () => {
    expect(countyHash('45019')).toBe('#county=45019')
    expect(countyHash('x')).toBe('')
    expect(countyHash(null)).toBe('')
  })
})

describe('storm share links', () => {
  const storms = [{ id: 'AL111989' }, { id: 'AL092022' }]
  it('parses county and storm in either order and drops junk', () => {
    expect(parseShareHash('#county=45019&storm=AL092022')).toEqual({ county: '45019', storm: 'AL092022' })
    expect(parseShareHash('storm=none&county=45045')).toEqual({ county: '45045', storm: 'none' })
    expect(parseShareHash('#storm=AL09<img>&county=1')).toEqual({ county: null, storm: null })
    expect(parseShareHash(undefined)).toEqual({ county: null, storm: null })
  })
  it('still opens the county when a storm is in the link', () => {
    const feats = [{ properties: { fips: '45019', name: 'Charleston' } }]
    expect(countyFromHash('#county=45019&storm=AL092022', feats).name).toBe('Charleston')
  })
  it('finds only storms in the list; "none" means no track', () => {
    expect(stormFromHash('#storm=AL092022', storms)).toBe('AL092022')
    expect(stormFromHash('#storm=AL012000', storms)).toBeNull()
    expect(stormFromHash('#storm=none', storms)).toBe('')
    expect(stormFromHash('#county=45019', storms)).toBeNull()
    expect(stormFromHash('#storm=AL092022', null)).toBeNull()
  })
  it('builds a hash that leaves out the default storm', () => {
    expect(shareHash('45019', 'AL111989', 'AL111989')).toBe('#county=45019')
    expect(shareHash('45019', 'AL092022', 'AL111989')).toBe('#county=45019&storm=AL092022')
    expect(shareHash(null, '', 'AL111989')).toBe('#storm=none')
    expect(shareHash(null, 'AL111989', 'AL111989')).toBe('')
    expect(shareHash('x', 'bad"id', 'AL111989')).toBe('')
  })
})

describe('statewideReportStats', () => {
  const f = (fips, name, tier, prob, population) => ({ properties: { fips, name, risk_tier: tier, risk_prob: prob, exp_decl_decade: 1, population } })
  const features = [f('45001', 'A', 'Low', 0.1, 100), f('45003', 'B', 'Very high', 0.9, 300), f('45005', 'C', 'High', 0.6, 600)]

  it('ranks counties by model probability, highest first', () => {
    const s = statewideReportStats(features)
    expect(s.ranked.map((r) => r.name)).toEqual(['B', 'C', 'A'])
    expect(s.ranked.map((r) => r.rank)).toEqual([1, 2, 3])
  })
  it('totals counties and population per tier in fixed tier order', () => {
    const s = statewideReportStats(features)
    expect(s.counties).toBe(3)
    expect(s.totalPop).toBe(1000)
    expect(s.tiers.map((t) => t.tier)).toEqual(['Very high', 'High', 'Moderate', 'Low'])
    expect(s.tiers[0]).toMatchObject({ counties: 1, population: 300, popShare: 0.3 })
    expect(s.tiers[2]).toMatchObject({ counties: 0, population: 0, popShare: 0 })
    expect(s.tiers.reduce((n, t) => n + t.counties, 0)).toBe(3)
  })
  it('tolerates empty or malformed input', () => {
    expect(statewideReportStats(null)).toMatchObject({ counties: 0, totalPop: 0, ranked: [] })
    expect(statewideReportStats([null, {}]).counties).toBe(0)
  })
})

describe('countyOptions', () => {
  it('sorts counties by name and drops malformed entries', () => {
    const feats = [
      { properties: { fips: '45079', name: 'Richland' } },
      { properties: { fips: '45001', name: 'Abbeville' } },
      { properties: { fips: 'x', name: 'Bad' } },
      { properties: null },
    ]
    expect(countyOptions(feats)).toEqual([
      { fips: '45001', name: 'Abbeville' },
      { fips: '45079', name: 'Richland' },
    ])
    expect(countyOptions(undefined)).toEqual([])
  })
})

describe('compareCounties', () => {
  const a = { fips: '45019', risk_prob: 0.9, exp_decl_decade: 1.4, fema_hurricane_decl: 7, hu_storms_100km: 30, mh_storms_200km: 9, max_wind_100km_kt: 120, dist_coast_km: 2, population: 400000 }
  const b = { fips: '45045', risk_prob: 0.2, exp_decl_decade: 0.4, fema_hurricane_decl: 2, hu_storms_100km: 10, mh_storms_200km: 3, max_wind_100km_kt: 70, dist_coast_km: 300, population: 500000 }
  it('marks the riskier side, with distance to coast reversed and population neutral', () => {
    const rows = compareCounties(a, b)
    const by = Object.fromEntries(rows.map((r) => [r.key, r.riskier]))
    expect(by.risk_prob).toBe('a')
    expect(by.dist_coast_km).toBe('a')
    expect(by.population).toBe(null)
    expect(compareCounties(b, a).find((r) => r.key === 'risk_prob').riskier).toBe('b')
  })
  it('handles ties, missing values and bad pairs', () => {
    const rows = compareCounties({ ...a, fema_hurricane_decl: null }, { ...b, hu_storms_100km: 30 })
    expect(rows.find((r) => r.key === 'fema_hurricane_decl')).toMatchObject({ a: null, riskier: null })
    expect(rows.find((r) => r.key === 'hu_storms_100km').riskier).toBe(null)
    expect(compareCounties(a, a)).toBe(null)
    expect(compareCounties(a, null)).toBe(null)
  })
})

describe('locationPoint', () => {
  it('accepts a reading inside South Carolina and rounds it to about 10 m', () => {
    expect(locationPoint({ latitude: 32.776543, longitude: -79.931098 })).toEqual({ point: { lat: 32.7765, lng: -79.9311 } })
  })
  it('flags a valid reading outside South Carolina', () => {
    expect(locationPoint({ latitude: 40.71, longitude: -74.0 })).toEqual({ outside: true })
  })
  it('rejects missing, non-numeric or impossible readings', () => {
    expect(locationPoint(null)).toBeNull()
    expect(locationPoint({ latitude: 'x', longitude: -80 })).toBeNull()
    expect(locationPoint({ latitude: NaN, longitude: -80 })).toBeNull()
    expect(locationPoint({ latitude: 95, longitude: -80 })).toBeNull()
    expect(locationPoint({ latitude: 33, longitude: Infinity })).toBeNull()
  })
})

describe('coefficientRows', () => {
  const coefs = { hu_rate_200km: 2.21, ts_rate_100km: -2.204, max_wind_100km_kt: 2.147, log_dist_coast_km: -1.56, log_pop: 0.284, mystery: 9, landfalls_150km: 0, hu_hours_100km: NaN }
  it('sorts by size, labels each input and says which way it pushes', () => {
    const rows = coefficientRows(coefs)
    expect(rows.map((r) => r.key)).toEqual(['hu_rate_200km', 'ts_rate_100km', 'max_wind_100km_kt', 'log_dist_coast_km', 'log_pop'])
    expect(rows[0]).toMatchObject({ direction: 'raises', share: 1 })
    expect(rows[3]).toMatchObject({ label: 'Distance to the coast', direction: 'lowers' })
    expect(rows[3].share).toBeCloseTo(1.56 / 2.21, 5)
  })
  it('skips unknown, zero and non-numeric weights and respects the limit', () => {
    expect(coefficientRows(coefs).some((r) => ['mystery', 'landfalls_150km', 'hu_hours_100km'].includes(r.key))).toBe(false)
    expect(coefficientRows(coefs, 2)).toHaveLength(2)
    expect(coefficientRows(null)).toEqual([])
    expect(coefficientRows({ __proto__: 1, constructor: 3 })).toEqual([])
  })
})

describe('stormCategory', () => {
  it('maps knots to Saffir-Simpson labels at the boundaries', () => {
    expect(stormCategory(30)).toBe('Tropical depression')
    expect(stormCategory(34)).toBe('Tropical storm')
    expect(stormCategory(64)).toBe('Category 1')
    expect(stormCategory(96)).toBe('Category 3')
    expect(stormCategory(137)).toBe('Category 5')
    expect(stormCategory('x')).toBe('Unknown')
  })
})

describe('stormSummary', () => {
  const features = [
    { properties: { fips: '45019', name: 'Charleston', lat: 32.8, lon: -79.95 } },
    { properties: { fips: '45045', name: 'Greenville', lat: 34.9, lon: -82.37 } },
    { properties: { fips: '45079', name: 'Richland', lat: 34.02, lon: -80.9 } },
  ]
  const storm = { name: 'Test', year: 1989, peak_near_sc_kt: 120, track: [[31.0, -79.0, 140], [32.8, -80.0, 120], [35.0, -81.0, 60]] }
  it('reports peak strength and counties within range, closest first', () => {
    const s = stormSummary(storm, features)
    expect(s.peakKt).toBe(140)
    expect(s.peakCategory).toBe('Category 5')
    expect(s.nearScCategory).toBe('Category 4')
    expect(s.counties.map((c) => c.name)).toEqual(['Charleston', 'Richland'])
    expect(s.counties[0].km).toBeLessThan(10)
    expect(s.counties[0].kt).toBe(120)
  })
  it('measures distance to the segment, not just the track points', () => {
    const s = stormSummary({ name: 'Line', year: 2000, track: [[34.02, -84.0, 50], [34.02, -78.0, 50]] }, features)
    expect(s.counties.find((c) => c.name === 'Richland').km).toBe(0)
  })
  it('returns null for a missing or malformed track and skips bad points', () => {
    expect(stormSummary(null, features)).toBeNull()
    expect(stormSummary({ track: [['a', 1, 2]] }, features)).toBeNull()
    expect(stormSummary({ name: 'One', track: [[32.8, -79.95, 70], [1, 2]] }, features).counties[0].name).toBe('Charleston')
  })
})

describe('stormResidents', () => {
  const f = (fips, population) => ({ properties: { fips, population } })
  const features = [f('1', 100), f('2', 300), f('3', 600), f('4', null)]
  it('adds up residents near the track and where it was still a hurricane', () => {
    const info = { counties: [{ fips: '1', kt: 65 }, { fips: '2', kt: 60 }, { fips: '4', kt: 90 }] }
    expect(stormResidents(info, features)).toEqual({ residents: 400, share: 0.4, hurricaneCounties: 2, hurricaneResidents: 100 })
  })
  it('returns null when no county is in range or there is no data', () => {
    expect(stormResidents({ counties: [] }, features)).toBeNull()
    expect(stormResidents({ counties: [{ fips: '4', kt: 90 }] }, features)).toBeNull()
    expect(stormResidents(null, null)).toBeNull()
  })
})

describe('stormCountiesCsv', () => {
  const features = [
    { properties: { fips: '45019', name: 'Charleston', lat: 32.8, lon: -79.95, risk_tier: 'Very high', risk_prob: 0.97, population: 408235 } },
    { properties: { fips: '45079', name: 'Richland', lat: 34.02, lon: -80.9, risk_tier: 'High', risk_prob: 0.6, population: 416147 } },
  ]
  const storm = { name: 'Test', year: 1989, peak_near_sc_kt: 120, track: [[31.0, -79.0, 140], [32.8, -80.0, 120], [35.0, -81.0, 60]] }
  it('lists counties closest first with county risk columns and a source note', () => {
    const lines = stormCountiesCsv(stormSummary(storm, features), features).trim().split('\r\n')
    expect(lines[0]).toContain('"Closest approach to county center (km)"')
    expect(lines[1]).toMatch(/^"Charleston","45019",\d+,\d+,"Category \d","Very high",0\.97,408235$/)
    expect(lines[2]).toContain('"Richland"')
    expect(lines.at(-1)).toContain('Test 1989')
  })
  it('neutralises formula-like names', () => {
    const csv = stormCountiesCsv({ name: '=X', year: 1, counties: [{ fips: '1', name: '=cmd()', km: 1, kt: 50 }] }, [])
    expect(csv).toContain(`"'=cmd()"`)
    expect(csv).not.toMatch(/(^|,)"=/m)
  })
  it('builds a safe file slug', () => {
    expect(stormFileSlug({ name: 'Hugo', year: 1989 })).toBe('hugo-1989')
    expect(stormFileSlug({ name: '../<x>', year: '' })).toBe('x')
    expect(stormFileSlug({})).toBe('storm')
  })
})

describe('rankCounties', () => {
  const feats = [
    { properties: { fips: '1', name: 'Beta', risk_tier: 'High', risk_prob: 0.6, population: 10, dist_coast_km: 90 } },
    { properties: { fips: '2', name: 'Alpha', risk_tier: 'High', risk_prob: 0.6, population: 30, dist_coast_km: 5 } },
    { properties: { fips: '3', name: 'Gamma', risk_tier: 'Low', risk_prob: 0.1, population: null, dist_coast_km: 200 } },
    { properties: null },
  ]
  const names = (o) => rankCounties(feats, o).map((r) => r.name)
  it('sorts by risk by default and breaks ties by name', () => expect(names()).toEqual(['Alpha', 'Beta', 'Gamma']))
  it('puts the closest to the coast first and missing values last', () => {
    expect(names({ sortBy: 'dist_coast_km' })).toEqual(['Alpha', 'Beta', 'Gamma'])
    expect(names({ sortBy: 'population' })).toEqual(['Alpha', 'Beta', 'Gamma'])
    expect(rankCounties(feats, { sortBy: 'population' })[2].value).toBeNull()
  })
  it('filters by tier and ignores unknown sort keys', () => {
    expect(names({ tier: 'Low' })).toEqual(['Gamma'])
    expect(names({ sortBy: 'constructor' })).toEqual(['Alpha', 'Beta', 'Gamma'])
    expect(rankCounties(undefined)).toEqual([])
  })
})

describe('stormsByDecade', () => {
  const county = { lat: 33, lon: -80 }
  const at = (year, kt, lon = -80) => ({ year, track: [[32, lon, kt], [34, lon, kt]] })
  it('counts nearby storms per decade and splits them by strength at the closest point', () => {
    const r = stormsByDecade(county, [at(1952, 100), at(1959, 40), at(1978, 64), at(1979, 90, -85)])
    expect(r.decades).toEqual([
      { decade: 1950, hurricanes: 1, weaker: 1, total: 2 },
      { decade: 1960, hurricanes: 0, weaker: 0, total: 0 },
      { decade: 1970, hurricanes: 1, weaker: 0, total: 1 },
    ])
    expect(r).toMatchObject({ firstYear: 1952, lastYear: 1979, total: 3, max: 2 })
  })
  it('agrees with the storm summary on which storms are near a county', () => {
    const storm = { ...at(1989, 120, -80.5), name: 'X' }
    const near = stormSummary(storm, [{ properties: { ...county, fips: '1', name: 'A' } }]).counties.length
    expect(stormsByDecade(county, [storm]).total).toBe(near)
  })
  it('returns null for missing data and skips broken storms', () => {
    expect(stormsByDecade(null, [at(1952, 100)])).toBeNull()
    expect(stormsByDecade(county, undefined)).toBeNull()
    expect(stormsByDecade(county, [null, { year: 1960 }, { year: 'x', track: [[33, -80, 50]] }])).toBeNull()
  })
})

describe('stormsByMonth', () => {
  const county = { lat: 33, lon: -80 }
  const at = (near_sc_date, kt, lon = -80) => ({ near_sc_date, track: [[32, lon, kt], [34, lon, kt]] })
  it('counts nearby storms per month, split by strength, over at least June to November', () => {
    const r = stormsByMonth(county, [at('1989-09-22', 120), at('1999-09-16', 50), at('2016-10-08', 70), at('1950-08-01', 90, -85)])
    expect(r.months.map((m) => m.name)).toEqual(['June', 'July', 'August', 'September', 'October', 'November'])
    expect(r.months[3]).toEqual({ month: 9, name: 'September', hurricanes: 1, weaker: 1, total: 2 })
    expect(r).toMatchObject({ total: 3, max: 2, peak: ['September'] })
  })
  it('widens for off-season storms and lists tied months', () => {
    const r = stormsByMonth(county, [at('2015-05-10', 45), at('1900-12-02', 40)])
    expect(r.months[0].name).toBe('May')
    expect(r.months.at(-1).name).toBe('December')
    expect(r.peak).toEqual(['May', 'December'])
  })
  it('skips storms without a valid date and returns null when none are left', () => {
    expect(stormsByMonth(county, [at(undefined, 90), at('1989-13-01', 90), at('Sept', 90)])).toBeNull()
    expect(stormsByMonth(null, [at('1989-09-22', 90)])).toBeNull()
    expect(stormsByMonth(county, [at('1989-13-01', 90), at('1989-09-22', 90)]).total).toBe(1)
  })
})

describe('stormsNear', () => {
  const county = { lat: 33, lon: -80 }
  const at = (id, lon) => ({ id, year: 1960, track: [[32, lon, 70], [34, lon, 70]] })
  it('keeps storms that passed within range, in the order given', () => {
    const list = [at('b', -80.5), at('far', -85), at('a', -80)]
    expect(stormsNear(county, list).map((s) => s.id)).toEqual(['b', 'a'])
    expect(stormsNear(county, list, 1000)).toHaveLength(3)
  })
  it('agrees with the decade chart and skips broken storms', () => {
    const list = [at('a', -80), at('far', -85)]
    expect(stormsNear(county, list)).toHaveLength(stormsByDecade(county, list).total)
    expect(stormsNear(county, [null, { id: 'x' }, { id: 'y', track: [] }])).toEqual([])
    expect(stormsNear(county, undefined)).toEqual([])
    expect(stormsNear(null, list)).toBeNull()
  })
})

describe('stormFrequency', () => {
  const county = { lat: 33, lon: -80 }
  const at = (name, year, kt, lon = -80, near_sc_date) => ({ name, year, near_sc_date, track: [[32, lon, kt], [34, lon, kt]] })
  it('counts years with a storm, the longest quiet run and the latest storms', () => {
    const r = stormFrequency(county, [at('Far', 1950, 50, -85), at('Ann', 1953, 90), at('Bob', 1953, 40), at('Cal', 1956, 45), at('Late', 1959, 100, -85)])
    expect(r).toEqual({ firstYear: 1950, lastYear: 1959, years: 10, stormYears: 2, share: 0.2, quiet: { years: 3, from: 1950, to: 1952 }, last: { name: 'Cal', year: 1956 }, hurricanes: 1, lastHurricane: { name: 'Ann', year: 1953 } })
  })
  it('orders storms from the same year by date and handles no hurricanes', () => {
    const r = stormFrequency(county, [at('Early', 1999, 40, -80, '1999-08-01'), at('Later', 1999, 40, -80, '1999-10-01')])
    expect(r).toMatchObject({ years: 1, stormYears: 1, quiet: { years: 0 }, last: { name: 'Later' }, hurricanes: 0, lastHurricane: null })
  })
  it('agrees with stormsNear and returns null when nothing came near', () => {
    expect(stormFrequency(county, [at('Far', 1950, 50, -85)])).toBeNull()
    expect(stormFrequency(null, [at('Ann', 1953, 90)])).toBeNull()
    expect(stormFrequency(county, undefined)).toBeNull()
  })
})

describe('countyStormsCsv', () => {
  const county = { name: 'Test', lat: 33, lon: -80 }
  const at = (name, year, kt, lon = -80, near_sc_date) => ({ name, year, near_sc_date, track: [[32, lon, kt], [34, lon, kt]] })
  it('lists only nearby storms, newest first, with distance, wind and a source note', () => {
    const lines = countyStormsCsv(county, [at('Old', 1959, 90, -80, '1959-09-29'), at('Far', 1990, 100, -85), at('Early', 1999, 40, -80, '1999-08-01'), at('Late', 1999, 52, -80, '1999-10-01')]).trim().split('\r\n')
    expect(lines).toHaveLength(5)
    expect(lines[1]).toMatch(/^"Late",1999,"1999-10-01",0,50,/)
    expect(lines[2]).toMatch(/^"Early",1999/)
    expect(lines[3]).toBe('"Old",1959,"1959-09-29",0,90,"Category 2"')
    expect(lines[4]).toContain('not a forecast')
  })
  it('neutralises formula-like names and returns null when nothing came near', () => {
    expect(countyStormsCsv(county, [at('=cmd()', 1999, 40)])).toContain(`"'=cmd()"`)
    expect(countyStormsCsv(county, [at('Far', 1990, 100, -85)])).toBeNull()
    expect(countyStormsCsv(null, [])).toBeNull()
  })
})

describe('county group', () => {
  const feats = [
    { properties: { fips: '1', name: 'Beta', risk_tier: 'High', risk_prob: 0.6, population: 100 } },
    { properties: { fips: '2', name: 'Alpha', risk_tier: 'Very high', risk_prob: 0.9, population: 300 } },
    { properties: { fips: '3', name: 'Gamma', risk_tier: 'High', risk_prob: 0.5, population: null } },
    { properties: { fips: '4', name: 'Delta', risk_tier: 'Low', risk_prob: 0.1, population: 400 } },
    { properties: null },
  ]
  it('adds up residents and tiers, counting each county once', () => {
    expect(groupStats(feats, ['1', '2', '3', '2', 'nope'])).toEqual({
      counties: 3, population: 400, stateShare: 0.5,
      tiers: [{ tier: 'Very high', counties: 1, population: 300, share: 0.75 }, { tier: 'High', counties: 2, population: 100, share: 0.25 }],
      highest: { fips: '2', name: 'Alpha', prob: 0.9 },
    })
  })
  it('exports only the picked counties, highest risk first', () => {
    const lines = groupCsv(feats, ['1', '2']).trim().split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[1]).toMatch(/^"2","Alpha"/)
  })
  it('returns null when nothing valid is picked', () => {
    expect(groupStats(feats, [])).toBeNull()
    expect(groupStats(undefined, ['1'])).toBeNull()
    expect(groupStats(feats, null)).toBeNull()
    expect(groupCsv(feats, ['nope'])).toBeNull()
  })
})

describe('county group links', () => {
  const feats = ['45013', '45019', '45045'].map((fips) => ({ properties: { fips } }))
  it('survives a round trip, keeping order and dropping repeats', () => {
    expect(groupHash(['45019', '45013', '45019'])).toBe('#group=45019.45013')
    expect(groupFromHash(groupHash(['45019', '45013']), feats)).toEqual(['45019', '45013'])
  })
  it('fits every South Carolina county', () => {
    const all = Array.from({ length: 46 }, (_, i) => String(45001 + 2 * i))
    expect(groupFromHash(groupHash(all), all.map((fips) => ({ properties: { fips } })))).toEqual(all)
  })
  it('ignores unknown counties and malformed links', () => {
    expect(groupFromHash('#group=45019.99999.<img>.45019', feats)).toEqual(['45019'])
    expect(groupFromHash('#group=99999', feats)).toBeNull()
    expect(groupFromHash('#county=45019', feats)).toBeNull()
    expect(groupFromHash('#group=45019', null)).toBeNull()
    expect(groupHash(['x', null])).toBe('')
    expect(groupHash(undefined)).toBe('')
  })
})

describe('groupReportRows', () => {
  const feats = [
    { properties: { fips: '1', name: 'Beta', risk_tier: 'High', risk_prob: 0.6, population: 100, exp_decl_decade: 2, dist_coast_km: 40, hu_storms_100km: 7, max_wind_100km_kt: 120 } },
    { properties: { fips: '2', name: 'Alpha', risk_tier: 'Very high', risk_prob: 0.9, population: 300 } },
    { properties: { fips: '3', name: 'Gamma', risk_tier: 'Low', risk_prob: 0.1, population: 50 } },
    { properties: null },
  ]
  it('keeps the statewide rank and sorts highest risk first', () => {
    const rows = groupReportRows(feats, ['3', '1', '1', 'nope'])
    expect(rows.map((r) => [r.name, r.rank])).toEqual([['Beta', 2], ['Gamma', 3]])
    expect(rows[0]).toMatchObject({ coastKm: 40, hurricanes: 7, maxWindKt: 120, population: 100 })
  })
  it('marks missing values as null and ignores bad input', () => {
    expect(groupReportRows(feats, ['2'])[0]).toMatchObject({ coastKm: null, hurricanes: null, maxWindKt: null })
    expect(groupReportRows(feats, null)).toEqual([])
    expect(groupReportRows(undefined, ['1'])).toEqual([])
  })
})

describe('county group names', () => {
  const feats = [{ properties: { fips: '45013' } }]
  it('round-trips a name next to the counties', () => {
    const hash = groupHash(['45013'], '  Coast & inland #1  ')
    expect(hash).toBe('#group=45013&name=Coast%20%26%20inland%20%231')
    expect(groupNameFromHash(hash)).toBe('Coast & inland #1')
    expect(groupFromHash(hash, feats)).toEqual(['45013'])
    expect(groupHash(['45013'], '   ')).toBe('#group=45013')
    expect(groupHash([], 'Coast')).toBe('')
  })
  it('cleans names and survives broken links', () => {
    expect(cleanGroupName('a\n\tb\u0000\u202ec')).toBe('a bc')
    expect(Array.from(cleanGroupName('\u{1F300}'.repeat(80)))).toHaveLength(60)
    expect(groupNameFromHash(groupHash(['45013'], '\u{1F300}'.repeat(80)))).toBe('\u{1F300}'.repeat(60))
    expect(groupHash(['45013'], 'x\ud800')).toBe('#group=45013&name=x')
    expect(groupNameFromHash('#group=45013&name=%E0%A4%A')).toBe('')
    expect(groupNameFromHash('#group=45013')).toBe('')
    expect(groupNameFromHash(undefined)).toBe('')
  })
})
