import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, GeoJSON, Polyline, CircleMarker, Circle, Tooltip, ZoomControl, useMapEvents } from 'react-leaflet'
import { KbHeader, KbFooter } from './kb/KbChrome.jsx'
import { TIER_COLORS, decadeColor, windColor, sheltersWithin, escapeHtml, countiesToCsv, countyReportStats, countyFromHash, stormFromHash, shareHash, groupHash, groupFromHash, groupNameFromHash, cleanGroupName, GROUP_NAME_MAX, statewideReportStats, countyOptions, compareCounties, locationPoint, coefficientRows, stormSummary, stormResidents, stormCountiesCsv, stormFileSlug, rankCounties, RANK_SORTS, groupStats, groupCsv, groupReportRows, stormsByDecade, stormsByMonth, stormsNear, stormFrequency, countyStormsCsv } from './geo.js'

const DATA = `${import.meta.env.BASE_URL}data`
const SC_BOUNDS = [[32.03, -83.36], [35.22, -78.54]]
const DEFAULT_STORM = 'AL111989'
const FEATURED = ['AL111989', 'AL141954', 'AL081959', 'AL081999', 'AL142016', 'AL062018', 'AL052019', 'AL092022', 'AL102023']

function useJson(name, onError) {
  const [d, setD] = useState(null)
  useEffect(() => {
    fetch(`${DATA}/${name}`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json() })
      .then(setD)
      .catch(() => onError(true))
  }, [name, onError])
  return d
}

function ClickToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick(e.latlng) })
  return null
}

const fmt = (n) => (n == null ? '—' : n.toLocaleString())
const pct = (x) => `${(x * 100).toFixed(0)}%`

