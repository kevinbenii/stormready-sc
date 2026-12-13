// Portfolio header + footer shared by every project (kb design system).
import { PROJECTS, HOME, GITHUB, GITHUB_ICON_PATH, projectHref } from './projects.js'

const GitHubIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d={GITHUB_ICON_PATH} /></svg>
)

export function KbHeader({ project, repo, full = false, children }) {
  const p = PROJECTS.find((x) => x.id === project)
  return (
    <header className={`kb-header${full ? ' kb-header--full' : ''}`}>
      <div className="kb-header__inner">
        <a className="kb-brand" href={HOME} aria-label="Kevin Beni, portfolio home">
          <span className="kb-mark" aria-hidden="true">KB</span>
          <span className="kb-brand__name">Kevin Beni</span>
        </a>
        <span className="kb-crumb" aria-hidden="true">/</span>
        <span className="kb-project-name">{p?.name}</span>
        <nav className="kb-nav" aria-label="Portfolio">
          {children}
          <a href={`${HOME}#projects`}><span>Projects</span></a>
          <a className="kb-nav__cta" href={repo || p?.repo || GITHUB} rel="noopener"><GitHubIcon /><span className="kb-nav__label">Code</span></a>
        </nav>
      </div>
    </header>
  )
}

export function KbFooter({ project, legalHref, note }) {
  const p = PROJECTS.find((x) => x.id === project)
  return (
    <footer className="kb-footer">
      <div className="kb-footer__inner">
        <div>
          <h2>{p?.name}</h2>
          {note && <p>{note}</p>}
          <p>Built by <a href={HOME}>Kevin Beni</a>, Computer Information Systems, University of South Carolina.</p>
        </div>
        <div>
          <h2>More projects</h2>
          <ul className="kb-footer__projects">
            {PROJECTS.map((x) => (
              <li key={x.id} className={x.id === project ? 'is-current' : undefined}>
                <i style={{ background: x.color }} aria-hidden="true" />
                <a href={projectHref(x)} aria-current={x.id === project ? 'page' : undefined}>{x.name}</a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="kb-footer__bar">
        <div>
          <span>© {new Date().getFullYear()} Kevin Beni. All rights reserved.</span>
          <nav aria-label="Footer">
            <a href={GITHUB} rel="noopener">GitHub</a>
            {legalHref && <a href={legalHref} rel="noopener">Terms &amp; licenses</a>}
            <a href={p?.repo || GITHUB} rel="noopener">Source</a>
          </nav>
        </div>
      </div>
    </footer>
  )
}

export function KbBar({ project }) {
  const p = PROJECTS.find((x) => x.id === project)
  return (
    <div className="kb-bar">
      <div className="kb-bar__inner">
        <a href={HOME}><span className="kb-mark" aria-hidden="true">KB</span>Kevin Beni · Portfolio</a>
        <nav className="kb-bar__links" aria-label="Portfolio">
          <a href={`${HOME}#projects`}>All projects</a>
          <a href={p?.repo || GITHUB} rel="noopener"><GitHubIcon />Source</a>
        </nav>
      </div>
    </div>
  )
}
