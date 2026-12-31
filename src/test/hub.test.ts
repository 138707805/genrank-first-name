import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../lib/example';
import {
  ICS_FILENAME,
  addSaved,
  buildWeeklyIcs,
  candidateHref,
  compareRows,
  foldIcsLine,
  hasSaved,
  loadSaved,
  nextWeekStart,
  overlapText,
  persistSaved,
  removeSaved,
  summarize,
  weekDayLabel,
  type SavedCandidate,
} from '../lib/hub';

const A = summarize(EXAMPLES[0].result, '2026-12-31T02:00:00.000Z'); // 한빛커피
const B = summarize(EXAMPLES[1].result, '2026-12-31T02:00:00.000Z'); // 숨고
const C = summarize(EXAMPLES[2].result, '2026-12-31T02:00:00.000Z'); // 메가커피

describe('후보 저장함 — 이 브라우저에만 (localStorage)', () => {
  it('진단 결과를 요약한다 (겹침·닮음·길이·지도·위키·다음 후보)', () => {
    expect(A).toMatchObject({
      q: '한빛커피',
      cat: 'places-cafes',
      catName: '카페 및 베이커리',
      overlapCount: 0,
      top1Count: 0,
      len: 4,
      lenCount: 99,
      lenPct: 15.6,
      firstCandidate: '한빛',
      mapCount: 0,
      wikiWord: '커피',
      href: '/?q=%ED%95%9C%EB%B9%9B%EC%BB%A4%ED%94%BC&cat=places-cafes',
    });
    expect(A.topSimilar).toEqual({ name: '메가커피', pct: 50, catName: '카페 및 베이커리', rank: 3, shared: '커피' });
    expect(B.top1Count).toBe(8);
    expect(C.mapCount).toBe(10);
    expect(candidateHref('숨고', null)).toBe('/?q=%EC%88%A8%EA%B3%A0');
  });

  it('같은 이름·업종은 한 번만, 새 후보가 맨 앞, 최대 8개', () => {
    let list: SavedCandidate[] = [];
    list = addSaved(list, A);
    list = addSaved(list, B);
    expect(list.map((c) => c.q)).toEqual(['숨고', '한빛커피']);
    list = addSaved(list, A);
    expect(list.map((c) => c.q)).toEqual(['한빛커피', '숨고']);
    expect(hasSaved(list, '한빛커피', 'places-cafes')).toBe(true);
    expect(hasSaved(list, '한빛커피', null)).toBe(false);
    for (let i = 0; i < 12; i++) list = addSaved(list, { ...A, q: `후보${i}`, cat: null });
    expect(list.length).toBe(8);
    expect(list[0].q).toBe('후보11');
  });

  it('지우기 · 저장소 읽고 쓰기 (망가진 값은 빈 목록)', () => {
    const list = addSaved(addSaved([], A), B);
    expect(removeSaved(list, '숨고', null).map((c) => c.q)).toEqual(['한빛커피']);
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    persistSaved(storage, list);
    expect(loadSaved(storage).map((c) => c.q)).toEqual(['숨고', '한빛커피']);
    mem.set('grfn.saved.v1', '{not json');
    expect(loadSaved(storage)).toEqual([]);
    expect(loadSaved(null)).toEqual([]);
  });
});

describe('후보 A vs B 비교', () => {
  it('두 후보의 ①~④ 항목을 나란히 만든다', () => {
    const rows = compareRows(A, B);
    expect(rows.map((r) => r.label)).toEqual([
      '① 겹침',
      '② 최다 닮음',
      '③ 길이',
      '첫 글자',
      '끝 글자',
      '지도 같은 이름 (OSM)',
      '위키백과 낱말',
      '④ 다음 후보',
    ]);
    expect(rows[0]).toEqual({ label: '① 겹침', a: 'GenRank 색인에 없음', b: '8개 업종 1위' });
    expect(rows[1].a).toBe('메가커피 50% (카페 및 베이커리 3위)');
    expect(rows[2].a).toContain('4글자 · 1위 중 99개(15.6%)');
    expect(rows[5]).toEqual({ label: '지도 같은 이름 (OSM)', a: '0곳', b: '0곳' });
    expect(compareRows(C, A)[5].a).toBe('10곳');
    expect(overlapText({ ...A, overlapCount: 3, top1Count: 0 })).toBe('GenRank 색인에 3개');
    expect(overlapText(B)).toBe('8개 업종 1위');
  });
});

describe('다음 주 측정 알림 — .ics 캘린더 파일', () => {
  it('다음 측정 주는 일요일 2027-01-03(일)', () => {
    expect(nextWeekStart('2026-12-27')).toBe('2027-01-03');
    expect(weekDayLabel('2027-01-03')).toBe('2027-01-03(일)');
    expect(ICS_FILENAME('2026-12-27')).toBe('genrank-weekly-2027-01-03.ics');
  });

  it('일정 1개 · 활성화 알림 10분 전 · 09:00 KST(00:00Z) · 저장한 후보 주소를 담는다', () => {
    const ics = buildWeeklyIcs({ weekStart: '2026-12-27', candidates: [A, B], site: 'https://genrank-first-name.pages.dev', now: new Date('2026-12-31T02:00:00Z') });
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('UID:genrank-first-name-weekly-2027-01-03@genrank-first-name.pages.dev');
    expect(ics).toContain('DTSTAMP:20261231T020000Z');
    expect(ics).toContain('DTSTART:20270103T000000Z');
    expect(ics).toContain('DTEND:20270103T003000Z');
    expect(ics).toContain('TRIGGER:-PT10M');
    const flat = ics.replace(/\r\n /g, ''); // 접은 줄을 펴고 본문 확인
    expect(flat).toContain('https://genrank-first-name.pages.dev/?q=%ED%95%9C%EB%B9%9B%EC%BB%A4%ED%94%BC&cat=places-cafes');
    expect(flat).toContain('- 한빛커피 (카페 및 베이커리):');
    expect(flat).toContain('저장한 후보 2개 다시 진단');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('저장한 후보가 없어도 받을 수 있다 (첫 화면 주소로)', () => {
    const ics = buildWeeklyIcs({ weekStart: '2026-12-27', candidates: [], site: 'https://genrank-first-name.pages.dev', now: new Date('2026-12-31T02:00:00Z') });
    expect(ics.replace(/\r\n /g, '')).toContain('URL:https://genrank-first-name.pages.dev/');
    expect(ics.replace(/\r\n /g, '')).toContain('아직 저장한 후보가 없으면');
  });

  it('한 줄은 UTF-8 75바이트 안에서 접는다 (RFC 5545)', () => {
    const long = `DESCRIPTION:${'가나다라마바사아자차'.repeat(20)}`;
    const folded = foldIcsLine(long);
    const enc = new TextEncoder();
    for (const line of folded.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, '')).toBe(long);
    expect(foldIcsLine('SUMMARY:짧음')).toBe('SUMMARY:짧음');
  });
});
