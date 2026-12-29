import React from 'react';
import { WEEK_LABEL, genrankCategoryUrl } from '../lib/catalog';
import {
  T,
  blockKicker,
  catRangeSentence,
  charSentence,
  kindsLine,
  lenSentence,
  multiTop1Sentence,
  myTraits,
  overlapBadge,
  overlapKindText,
  similarSentence,
  splitShared,
  topCharSentence,
} from '../lib/copy';
import type { DiagnoseResponse, OverlapItem, SimilarItem } from '../lib/diagnose';

function SimName({ name, shared }: { name: string; shared: string }) {
  const parts = splitShared(name, shared);
  if (!parts) return <span className="sim-name">{name}</span>;
  return (
    <span className="sim-name">
      {parts.before}
      <mark>{parts.hit}</mark>
      {parts.after}
    </span>
  );
}

function OverlapRow({ o, onNav }: { o: OverlapItem; onNav: (href: string) => void }) {
  const kindText = overlapKindText(o);
  const topCat = o.top1[0];
  return (
    <li className="row">
      <div className="row-main">
        <span className="row-name">{o.name}</span>
        {o.top1.length > 0 ? (
          <a className="badge" href={genrankCategoryUrl(topCat.key)} target="_blank" rel="noopener noreferrer">
            {overlapBadge(o)}
          </a>
        ) : (
          <span className="badge">{overlapBadge(o)}</span>
        )}
      </div>
      <div className="row-sub">
        {kindText && <span>{kindText}</span>}
        <a href={o.entityUrl} target="_blank" rel="noopener noreferrer">
          GenRank 브랜드 페이지 →
        </a>
        {o.categories[0] && (
          <a href={`/c/${encodeURIComponent(o.categories[0].key)}`} onClick={(e) => onNavClick(e, `/c/${encodeURIComponent(o.categories[0].key)}`, onNav)}>
            {o.categories[0].name_ko} 업종 페이지 →
          </a>
        )}
        {o.brandPath && (
          <a
            href={o.brandPath}
            onClick={(e) => onNavClick(e, o.brandPath!, onNav)}
          >
            '{o.name}' 이름 페이지 →
          </a>
        )}
      </div>
    </li>
  );
}

function onNavClick(e: React.MouseEvent<HTMLAnchorElement>, href: string, onNav: (href: string) => void) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  onNav(href);
}

