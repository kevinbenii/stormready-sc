// Post-build security gate for the static site. Fails CI if the built files:
//  - lack a Content-Security-Policy meta tag, or the CSP allows unsafe script sources
//  - load scripts from another origin or over plain http
//  - ship source maps (they hand out readable source)
//  - contain anything that looks like an API key or private key
// Usage: node scripts/check_dist_security.mjs <dist dir>
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const dist = process.argv[2] ?? 'dist'
const problems = []
const files = []
const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p) })
walk(dist)

const html = readFileSync(join(dist, 'index.html'), 'utf8').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const csp = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)?.[1]
if (!csp) problems.push('index.html has no Content-Security-Policy meta tag')
else {
  const script = csp.split(';').map((s) => s.trim()).find((s) => s.startsWith('script-src')) ?? ''
  if (/unsafe-inline|unsafe-eval|\*|data:|http:/.test(script)) problems.push(`script-src is too loose: ${script}`)
  if (!/object-src 'none'/.test(csp)) problems.push("CSP must set object-src 'none'")
  if (!/base-uri 'self'/.test(csp)) problems.push("CSP must set base-uri 'self'")
}
for (const m of html.matchAll(/<script[^>]*src="([^"]+)"/g)) if (/^(https?:)?\/\//.test(m[1])) problems.push(`external script: ${m[1]}`)
if (/<script(?![^>]*\bsrc=)[^>]*>[^<]+<\/script>/.test(html)) problems.push('inline <script> in index.html')

const SECRET = /(sk-(proj-|ant-)?[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[abpr]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/
for (const f of files) {
  if (extname(f) === '.map') problems.push(`source map shipped: ${f}`)
  if (!['.js', '.html', '.css', '.json', '.txt', '.svg'].includes(extname(f))) continue
  const m = readFileSync(f, 'utf8').match(SECRET)
  if (m) problems.push(`possible secret in ${f}: ${m[0].slice(0, 8)}…`)
}

if (problems.length) { console.error('Security check FAILED:\n - ' + problems.join('\n - ')); process.exit(1) }
console.log(`Security check passed (${files.length} files, CSP: ${csp})`)
