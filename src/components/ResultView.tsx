import React from 'react';
import { genrankCategoryUrl, weekLabel } from '../lib/catalog';
import {
  T,
  apiPatternSentence,
  apiSimilarKind,
  blockKicker,
  catRangeSentence,
  charSentence,
  kindsLine,
  kstStamp,
  lenSentence,
  multiTop1Sentence,
  myTraits,
  overlapBadge,
  overlapKindText,
  resultSyncLine,
  similarSentence,
  splitShared,
  topCharSentence,
} from '../lib/copy';
import type { DiagnoseResponse, OverlapItem, SimilarItem } from '../lib/diagnose';
import type { MapLookup, WikiLookup } from '../lib/external';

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

/** ① 겹침 아래 — OpenStreetMap에서 같은 이름으로 찾은 실제 가게 (0원·무키 지도 데이터) */
function MapBlock({ map, q }: { map: MapLookup | null; q: string }) {
  return (
    <div className="ext ext-map">
      <h3 className="sub-h">
        {T.THINK_MAP}
        <span className="ext-src">OpenStreetMap · ODbL 1.0 · 키 없이 조회</span>
      </h3>
      {!map ? (
        <p className="state state-sm">지도 조회 결과가 없습니다.</p>
      ) : !map.ok ? (
        <p className="state state-sm">
          지도(OpenStreetMap)를 부르지 못했습니다. 잠시 뒤 다시 시도해 주세요.{' '}
          <a className="out-link" href={map.searchUrl} target="_blank" rel="noopener noreferrer">
            OpenStreetMap에서 직접 보기 →
          </a>
        </p>
      ) : map.count === 0 ? (
        <p className="state state-sm">
          OpenStreetMap에서 &apos;{q}&apos;라는 이름으로 찾은 곳은 <strong>0곳</strong>입니다
          {map.returned > 0 ? ` (이름이 비슷한 곳 ${map.returned}곳은 뺐습니다)` : ''}.{' '}
          <a className="out-link" href={map.searchUrl} target="_blank" rel="noopener noreferrer">
            지도에서 직접 보기 →
          </a>
        </p>
      ) : (
        <>
          <p className="state state-sm">
            OpenStreetMap에서 &apos;{q}&apos;라는 이름으로 찾은 곳이 <strong>{map.count}곳</strong> 있습니다. GenRank 1위에 없어도 실제 동네에 이미 쓰는
            이름입니다.
          </p>
          <ul className="map-list">
            {map.places.map((p, i) => (
              <li key={`${p.osmUrl}-${i}`}>
                <span className="map-name">{p.name}</span>
                <span className="map-kind">{p.kind}</span>
                <span className="map-addr">{p.address}</span>
                <a className="out-link" href={p.osmUrl} target="_blank" rel="noopener noreferrer">
                  지도 →
                </a>
              </li>
            ))}
          </ul>
          <p className="ext-meta">
            © OpenStreetMap contributors (ODbL 1.0) · 조회 {kstStamp(map.fetchedAt)} · 결과 최대 10곳까지 조회 ·{' '}
            <a className="out-link" href={map.searchUrl} target="_blank" rel="noopener noreferrer">
              지도에서 직접 보기 →
            </a>
          </p>
        </>
      )}
    </div>
  );
}

/** ③ 패턴 아래 — 한국어 위키백과에서 찾은 이름 속 낱말의 뜻 (0원·무키) */
function WikiBlock({ wiki, q }: { wiki: WikiLookup | null; q: string }) {
  return (
    <div className="ext ext-wiki">
      <h3 className="sub-h">
        {T.THINK_WIKI}
        <span className="ext-src">한국어 위키백과 · CC BY-SA 4.0 · 키 없이 조회</span>
      </h3>
      {!wiki ? (
        <p className="state state-sm">위키백과 조회 결과가 없습니다.</p>
      ) : !wiki.ok ? (
        <p className="state state-sm">한국어 위키백과를 부르지 못했습니다. 잠시 뒤 다시 시도해 주세요.</p>
      ) : wiki.words.length === 0 ? (
        <p className="state state-sm">
          한국어 위키백과에서 &apos;{q}&apos;와 그 안의 낱말 {wiki.checked}개를 찾아봤지만 문서가 없습니다.
        </p>
      ) : (
        <ul className="wiki-list">
          {wiki.words.map((w) => (
            <li key={w.title}>
              <a className="wiki-word" href={w.url} target="_blank" rel="noopener noreferrer">
                {w.word}
                {w.word !== w.title ? ` → ${w.title}` : ''} (위키백과) →
              </a>
              <p className="wiki-sum">{w.summary}</p>
            </li>
          ))}
        </ul>
      )}
      {wiki?.ok && (
        <p className="ext-meta">
          한국어 위키백과 (CC BY-SA 4.0) · 조회 {kstStamp(wiki.fetchedAt)} · 낱말 {wiki.checked}개 확인
        </p>
      )}
    </div>
  );
}

