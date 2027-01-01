const R = 6371.0088

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/** Shelters within radiusKm of a point, nearest first. */
export function sheltersWithin(point, shelters, radiusKm, limit = 5) {
  return shelters
    .map((s) => ({ ...s, km: haversineKm(point.lat, point.lng, s.lat, s.lon) }))
    .filter((s) => s.km <= radiusKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, limit)
}

// South Carolina bounding box with a ~50 km margin, so border towns still count.
export const SC_PICK_BOUNDS = { south: 31.6, north: 35.7, west: -83.9, east: -78.0 }

/**
 * Turn a browser geolocation reading into a map point, or null when it is not usable.
 * Returns { point } inside SC, or { outside: true } for a valid reading elsewhere.
 * The reading stays in the browser: nothing is sent anywhere.
 */
export function locationPoint(coords) {
  const lat = Number(coords?.latitude)
  const lng = Number(coords?.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  const b = SC_PICK_BOUNDS
  if (lat < b.south || lat > b.north || lng < b.west || lng > b.east) return { outside: true }
  return { point: { lat: Math.round(lat * 1e4) / 1e4, lng: Math.round(lng * 1e4) / 1e4 } }
}

export const TIER_COLORS = { 'Very high': '#b42318', High: '#e8590c', Moderate: '#f2b705', Low: '#7fb069' }

/** Sequential color for expected declarations per decade (0 → ~2). */
export function decadeColor(v) {
  const stops = ['#fff3d6', '#fdd49e', '#fc8d59', '#e34a33', '#b30000']
  const i = Math.max(0, Math.min(stops.length - 1, Math.floor((v / 2.0) * stops.length)))
  return stops[i]
}

/** Saffir-Simpson style color for a wind speed in knots. */
export function windColor(kt) {
  if (kt == null) return '#888'
  if (kt >= 113) return '#7a0177'
  if (kt >= 96) return '#c51b8a'
  if (kt >= 64) return '#e8590c'
  if (kt >= 34) return '#f2b705'
  return '#4c9be8'
}

/** Escape text before Leaflet puts it into the page as HTML (tooltips take HTML strings). */
export function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

export const CSV_COLUMNS = [
  ['fips', 'FIPS'], ['name', 'County'], ['population', 'Population'], ['risk_tier', 'Risk tier'],
  ['risk_prob', 'Model probability'], ['exp_decl_decade', 'Expected FEMA declarations per decade'],
  ['fema_hurricane_decl', 'FEMA hurricane declarations 1953-2016'], ['dist_coast_km', 'Distance to coast (km)'],
  ['ts_storms_100km', 'Tropical storms within 100 km'], ['hu_storms_100km', 'Hurricanes within 100 km'],
  ['mh_storms_200km', 'Major hurricanes within 200 km'], ['max_wind_100km_kt', 'Max wind within 100 km (kt)'],
]

/** One CSV cell: quoted, and text that a spreadsheet would run as a formula is neutralised. */
export function csvCell(v) {
  if (v == null) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

/** County risk table as CSV text, highest model probability first. */
export function countiesToCsv(features) {
  const rows = features
    .map((f) => f.properties)
    .sort((a, b) => (b.risk_prob ?? 0) - (a.risk_prob ?? 0))
    .map((p) => CSV_COLUMNS.map(([k]) => csvCell(p[k])).join(','))
  return [CSV_COLUMNS.map(([, h]) => csvCell(h)).join(','), ...rows].join('\r\n') + '\r\n'
}

/**
 * Statewide context for a one-page county report: rank by model probability (1 = highest risk),
 * how many counties share the tier, and the county's share of state population.
 */
export function countyReportStats(fips, features) {
  const props = features.map((f) => f.properties)
  const ranked = [...props].sort((a, b) => (b.risk_prob ?? 0) - (a.risk_prob ?? 0))
  const idx = ranked.findIndex((p) => p.fips === fips)
  if (idx < 0) return null
  const county = ranked[idx]
  const totalPop = props.reduce((s, p) => s + (p.population || 0), 0)
  return {
    rank: idx + 1,
    of: ranked.length,
    sameTier: props.filter((p) => p.risk_tier === county.risk_tier).length,
    popShare: totalPop > 0 ? (county.population || 0) / totalPop : 0,
  }
}

/**
 * Share link hash like "#county=45019&storm=AL111989" split into validated parts.
 * county = 5-digit FIPS, storm = HURDAT2 id (AL + 6 digits) or "none". Anything else is dropped.
 */
export function parseShareHash(hash) {
  const out = { county: null, storm: null }
  const raw = String(hash ?? '').slice(0, 64).replace(/^#/, '')
  for (const part of raw.split('&')) {
    const [k, v = ''] = part.split('=')
    if (k === 'county' && /^\d{5}$/.test(v)) out.county = v
    else if (k === 'storm' && /^(AL\d{6}|none)$/.test(v)) out.storm = v
  }
  return out
}

/**
 * County FIPS from a share link hash like "#county=45019". Returns the matching county's
 * properties, or null when the hash is missing, malformed or names no SC county.
 */
export function countyFromHash(hash, features) {
  const { county } = parseShareHash(hash)
  if (!county || !Array.isArray(features)) return null
  return features.find((f) => f.properties?.fips === county)?.properties ?? null
}

/**
 * Storm track id from a share link hash. Returns '' for "storm=none" (no track shown),
 * the id when it names a storm in the list, and null when the hash has no usable storm.
 */
export function stormFromHash(hash, storms) {
  const { storm } = parseShareHash(hash)
  if (storm === 'none') return ''
  if (!storm || !Array.isArray(storms)) return null
  return storms.some((s) => s?.id === storm) ? storm : null
}

/** Hash for a county share link; empty when no valid county is picked. */
export function countyHash(fips) {
  return /^\d{5}$/.test(String(fips ?? '')) ? `#county=${fips}` : ''
}

/**
 * Hash for a share link holding the picked county and storm track. The storm part is left out
 * when it is the default track, so plain county links stay short. Empty when nothing to share.
 */
export function shareHash(fips, stormId, defaultStorm) {
  const parts = []
  if (/^\d{5}$/.test(String(fips ?? ''))) parts.push(`county=${fips}`)
  const storm = stormId === '' ? 'none' : String(stormId ?? '')
  if (storm !== String(defaultStorm ?? '') && /^(AL\d{6}|none)$/.test(storm)) parts.push(`storm=${storm}`)
  return parts.length ? `#${parts.join('&')}` : ''
}

export const GROUP_NAME_MAX = 60

/** A visitor's name for their county group: one line, no control or invisible characters, at most 60 characters. */
export function cleanGroupName(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim()
  return Array.from(text).slice(0, GROUP_NAME_MAX).join('').trim()
}

/** Hash for a county group share link, like "#group=45013.45019&name=Coast%20offices". Empty when no valid county is in it. */
export function groupHash(fipsList, name = '') {
  const ok = [...new Set(Array.isArray(fipsList) ? fipsList : [])].filter((f) => /^\d{5}$/.test(String(f)))
  const label = cleanGroupName(name)
  return ok.length ? `#group=${ok.join('.')}${label ? `&name=${encodeURIComponent(label)}` : ''}` : ''
}

/**
 * County FIPS codes from a group link. Only counties in the data are kept, each once, in link order.
 * Null when the hash has no group or none of its counties exist.
 */
export function groupFromHash(hash, features) {
  if (!Array.isArray(features)) return null
  const part = String(hash ?? '').slice(0, 600).replace(/^#/, '').split('&').find((p) => p.startsWith('group='))
  if (!part) return null
  const known = new Set(features.map((f) => f?.properties?.fips).filter(Boolean))
  const list = [...new Set(part.slice(6).split('.'))].filter((f) => /^\d{5}$/.test(f) && known.has(f))
  return list.length ? list : null
}

/** The group's name from a group link, cleaned. Empty when there is none or it is not valid. */
export function groupNameFromHash(hash) {
  const part = String(hash ?? '').slice(0, 2000).replace(/^#/, '').split('&').find((p) => p.startsWith('name='))
  if (!part) return ''
  try {
    return cleanGroupName(decodeURIComponent(part.slice(5)))
  } catch {
    return ''
  }
}

const TIER_ORDER = ['Very high', 'High', 'Moderate', 'Low']

/**
 * Statewide summary for the printable all-county report: counties ranked by model probability,
 * plus county count, population and population share per risk tier (tiers in fixed order).
 */
export function statewideReportStats(features) {
  const props = (Array.isArray(features) ? features : []).map((f) => f?.properties).filter(Boolean)
  const totalPop = props.reduce((s, p) => s + (p.population || 0), 0)
  const ranked = [...props]
    .sort((a, b) => (b.risk_prob ?? 0) - (a.risk_prob ?? 0))
    .map((p, i) => ({ rank: i + 1, fips: p.fips, name: p.name, tier: p.risk_tier, prob: p.risk_prob ?? 0, expDecade: p.exp_decl_decade, population: p.population || 0 }))
  const tiers = TIER_ORDER.map((tier) => {
    const inTier = props.filter((p) => p.risk_tier === tier)
    const population = inTier.reduce((s, p) => s + (p.population || 0), 0)
    return { tier, counties: inTier.length, population, popShare: totalPop > 0 ? population / totalPop : 0 }
  })
  return { counties: props.length, totalPop, tiers, ranked }
}

// Alphabetical county list for the "Find a county" picker (keyboard and screen-reader path to every county).
export function countyOptions(features) {
  return (features || [])
    .map((f) => f?.properties)
    .filter((p) => p && /^\d{5}$/.test(String(p.fips)) && typeof p.name === 'string')
    .map((p) => ({ fips: String(p.fips), name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

// Side-by-side rows for "Compare with another county". `worse` says which way is riskier:
// 'high' (bigger is riskier), 'low' (smaller is riskier, e.g. distance to coast) or null (context only).
export const COMPARE_ROWS = [
  ['risk_prob', 'Model probability', 'high'],
  ['exp_decl_decade', 'Expected FEMA declarations / decade', 'high'],
  ['fema_hurricane_decl', 'FEMA hurricane declarations, 1953–2016', 'high'],
  ['hu_storms_100km', 'Hurricanes within 100 km', 'high'],
  ['mh_storms_200km', 'Major hurricanes within 200 km', 'high'],
  ['max_wind_100km_kt', 'Strongest wind within 100 km (kt)', 'high'],
  ['dist_coast_km', 'Distance to coast (km)', 'low'],
  ['population', 'Population', null],
]

/**
 * Compare two counties' properties row by row. Each row says which side is riskier
 * ('a', 'b' or null when equal, missing or not a risk measure). Returns null for a bad pair.
 */
export function compareCounties(a, b) {
  if (!a || !b || a.fips === b.fips) return null
  return COMPARE_ROWS.map(([key, label, worse]) => {
    const va = Number.isFinite(a[key]) ? a[key] : null
    const vb = Number.isFinite(b[key]) ? b[key] : null
    let riskier = null
    if (worse && va != null && vb != null && va !== vb) {
      riskier = (worse === 'high' ? va > vb : va < vb) ? 'a' : 'b'
    }
    return { key, label, a: va, b: vb, riskier }
  })
}

// Plain-language names for the model's inputs (keys from metrics.json).
export const FEATURE_LABELS = {
  hu_rate_200km: 'Hurricanes passing within 200 km (per decade)',
  hu_rate_100km: 'Hurricanes passing within 100 km (per decade)',
  hu_hours_100km: 'Hours of hurricane winds within 100 km',
  ts_rate_100km: 'Tropical storms within 100 km (per decade)',
  ts_rate_200km: 'Tropical storms within 200 km (per decade)',
  mh_rate_100km: 'Major hurricanes within 100 km (per decade)',
  mh_rate_200km: 'Major hurricanes within 200 km (per decade)',
  max_wind_100km_kt: 'Strongest wind within 100 km',
  log_dist_coast_km: 'Distance to the coast',
  log_pop: 'Population',
  landfalls_150km: 'Landfalls within 150 km',
}

/**
 * Standardized logistic-regression weights as rows for a "what drives the score" chart,
 * largest effect first. share = |weight| / largest |weight| (0-1). Unknown or bad values are skipped.
 */
export function coefficientRows(coefs, limit = 6) {
  if (!coefs || typeof coefs !== 'object') return []
  const rows = Object.entries(coefs)
    .filter(([key, w]) => Object.hasOwn(FEATURE_LABELS, key) && Number.isFinite(w) && w !== 0)
    .map(([key, w]) => ({ key, label: FEATURE_LABELS[key], weight: w, direction: w > 0 ? 'raises' : 'lowers' }))
    .sort((x, y) => Math.abs(y.weight) - Math.abs(x.weight) || x.key.localeCompare(y.key))
    .slice(0, limit)
  const top = rows.length ? Math.abs(rows[0].weight) : 1
  return rows.map((r) => ({ ...r, share: Math.abs(r.weight) / top }))
}

/** Saffir-Simpson label for a wind speed in knots. */
export function stormCategory(kt) {
  const v = Number(kt)
  if (!Number.isFinite(v) || v < 0) return 'Unknown'
  if (v < 34) return 'Tropical depression'
  if (v < 64) return 'Tropical storm'
  if (v < 83) return 'Category 1'
  if (v < 96) return 'Category 2'
  if (v < 113) return 'Category 3'
  if (v < 137) return 'Category 4'
  return 'Category 5'
}

// Distance (km) from a point to a track segment, in a flat projection centred on the point.
function pointToSegment(lat, lon, a, b) {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180)
  const ky = 110.574
  const ax = (a[1] - lon) * kx, ay = (a[0] - lat) * ky
  const bx = (b[1] - lon) * kx, by = (b[0] - lat) * ky
  const dx = bx - ax, dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0
  return { km: Math.hypot(ax + t * dx, ay + t * dy), kt: a[2] + t * (b[2] - a[2]) }
}

const cleanTrack = (storm) => (Array.isArray(storm?.track) ? storm.track.filter((p) => Array.isArray(p) && p.length >= 3 && p.every(Number.isFinite)) : [])

// Closest point of a cleaned track to a county center: distance (km) and wind there (kt).
function closestApproach(track, c) {
  let best = { km: Infinity, kt: 0 }
  const segs = track.length === 1 ? [[track[0], track[0]]] : track.slice(1).map((p, i) => [track[i], p])
  for (const [a, b] of segs) {
    const d = pointToSegment(c.lat, c.lon, a, b)
    if (d.km < best.km) best = d
  }
  return best
}

/**
 * Storms whose track passed within `withinKm` of a county center, counted by decade.
 * `hurricanes` had hurricane-force winds (64+ kt) at their closest point; `weaker` had less.
 * Every decade from the first to the last storm year in the record is listed, including empty ones.
 */
export function stormsByDecade(county, storms, withinKm = 100) {
  if (!Number.isFinite(county?.lat) || !Number.isFinite(county?.lon)) return null
  const valid = (Array.isArray(storms) ? storms : []).filter((s) => Number.isInteger(s?.year) && cleanTrack(s).length)
  if (!valid.length) return null
  const years = valid.map((s) => s.year)
  const firstYear = Math.min(...years), lastYear = Math.max(...years)
  const decades = []
  for (let d = Math.floor(firstYear / 10) * 10; d <= lastYear; d += 10) decades.push({ decade: d, hurricanes: 0, weaker: 0, total: 0 })
  for (const s of valid) {
    const best = closestApproach(cleanTrack(s), county)
    if (best.km > withinKm) continue
    const row = decades[(Math.floor(s.year / 10) * 10 - decades[0].decade) / 10]
    row[best.kt >= 64 ? 'hurricanes' : 'weaker'] += 1
    row.total += 1
  }
  return { decades, firstYear, lastYear, total: decades.reduce((n, r) => n + r.total, 0), max: Math.max(...decades.map((r) => r.total)) }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * Storms whose track passed within `withinKm` of a county center, counted by calendar month
 * (month of the storm's closest fix to SC, from `near_sc_date`). Months run from the first to the
 * last with a storm, never narrower than hurricane season (June to November).
 * `peak` lists the busiest month, or months when tied. Storms without a valid date are skipped.
 */
export function stormsByMonth(county, storms, withinKm = 100) {
  const near = stormsNear(county, storms, withinKm)
  if (!near) return null
  const all = MONTHS.map((name, i) => ({ month: i + 1, name, hurricanes: 0, weaker: 0, total: 0 }))
  for (const s of near) {
    const month = Number(/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.exec(s.near_sc_date ?? '')?.[1])
    if (!month) continue
    const row = all[month - 1]
    row[closestApproach(cleanTrack(s), county).kt >= 64 ? 'hurricanes' : 'weaker'] += 1
    row.total += 1
  }
  const total = all.reduce((n, r) => n + r.total, 0)
  if (!total) return null
  const max = Math.max(...all.map((r) => r.total))
  const used = all.filter((r) => r.total).map((r) => r.month)
  const from = Math.min(6, ...used), to = Math.max(11, ...used)
  return { months: all.slice(from - 1, to), total, max, peak: all.filter((r) => r.total === max).map((r) => r.name) }
}

/**
 * How often storms come near a county: years with at least one track within `withinKm` of its center,
 * out of every year from the first to the last storm in the record, the longest run of years without
 * one, and the latest storm and latest hurricane-strength pass (64+ kt at the closest point).
 * Counts of the past, not a forecast. Null when the county has no center or no storm came near.
 */
export function stormFrequency(county, storms, withinKm = 100) {
  const all = (Array.isArray(storms) ? storms : []).filter((s) => Number.isInteger(s?.year) && cleanTrack(s).length)
  const near = stormsNear(county, all, withinKm)
  if (!near?.length) return null
  const allYears = all.map((s) => s.year)
  const firstYear = Math.min(...allYears), lastYear = Math.max(...allYears)
  const hit = new Set(near.map((s) => s.year))
  let quiet = { years: 0, from: null, to: null }
  for (let y = firstYear, run = 0; y <= lastYear; y += 1) {
    run = hit.has(y) ? 0 : run + 1
    if (run > quiet.years) quiet = { years: run, from: y - run + 1, to: y }
  }
  // Newest first; storms in the same year are ordered by the date they were closest to SC.
  const newest = [...near].sort((a, b) => b.year - a.year || String(b.near_sc_date ?? '').localeCompare(String(a.near_sc_date ?? '')))
  const strong = newest.filter((s) => closestApproach(cleanTrack(s), county).kt >= 64)
  const label = (s) => (s ? { name: String(s.name ?? ''), year: s.year } : null)
  const years = lastYear - firstYear + 1
  return { firstYear, lastYear, years, stormYears: hit.size, share: hit.size / years, quiet, last: label(newest[0]), hurricanes: strong.length, lastHurricane: label(strong[0]) }
}

/** Storms whose track passed within `withinKm` of a county center, in the order given. Null when the county has no center. */
export function stormsNear(county, storms, withinKm = 100) {
  if (!Number.isFinite(county?.lat) || !Number.isFinite(county?.lon)) return null
  return (Array.isArray(storms) ? storms : []).filter((s) => closestApproach(cleanTrack(s), county).km <= withinKm)
}

/**
 * Summary of one historical storm for the map panel: peak strength over its life,
 * strength near SC, and the SC counties whose center it passed within `withinKm`, closest first.
 */
export function stormSummary(storm, features, withinKm = 100) {
  const track = cleanTrack(storm)
  if (!track.length) return null
  const peakKt = Math.max(...track.map((p) => p[2]))
  const counties = []
  for (const f of features || []) {
    const c = f?.properties
    if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lon)) continue
    const best = closestApproach(track, c)
    if (best.km <= withinKm) counties.push({ fips: c.fips, name: c.name, km: Math.round(best.km), kt: Math.round(best.kt / 5) * 5 })
  }
  counties.sort((a, b) => a.km - b.km || a.name.localeCompare(b.name))
  const nearScKt = Number.isFinite(storm.peak_near_sc_kt) ? storm.peak_near_sc_kt : null
  return {
    name: String(storm.name ?? ''), year: storm.year,
    peakKt, peakCategory: stormCategory(peakKt),
    nearScKt, nearScCategory: nearScKt == null ? null : stormCategory(nearScKt),
    counties,
  }
}

/**
 * Residents of the counties a storm's track passed near (from stormSummary output): how many, their share of
 * the state, and how many live where the storm still had hurricane-strength winds (64+ kt) at its closest point.
 * Null when no county is in range or no population is known.
 */
export function stormResidents(info, features) {
  const pop = new Map((features || []).map((f) => [f?.properties?.fips, f?.properties?.population]))
  const sum = (fipsList) => fipsList.reduce((t, id) => t + (Number.isFinite(pop.get(id)) ? pop.get(id) : 0), 0)
  const near = info?.counties || []
  const total = sum([...pop.keys()])
  const residents = sum(near.map((c) => c.fips))
  if (!residents) return null
  const strong = near.filter((c) => c.kt >= 64)
  return { residents, share: residents / total, hurricaneCounties: strong.length, hurricaneResidents: sum(strong.map((c) => c.fips)) }
}

export const STORM_CSV_COLUMNS = [
  'County', 'FIPS', 'Closest approach to county center (km)', 'Estimated wind there (kt)', 'Strength there',
  'Risk tier', 'Model probability', 'Population',
]

/** Counties near one storm's track as CSV text, closest first (from stormSummary output). */
export function stormCountiesCsv(info, features) {
  const byFips = new Map((features || []).map((f) => [f?.properties?.fips, f.properties]))
  const rows = (info?.counties || []).map((c) => {
    const p = byFips.get(c.fips) || {}
    return [c.name, c.fips, c.km, c.kt, stormCategory(c.kt), p.risk_tier, p.risk_prob, p.population].map(csvCell).join(',')
  })
  const note = csvCell(`${info?.name ?? ''} ${info?.year ?? ''}: counties whose center the track passed within 100 km. Wind is interpolated along the track (NOAA HURDAT2), rounded to 5 kt.`)
  return [STORM_CSV_COLUMNS.map(csvCell).join(','), ...rows, note].join('\r\n') + '\r\n'
}

export const COUNTY_STORM_COLUMNS = [
  'Storm', 'Year', 'Date closest to South Carolina', 'Closest approach to county center (km)', 'Estimated wind there (kt)', 'Strength there',
]

/** Every storm that passed within `withinKm` of a county center as CSV text, newest first. Null when there are none. */
export function countyStormsCsv(county, storms, withinKm = 100) {
  const near = stormsNear(county, storms, withinKm)
  if (!near?.length) return null
  const rows = [...near]
    .sort((a, b) => b.year - a.year || String(b.near_sc_date ?? '').localeCompare(String(a.near_sc_date ?? '')))
    .map((s) => {
      const best = closestApproach(cleanTrack(s), county)
      const kt = Math.round(best.kt / 5) * 5
      return [s.name, s.year, s.near_sc_date, Math.round(best.km), kt, stormCategory(kt)].map(csvCell).join(',')
    })
  const note = csvCell(`${county.name ?? ''} County: storm tracks that passed within ${withinKm} km of the county center. Wind is interpolated along the track (NOAA HURDAT2), rounded to 5 kt. A record of the past, not a forecast.`)
  return [COUNTY_STORM_COLUMNS.map(csvCell).join(','), ...rows, note].join('\r\n') + '\r\n'
}

/** Safe file name part for a storm CSV, e.g. "hugo-1989". */
export function stormFileSlug(info) {
  const slug = `${info?.name ?? ''}-${info?.year ?? ''}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return slug.slice(0, 40) || 'storm'
}

/** Sort choices for the county ranking table. dir 1 = smallest first, -1 = largest first. */
export const RANK_SORTS = {
  risk_prob: { label: 'Risk probability', dir: -1 },
  population: { label: 'Population', dir: -1 },
  hu_storms_100km: { label: 'Hurricanes within 100 km', dir: -1 },
  dist_coast_km: { label: 'Distance to coast (closest first)', dir: 1 },
}

/**
 * County ranking rows: optional risk tier filter, sorted by one RANK_SORTS measure.
 * Ties sort by name; missing values always go last. Unknown sort keys fall back to risk.
 */
export function rankCounties(features, { sortBy = 'risk_prob', tier = '' } = {}) {
  const key = Object.hasOwn(RANK_SORTS, sortBy) ? sortBy : 'risk_prob'
  const { dir } = RANK_SORTS[key]
  return (Array.isArray(features) ? features : [])
    .map((f) => f?.properties)
    .filter((p) => p && (!tier || p.risk_tier === tier))
    .map((p) => ({ fips: p.fips, name: p.name, tier: p.risk_tier, value: Number.isFinite(p[key]) ? p[key] : null }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) return (a.value === null) - (b.value === null) || a.name.localeCompare(b.name)
      return dir * (a.value - b.value) || a.name.localeCompare(b.name)
    })
}

/**
 * Totals for a group of counties the visitor picked (a service area, or places they own property).
 * Every county counts once; unknown FIPS codes are ignored. Null when nothing valid is picked.
 */
export function groupStats(features, fipsList) {
  const all = (Array.isArray(features) ? features : []).map((f) => f?.properties).filter(Boolean)
  const wanted = new Set(Array.isArray(fipsList) ? fipsList : [])
  const picked = all.filter((p) => wanted.has(p.fips))
  if (!picked.length) return null
  const people = (ps) => ps.reduce((s, p) => s + (p.population || 0), 0)
  const population = people(picked)
  const statePop = people(all)
  const highest = [...picked].sort((a, b) => (b.risk_prob ?? 0) - (a.risk_prob ?? 0) || a.name.localeCompare(b.name))[0]
  const tiers = Object.keys(TIER_COLORS)
    .map((tier) => picked.filter((p) => p.risk_tier === tier))
    .filter((ps) => ps.length)
    .map((ps) => ({ tier: ps[0].risk_tier, counties: ps.length, population: people(ps), share: population > 0 ? people(ps) / population : 0 }))
  return {
    counties: picked.length,
    population,
    stateShare: statePop > 0 ? population / statePop : 0,
    tiers,
    highest: { fips: highest.fips, name: highest.name, prob: highest.risk_prob ?? null },
  }
}

/** CSV of the picked counties only, same columns and order as the full table. Null when none match. */
export function groupCsv(features, fipsList) {
  const wanted = new Set(Array.isArray(fipsList) ? fipsList : [])
  const picked = (Array.isArray(features) ? features : []).filter((f) => f?.properties && wanted.has(f.properties.fips))
  return picked.length ? countiesToCsv(picked) : null
}

/**
 * Rows for the printable group report: the picked counties, highest model probability first,
 * each with its rank among all counties in the state. Empty when nothing valid is picked.
 */
export function groupReportRows(features, fipsList) {
  const wanted = new Set(Array.isArray(fipsList) ? fipsList : [])
  const byFips = new Map((Array.isArray(features) ? features : []).map((f) => f?.properties).filter(Boolean).map((p) => [p.fips, p]))
  return statewideReportStats(features).ranked
    .filter((r) => wanted.has(r.fips))
    .map((r) => {
      const p = byFips.get(r.fips)
      return { ...r, coastKm: p.dist_coast_km ?? null, hurricanes: p.hu_storms_100km ?? null, maxWindKt: p.max_wind_100km_kt ?? null }
    })
}
