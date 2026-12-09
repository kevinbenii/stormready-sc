import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages cannot send HTTP security headers, so the production build carries its
// Content-Security-Policy as a <meta> tag. Dev mode skips it (Vite's dev server injects
// inline scripts). Keep this list as short as possible: every extra host is attack surface.
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // Leaflet positions tiles with inline styles
  "img-src 'self' data: https://*.basemaps.cartocdn.com",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  'upgrade-insecure-requests',
].join('; ')

const securityMeta = {
  name: 'security-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' }, injectTo: 'head-prepend' },
  ],
}

// base './' so the build works from GitHub Pages (/stormready-sc/) or any static host
export default defineConfig({ plugins: [react(), securityMeta], base: './', build: { sourcemap: false } })
