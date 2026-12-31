// 재방문 도구 — 후보 저장함(localStorage) · 후보 A vs B 비교 · 다음 주 측정 알림(.ics).
// 모두 브라우저 안에서만 돈다: 로그인 0 · 서버 저장 0 · 외부 전송 0.
import type { DiagnoseResponse } from './diagnose';

export const SAVED_KEY = 'grfn.saved.v1';
export const SAVED_MAX = 8;

export interface SavedCandidate {
  q: string;
  cat: string | null;
  catName: string | null;
  /** 저장한 시각 (ISO) */
  savedAt: string;
  overlapCount: number;
  /** 같은 이름이 1위인 업종 수 (겹침 중 가장 큰 값) */
  top1Count: number;
  sameAsTop1: boolean;
  topSimilar: { name: string; pct: number; catName: string; rank: number; shared: string } | null;
  len: number;
  lenCount: number;
  lenPct: number;
  lenIsMode: boolean;
  firstChar: string;
  firstCount: number;
  lastChar: string;
  lastCount: number;
  suggestCount: number;
  firstCandidate: string | null;
  mapCount: number | null;
  wikiWord: string | null;
  /** 다시 열 주소 (/?q=&cat=) */
  href: string;
}

export function candidateHref(q: string, cat: string | null): string {
  return `/?q=${encodeURIComponent(q)}${cat ? `&cat=${encodeURIComponent(cat)}` : ''}`;
}

export function summarize(r: DiagnoseResponse, savedAt: string = new Date().toISOString()): SavedCandidate {
  const top1Count = r.overlaps.reduce((m, o) => Math.max(m, o.top1.length), 0);
  const s0 = r.similar[0];
  const first = r.suggestions.find((s) => s.candidateQ)?.candidateQ ?? null;
  return {
    q: r.q,
    cat: r.cat,
    catName: r.catInfo?.name_ko ?? null,
    savedAt,
    overlapCount: r.overlaps.length,
    top1Count,
    sameAsTop1: r.sameAsTop1,
    topSimilar: s0 ? { name: s0.name, pct: s0.pct, catName: s0.catName, rank: s0.rank, shared: s0.shared } : null,
    len: r.pattern.len,
    lenCount: r.pattern.lenCount,
    lenPct: r.pattern.lenPct,
    lenIsMode: r.pattern.lenIsMode,
    firstChar: r.pattern.firstChar,
    firstCount: r.pattern.firstCount,
    lastChar: r.pattern.lastChar,
    lastCount: r.pattern.lastCount,
    suggestCount: r.suggestions.length,
    firstCandidate: first,
    mapCount: r.external.map?.ok ? r.external.map.count : null,
    wikiWord: r.external.wiki?.ok && r.external.wiki.words.length ? r.external.wiki.words[0].word : null,
    href: candidateHref(r.q, r.cat),
  };
}

const isSaved = (x: unknown): x is SavedCandidate => {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return typeof o.q === 'string' && typeof o.len === 'number' && typeof o.href === 'string';
};

export function loadSaved(storage: Pick<Storage, 'getItem'> | null | undefined): SavedCandidate[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(isSaved).slice(0, SAVED_MAX) : [];
  } catch {
    return [];
  }
}

export function persistSaved(storage: Pick<Storage, 'setItem'> | null | undefined, list: SavedCandidate[]): void {
  if (!storage) return;
  try {
    storage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, SAVED_MAX)));
  } catch {
    /* 저장 공간이 막혀 있으면 조용히 넘어간다 */
  }
}

const sameKey = (c: { q: string; cat: string | null }, q: string, cat: string | null): boolean =>
  c.q === q && (c.cat ?? null) === (cat ?? null);

export function addSaved(list: SavedCandidate[], c: SavedCandidate): SavedCandidate[] {
  const rest = list.filter((x) => !sameKey(x, c.q, c.cat));
  return [c, ...rest].slice(0, SAVED_MAX);
}

export function removeSaved(list: SavedCandidate[], q: string, cat: string | null): SavedCandidate[] {
  return list.filter((x) => !sameKey(x, q, cat));
}

export function hasSaved(list: SavedCandidate[], q: string, cat: string | null): boolean {
  return list.some((x) => sameKey(x, q, cat));
}

/* ───────── 비교 ───────── */

export interface CompareRow {
  label: string;
  a: string;
  b: string;
}

export function overlapText(c: SavedCandidate): string {
  if (c.top1Count >= 2) return `${c.top1Count}개 업종 1위`;
  if (c.top1Count === 1) return '1개 업종 1위';
  if (c.overlapCount > 0) return `GenRank 색인에 ${c.overlapCount}개`;
  return 'GenRank 색인에 없음';
}

