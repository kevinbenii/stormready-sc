import { describe, expect, it } from 'vitest'
import { haversineKm, sheltersWithin, windColor, escapeHtml } from './geo.js'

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
