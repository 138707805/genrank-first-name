import { useState } from 'react';
import { EXAMPLES } from '../lib/example';
import {
  ICS_FILENAME,
  SAVED_MAX,
  buildWeeklyIcs,
  candidateHref,
  compareRows,
  nextWeekStart,
  overlapText,
  summarize,
  weekDayLabel,
  type SavedCandidate,
} from '../lib/hub';
import { HubShots } from './Screens';

// 예시 진단 결과 두 개를 저장 후보와 같은 모양으로 요약 — 정적 HTML의 '예시 비교'에 쓴다
const DEMO_PAIR: [SavedCandidate, SavedCandidate] = [
  summarize(EXAMPLES[0].result, EXAMPLES[0].fetchedAt),
  summarize(EXAMPLES[1].result, EXAMPLES[1].fetchedAt),
];
const demoPair = (): [SavedCandidate, SavedCandidate] => [{ ...DEMO_PAIR[0] }, { ...DEMO_PAIR[1] }];

interface HubBodyProps {
  saved: SavedCandidate[];
  weekStart: string;
  interactive: boolean;
  pair: [SavedCandidate, SavedCandidate];
  pairIsDemo: boolean;
  selectA?: number;
  selectB?: number;
  onSelectA?: (i: number) => void;
  onSelectB?: (i: number) => void;
  onRemove?: (q: string, cat: string | null) => void;
  onIcs?: () => void;
  icsMsg?: string | null;
}

