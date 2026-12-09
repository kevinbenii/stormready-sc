import { test, expect } from 'vitest'
import { PROJECTS, projectHref, HOME } from './projects.js'

test('every portfolio link is https and points at Kevin\'s GitHub or Pages', () => {
  for (const p of PROJECTS) {
    for (const u of [p.url, p.repo, projectHref(p)]) expect(u).toMatch(/^https:\/\/(github\.com\/kevinbenii\/|kevinbenii\.github\.io\/)/)
    expect(p.color).toMatch(/^#[0-9a-f]{6}$/i)
  }
})

test('pending projects link to the portfolio home, not a 404', () => {
  for (const p of PROJECTS.filter((x) => !x.live)) expect(projectHref(p).startsWith(HOME)).toBe(true)
})
