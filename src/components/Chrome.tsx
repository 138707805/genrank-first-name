import { T } from '../lib/copy';

export function Header() {
  return (
    <header className="masthead">
      <a className="brand" href="/">
        <span className="seal" aria-hidden="true">
          1
        </span>
        <span className="brand-name">{T.BRAND}</span>
      </a>
      <nav className="nav" aria-label="안내">
        <a href="/stats">이름 지도</a>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-foot">
      <p className="source">
        <a href="https://www.genrank.com" target="_blank" rel="noopener noreferrer">
          {T.FOOTER_SOURCE}
        </a>
      </p>
      <p className="foot-meta">{T.FOOTER_META}</p>
      <p className="foot-note">{T.DISCLAIMER}</p>
      <p className="foot-note">{T.RANK_NOTE}</p>
      <p className="foot-links">
        <a href="/">홈</a>
        <span> · </span>
        <a href="/stats">이름 지도</a>
      </p>
    </footer>
  );
}
