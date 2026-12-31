import { useState } from 'react';
import { T } from '../lib/copy';
import { EXAMPLES, type ExampleDef } from '../lib/example';
import { ResultView } from './ResultView';

const noop = () => {};

function ExampleBody({
  activeKey,
  interactive,
  onSelect,
  onNav,
}: {
  activeKey: string;
  interactive: boolean;
  onSelect: (key: string) => void;
  onNav: (href: string) => void;
}) {
  return (
    <>
      <div className="example-tabs" role="tablist" aria-label="예시 이름 고르기">
        {EXAMPLES.map((ex) => {
          const on = ex.key === activeKey;
          return (
            <button
              key={ex.key}
              type="button"
              role="tab"
              id={`ex-tab-${ex.key}`}
              aria-selected={on}
              aria-controls={`ex-panel-${ex.key}`}
              className={`example-tab${on ? ' is-on' : ''}`}
              onClick={interactive ? () => onSelect(ex.key) : undefined}
            >
              <span className="ex-tab-name">{ex.tab}</span>
              <span className="ex-tab-badge">{ex.badge}</span>
            </button>
          );
        })}
      </div>
      {EXAMPLES.map((ex: ExampleDef) => {
        const on = ex.key === activeKey;
        return (
          <div
            key={ex.key}
            className="example-panel"
            id={`ex-panel-${ex.key}`}
            role="tabpanel"
            aria-labelledby={`ex-tab-${ex.key}`}
            hidden={!on}
          >
            <p className="example-cap">
              <strong className="example-q">
                {T.EX_NOTE(ex.q)}
                {ex.result.catInfo ? ` · ${ex.result.catInfo.name_ko}` : ' · 전체 업종'}
              </strong>
              <span className="example-when">실측 응답 {ex.fetchedAt.slice(0, 10)} · 측정 주 {ex.result.weekStart} 시작 · 출처: GenRank.com</span>
            </p>
            <ResultView r={ex.result} loading={false} onNav={onNav} onRetry={noop} idPrefix={`ex-${ex.key}-`} />
          </div>
        );
      })}
      <p className="example-foot">
        예시의 ① 겹침은 GenRank.com /entities/search 실측 응답, 지도는 OpenStreetMap, 낱말 뜻은 한국어 위키백과에서 2026-12-31에 받은 값입니다. 내 이름을
        넣으면 <a href="#q">맨 위 입력칸</a>에서 같은 진단을 새로 돌립니다.
      </p>
    </>
  );
}

/** 첫 화면 위쪽 한 줄 요약 — 실시간 진단을 기다리지 않고도 예시 결과의 ①~④가 바로 보인다 */
export function ExampleTeaser() {
  const ex = EXAMPLES[0];
  const r = ex.result;
  const s = r.similar[0];
  const p = r.pattern;
  const cand = r.suggestions.find((x) => x.candidateQ);
  const mapCount = r.external.map?.ok ? r.external.map.count : null;
  return (
    <aside className="teaser" aria-label="예시 진단 결과 요약">
      <p className="teaser-line">
        <span className="teaser-kicker">예시 진단</span>{' '}
        <strong className="teaser-q">
          &lsquo;{ex.q}&rsquo;{r.catInfo ? ` (${r.catInfo.name_ko})` : ''}
        </strong>{' '}
        <span className="teaser-item">
          <b>①</b> {r.overlaps.length === 0 ? 'GenRank 색인에 없음' : `색인 ${r.overlaps.length}개`}
          {mapCount !== null ? ` · 지도 ${mapCount}곳` : ''}
        </span>{' '}
        <span className="teaser-item">
          <b>②</b> {s ? `${s.name} ${s.pct}% (${s.catName} ${s.rank}위)` : '닮은 이름 없음'}
        </span>{' '}
        <span className="teaser-item">
          <b>③</b> {p.len}글자 — 1위 이름 635개 중 {p.lenCount}개({p.lenPct.toFixed(1)}%)
        </span>{' '}
        <span className="teaser-item">
          <b>④</b> {cand ? `후보 '${cand.candidateQ}'` : '후보 없음'}
        </span>{' '}
        <a className="teaser-more" href="#example">
          전체 예시 결과 ①~④ ↓
        </a>
      </p>
    </aside>
  );
}

/** 정적 HTML용 — 첫 예시를 펼쳐 둔 채 세 예시를 모두 담는다 */
export function ExamplePanelStatic() {
  return (
    <section className="home-sec example-sec" id="example" aria-labelledby="example-title">
      <header className="sec-head">
        <p className="kicker">{T.EX_KICKER}</p>
        <h2 className="sec-title" id="example-title">
          &lsquo;한빛커피&rsquo;를 넣으면 첫 화면에서 바로 이 결과가 나옵니다
        </h2>
        <p className="sec-lead">{T.EX_LEAD}</p>
      </header>
      <ExampleBody activeKey={EXAMPLES[0].key} interactive={false} onSelect={noop} onNav={noop} />
    </section>
  );
}

/** React 첫 화면 — 탭을 눌러 예시를 바꿔 볼 수 있다 (API 호출 0회, 미리 계산한 결과) */
export function ExamplePanelInteractive({ onNav }: { onNav: (href: string) => void }) {
  const [key, setKey] = useState(EXAMPLES[0].key);
  return (
    <section className="home-sec example-sec" id="example" aria-labelledby="example-title">
      <header className="sec-head">
        <p className="kicker">{T.EX_KICKER}</p>
        <h2 className="sec-title" id="example-title">
          &lsquo;한빛커피&rsquo;를 넣으면 첫 화면에서 바로 이 결과가 나옵니다
        </h2>
        <p className="sec-lead">{T.EX_LEAD}</p>
      </header>
      <ExampleBody activeKey={key} interactive onSelect={setKey} onNav={onNav} />
    </section>
  );
}