function downloadText(text, fileName) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function App() {
  const [error, setError] = useState(false)
  const counties = useJson('sc_counties.geojson', setError)
  const storms = useJson('storms.json', setError)
  const shelters = useJson('shelters.json', setError)
  const metrics = useJson('metrics.json', setError)

  const [colorBy, setColorBy] = useState('tier')
  const [selected, setSelected] = useState(null)
  const [stormId, setStormId] = useState(DEFAULT_STORM)
  const [showAll, setShowAll] = useState(false)
  const [nearOnly, setNearOnly] = useState(false)
  const [pick, setPick] = useState(null)
  const [radius, setRadius] = useState(40)
  const [tab, setTab] = useState('county')
  const [group, setGroup] = useState([]) // counties ticked in the Ranking tab; kept here so opening a county does not clear them
  const [groupName, setGroupName] = useState('') // as typed; cleaned wherever it is shown or shared
  const [copied, setCopied] = useState(false)
  const [compareFips, setCompareFips] = useState('')
  const [locStatus, setLocStatus] = useState('')
  const [locating, setLocating] = useState(false)
  const useMyLocation = () => {
    if (!navigator.geolocation) { setLocStatus('This browser cannot share a location. Tap the map instead.'); return }
    setLocating(true)
    setLocStatus('Finding your location…')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        const r = locationPoint(pos.coords)
        if (!r) setLocStatus('Could not read your location. Tap the map instead.')
        else if (r.outside) setLocStatus('You appear to be outside South Carolina. Tap the map to pick a spot.')
        else { setPick(r.point); setLocStatus('Pin dropped at your location.') }
      },
      (err) => {
        setLocating(false)
        setLocStatus(err?.code === 1 ? 'Location permission was declined. Tap the map instead.' : 'Could not get your location. Tap the map instead.')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }
  // Which printable report the print stylesheet shows: the picked county, the statewide summary, or the county group.
  const [printMode, setPrintMode] = useState('county')
  const [printRequest, setPrintRequest] = useState(0)
  useEffect(() => {
    if (!printRequest) return
    window.print()
  }, [printRequest])
  useEffect(() => {
    const reset = () => setPrintMode('county')
    window.addEventListener('afterprint', reset)
    return () => window.removeEventListener('afterprint', reset)
  }, [])
  const printReport = (mode) => { setPrintMode(mode); setPrintRequest((n) => n + 1) }

  // Share links: #county=<FIPS>&storm=<id> opens that county and storm track; picking either
  // updates the address bar. Writing waits until the link has been read once (hashReady).
  // #group=<FIPS>.<FIPS> opens the Ranking tab with those counties ticked; a group is only shared on request.
  const [hashReady, setHashReady] = useState(false)
  const [copiedFor, setCopiedFor] = useState('')
  useEffect(() => {
    if (!counties || !storms) return
    const fromHash = () => {
      const c = countyFromHash(window.location.hash, counties.features)
      if (c) { setSelected(c); setTab('county') }
      const g = groupFromHash(window.location.hash, counties.features)
      if (g) { setGroup(g); setGroupName(groupNameFromHash(window.location.hash)); setTab('rank') }
      const s = stormFromHash(window.location.hash, storms)
      if (s !== null) setStormId(s)
      setHashReady(true)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [counties, storms])
  useEffect(() => {
    setCopied(false)
    setCopiedFor('')
    if (!hashReady) return
    const h = shareHash(selected?.fips, stormId, DEFAULT_STORM)
    if (window.location.hash === h) return
    window.history.replaceState(null, '', h || window.location.pathname + window.location.search)
  }, [selected, stormId, hashReady])
  const copyLink = (what) => {
    const url = window.location.href.split('#')[0] + shareHash(selected?.fips, stormId, DEFAULT_STORM)
    navigator.clipboard?.writeText(url).then(
      () => { setCopied(what === 'county'); setCopiedFor(what) },
      () => { setCopied(false); setCopiedFor('') },
    )
  }

  const stormList = useMemo(() => {
    if (!storms) return []
    const feat = storms.filter((s) => FEATURED.includes(s.id))
    const rest = storms.filter((s) => !FEATURED.includes(s.id))
    return [...feat.sort((a, b) => b.year - a.year), ...rest]
  }, [storms])
  // Storms that passed near the picked county. The chosen storm stays in the menu even when it is not one of them.
  const nearStorms = useMemo(() => (selected ? stormsNear(selected, stormList) : null), [selected, stormList])
  const stormOptions = nearOnly && nearStorms
    ? stormList.filter((s) => s.id === stormId || nearStorms.includes(s))
    : stormList
  const countyList = useMemo(() => countyOptions(counties?.features), [counties])
  const pickCounty = (fips) => {
    const f = counties?.features.find((x) => x.properties.fips === fips)
    if (f) { setSelected(f.properties); setTab('county') }
  }
  const other = compareFips && compareFips !== selected?.fips ? counties?.features.find((x) => x.properties.fips === compareFips)?.properties : null
  const comparison = compareCounties(selected, other)
  const storm = storms?.find((s) => s.id === stormId)
  const stormInfo = useMemo(() => (storm && counties ? stormSummary(storm, counties.features) : null), [storm, counties])
  const nearby = pick && shelters ? sheltersWithin(pick, shelters, radius) : []

  const style = (f) => {
    const p = f.properties
    const fill = colorBy === 'tier' ? TIER_COLORS[p.risk_tier] : decadeColor(p.exp_decl_decade)
    const isSel = selected?.fips === p.fips
    return { fillColor: fill, fillOpacity: isSel ? 0.85 : 0.68, color: isSel ? '#0f172a' : '#ffffff', weight: isSel ? 3 : 0.9 }
  }
  const onEach = (f, layer) => {
    layer.on({ click: () => setSelected(f.properties) })
    layer.bindTooltip(`${escapeHtml(f.properties.name)} · ${escapeHtml(f.properties.risk_tier)}`, { sticky: true })
  }

  const scTotals = useMemo(() => {
    if (!counties) return null
    const by = {}
    let total = 0
    for (const f of counties.features) {
      const p = f.properties
      by[p.risk_tier] = (by[p.risk_tier] || 0) + (p.population || 0)
      total += p.population || 0
    }
    return { by, total }
  }, [counties])

  const m = metrics?.cv?.[metrics?.primary_model]?.all_counties
  const b = metrics?.cv?.baseline_distance_to_coast?.all_counties

  const loading = !counties || !metrics
  const tabs = [['county', 'County'], ['rank', 'Ranking'], ['shelters', 'Shelters'], ['model', 'Model']]

  return (
    <div className="kb kb-root sr" data-kb-project="stormready" data-print={printMode}>
      <a className="kb-skip" href="#panel">Skip to controls</a>
      <KbHeader project="stormready" full />
      <div className="sr-app">
        <div className="sr-top">
          <section className="sr-intro">
            <span className="kb-eyebrow">GIS + machine learning</span>
            <h1 className="kb-title">Hurricane risk &amp; shelter planning for South Carolina</h1>
            <p className="sr-lede">County-level risk for all 46 counties from 70+ years of NOAA storm tracks and FEMA disaster history.</p>
          </section>

          <div className="kb-kpis sr-kpis" aria-live="polite">
            {scTotals ? (
              <>
                <div className="kb-kpi"><b className="kb-kpi__value">{pct((scTotals.by['Very high'] || 0) / scTotals.total)}</b><span className="kb-kpi__label">of residents live in very-high-risk counties</span></div>
                <div className="kb-kpi"><b className="kb-kpi__value">{storms?.length ?? '—'}</b><span className="kb-kpi__label">storms within 150 km since 1950</span></div>
                <div className="kb-kpi"><b className="kb-kpi__value">{m ? m.roc_auc.toFixed(2) : '—'}</b><span className="kb-kpi__label">ROC-AUC on held-out states</span></div>
              </>
            ) : [0, 1, 2].map((i) => <div key={i} className="kb-kpi"><div className="kb-skeleton" style={{ height: 28, width: '55%' }} /><div className="kb-skeleton" style={{ height: 12, marginTop: 8 }} /></div>)}
          </div>
        </div>
        <main className="sr-map" aria-label="Map of South Carolina counties">
          {loading && !error && <div className="sr-map__overlay"><span className="kb-spinner" /> Loading county and storm data…</div>}
          {error && <div className="sr-map__overlay"><div className="kb-callout kb-callout--bad">Could not load the map data. Refresh to try again.</div></div>}
          <MapContainer bounds={SC_BOUNDS} boundsOptions={{ padding: [8, 8] }} zoomSnap={0.25} minZoom={5} zoomControl={false} style={{ height: '100%', width: '100%' }}>
            <ZoomControl position="topright" />
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
            {counties && <GeoJSON key={colorBy + (selected?.fips || '')} data={counties} style={style} onEachFeature={onEach} />}
            {showAll && storms?.map((s) => (
              <Polyline key={s.id} positions={s.track.map(([a, b]) => [a, b])} pathOptions={{ color: '#1e3a5f', weight: 1, opacity: 0.22 }} />
            ))}
            {storm && storm.track.slice(1).map((p, i) => (
              <Polyline key={i} positions={[storm.track[i].slice(0, 2), p.slice(0, 2)]} pathOptions={{ color: windColor(p[2]), weight: 4.5, lineCap: 'round' }}>
                <Tooltip sticky>{storm.name} {storm.year}: {p[2]} kt</Tooltip>
              </Polyline>
            ))}
            {tab === 'shelters' && shelters?.map((s) => (
              <CircleMarker key={s.shelter_id} center={[s.lat, s.lon]} radius={4} pathOptions={{ color: '#fff', weight: 1.5, fillColor: '#0369a1', fillOpacity: 0.95 }}>
                <Tooltip>{s.name}</Tooltip>
              </CircleMarker>
            ))}
            {tab === 'shelters' && pick && (
              <>
                <Circle center={pick} radius={radius * 1000} pathOptions={{ color: '#0369a1', weight: 1.5, fillOpacity: 0.07 }} />
                <CircleMarker center={pick} radius={7} pathOptions={{ color: '#0f172a', weight: 2.5, fillColor: '#fff', fillOpacity: 1 }} />
                {nearby.map((s) => <Polyline key={s.shelter_id} positions={[pick, [s.lat, s.lon]]} pathOptions={{ color: '#0369a1', dashArray: '4 5', weight: 1.75 }} />)}
              </>
            )}
            <ClickToPick onPick={(ll) => { if (tab === 'shelters') { setPick(ll); setLocStatus('') } }} />
          </MapContainer>
          <div className="sr-legend kb-card kb-card--pad-sm" aria-label="Map legend">
            <span className="sr-legend__title">{colorBy === 'tier' ? 'County risk tier' : 'FEMA declarations / decade'}</span>
            <Legend colorBy={colorBy} />
            {storm && <WindLegend />}
          </div>
        </main>

        <aside className="sr-panel" id="panel">
          <section className="kb-card kb-card--pad-sm sr-controls">
            <h2 className="kb-section-title">Map layers</h2>
            <label className="kb-field">Find a county
              <select className="kb-select" value={selected?.fips || ''} disabled={!counties} onChange={(e) => pickCounty(e.target.value)}>
                <option value="" disabled>Choose a county…</option>
                {countyList.map((c) => <option key={c.fips} value={c.fips}>{c.name}</option>)}
              </select>
            </label>
            <label className="kb-field">Color counties by
              <select className="kb-select" value={colorBy} onChange={(e) => setColorBy(e.target.value)}>
                <option value="tier">Risk tier (model probability)</option>
                <option value="decade">Expected FEMA declarations / decade</option>
              </select>
            </label>
            <label className="kb-field">Storm track
              <select className="kb-select" value={stormId} onChange={(e) => setStormId(e.target.value)}>
                <option value="">None</option>
                {stormOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.year}) · {s.peak_near_sc_kt} kt near SC</option>
                ))}
              </select>
            </label>
            {nearStorms && (
              <label className="kb-check">
                <input type="checkbox" checked={nearOnly} onChange={(e) => setNearOnly(e.target.checked)} /> List only the {nearStorms.length} storms within 100 km of {selected.name}
              </label>
            )}
            {stormInfo && <StormCard info={stormInfo} residents={stormResidents(stormInfo, counties.features)} onPick={pickCounty} />}
            {stormInfo && (
              <button type="button" className="kb-btn kb-btn--ghost kb-btn--sm" onClick={() => copyLink('storm')}>
                {copiedFor === 'storm' ? 'Link copied' : `Copy link to ${stormInfo.name} ${stormInfo.year}`}
              </button>
            )}
            {stormInfo && stormInfo.counties.length > 0 && (
              <button type="button" className="kb-btn kb-btn--ghost kb-btn--sm" onClick={() => downloadText(stormCountiesCsv(stormInfo, counties.features), `stormready-sc-${stormFileSlug(stormInfo)}-counties.csv`)}>
                Download {stormInfo.counties.length} counties near {stormInfo.name} (CSV)
              </button>
            )}
            <span className="sr-sr-only" aria-live="polite">{copiedFor === 'storm' ? 'Storm link copied to clipboard' : ''}</span>
            <label className="kb-check"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show all {storms?.length ?? ''} historical tracks</label>
            <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm" disabled={!counties} onClick={() => downloadText(countiesToCsv(counties.features), 'stormready-sc-county-risk.csv')}>
              Download county risk table (CSV)
            </button>
            <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm" disabled={!counties || !metrics} onClick={() => printReport('state')}>
              Print statewide summary (PDF)
            </button>
          </section>

          <div className="kb-tabs" role="tablist" aria-label="Details">
            {tabs.map(([t, label]) => (
              <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls="tabpanel" onClick={() => setTab(t)}>{label}</button>
            ))}
          </div>

          <section id="tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="sr-tabpanel kb-fade-in" key={tab}>
            {tab === 'county' && !selected && (
              <div className="kb-empty">
                <div className="kb-empty__icon" aria-hidden="true">⌖</div>
                <p className="kb-empty__title">Pick a county</p>
                <p>Tap any county on the map, or use Find a county, to see its risk score, storm history and strongest nearby hurricanes.</p>
              </div>
            )}
            {tab === 'county' && selected && (
              <div className="kb-card kb-card--pad-sm">
                <div className="sr-county__head">
                  <h3 className="kb-card__title">{selected.name} County</h3>
                  <span className="sr-tier" style={{ '--tier': TIER_COLORS[selected.risk_tier] }}>{selected.risk_tier} risk</span>
                </div>
                <div className="sr-prob" aria-label={`Model probability ${pct(selected.risk_prob)}`}>
                  <div className="sr-prob__bar"><span style={{ width: pct(selected.risk_prob), background: TIER_COLORS[selected.risk_tier] }} /></div>
                  <span className="num"><b>{pct(selected.risk_prob)}</b> probability of high disaster burden</span>
                </div>
                <table className="kb-table sr-table">
                  <tbody>
                    <tr><td>Population</td><td className="num">{fmt(selected.population)}</td></tr>
                    <tr><td>Expected FEMA hurricane declarations / decade</td><td className="num">{selected.exp_decl_decade}</td></tr>
                    <tr><td>Actual FEMA hurricane declarations, 1953–2016</td><td className="num">{selected.fema_hurricane_decl ?? '—'}</td></tr>
                    <tr><td>Distance to coast</td><td className="num">{selected.dist_coast_km} km</td></tr>
                    <tr><td>Tropical storms within 100 km (1953–2023)</td><td className="num">{selected.ts_storms_100km}</td></tr>
                    <tr><td>Hurricanes within 100 km</td><td className="num">{selected.hu_storms_100km}</td></tr>
                    <tr><td>Major hurricanes within 200 km</td><td className="num">{selected.mh_storms_200km}</td></tr>
                  </tbody>
                </table>
                <h4 className="kb-section-title sr-subhead">Strongest hurricanes within 100 km</h4>
                {selected.top_storms.length === 0 && <p className="sr-hint">None at hurricane strength in the record.</p>}
                <ul className="sr-list">
                  {selected.top_storms.map((s) => (
                    <li key={s.name + s.year}><span><b>{s.name}</b> {s.year}</span><span className="kb-pill kb-pill--neutral num">{s.wind_kt} kt · {s.km} km</span></li>
                  ))}
                </ul>
                <StormFrequency county={selected} storms={storms} />
                <DecadeChart county={selected} storms={storms} />
                <MonthChart county={selected} storms={storms} />
                <h4 className="kb-section-title sr-subhead">Compare with another county</h4>
                <label className="kb-field sr-compare-pick"><span className="sr-sr-only">Compare {selected.name} with</span>
                  <select className="kb-select" value={other ? compareFips : ''} onChange={(e) => setCompareFips(e.target.value)}>
                    <option value="">Choose a county to compare…</option>
                    {countyList.filter((c) => c.fips !== selected.fips).map((c) => <option key={c.fips} value={c.fips}>{c.name}</option>)}
                  </select>
                </label>
                {comparison && (
                  <div className="kb-table-wrap">
                    <table className="kb-table sr-table sr-compare">
                      <caption className="sr-sr-only">{selected.name} compared with {other.name}; the riskier value in each row is marked</caption>
                      <thead><tr><th scope="col">Measure</th><th scope="col" className="num">{selected.name}</th><th scope="col" className="num">{other.name}</th></tr></thead>
                      <tbody>
                        {comparison.map((r) => (
                          <tr key={r.key}>
                            <td>{r.label}</td>
                            {['a', 'b'].map((side) => {
                              const v = r[side]
                              const text = v == null ? '—' : r.key === 'risk_prob' ? pct(v) : fmt(v)
                              return <td key={side} className="num">{r.riskier === side ? <b>{text}<span className="sr-sr-only"> (riskier)</span></b> : text}</td>
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="sr-hint">Bold marks the riskier value in each row. Population is shown for context.</p>
                  </div>
                )}
                <div className="sr-actions">
                  <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm sr-print-btn" onClick={() => printReport('county')}>
                    Print or save county report (PDF)
                  </button>
                  {nearStorms?.length > 0 && (
                    <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm" onClick={() => downloadText(countyStormsCsv(selected, storms), `stormready-sc-${stormFileSlug({ name: selected.name })}-storms.csv`)}>
                      Download {nearStorms.length} storms near {selected.name} (CSV)
                    </button>
                  )}
                  <button type="button" className="kb-btn kb-btn--ghost kb-btn--sm" onClick={() => copyLink('county')}>
                    {copied ? 'Link copied' : 'Copy link to this county'}
                  </button>
                </div>
                <span className="sr-sr-only" aria-live="polite">{copiedFor === 'county' ? 'Link copied to clipboard' : ''}</span>
              </div>
            )}

            {tab === 'rank' && counties && <RankTable features={counties.features} onPick={pickCounty} group={group} setGroup={setGroup} groupName={groupName} setGroupName={setGroupName} onPrintGroup={() => printReport('group')} />}

            {tab === 'shelters' && (
              <div className="kb-card kb-card--pad-sm kb-stack">
                <label className="kb-field">Search radius <b className="sr-radius num">{radius} km</b>
                  <input className="kb-range" type="range" min="10" max="150" step="5" value={radius} onChange={(e) => setRadius(+e.target.value)} />
                </label>
                <div className="sr-locate">
                  <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm" onClick={useMyLocation} disabled={locating}>Use my location</button>
                  <span className="sr-locate__note">Stays on this device. Nothing is sent or saved.</span>
                </div>
                <p className="sr-locate__status" role="status">{locStatus}</p>
                {!pick && (
                  <div className="kb-empty">
                    <div className="kb-empty__icon" aria-hidden="true">⌂</div>
                    <p className="kb-empty__title">Drop a pin</p>
                    <p>Tap anywhere on the map to list the closest shelters within {radius} km.</p>
                  </div>
                )}
                {pick && nearby.length === 0 && <div className="kb-callout kb-callout--warn">No shelters within {radius} km. Widen the radius.</div>}
                {nearby.length > 0 && (
                  <ol className="sr-list sr-list--numbered">
                    {nearby.map((s) => <li key={s.shelter_id}><span>{s.name}</span><span className="kb-pill num">{s.km.toFixed(1)} km{s.capacity ? ` · cap ${s.capacity}` : ''}</span></li>)}
                  </ol>
                )}
                {shelters?.[0]?.source === 'placeholder' && (
                  <div className="kb-callout kb-callout--warn">Shelter points are placeholders (one planning hub per county) until the live FEMA National Shelter System feed is connected.</div>
                )}
              </div>
            )}

            {tab === 'model' && metrics && (
              <div className="kb-card kb-card--pad-sm sr-model">
                <p><b>Question.</b> Will a county face a high hurricane-disaster burden (4+ FEMA hurricane declarations)?</p>
                <p><b>Inputs.</b> NOAA HURDAT2 storm exposure (counts and intensity within 100/200 km), distance to coast, population. FEMA history is the label only.</p>
                <p><b>Validation.</b> 5-fold leave-states-out on {fmt(metrics.n_counties)} counties east of 100°W; South Carolina also held out entirely.</p>
                <div className="kb-table-wrap">
                  <table className="kb-table">
                    <thead><tr><th>Metric</th><th className="num">Model</th><th className="num">Coast baseline</th></tr></thead>
                    <tbody>
                      <tr><td>ROC-AUC</td><td className="num"><b>{m.roc_auc.toFixed(3)}</b></td><td className="num">{b.roc_auc.toFixed(3)}</td></tr>
                      <tr><td>PR-AUC</td><td className="num"><b>{m.pr_auc.toFixed(3)}</b></td><td className="num">{b.pr_auc.toFixed(3)}</td></tr>
                      <tr><td>Brier (lower is better)</td><td className="num"><b>{m.brier.toFixed(3)}</b></td><td className="num">{b.brier.toFixed(3)}</td></tr>
                      <tr><td>F1</td><td className="num"><b>{m.f1.toFixed(3)}</b></td><td className="num">{b.f1.toFixed(3)}</td></tr>
                    </tbody>
                  </table>
                </div>
                <DriverChart coefs={metrics.logit_coefficients_standardized} />
                {metrics.forward_check_sc && (
                  <div className="kb-callout kb-callout--accent"><span><b>Out-of-time check.</b> Hurricane Ian 2022: {metrics.forward_check_sc.Ian.ia_counties_in_model_top10}/{metrics.forward_check_sc.Ian.ia_counties} housing-aid counties were in the model's top 10. Hurricane Helene 2024 hit the Upstate inland and the model missed it (AUC {metrics.forward_check_sc.Helene.roc_auc}), which is why v0.2 adds rainfall and terrain.</span></div>
                )}
              </div>
            )}
          </section>
          <p className="sr-disclaimer">Data: NOAA NHC HURDAT2, FEMA OpenFEMA, US Census. Educational planning demo, not an evacuation order or official forecast; provided as is, without warranty. In an emergency follow SCEMD and local officials.</p>
        </aside>
      </div>
      {selected && counties && metrics && <CountyReport county={selected} counties={counties} metrics={metrics} />}
      {counties && metrics && <StatewideReport counties={counties} metrics={metrics} />}
      {counties && metrics && group.length > 0 && <GroupReport group={group} name={cleanGroupName(groupName)} counties={counties} metrics={metrics} />}
      <KbFooter project="stormready" legalHref="https://github.com/kevinbenii/stormready-sc/blob/main/LEGAL.md"
        note="GIS + ML hurricane risk model and shelter finder. Python, scikit-learn, SQL, React and Leaflet." />
    </div>
  )
}

const linkToGroup = (group, name) => window.location.href.split('#')[0] + groupHash(group, name)

function RankTable({ features, onPick, group, setGroup, groupName, setGroupName, onPrintGroup }) {
  const [sortBy, setSortBy] = useState('risk_prob')
  const [tier, setTier] = useState('')
  const rows = useMemo(() => rankCounties(features, { sortBy, tier }), [features, sortBy, tier])
  const picked = useMemo(() => groupStats(features, group), [features, group])
  const toggle = (fips) => setGroup((g) => (g.includes(fips) ? g.filter((x) => x !== fips) : [...g, fips]))
  const show = (v) => (v == null ? '—' : sortBy === 'risk_prob' ? pct(v) : sortBy === 'dist_coast_km' ? `${fmt(v)} km` : fmt(v))
  return (
    <div className="kb-card kb-card--pad-sm kb-stack">
      <div className="sr-rank__controls">
        <label className="kb-field">Rank by
          <select className="kb-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            {Object.entries(RANK_SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </label>
        <label className="kb-field">Risk tier
          <select className="kb-select" value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="">All tiers</option>
            {Object.keys(TIER_COLORS).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <p className="sr-hint" role="status">{rows.length} {rows.length === 1 ? 'county' : 'counties'}. Choose one to open its details, or tick several to add them up as a group.</p>
      {rows.length > 0 && (
        <div className="kb-table-wrap sr-rank__wrap" tabIndex={0} role="region" aria-label="County ranking">
          <table className="kb-table sr-table sr-rank">
            <thead><tr><th scope="col"><span className="sr-sr-only">In group</span></th><th scope="col">#</th><th scope="col">County</th><th scope="col">Tier</th><th scope="col" className="num">{RANK_SORTS[sortBy].label.replace(/ \(.*/, '')}</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.fips}>
                  <td><input type="checkbox" className="sr-rank__tick" checked={group.includes(r.fips)} onChange={() => toggle(r.fips)} aria-label={`Add ${r.name} to my group`} /></td>
                  <td>{i + 1}</td>
                  <td><button type="button" className="sr-rank__county" onClick={() => onPick(r.fips)}>{r.name}</button></td>
                  <td><span className="sr-rank__tier"><i style={{ background: TIER_COLORS[r.tier] }} aria-hidden="true" />{r.tier}</span></td>
                  <td className="num">{show(r.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <GroupSummary key={group.join('.')} picked={picked} link={linkToGroup(group, groupName)} name={groupName} onName={setGroupName} onClear={() => { setGroup([]); setGroupName('') }} onDownload={() => downloadText(groupCsv(features, group), 'stormready-sc-my-counties.csv')} onPrint={onPrintGroup} />
    </div>
  )
}

function GroupSummary({ picked, link, name, onName, onClear, onDownload, onPrint }) {
  const [linkState, setLinkState] = useState('') // '' | 'copied' | 'manual' (clipboard blocked: show the link instead)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setLinkState('copied')
    } catch {
      setLinkState('manual')
    }
  }
  return (
    <section className="sr-group" aria-labelledby="sr-group-title">
      <h3 id="sr-group-title">Your county group</h3>
      <div role="status">
        {!picked && <p className="sr-hint">No counties ticked yet. Tick a service area, or the places where you own property, to see their combined exposure.</p>}
        {picked && (
          <>
            <p><b>{picked.counties} {picked.counties === 1 ? 'county' : 'counties'}</b>, {fmt(picked.population)} residents ({pct(picked.stateShare)} of the state).</p>
            <ul>
              {picked.tiers.map((t) => (
                <li key={t.tier}><span className="sr-rank__tier"><i style={{ background: TIER_COLORS[t.tier] }} aria-hidden="true" />{t.tier}:</span> {t.counties} {t.counties === 1 ? 'county' : 'counties'}, {pct(t.share)} of the group's residents</li>
              ))}
            </ul>
            <p className="sr-hint">Highest risk in the group: {picked.highest.name}{picked.highest.prob == null ? '' : ` (${pct(picked.highest.prob)})`}. Each county keeps its own score; this is not a combined probability.</p>
          </>
        )}
      </div>
      {picked && (
        <label className="kb-field sr-group__name">Name this group (optional)
          <input className="kb-input" type="text" value={name} maxLength={GROUP_NAME_MAX} autoComplete="off" placeholder="Lowcountry offices" aria-describedby="sr-group-name-hint" onChange={(e) => { onName(e.target.value); setLinkState('') }} />
          <span id="sr-group-name-hint" className="sr-hint">Shown on the printed report and included in the link you copy.</span>
        </label>
      )}
      {picked && (
        <div className="sr-group__actions">
          <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm" onClick={onDownload}>Download this group (CSV)</button>
          <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm" onClick={onPrint}>Print or save group report (PDF)</button>
          <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm" onClick={copy}>{linkState === 'copied' ? 'Link copied' : 'Copy link to this group'}</button>
          <button type="button" className="kb-btn kb-btn--ghost kb-btn--sm" onClick={onClear}>Clear group</button>
        </div>
      )}
      <span className="sr-sr-only" role="status">{linkState === 'copied' ? 'Link to this county group copied' : ''}</span>
      {linkState === 'manual' && (
        <label className="kb-field sr-group__link">Copy this link
          <input className="kb-input" type="text" readOnly value={link} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </section>
  )
}

// Horizontal bars of storm counts, split by strength at the closest point. Shared by the decade and month charts.
function StormBars({ rows, max }) {
  return (
    <>
      <ul>
        {rows.map((r) => (
          <li key={r.label}>
            <span className="num">{r.label}</span>
            <span className="sr-decades__track" aria-hidden="true">
              {r.hurricanes > 0 && <span className="sr-decades__bar sr-decades__bar--hu" style={{ width: `${(r.hurricanes / max) * 100}%` }} />}
              {r.weaker > 0 && <span className="sr-decades__bar" style={{ width: `${(r.weaker / max) * 100}%` }} />}
            </span>
            <span className="num sr-decades__value">{r.total}<span className="sr-sr-only"> storms, {r.hurricanes} at hurricane strength</span></span>
          </li>
        ))}
      </ul>
      <p className="sr-decades__key"><span><i className="sr-decades__bar--hu" aria-hidden="true" />Hurricane strength at closest point</span><span><i aria-hidden="true" />Weaker</span></p>
    </>
  )
}

function StormFrequency({ county, storms }) {
  const d = useMemo(() => stormFrequency(county, storms), [county, storms])
  if (!d) return null
  const named = (s) => `${s.name} (${s.year})`
  return (
    <section className="sr-freq" aria-labelledby="freq-title">
      <h4 id="freq-title" className="kb-section-title sr-subhead">How often storms come close</h4>
      <p className="sr-hint">A storm track passed within 100 km in <b>{d.stormYears} of {d.years} years</b> ({pct(d.share)}), {d.firstYear}–{d.lastYear}. This counts the past; it is not a forecast.</p>
      <dl>
        <div><dt>Most recent storm</dt><dd>{named(d.last)}</dd></div>
        <div><dt>Most recent at hurricane strength</dt><dd>{d.lastHurricane ? named(d.lastHurricane) : 'None in this record'}</dd></div>
        <div><dt>Longest quiet stretch</dt><dd>{d.quiet.years === 0 ? 'None' : d.quiet.years === 1 ? `1 year (${d.quiet.from})` : `${d.quiet.years} years (${d.quiet.from}–${d.quiet.to})`}</dd></div>
      </dl>
    </section>
  )
}

function MonthChart({ county, storms }) {
  const d = useMemo(() => stormsByMonth(county, storms), [county, storms])
  if (!d) return null
  return (
    <figure className="sr-decades">
      <figcaption>
        <h4 className="kb-section-title sr-subhead">Storms by month</h4>
        <p className="sr-hint">When to be ready: {d.peak.length === 1 ? `${d.peak[0]} is the busiest month` : `${d.peak.join(' and ')} are the busiest months`}, with {d.max} of {d.total} storms{d.peak.length > 1 ? ' each' : ''}.</p>
      </figcaption>
      <StormBars rows={d.months.map((r) => ({ ...r, label: r.name.slice(0, 3) }))} max={d.max} />
    </figure>
  )
}

function DecadeChart({ county, storms }) {
  const d = useMemo(() => stormsByDecade(county, storms), [county, storms])
  if (!d || d.total === 0) return null
  return (
    <figure className="sr-decades">
      <figcaption>
        <h4 className="kb-section-title sr-subhead">Storms by decade</h4>
        <p className="sr-hint">{d.total} storm tracks passed within 100 km of the county center, {d.firstYear}–{d.lastYear}.</p>
      </figcaption>
      <StormBars rows={d.decades.map((r) => ({ ...r, label: `${r.decade}s` }))} max={d.max} />
      <p className="sr-hint">Includes tropical depressions, so totals can differ from the counts above. The first and last decades are partial.</p>
    </figure>
  )
}

function DriverChart({ coefs }) {
  const rows = coefficientRows(coefs)
  if (!rows.length) return null
  return (
    <figure className="sr-drivers">
      <figcaption><b>What drives the score.</b> Standardized model weights, largest first. Blue raises the risk, gray lowers it.</figcaption>
      <ul>
        {rows.map((r) => (
          <li key={r.key}>
            <span className="sr-drivers__label">{r.label}</span>
            <span className="sr-drivers__track" aria-hidden="true"><span className={`sr-drivers__bar sr-drivers__bar--${r.direction}`} style={{ width: `${Math.round(r.share * 100)}%` }} /></span>
            <span className="sr-drivers__value num">{r.direction} · {Math.abs(r.weight).toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <p className="sr-drivers__note">Storm counts overlap, so weights are read together: a county near many tropical storms but few hurricanes scores lower than one where those storms were hurricanes.</p>
    </figure>
  )
}

function StormCard({ info, residents, onPick }) {
  const shown = info.counties.slice(0, 6)
  const more = info.counties.length - shown.length
  return (
    <div className="sr-storm" aria-live="polite">
      <p className="sr-storm__head">
        <b>{info.name} {info.year}</b>: peak {info.peakKt} kt ({info.peakCategory})
        {info.nearScKt != null && <>, {info.nearScKt} kt near SC ({info.nearScCategory})</>}
      </p>
      {info.counties.length === 0 ? (
        <p className="sr-hint">Its center stayed more than 100 km from every county center.</p>
      ) : (
        <>
          <p className="sr-hint">Passed within 100 km of {info.counties.length} county {info.counties.length === 1 ? 'center' : 'centers'}, closest first:</p>
          <ul className="sr-storm__list">
            {shown.map((c) => (
              <li key={c.fips}>
                <button type="button" className="sr-storm__county" onClick={() => onPick(c.fips)} aria-label={`Open ${c.name} County, ${c.km} km from the track at about ${c.kt} knots`}>
                  {c.name} <span className="num">{c.km} km · {c.kt} kt</span>
                </button>
              </li>
            ))}
            {more > 0 && <li className="sr-hint">+{more} more</li>}
          </ul>
          {residents && (
            <p className="sr-hint sr-storm__people">
              About <b>{fmt(residents.residents)}</b> people live in {info.counties.length === 1 ? 'that county' : 'those counties'} ({(residents.share * 100).toFixed(0)}% of the state).{' '}
              {residents.hurricaneCounties > 0
                ? <>{residents.hurricaneCounties === info.counties.length ? 'All of them live' : <><b>{fmt(residents.hurricaneResidents)}</b> live</>} where the storm still had hurricane-strength winds at its closest point.</>
                : 'The storm was below hurricane strength by the time it was closest to them.'}
              {' '}Uses population from about 2016, so it shows who a repeat of this track would pass near, not who was there in {info.year}.
            </p>
          )}
        </>
      )}
    </div>
  )
}

const WIND = [['Tropical depression', '#4c9be8'], ['Tropical storm', '#f2b705'], ['Hurricane 1–2', '#e8590c'], ['Major 3', '#c51b8a'], ['Major 4–5', '#7a0177']]
function WindLegend() {
  return (
    <div className="sr-legend__wind">
      <span className="sr-legend__title">Storm wind</span>
      <div className="sr-swatches">{WIND.map(([k, c]) => <span key={k}><i style={{ background: c, height: 4, borderRadius: 2 }} />{k}</span>)}</div>
    </div>
  )
}

function Legend({ colorBy }) {
  if (colorBy === 'tier') {
    return (
      <div className="sr-swatches">
        {Object.entries(TIER_COLORS).map(([k, c]) => <span key={k}><i style={{ background: c }} />{k}</span>)}
      </div>
    )
  }
  return (
    <div className="sr-swatches">
      {[0.2, 0.6, 1.0, 1.4, 1.8].map((v) => <span key={v}><i style={{ background: decadeColor(v) }} />{v}</span>)}
    </div>
  )
}

/** One-page printable county report. Hidden on screen; the print stylesheet shows only this. */
function CountyReport({ county, counties, metrics }) {
  const stats = countyReportStats(county.fips, counties.features)
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  return (
    <article className="sr-report sr-report--county" aria-hidden="true">
      <header className="sr-report__head">
        <div>
          <p className="sr-report__kicker">StormReady SC · County hurricane risk report</p>
          <h1>{county.name} County, South Carolina</h1>
        </div>
        <p className="sr-report__date">Generated {today}</p>
      </header>
      <section className="sr-report__summary">
        <div><span>Risk tier</span><b>{county.risk_tier}</b></div>
        <div><span>Model probability</span><b>{pct(county.risk_prob)}</b></div>
        {stats && <div><span>Statewide rank</span><b>{stats.rank} of {stats.of}</b></div>}
        {stats && <div><span>Share of SC residents</span><b>{(stats.popShare * 100).toFixed(1)}%</b></div>}
      </section>
      <p>
        {county.name} County ranks {stats?.rank ?? '—'} of {stats?.of ?? 46} South Carolina counties by modelled hurricane-disaster burden
        and is one of {stats?.sameTier ?? '—'} counties in the {String(county.risk_tier).toLowerCase()} tier.
        The model expects about {county.exp_decl_decade} FEMA hurricane declarations per decade.
      </p>
      <h2>Exposure and history</h2>
      <table>
        <tbody>
          <tr><td>Population</td><td>{fmt(county.population)}</td></tr>
          <tr><td>Distance to coast</td><td>{county.dist_coast_km} km</td></tr>
          <tr><td>FEMA hurricane declarations, 1953–2016</td><td>{county.fema_hurricane_decl ?? '—'}</td></tr>
          <tr><td>Expected FEMA hurricane declarations per decade</td><td>{county.exp_decl_decade}</td></tr>
          <tr><td>Tropical storms within 100 km (1953–2023)</td><td>{county.ts_storms_100km}</td></tr>
          <tr><td>Hurricanes within 100 km</td><td>{county.hu_storms_100km}</td></tr>
          <tr><td>Major hurricanes within 200 km</td><td>{county.mh_storms_200km}</td></tr>
          <tr><td>Strongest wind within 100 km</td><td>{county.max_wind_100km_kt ?? '—'} kt</td></tr>
        </tbody>
      </table>
      <h2>Strongest hurricanes within 100 km</h2>
      {county.top_storms.length === 0 ? <p>None at hurricane strength in the record.</p> : (
        <table>
          <thead><tr><th>Storm</th><th>Year</th><th>Peak wind</th><th>Closest approach</th></tr></thead>
          <tbody>{county.top_storms.map((s) => <tr key={s.name + s.year}><td>{s.name}</td><td>{s.year}</td><td>{s.wind_kt} kt</td><td>{s.km} km</td></tr>)}</tbody>
        </table>
      )}
      <ReportNotes metrics={metrics} />
    </article>
  )
}

/** Printable statewide summary: tier breakdown and every county ranked. Hidden on screen. */
function StatewideReport({ counties, metrics }) {
  const s = statewideReportStats(counties.features)
  const m = metrics?.cv?.[metrics?.primary_model]?.all_counties
  const top = s.tiers[0]
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  return (
    <article className="sr-report sr-report--state" aria-hidden="true">
      <header className="sr-report__head">
        <div>
          <p className="sr-report__kicker">StormReady SC · Statewide hurricane risk summary</p>
          <h1>South Carolina, all {s.counties} counties</h1>
        </div>
        <p className="sr-report__date">Generated {today}</p>
      </header>
      <section className="sr-report__summary">
        {s.tiers.map((t) => (
          <div key={t.tier}><span>{t.tier} risk</span><b>{t.counties} counties</b><span>{(t.popShare * 100).toFixed(0)}% of residents</span></div>
        ))}
      </section>
      <p>
        {top.counties} of {s.counties} counties, home to {(top.popShare * 100).toFixed(0)}% of South Carolina residents ({fmt(top.population)} people),
        fall in the very high tier for modelled long-run hurricane-disaster burden. Counties are ranked below by model probability.
      </p>
      <h2>Counties ranked by model probability</h2>
      <table className="sr-report__ranked">
        <thead><tr><th>#</th><th>County</th><th>Tier</th><th>Probability</th><th>FEMA decl. / decade</th><th>Population</th></tr></thead>
        <tbody>
          {s.ranked.map((r) => (
            <tr key={r.fips}><td>{r.rank}</td><td>{r.name}</td><td>{r.tier}</td><td>{pct(r.prob)}</td><td>{r.expDecade}</td><td>{fmt(r.population)}</td></tr>
          ))}
        </tbody>
      </table>
      <ReportNotes metrics={metrics} />
    </article>
  )
}

/** Printable report for the counties ticked in the Ranking tab. Hidden on screen. */
function GroupReport({ group, name, counties, metrics }) {
  const g = groupStats(counties.features, group)
  if (!g) return null
  const rows = groupReportRows(counties.features, group)
  const noun = g.counties === 1 ? 'county' : 'counties'
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const cell = (v, unit = '') => (v == null ? '—' : `${fmt(v)}${unit}`)
  return (
    <article className="sr-report sr-report--group" aria-hidden="true">
      <header className="sr-report__head">
        <div>
          <p className="sr-report__kicker">StormReady SC · County group hurricane risk report</p>
          <h1>{name || `${g.counties} South Carolina ${noun}`}</h1>
          {name && <p>{g.counties} South Carolina {noun}</p>}
        </div>
        <p className="sr-report__date">Generated {today}</p>
      </header>
      <section className="sr-report__summary">
        <div><span>Residents</span><b>{fmt(g.population)}</b></div>
        <div><span>Share of SC residents</span><b>{(g.stateShare * 100).toFixed(1)}%</b></div>
        <div><span>Highest risk</span><b>{g.highest.name}</b></div>
        <div><span>Its statewide rank</span><b>{rows[0].rank} of {counties.features.length}</b></div>
      </section>
      <h2>Residents by risk tier</h2>
      <table>
        <thead><tr><th>Tier</th><th>Counties</th><th>Residents</th><th>Share of the group</th></tr></thead>
        <tbody>{g.tiers.map((t) => <tr key={t.tier}><td>{t.tier}</td><td>{t.counties}</td><td>{fmt(t.population)}</td><td>{pct(t.share)}</td></tr>)}</tbody>
      </table>
      <h2>Counties in this group, highest risk first</h2>
      <table className="sr-report__ranked">
        <thead><tr><th>County</th><th>SC rank</th><th>Tier</th><th>Probability</th><th>Population</th><th>To coast</th><th>Hurricanes within 100 km</th><th>Strongest wind</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.fips}><td>{r.name}</td><td>{r.rank}</td><td>{r.tier}</td><td>{pct(r.prob)}</td><td>{fmt(r.population)}</td><td>{cell(r.coastKm, ' km')}</td><td>{cell(r.hurricanes)}</td><td>{cell(r.maxWindKt, ' kt')}</td></tr>
          ))}
        </tbody>
      </table>
      <p>Each county keeps its own score. The group has no combined probability, because one storm can reach several counties at once.</p>
      <ReportNotes metrics={metrics} />
    </article>
  )
}

/** Model note and data credit that close every printed report. */
function ReportNotes({ metrics }) {
  const m = metrics?.cv?.[metrics?.primary_model]?.all_counties
  return (
    <>
      <h2>About the model</h2>
      <p>
        Logistic regression on NOAA HURDAT2 storm exposure, distance to coast and population, labelled with FEMA disaster history
        and validated leave-states-out{m ? ` (ROC-AUC ${m.roc_auc.toFixed(2)}, Brier ${m.brier.toFixed(3)})` : ''}. It scores long-run
        burden, not a specific storm, and under-weights inland rainfall flooding such as Helene in 2024.
      </p>
      <footer className="sr-report__foot">
        Data: NOAA NHC HURDAT2, FEMA OpenFEMA, US Census. Educational planning aid, not an evacuation order or official forecast;
        provided as is, without warranty. In an emergency follow SCEMD and local officials. kevinbenii.github.io/stormready-sc
      </footer>
    </>
  )
}