export function ResultView({
  r,
  loading,
  onNav,
  onRetry,
  idPrefix = '',
}: {
  r: DiagnoseResponse;
  loading: boolean;
  onNav: (href: string) => void;
  onRetry: () => void;
  /** 예시 여러 개를 한 HTML에 둘 때 id가 겹치지 않게 (예: ex-hanbitcoffee-) */
  idPrefix?: string;
}) {
  const p = r.pattern;
  const c = r.catInfo;
  const multi = multiTop1Sentence(r);
  const syncLine = resultSyncLine(r);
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
      <section className="block" aria-labelledby={`${idPrefix}b1`}>
        <h2 className="block-title" id={`${idPrefix}b1`}>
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
          </>
        )}
        <MapBlock map={r.external.map} q={r.q} />
      </section>

      {/* ② 닮음 */}
      <section className="block" aria-labelledby={`${idPrefix}b2`}>
        <h2 className="block-title" id={`${idPrefix}b2`}>
          <span className="num">{blockKicker[2]}</span> {T.BLOCK2}
        </h2>
        <h3 className="sub-h">{T.SIM_SNAPSHOT_H}</h3>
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

        <h3 className="sub-h sub-h-2">{T.SIM_API_H}</h3>
        {!r.api.ok ? (
          <p className="state state-sm">{T.SIM_API_OFF}</p>
        ) : r.apiSimilar.length === 0 ? (
          <p className="state state-sm">{T.SIM_API_EMPTY}</p>
        ) : (
          <ul className="api-sim-list">
            {r.apiSimilar.map((s) => (
              <li key={`${s.slug}-${s.kind}`} className="api-sim">
                <span className={`api-kind is-${s.kind}`}>{apiSimilarKind(s.kind)}</span>
                <span className="api-name">{s.name}</span>
                <span className="api-score">{Math.round(s.score * 100)}%</span>
                <span className="api-meta">
                  {s.categories.length ? s.categories.slice(0, 2).map((x) => x.name_ko).join(' · ') : s.type ?? ''}
                </span>
                <span className="api-links">
                  <a className="out-link" href={s.entityUrl} target="_blank" rel="noopener noreferrer">
                    GenRank 브랜드 페이지 →
                  </a>
                  {s.brandPath && (
                    <a className="out-link" href={s.brandPath} onClick={(e) => onNavClick(e, s.brandPath!, onNav)}>
                      이름 페이지 →
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="block-note">{T.SIM_API_NOTE}</p>
      </section>

      {/* ③ 패턴 */}
      <section className="block" aria-labelledby={`${idPrefix}b3`}>
        <h2 className="block-title" id={`${idPrefix}b3`}>
          <span className="num">{blockKicker[3]}</span> {T.BLOCK3}
        </h2>
        <dl className="pattern-list">
          <div className="pat-row">
            <dt>길이</dt>
            <dd>{lenSentence(p, r.categoryCount)}</dd>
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
          <div className="pat-row">
            <dt>실시간 검색</dt>
            <dd>{apiPatternSentence(r.apiPattern, p.len, r.api.ok)}</dd>
          </div>
        </dl>

        <WikiBlock wiki={r.external.wiki} q={r.q} />

        {c && (
          <div className="cat-box">
            <div className="cat-head">
              <h3 className="cat-title">{c.name_ko} 1~3위</h3>
              <span className="cat-week">측정 주 {weekLabel(r.weekStart)}</span>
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
      <section className="block" aria-labelledby={`${idPrefix}b4`}>
        <h2 className="block-title" id={`${idPrefix}b4`}>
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
      {syncLine && <p className="measure sync-note">{syncLine}</p>}
    </div>
  );
}