function HubBody({
  saved,
  weekStart,
  interactive,
  pair,
  pairIsDemo,
  selectA,
  selectB,
  onSelectA,
  onSelectB,
  onRemove,
  onIcs,
  icsMsg,
}: HubBodyProps) {
  const next = nextWeekStart(weekStart);
  const rows = compareRows(pair[0], pair[1]);
  const [a, b] = pair;
  return (
    <section className="home-sec hub-sec" id="hub" aria-labelledby="hub-title">
      <header className="sec-head">
        <p className="kicker">다시 올 이유 · 저장 · 비교 · 알림</p>
        <h2 className="sec-title" id="hub-title">
          내 후보를 저장하고, 나란히 견주고, 다음 주에 다시 확인
        </h2>
        <p className="sec-lead">모두 이 브라우저 안에서만 돕니다. 로그인 0 · 서버 저장 0 · 개인정보 0.</p>
      </header>
      <div className="hub-grid">
        <article className="hub-card">
          <h3 className="hub-h">
            <span className="hub-no">1</span> 내 이름 후보 저장함
          </h3>
          <p className="hub-tag">localStorage · 이 브라우저에만 · 최대 {SAVED_MAX}개</p>
          {saved.length === 0 ? (
            <p className="hub-empty">
              아직 저장한 후보가 없습니다. 이름을 진단한 뒤 <strong>[☆ 후보 저장]</strong>을 누르면 여기에 쌓입니다.
            </p>
          ) : (
            <ul className="saved-list">
              {saved.map((c) => (
                <li key={`${c.q}|${c.cat ?? ''}`}>
                  <a className="saved-name" href={c.href}>
                    {c.q}
                  </a>
                  <span className="saved-meta">
                    {c.catName ?? '전체 업종'} · {overlapText(c)}
                    {c.topSimilar ? ` · 닮음 ${c.topSimilar.pct}%` : ''}
                  </span>
                  {interactive && onRemove && (
                    <button type="button" className="saved-del" aria-label={`${c.q} 저장 지우기`} onClick={() => onRemove(c.q, c.cat)}>
                      지우기
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="hub-card">
          <h3 className="hub-h">
            <span className="hub-no">2</span> 후보 A vs B 나란히 비교
          </h3>
          <p className="hub-tag">
            {pairIsDemo
              ? "예시 비교 — '한빛커피' vs '숨고'. 후보를 2개 이상 저장하면 내 후보로 바뀝니다."
              : '저장한 후보 두 개를 나란히 견줍니다.'}
          </p>
          {interactive && saved.length >= 2 && onSelectA && onSelectB && (
            <div className="cmp-pick">
              <label className="cmp-label">
                <span>A</span>
                <select value={selectA} onChange={(e) => onSelectA(Number(e.target.value))} aria-label="비교할 후보 A">
                  {saved.map((c, i) => (
                    <option key={`${c.q}|${c.cat ?? ''}`} value={i}>
                      {c.q}
                      {c.catName ? ` · ${c.catName}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="cmp-label">
                <span>B</span>
                <select value={selectB} onChange={(e) => onSelectB(Number(e.target.value))} aria-label="비교할 후보 B">
                  {saved.map((c, i) => (
                    <option key={`${c.q}|${c.cat ?? ''}`} value={i}>
                      {c.q}
                      {c.catName ? ` · ${c.catName}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="cmp-scroll">
            <table className="cmp-table">
              <thead>
                <tr>
                  <th scope="col">항목</th>
                  <th scope="col">
                    A · {a.q}
                    {a.catName ? <small> {a.catName}</small> : null}
                  </th>
                  <th scope="col">
                    B · {b.q}
                    {b.catName ? <small> {b.catName}</small> : null}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    <td>{r.a}</td>
                    <td>{r.b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="hub-card">
          <h3 className="hub-h">
            <span className="hub-no">3</span> 다음 주 GenRank 측정, 바뀌면 다시 확인
          </h3>
          <p className="hub-tag">
            측정 주는 일요일 00:00 KST에 시작 · 다음 측정 주 <strong>{weekDayLabel(next)}</strong>
          </p>
          <p className="hub-body">
            그날 저장한 후보를 다시 진단하도록 캘린더 알림(.ics)을 받아 두세요. 파일은 이 브라우저에서 만들어지고 서버로 아무것도 보내지 않습니다.
          </p>
          <p className="hub-actions">
            {interactive ? (
              <button type="button" className="hub-btn" onClick={onIcs}>
                캘린더 알림 .ics 받기
              </button>
            ) : (
              <a className="hub-btn" href={`/ics/${ICS_FILENAME(weekStart)}`} download={ICS_FILENAME(weekStart)}>
                캘린더 알림 .ics 받기 — 예시 파일 내려받기
              </a>
            )}
            {icsMsg && (
              <span className="hub-done" role="status">
                {icsMsg}
              </span>
            )}
          </p>
          {!interactive && (
            <p className="hub-sub">
              이 링크는 미리 만들어 둔 예시 일정입니다. 저장한 후보를 담은 파일은 자바스크립트가 켜지면 같은 자리 단추로 받습니다.
            </p>
          )}
          <p className="hub-sub">
            또는 즐겨찾기에 진단 주소를 저장하세요 —{' '}
            <a href={candidateHref(EXAMPLES[0].q, EXAMPLES[0].cat)}>
              {`/?q=${EXAMPLES[0].q}${EXAMPLES[0].cat ? `&cat=${EXAMPLES[0].cat}` : ''}`}
            </a>
          </p>
        </article>
      </div>
      {!interactive && <HubShots />}
    </section>
  );
}

/** 정적 HTML용 — 저장함은 비어 있고, 비교는 예시 두 개로 보여 준다 */
export function RevisitHubStatic({ weekStart }: { weekStart: string }) {
  return <HubBody saved={[]} weekStart={weekStart} interactive={false} pair={demoPair()} pairIsDemo />;
}

/** React — localStorage 저장함을 읽어 비교·삭제·.ics 내려받기를 실제로 동작시킨다 */
export function RevisitHubInteractive({
  saved,
  onRemove,
  weekStart,
  site,
}: {
  saved: SavedCandidate[];
  onRemove: (q: string, cat: string | null) => void;
  weekStart: string;
  site: string;
}) {
  const [selA, setSelA] = useState(0);
  const [selB, setSelB] = useState(1);
  const [icsMsg, setIcsMsg] = useState<string | null>(null);
  const hasPair = saved.length >= 2;
  const iA = Math.min(selA, Math.max(0, saved.length - 1));
  const iB = Math.min(selB, Math.max(0, saved.length - 1));
  const pair: [SavedCandidate, SavedCandidate] = hasPair ? [saved[iA], saved[iB]] : demoPair();

  const download = () => {
    try {
      const ics = buildWeeklyIcs({ weekStart, candidates: saved, site });
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = ICS_FILENAME(weekStart);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setIcsMsg(`${ICS_FILENAME(weekStart)} 내려받음 — 캘린더 앱에서 열어 추가하세요.`);
    } catch {
      setIcsMsg('캘린더 파일을 만들지 못했습니다.');
    }
  };

  return (
    <HubBody
      saved={saved}
      weekStart={weekStart}
      interactive
      pair={pair}
      pairIsDemo={!hasPair}
      selectA={iA}
      selectB={iB}
      onSelectA={setSelA}
      onSelectB={setSelB}
      onRemove={onRemove}
      onIcs={download}
      icsMsg={icsMsg}
    />
  );
}
