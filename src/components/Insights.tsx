import { INSIGHTS } from '../lib/insights';

/** 첫 화면 '의외의 발견 3' — 1위 이름 635개에서 바로 센 실숫자 + GenRank 원문 링크 */
export function InsightStrip() {
  return (
    <section className="home-sec insights-sec" id="insights" aria-labelledby="insights-title">
      <header className="sec-head">
        <p className="kicker">의외의 발견 3</p>
        <h2 className="sec-title" id="insights-title">
          GenRank.com이 1위라고 부른 635개 이름에서 세어 보니
        </h2>
      </header>
      <ol className="insights">
        {INSIGHTS.map((c) => (
          <li className="insight" key={c.key}>
            <p className="insight-top">
              <span className="insight-fig">{c.figure}</span>
              <span className="insight-head">
                <span className="insight-eyebrow">{c.eyebrow}</span>
                <span className="insight-unit">{c.figureUnit}</span>
              </span>
            </p>
            <h3 className="insight-title">{c.title}</h3>
            <p className="insight-body">{c.body}</p>
            <p className="insight-links">
              {c.links.map((l) =>
                l.out ? (
                  <a key={l.href} className="out-link" href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label} →
                  </a>
                ) : (
                  <a key={l.href} className="out-link" href={l.href}>
                    {l.label} →
                  </a>
                ),
              )}
            </p>
            <p className="insight-src">{c.source}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