function SimilarRow({ s, qLen, onNav }: { s: SimilarItem; qLen: number; onNav: (href: string) => void }) {
  return (
    <li className="sim-row">
      <div>
        <span className="sim-pct">
          {s.pct}
          <small>%</small>
        </span>
        <span className="sim-bar" aria-hidden="true">
          <i style={{ width: `${s.pct}%` }} />
        </span>
      </div>
      <div>
        <SimName name={s.name} shared={s.shared} />
        <span className="sim-meta">
          {s.catName} {s.rank}위 · {similarSentence(s, qLen)}
        </span>
        <div className="sim-links">
          <a href={s.categoryUrl} target="_blank" rel="noopener noreferrer">
            GenRank 업종 페이지 →
          </a>
          <a href={s.entityUrl} target="_blank" rel="noopener noreferrer">
            브랜드 페이지 →
          </a>
          {s.brandPath && (
            <a href={s.brandPath} onClick={(e) => onNavClick(e, s.brandPath!, onNav)}>
              이름 페이지 →
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

export function ResultView({
  r,
  loading,
  onNav,
  onRetry,
}: {
  r: DiagnoseResponse;
  loading: boolean;
  onNav: (href: string) => void;
  onRetry: () => void;
}) {
  const p = r.pattern;
  const c = r.catInfo;
  const multi = multiTop1Sentence(r);
  const apiMsg = r.api.ok
    ? null
    : r.api.code === 'rate_limited'
      ? T.API_RATE(r.api.retryAfter ?? 1)
      : T.API_ERROR;

  return (
    <div className={`result${loading ? ' is-loading' : ''}`} aria-busy={loading}>
      {!r.api.ok && (
        <div className="banner" role="alert">
          {r.api.code === 'rate_limited' ? T.API_RATE_BANNER : T.API_BANNER}
        </div>
      )}

      {/* ① 겹침 */}
      <section className="block" aria-labelledby="b1">
        <h2 className="block-title" id="b1">
          <span className="num">{blockKicker[1]}</span> {T.BLOCK1}
        </h2>
        {!r.api.ok ? (
          <>
            <p className="state is-error">{apiMsg}</p>
            <button className="retry" type="button" onClick={onRetry}>
              다시 시도
            </button>
          </>
        ) : (
          <>
            {r.sameAsTop1 && <p className="note-strong">{T.SAME_AS_TOP1}</p>}
            {multi && <p className="note-strong">{multi}</p>}
            {r.overlaps.length === 0 ? (
              <p className="state">{T.NEW_NAME}</p>
            ) : (
              <ul className="overlap-list">
                {r.overlaps.map((o) => (
                  <OverlapRow key={o.id} o={o} onNav={onNav} />
                ))}
              </ul>
            )}
            {r.sound.length > 0 && (
              <div className="sound">
                <h3 className="sound-title">소리만 비슷한 이름</h3>
                <ul className="sound-list">
                  {r.sound.map((s) => (
                    <li key={s.slug}>
                      <span className="sound-name">{s.name}</span>
                      <a className="out-link" href={s.entityUrl} target="_blank" rel="noopener noreferrer">
                        GenRank 브랜드 페이지 →
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      {/* ② 닮음 */}
      <section className="block" aria-labelledby="b2">
        <h2 className="block-title" id="b2">
          <span className="num">{blockKicker[2]}</span> {T.BLOCK2}
        </h2>
        {r.similar.length === 0 ? (
          <p className="state">{T.SIM_EMPTY}</p>
        ) : (
          <ol className="sim-list">
            {r.similar.map((s) => (
              <SimilarRow key={`${s.slug}|${s.catKey}`} s={s} qLen={p.len} onNav={onNav} />
            ))}
          </ol>
        )}
        <p className="block-note">{T.SIM_NOTE}</p>
      </section>

      {/* ③ 패턴 */}
      <section className="block" aria-labelledby="b3">
        <h2 className="block-title" id="b3">
          <span className="num">{blockKicker[3]}</span> {T.BLOCK3}
        </h2>
        <dl className="pattern-list">
          <div className="pat-row">
            <dt>길이</dt>
            <dd>{lenSentence(p)}</dd>
          </div>
          <div className="pat-row">
            <dt>끝 글자</dt>
            <dd>
              {charSentence('last', p)} {topCharSentence('last', p)}
            </dd>
          </div>
          <div className="pat-row">
            <dt>첫 글자</dt>
            <dd>
              {charSentence('first', p)} {topCharSentence('first', p)}
            </dd>
          </div>
          <div className="pat-row">
            <dt>글자 종류</dt>
            <dd>{kindsLine(p.kinds)}</dd>
          </div>
          <div className="pat-row">
            <dt>내 이름</dt>
            <dd>{myTraits(p.my)}</dd>
          </div>
        </dl>

        {c && (
          <div className="cat-box">
            <div className="cat-head">
              <h3 className="cat-title">{c.name_ko} 1~3위</h3>
              <span className="cat-week">측정 주 {WEEK_LABEL}</span>
            </div>
            <ol className="cat-leaders">
              {c.leaders.map((l) => (
                <li className="cat-leader" key={l.slug}>
                  <span className="cat-rank">{l.rank}</span>
                  {l.brandPath ? (
                    <a className="cat-name" href={l.brandPath} onClick={(e) => onNavClick(e, l.brandPath!, onNav)}>
                      {l.name}
                    </a>
                  ) : (
                    <span className="cat-name">{l.name}</span>
                  )}
                  <a className="out-link" href={l.entityUrl} target="_blank" rel="noopener noreferrer">
                    GenRank →
                  </a>
                </li>
              ))}
            </ol>
            <p className="common-line">
              {c.commonWord
                ? `${c.leaderCount}개 중 ${c.commonWord.count}개가 '${c.commonWord.word}'를 이름에 넣었어요.`
                : `1~3위 ${c.leaderCount}개가 함께 쓰는 낱말은 없습니다.`}
            </p>
            <p className="cat-range">{catRangeSentence(r)}</p>
            <div className="cat-links">
              <a href={c.categoryUrl} target="_blank" rel="noopener noreferrer">
                전체 순위는 GenRank.com에서 →
              </a>
              <a href={`/c/${encodeURIComponent(c.key)}`} onClick={(e) => onNavClick(e, `/c/${encodeURIComponent(c.key)}`, onNav)}>
                이 업종 이름 지도 페이지 →
              </a>
            </div>
          </div>
        )}
      </section>

      {/* ④ 다음 행동 */}
      <section className="block" aria-labelledby="b4">
        <h2 className="block-title" id="b4">
          <span className="num">{blockKicker[4]}</span> {T.BLOCK4}
        </h2>
        {r.suggestions.length === 0 ? (
          <p className="state">{T.SUG_EMPTY}</p>
        ) : (
          <ol className="sug-list">
            {r.suggestions.map((s) => (
              <li className="sug-item" key={s.rule}>
                <p className="sug-text">{s.text}</p>
                {s.candidateQ && s.href && (
                  <a className="sug-go" href={s.href} onClick={(e) => onNavClick(e, s.href!, onNav)}>
                    '{s.candidateQ}'로 다시 진단 →
                  </a>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
