// Shared project list for the portfolio header/footer. One source of truth: when a project
// goes live, set live:true and its url. Pending projects link to the portfolio home.
export const HOME = 'https://kevinbenii.github.io/'
export const GITHUB = 'https://github.com/kevinbenii'

export const PROJECTS = [
  { id: 'stormready', name: 'StormReady SC', blurb: 'Hurricane risk & shelter map', color: '#0369a1', live: true, url: 'https://kevinbenii.github.io/stormready-sc/', repo: 'https://github.com/kevinbenii/stormready-sc' },
  { id: 'pitchperfect', name: 'PitchPerfect', blurb: 'Voice AI sales coach', color: '#6d28d9', live: true, url: 'https://kevinbenii.github.io/pitchperfect/', repo: 'https://github.com/kevinbenii/pitchperfect' },
  { id: 'shoplens', name: 'ShopLens', blurb: 'Store analytics & SEO copy', color: '#047857', live: false, url: 'https://kevinbenii.github.io/shoplens/', repo: 'https://github.com/kevinbenii/shoplens' },
  { id: 'carematch', name: 'CareMatch', blurb: 'Caregiver shift optimizer', color: '#be123c', live: false, url: 'https://kevinbenii.github.io/carematch/', repo: 'https://github.com/kevinbenii/carematch' },
  { id: 'twibridge', name: 'Twi Bridge', blurb: 'Twi–English translation', color: '#b45309', live: false, url: 'https://kevinbenii.github.io/twi-bridge/', repo: 'https://github.com/kevinbenii/twi-bridge' },
  { id: 'kai', name: 'K-AI', blurb: 'AI tool directory', color: '#4338ca', live: true, url: 'https://kevinbenii.github.io/k-ai/', repo: 'https://github.com/kevinbenii/k-ai' },
  { id: 'chores', name: 'Chore Planner', blurb: 'Fair household chore planner', color: '#0f766e', live: true, url: 'https://kevinbenii.github.io/Chore-Chart/', repo: 'https://github.com/kevinbenii/Chore-Chart' },
]

export const projectHref = (p) => (p.live ? p.url : `${HOME}#${p.id}`)

// Octicons mark-github (MIT, GitHub Inc.)
export const GITHUB_ICON_PATH = 'M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z'
