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

/** 측정 주 자동 동기화 안내 — 정적 첫 HTML과 React 첫 화면이 같이 쓴다 */
export function SyncNote() {
  return (
    <section className="sync-note" aria-label="측정 주 자동 갱신">
      <p className="measure">{T.SYNC_LINE}</p>
      <p className="measure">
        {T.SYNC_HOW} · <a href="/api/sync">동기화 상태 보기(/api/sync) →</a>
      </p>
    </section>
  );
}

export function Footer({ meta = T.FOOTER_META }: { meta?: string }) {
  return (
    <footer className="site-foot">
      <p className="source">
        <a href="https://www.genrank.com" target="_blank" rel="noopener noreferrer">
          {T.FOOTER_SOURCE}
        </a>
      </p>
      <p className="foot-meta">{meta}</p>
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