export function compareRows(a: SavedCandidate, b: SavedCandidate): CompareRow[] {
  const sim = (c: SavedCandidate) => (c.topSimilar ? `${c.topSimilar.name} ${c.topSimilar.pct}% (${c.topSimilar.catName} ${c.topSimilar.rank}위)` : '34% 이상 닮은 이름 없음');
  return [
    { label: '① 겹침', a: overlapText(a), b: overlapText(b) },
    { label: '② 최다 닮음', a: sim(a), b: sim(b) },
    { label: '③ 길이', a: `${a.len}글자 · 1위 중 ${a.lenCount}개(${a.lenPct.toFixed(1)}%)${a.lenIsMode ? ' · 가장 많은 구간' : ''}`, b: `${b.len}글자 · 1위 중 ${b.lenCount}개(${b.lenPct.toFixed(1)}%)${b.lenIsMode ? ' · 가장 많은 구간' : ''}` },
    { label: '첫 글자', a: `'${a.firstChar}' ${a.firstCount}개`, b: `'${b.firstChar}' ${b.firstCount}개` },
    { label: '끝 글자', a: `'${a.lastChar}' ${a.lastCount}개`, b: `'${b.lastChar}' ${b.lastCount}개` },
    { label: '지도 같은 이름 (OSM)', a: a.mapCount === null ? '조회 안 함' : `${a.mapCount}곳`, b: b.mapCount === null ? '조회 안 함' : `${b.mapCount}곳` },
    { label: '위키백과 낱말', a: a.wikiWord ? `'${a.wikiWord}'` : '문서 없음', b: b.wikiWord ? `'${b.wikiWord}'` : '문서 없음' },
    { label: '④ 다음 후보', a: a.firstCandidate ? `'${a.firstCandidate}'` : '없음', b: b.firstCandidate ? `'${b.firstCandidate}'` : '없음' },
  ];
}

/* ───────── 다음 주 측정 알림 (.ics) ───────── */

/** GenRank 한국어판 측정 주는 일요일 00:00 KST에 시작한다. "2026-12-27" → "2027-01-03" */
export function nextWeekStart(weekStart: string): string {
  const d = new Date(`${weekStart}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

/** "2027-01-03" → "2027-01-03(일)" */
export function weekDayLabel(isoDate: string): string {
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const d = new Date(`${isoDate}T00:00:00Z`);
  return `${isoDate}(${DAYS[d.getUTCDay()]})`;
}

const icsEsc = (s: string): string =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545: 한 줄을 UTF-8 75바이트 안에서 접는다 (이어지는 줄은 공백 1칸으로 시작) */
export function foldIcsLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  let curBytes = 0;
  for (const ch of Array.from(line)) {
    const b = enc.encode(ch).length;
    if (curBytes + b > 75) {
      out.push(cur);
      cur = ` ${ch}`;
      curBytes = 1 + b;
    } else {
      cur += ch;
      curBytes += b;
    }
  }
  if (cur) out.push(cur);
  return out.join('\r\n');
}

const icsDt = (d: Date): string => `${d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`;

export interface IcsOptions {
  weekStart: string;
  candidates: SavedCandidate[];
  site: string;
  now?: Date;
}

/** 다음 측정 주(일요일) 09:00 KST에 '저장한 후보 다시 진단' 일정 1개를 담은 .ics 파일 본문 */
export function buildWeeklyIcs({ weekStart, candidates, site, now = new Date() }: IcsOptions): string {
  const next = nextWeekStart(weekStart);
  // 09:00 KST = 00:00 UTC
  const start = new Date(`${next}T00:00:00Z`);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const list = candidates.slice(0, SAVED_MAX);
  const firstHref = list.length ? `${site}${list[0].href}` : `${site}/`;
  const lines: string[] = [];
  const add = (...xs: string[]) => lines.push(...xs);
  add('BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//1위의 이름//GenRank weekly check//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH');
  add('BEGIN:VEVENT');
  add(`UID:genrank-first-name-weekly-${next}@genrank-first-name.pages.dev`);
  add(`DTSTAMP:${icsDt(now)}`);
  add(`DTSTART:${icsDt(start)}`);
  add(`DTEND:${icsDt(end)}`);
  add(
    `SUMMARY:${icsEsc(
      list.length
        ? `GenRank 주간 측정 갱신 — 저장한 후보 ${list.length}개 다시 진단`
        : 'GenRank 주간 측정 갱신 — 내 이름 후보 다시 진단',
    )}`,
  );
  const descParts = [
    `GenRank.com 한국어판 새 측정 주가 시작되는 날입니다(일요일 00:00 KST · 이번 주 ${weekStart}).`,
    list.length ? `저장한 후보 ${list.length}개:` : '아직 저장한 후보가 없으면 1위의 이름 첫 화면에서 이름을 넣어 진단해 보세요.',
    ...list.map((c) => `- ${c.q}${c.catName ? ` (${c.catName})` : ''}: ${site}${c.href}`),
  ];
  add(`DESCRIPTION:${icsEsc(descParts.join('\n'))}`);
  add(`URL:${firstHref}`);
  add('BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc('저장한 이름 후보를 다시 진단해 보세요')}`, 'END:VALARM');
  add('END:VEVENT', 'END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export const ICS_FILENAME = (weekStart: string): string => `genrank-weekly-${nextWeekStart(weekStart)}.ics`;
