import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, GeoJSON, Polyline, CircleMarker, Circle, Tooltip, useMapEvents } from 'react-leaflet'
import { TIER_COLORS, decadeColor, windColor, sheltersWithin, escapeHtml } from './geo.js'

const DATA = `${import.meta.env.BASE_URL}data`
const SC_CENTER = [33.75, -80.9]
const FEATURED = ['AL111989', 'AL141954', 'AL081959', 'AL081999', 'AL142016', 'AL062018', 'AL052019', 'AL092022', 'AL102023']

function useJson(name) {
  const [d, setD] = useState(null)
  useEffect(() => {
    fetch(`${DATA}/${name}`).then((r) => r.json()).then(setD)
  }, [name])
  return d
}

function ClickToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick(e.latlng) })
  return null
}

const fmt = (n) => (n == null ? '—' : n.toLocaleString())
const pct = (x) => `${(x * 100).toFixed(0)}%`

export default function App() {
  const counties = useJson('sc_counties.geojson')
  const storms = useJson('storms.json')
  const shelters = useJson('shelters.json')
  const metrics = useJson('metrics.json')

  const [colorBy, setColorBy] = useState('tier')
  const [selected, setSelected] = useState(null)
  const [stormId, setStormId] = useState('AL111989')
  const [showAll, setShowAll] = useState(false)
  const [pick, setPick] = useState(null)
  const [radius, setRadius] = useState(40)
  const [tab, setTab] = useState('county')

  const stormList = useMemo(() => {
    if (!storms) return []
    const feat = storms.filter((s) => FEATURED.includes(s.id))
    const rest = storms.filter((s) => !FEATURED.includes(s.id))
    return [...feat.sort((a, b) => b.year - a.year), ...rest]
  }, [storms])
  const storm = storms?.find((s) => s.id === stormId)
  const nearby = pick && shelters ? sheltersWithin(pick, shelters, radius) : []

  const style = (f) => {
    const p = f.properties
    const fill = colorBy === 'tier' ? TIER_COLORS[p.risk_tier] : decadeColor(p.exp_decl_decade)
    const isSel = selected?.fips === p.fips
    return { fillColor: fill, fillOpacity: 0.62, color: isSel ? '#111' : '#fff', weight: isSel ? 2.5 : 0.8 }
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

  return (
    <div className="app">
      <aside className="side">
        <header>
          <h1>StormReady SC</h1>
          <p className="sub">Hurricane risk and shelter planning for South Carolina's 46 counties, from 70+ years of NOAA storm tracks and FEMA disaster history.</p>
        </header>

        {scTotals && (
          <div className="kpis">
            <div><b>{pct((scTotals.by['Very high'] || 0) / scTotals.total)}</b><span>of residents in very-high-risk counties</span></div>
            <div><b>{storms?.length ?? '—'}</b><span>storms within 150 km since 1950</span></div>
            <div><b>{m ? m.roc_auc.toFixed(2) : '—'}</b><span>model ROC-AUC (held-out states)</span></div>
          </div>
        )}

        <section>
          <h2>Map layers</h2>
          <label className="row">Color counties by
            <select value={colorBy} onChange={(e) => setColorBy(e.target.value)}>
              <option value="tier">Risk tier (model probability)</option>
              <option value="decade">Expected FEMA declarations / decade</option>
            </select>
          </label>
          <label className="row">Storm track
            <select value={stormId} onChange={(e) => setStormId(e.target.value)}>
              <option value="">None</option>
              {stormList.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.year}) · {s.peak_near_sc_kt} kt near SC</option>
              ))}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show all {storms?.length} historical tracks</label>
          <Legend colorBy={colorBy} />
        </section>

        <nav className="tabs">
          {['county', 'shelters', 'model'].map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'county' ? 'County' : t === 'shelters' ? 'Nearest shelter' : 'Model card'}
            </button>
          ))}
        </nav>

        {tab === 'county' && (
          <section>
            {!selected && <p className="hint">Click a county on the map.</p>}
            {selected && (
              <div className="county">
                <h3>{selected.name} County <span className="pill" style={{ background: TIER_COLORS[selected.risk_tier] }}>{selected.risk_tier}</span></h3>
                <table>
                  <tbody>
                    <tr><td>Population</td><td>{fmt(selected.population)}</td></tr>
                    <tr><td>Model probability of high disaster burden</td><td>{pct(selected.risk_prob)}</td></tr>
                    <tr><td>Expected FEMA hurricane declarations / decade</td><td>{selected.exp_decl_decade}</td></tr>
                    <tr><td>Actual FEMA hurricane declarations, 1953–2016</td><td>{selected.fema_hurricane_decl ?? '—'}</td></tr>
                    <tr><td>Distance to coast</td><td>{selected.dist_coast_km} km</td></tr>
                    <tr><td>Tropical storms within 100 km (1953–2023)</td><td>{selected.ts_storms_100km}</td></tr>
                    <tr><td>Hurricanes within 100 km</td><td>{selected.hu_storms_100km}</td></tr>
                    <tr><td>Major hurricanes within 200 km</td><td>{selected.mh_storms_200km}</td></tr>
                  </tbody>
                </table>
                <h4>Strongest hurricanes within 100 km</h4>
                {selected.top_storms.length === 0 && <p className="hint">None at hurricane strength in the record.</p>}
                <ul className="storms">
                  {selected.top_storms.map((s) => (
                    <li key={s.name + s.year}>{s.name} {s.year} · {s.wind_kt} kt · {s.km} km away</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {tab === 'shelters' && (
          <section>
            <p className="hint">Click anywhere on the map to find the nearest shelters.</p>
            <label className="row">Search radius: <b>{radius} km</b>
              <input type="range" min="10" max="150" step="5" value={radius} onChange={(e) => setRadius(+e.target.value)} />
            </label>
            {pick && nearby.length === 0 && <p>No shelters within {radius} km. Widen the radius.</p>}
            <ol className="storms">
              {nearby.map((s) => <li key={s.shelter_id}>{s.name} · {s.km.toFixed(1)} km{s.capacity ? ` · cap ${s.capacity}` : ''}</li>)}
            </ol>
            {shelters?.[0]?.source === 'placeholder' && (
              <p className="warn">Shelter points are placeholders (one planning hub per county) until the live FEMA National Shelter System feed is connected.</p>
            )}
          </section>
        )}

        {tab === 'model' && metrics && (
          <section className="model">
            <p><b>Question:</b> will a county face a high hurricane-disaster burden (4+ FEMA hurricane declarations)?</p>
            <p><b>Inputs:</b> NOAA HURDAT2 storm exposure (counts and intensity within 100/200 km), distance to coast, population. FEMA history is the label only.</p>
            <p><b>Validation:</b> 5-fold leave-states-out on {fmt(metrics.n_counties)} counties east of 100°W; South Carolina also held out entirely.</p>
            <table>
              <thead><tr><th></th><th>Model</th><th>Coast-distance baseline</th></tr></thead>
              <tbody>
                <tr><td>ROC-AUC</td><td>{m.roc_auc.toFixed(3)}</td><td>{b.roc_auc.toFixed(3)}</td></tr>
                <tr><td>PR-AUC</td><td>{m.pr_auc.toFixed(3)}</td><td>{b.pr_auc.toFixed(3)}</td></tr>
                <tr><td>Brier (lower is better)</td><td>{m.brier.toFixed(3)}</td><td>{b.brier.toFixed(3)}</td></tr>
                <tr><td>F1</td><td>{m.f1.toFixed(3)}</td><td>{b.f1.toFixed(3)}</td></tr>
              </tbody>
            </table>
            {metrics.forward_check_sc && (
              <p><b>Out-of-time check:</b> Hurricane Ian 2022, {metrics.forward_check_sc.Ian.ia_counties_in_model_top10}/{metrics.forward_check_sc.Ian.ia_counties} housing-aid counties were in the model's top 10. Hurricane Helene 2024 hit the Upstate inland and the model missed it (AUC {metrics.forward_check_sc.Helene.roc_auc}), which is why v0.2 adds rainfall and terrain.</p>
            )}
          </section>
        )}
        <footer>Data: NOAA NHC HURDAT2, FEMA OpenFEMA, US Census. Educational planning demo, not an evacuation order or official forecast; provided as is, without warranty. In an emergency follow SCEMD and local officials. <a href="https://github.com/kevinbenii/stormready-sc/blob/main/LEGAL.md">Terms &amp; data licenses</a></footer>
      </aside>

      <main className="map">
        <MapContainer center={SC_CENTER} zoom={7} minZoom={5} style={{ height: '100%', width: '100%' }}>
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>' url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png" />
          {counties && <GeoJSON key={colorBy + (selected?.fips || '')} data={counties} style={style} onEachFeature={onEach} />}
          {showAll && storms?.map((s) => (
            <Polyline key={s.id} positions={s.track.map(([a, b]) => [a, b])} pathOptions={{ color: '#3b5b92', weight: 1, opacity: 0.25 }} />
          ))}
          {storm && storm.track.slice(1).map((p, i) => (
            <Polyline key={i} positions={[storm.track[i].slice(0, 2), p.slice(0, 2)]} pathOptions={{ color: windColor(p[2]), weight: 4 }}>
              <Tooltip sticky>{storm.name} {storm.year}: {p[2]} kt</Tooltip>
            </Polyline>
          ))}
          {tab === 'shelters' && shelters?.map((s) => (
            <CircleMarker key={s.shelter_id} center={[s.lat, s.lon]} radius={4} pathOptions={{ color: '#1d4ed8', fillOpacity: 0.8 }}>
              <Tooltip>{s.name}</Tooltip>
            </CircleMarker>
          ))}
          {tab === 'shelters' && pick && (
            <>
              <Circle center={pick} radius={radius * 1000} pathOptions={{ color: '#1d4ed8', weight: 1, fillOpacity: 0.06 }} />
              <CircleMarker center={pick} radius={6} pathOptions={{ color: '#111', fillColor: '#fff', fillOpacity: 1 }} />
              {nearby.map((s) => <Polyline key={s.shelter_id} positions={[pick, [s.lat, s.lon]]} pathOptions={{ color: '#1d4ed8', dashArray: '4 4', weight: 1.5 }} />)}
            </>
          )}
          <ClickToPick onPick={(ll) => { if (tab === 'shelters') setPick(ll) }} />
        </MapContainer>
      </main>
    </div>
  )
}

function Legend({ colorBy }) {
  if (colorBy === 'tier') {
    return (
      <div className="legend">
        {Object.entries(TIER_COLORS).map(([k, c]) => <span key={k}><i style={{ background: c }} />{k}</span>)}
      </div>
    )
  }
  return (
    <div className="legend">
      {[0.2, 0.6, 1.0, 1.4, 1.8].map((v) => <span key={v}><i style={{ background: decadeColor(v) }} />{v}</span>)}
      <span className="hint">declarations per decade</span>
    </div>
  )
}
