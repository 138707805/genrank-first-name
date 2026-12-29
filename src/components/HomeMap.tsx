import { STATS, N, WEEK_LABEL, METHODOLOGY, genrankEntityUrl } from '../lib/catalog';
import { kindsLine } from '../lib/copy';

function Bars() {
  const max = Math.max(...STATS.buckets.map((b) => b.count));
  return (
    <div className="bars">
      {STATS.buckets.map((b) => (
        <div className="bar-row" key={b.label}>
          <span className="bar-label">{b.label}</span>
          <span className="bar-track">
            <i style={{ width: `${Math.max(2, (b.count / max) * 100).toFixed(1)}%` }} />
          </span>
          <span className="bar-val">
            {b.count}개 <small>{b.pct.toFixed(1)}%</small>
          </span>
        </div>
      ))}
    </div>
  );
}

function CharList({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(...rows.map((r) => r[1]));
  return (
    <div className="char-col">
      <h3 className="map-h3">{title}</h3>
      <ol className="char-list">
        {rows.map(([c, n], i) => (
          <li key={c}>
            <span className="char-rank">{i + 1}</span>
            <span className="char-ch">{c}</span>
            <span className="char-track">
              <i style={{ width: `${Math.max(4, (n / max) * 100).toFixed(1)}%` }} />
            </span>
            <span className="char-n">{n}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 홈 아래 접힌 '이름 지도' 요약 — seo.ts homeMapHtml 과 같은 내용 */
export function HomeMap() {
  const top = Math.min(5, STATS.multiCount);
  return (
    <details className="name-map">
      <summary>
        <span className="map-title">이름 지도</span>
        <span className="map-sub">1위 이름 {N}개의 생김새</span>
      </summary>
      <div className="map-body">
        <p className="map-intro">
          GenRank.com이 1위라고 부른 업종 {N}개(고유 이름 {STATS.uniqueTop1}개)를 세어 봤습니다. 측정 주 {WEEK_LABEL} · 한국어판 · 방법론{' '}
          {METHODOLOGY}.
        </p>
        <Bars />
        <div className="two-col">
          <CharList title="첫 글자 상위 10" rows={STATS.firstTop.slice(0, 10)} />
          <CharList title="끝 글자 상위 10" rows={STATS.lastTop.slice(0, 10)} />
        </div>
        <p className="kinds-line">{kindsLine(STATS.kinds)}</p>
        <h3 className="map-h3">
          여러 업종에서 1위인 이름 {STATS.multiCount}개 중 {top}개
        </h3>
        <ul className="multi-list">
          {STATS.multi.slice(0, top).map((m) => (
            <li className="multi-row" key={m.slug}>
              <a className="multi-name" href={`/b/${encodeURIComponent(m.slug)}`}>
                {m.name}
              </a>
              <span className="multi-count">{m.count}개 업종</span>
              <span className="multi-cats">
                {m.cats
                  .slice(0, 4)
                  .map((c) => c.name_ko)
                  .join(' · ')}
                {m.cats.length > 4 ? ' 외' : ''}
              </span>
              <a className="out-link" href={genrankEntityUrl(m.slug)} target="_blank" rel="noopener noreferrer">
                GenRank →
              </a>
            </li>
          ))}
        </ul>
        <p className="map-more">
          <a href="/stats">이름 지도 전체 보기 →</a>
        </p>
      </div>
    </details>
  );
}
