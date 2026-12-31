import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRANDS,
  CORPUS_TOP3,
  N,
  SNAPSHOT,
  STATS,
  commonWordOf,
  fmtPct,
} from '../lib/catalog';
import { diagnose, validateQ, type DiagnoseResult } from '../lib/diagnose';
import type { SearchOutcome } from '../lib/genrank';
import {
  charSentence,
  kindsLine,
  lenSentence,
  multiTop1Sentence,
  overlapBadge,
  splitShared,
  topCharSentence,
} from '../lib/copy';

const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, 'fixtures', name), 'utf8'));
const okFixture = (name: string): SearchOutcome => ({ ok: true, entities: fixture(name).entities });
const empty: SearchOutcome = { ok: true, entities: [] };

function run(q: string, cat: string | null, search: SearchOutcome): DiagnoseResult {
  return diagnose({ q, cat, search });
}

describe('스냅샷 통계 — 실측 숫자와 같아야 한다', () => {
  it('업종 635 · 1위 635 · 고유 547 · 1~3위 1,905 · 고유 1,586', () => {
    expect(SNAPSHOT.categories.length).toBe(635);
    expect(N).toBe(635);
    expect(STATS.uniqueTop1).toBe(547);
    expect(CORPUS_TOP3.length).toBe(1905);
    expect(STATS.uniqueTop3).toBe(1586);
    expect(SNAPSHOT.meta.week_start).toBe('2026-12-27');
    expect(SNAPSHOT.meta.methodology_version).toBe('7.3');
  });

  it('길이 분포 — 4글자 99(15.6%) · 2~5자 320(50.4%) · 6~8자 164(25.8%) · 9자+ 150(23.6%) · 평균 6.45 · 중앙값 5', () => {
    expect(STATS.lenDist[4]).toBe(99);
    expect(fmtPct(99, 635)).toBe('15.6');
    expect(STATS.buckets.map((b) => [b.label, b.count])).toEqual([
      ['1자', 1],
      ['2~5자', 320],
      ['6~8자', 164],
      ['9자 이상', 150],
    ]);
    expect(STATS.buckets[1].pct.toFixed(1)).toBe('50.4');
    expect(STATS.buckets[2].pct.toFixed(1)).toBe('25.8');
    expect(STATS.buckets[3].pct.toFixed(1)).toBe('23.6');
    expect(STATS.avgLen).toBe(6.45);
    expect(STATS.medianLen).toBe(5);
    expect(STATS.modeLen).toBe(4);
    expect(STATS.modeCount).toBe(99);
  });

  it('첫 글자·끝 글자 1위 — C 20 · S 18 · 아 18 / 스 38 · 원 27 · e 23', () => {
    expect(STATS.firstTop.slice(0, 3)).toEqual([
      ['C', 20],
      ['S', 18],
      ['아', 18],
    ]);
    expect(STATS.lastTop.slice(0, 3)).toEqual([
      ['스', 38],
      ['원', 27],
      ['e', 23],
    ]);
    expect(STATS.lastFreq['피']).toBe(2);
    expect(STATS.lastExamples['피'].sort()).toEqual(['만개의레시피', '컴포즈커피'].sort());
    expect(STATS.firstFreq['한']).toBe(6);
  });

  it('글자 종류 — 한글 497(78.3%) · 영문 190(29.9%) · 숫자 37(5.8%) · 공백 255(40.2%) · 괄호 35(5.5%)', () => {
    expect(STATS.kinds.map((k) => [k.key, k.count, k.pct.toFixed(1)])).toEqual([
      ['hangul', 497, '78.3'],
      ['latin', 190, '29.9'],
      ['digit', 37, '5.8'],
      ['space', 255, '40.2'],
      ['paren', 35, '5.5'],
    ]);
    expect(kindsLine(STATS.kinds)).toBe(
      '한글 497개(78.3%) · 영문 포함 190개(29.9%) · 숫자 포함 37개(5.8%) · 공백 포함 255개(40.2%) · 괄호 설명 35개(5.5%)',
    );
  });

  it('여러 업종 1위 이름 63개 — 숨고 8 · 유니클로 6 · ChatGPT 4 · 넷플릭스 4 · 서울대학교병원 4', () => {
    expect(STATS.multiCount).toBe(63);
    expect(STATS.multi.slice(0, 5).map((m) => [m.name, m.count])).toEqual([
      ['숨고', 8],
      ['유니클로', 6],
      ['ChatGPT', 4],
      ['넷플릭스', 4],
      ['서울대학교병원', 4],
    ]);
    expect(BRANDS.get('숨고')?.top1.length).toBe(8);
  });

  it('업종 1~3위 공통 낱말 — 카페 및 베이커리 → 커피 2개', () => {
    const cafe = SNAPSHOT.categories.find((c) => c.key === 'places-cafes')!;
    expect(cafe.leaders.map((l) => l.name)).toEqual(['컴포즈커피', '투썸', '메가커피']);
    expect(commonWordOf(cafe.leaders)).toEqual({ word: '커피', count: 2 });
  });
});

describe('validateQ', () => {
  it('2자 미만·30자 초과는 거절, 공백만도 거절', () => {
    expect(validateQ('한').ok).toBe(false);
    expect(validateQ('   ').ok).toBe(false);
    expect(validateQ('').ok).toBe(false);
    expect(validateQ('한빛').ok).toBe(true);
    expect(validateQ('가'.repeat(30)).ok).toBe(true);
    expect(validateQ('가'.repeat(31)).ok).toBe(false);
    expect(validateQ('  한빛커피  ').q).toBe('한빛커피');
  });
});

describe('진단 — 한빛커피 (색인에 없는 새 이름, 카페 및 베이커리)', () => {
  const r = run('한빛커피', 'places-cafes', empty);

  it('① 겹침: 새 이름 안내, 오류 아님', () => {
    expect(r.api.ok).toBe(true);
    expect(r.overlaps).toHaveLength(0);
    expect(r.sameAsTop1).toBe(false);
  });

  it('② 닮음: 메가커피 50%(카페 3위, 커피) · 모모스커피 40% · 컴포즈커피 40%', () => {
    expect(r.similar[0]).toMatchObject({ name: '메가커피', catName: '카페 및 베이커리', rank: 3, pct: 50, shared: '커피' });
    const byName = Object.fromEntries(r.similar.map((s) => [s.name, s]));
    expect(byName['모모스커피']).toMatchObject({ pct: 40, shared: '커피', rank: 2 });
    expect(byName['컴포즈커피']).toMatchObject({ pct: 40, shared: '커피', rank: 1 });
    expect(r.similar.length).toBeLessThanOrEqual(5);
    for (const s of r.similar) expect(s.pct).toBeGreaterThanOrEqual(34);
  });

  it('③ 패턴: 4글자 99개(15.6%) · 끝 글자 피 2개 · 첫 글자 한 6개', () => {
    expect(r.pattern.len).toBe(4);
    expect(r.pattern.lenCount).toBe(99);
    expect(r.pattern.lenPct).toBe(15.6);
    expect(r.pattern.lenIsMode).toBe(true);
    expect(lenSentence(r.pattern)).toBe('4글자 — 1위 이름 635개 중 99개(15.6%)로, 가장 많은 구간입니다.');
    expect(r.pattern.lastChar).toBe('피');
    expect(r.pattern.lastCount).toBe(2);
    expect(r.pattern.lastExamples.sort()).toEqual(['만개의레시피', '컴포즈커피'].sort());
    expect(charSentence('last', r.pattern)).toContain("'피'로 끝나는 1위 이름은 2개");
    expect(charSentence('first', r.pattern)).toContain("'한'으로 시작하는 1위 이름은 6개");
    expect(r.pattern.firstChar).toBe('한');
    expect(r.pattern.firstCount).toBe(6);
    expect(topCharSentence('last', r.pattern)).toBe("가장 많은 끝 글자는 '스'(38개) · '원'(27개) · 'e'(23개)입니다.");
    expect(r.pattern.my).toEqual({ hangul: true, latin: false, digit: false, space: false, paren: false });
  });

  it('업종 카드: 카페 및 베이커리 1~3위 + 공통 낱말 커피', () => {
    expect(r.catInfo?.leaders.map((l) => l.name)).toEqual(['컴포즈커피', '투썸', '메가커피']);
    expect(r.catInfo?.commonWord).toEqual({ word: '커피', count: 2 });
    expect(r.catInfo?.categoryUrl).toBe('https://www.genrank.com/ko-kr/c/places-cafes');
  });

  it('④ 다음 행동: 커피가 이미 있으니 R2 없음 · R1은 커피를 빼면 한빛 · 최대 3개', () => {
    expect(r.suggestions.length).toBeGreaterThanOrEqual(1);
    expect(r.suggestions.length).toBeLessThanOrEqual(3);
    const r1 = r.suggestions.find((s) => s.rule === 'R1')!;
    expect(r1.candidateQ).toBe('한빛');
    expect(r1.text).toContain("'커피'를 빼면 '한빛'입니다");
    expect(r1.href).toBe('/?q=%ED%95%9C%EB%B9%9B&cat=places-cafes');
    expect(r.suggestions.find((s) => s.rule === 'R2')).toBeUndefined();
  });
});

describe('진단 — 한빛 (색인에 있는 이름)', () => {
  const r = run('한빛', null, okFixture('search-hanbit.json'));

  it('exact 결과가 맨 앞, 컨설팅 회사 업종이 붙는다', () => {
    expect(r.overlaps[0]).toMatchObject({ name: '한빛', kind: 'exact', slug: '한빛' });
    expect(r.overlaps[0].categories[0].name_ko).toBe('컨설팅 회사');
    expect(r.overlaps[0].entityUrl).toBe('https://www.genrank.com/ko-kr/e/%ED%95%9C%EB%B9%9B');
    expect(overlapBadge(r.overlaps[0])).toBe('GenRank 색인에 있는 이름');
    expect(r.overlaps.length).toBeLessThanOrEqual(5);
    expect(r.overlaps.every((o) => ['exact', 'name', 'alias'].includes(o.kind))).toBe(true);
  });

  it('겹침(exact·name·alias)과 의미·소리 유사(semantic·sound)를 나눠 담는다', () => {
    expect(r.apiSimilar).toEqual([]); // 이 응답에는 semantic·sound 가 없다
    expect(r.apiPattern).toEqual({ returned: 10, avgLen: expect.any(Number), sameLen: expect.any(Number), sameLenPct: expect.any(Number) });
    expect(r.similar.every((s) => s.name !== '한빛')).toBe(true);
  });
});

describe('진단 — 실시간 검색 응답을 닮음·패턴에도 쓴다', () => {
  const search: SearchOutcome = {
    ok: true,
    entities: [
      { slug: '하우리오-카페', name: '하우리오 카페', type: 'cafe', categories: [{ key: 'places-cafes', name_ko: '카페 및 베이커리' }], match: { kind: 'semantic', score: 0.62 } },
      { slug: '한우', name: '한우', type: null, categories: [], match: { kind: 'sound', score: 0.55 } },
      { slug: '한빛', name: '한빛', type: null, categories: [{ key: 'services-professional-consulting', name_ko: '컨설팅 회사' }], match: { kind: 'exact', score: 1 } },
    ],
  };
  const r = run('하늘카페', null, search);

  it('semantic 이 sound 보다 먼저, match.score 를 0~1 그대로 담는다', () => {
    expect(r.apiSimilar.map((s) => [s.name, s.kind, s.score])).toEqual([
      ['하우리오 카페', 'semantic', 0.62],
      ['한우', 'sound', 0.55],
    ]);
    expect(r.apiSimilar[0].entityUrl).toBe('https://www.genrank.com/ko-kr/e/%ED%95%98%EC%9A%B0%EB%A6%AC%EC%98%A4-%EC%B9%B4%ED%8E%98');
    expect(r.overlaps.map((o) => o.name)).toEqual(['한빛']);
  });

  it('apiPattern: 실시간 검색이 돌려준 이름 3개의 평균 길이와 내 이름과 같은 길이 개수', () => {
    // 하우리오 카페 6글자 · 한우 2글자 · 한빛 2글자 → 평균 3.3(소수 첫째 자리), 4글자(하늘카페)와 같은 길이는 0개
    expect(r.apiPattern).toEqual({ returned: 3, avgLen: 3.3, sameLen: 0, sameLenPct: 0 });
  });

  it('외부 데이터(지도·위키)는 넘긴 그대로 결과에 붙는다', () => {
    const r2 = diagnose({
      q: '하늘카페',
      cat: null,
      search: { ok: true, entities: [] },
      external: { map: null, wiki: null },
    });
    expect(r2.external).toEqual({ map: null, wiki: null });
  });
});

describe('진단 — 숨고 (8개 업종 1위)', () => {
  const sumgo = BRANDS.get('숨고')!;
  const leader = sumgo.top1[0].entry;
  const search: SearchOutcome = {
    ok: true,
    entities: [
      {
        slug: '숨고',
        name: '숨고',
        type: 'service marketplace',
        categories: [{ key: leader.catKey, name_ko: leader.catName }],
        match: { kind: 'exact', score: 1 },
      },
    ],
  };
  const r = run('숨고', null, search);

  it('2개 이상 업종 1위 강조 문장 + 같은 이름 1위 브랜드 안내', () => {
    expect(r.sameAsTop1).toBe(true);
    expect(r.overlaps[0].top1.length).toBe(8);
    expect(overlapBadge(r.overlaps[0])).toBe('8개 업종 1위');
    expect(multiTop1Sentence(r)).toContain('이 이름은 8개 업종에서 1위입니다 — ');
    expect(multiTop1Sentence(r)).toContain('(숨고)');
  });
});

describe('진단 — 상태 5종', () => {
  it('API 오류: 겹침만 오류로 표시하고 ②③④는 스냅샷으로 그대로', () => {
    const r = run('한빛커피', 'places-cafes', { ok: false, code: 'timeout' });
    expect(r.api).toEqual({ ok: false, code: 'timeout' });
    expect(r.overlaps).toHaveLength(0);
    expect(r.similar[0].name).toBe('메가커피');
    expect(r.pattern.lenCount).toBe(99);
  });

  it('429: retryAfter 를 그대로 전달', () => {
    const r = run('한빛커피', null, { ok: false, code: 'rate_limited', retryAfter: 3 });
    expect(r.api).toMatchObject({ ok: false, code: 'rate_limited', retryAfter: 3 });
  });

  it('검색 결과 0: 새 이름으로 안내', () => {
    const r = run('한빛커피', null, okFixture('search-hanbitcoffee.json'));
    expect(r.api.ok).toBe(true);
    expect(r.overlaps).toHaveLength(0);
    expect(r.sameAsTop1).toBe(false);
  });

  it('이름이 스냅샷 1위와 똑같은데 API 가 비어도(색인 누락) 겹침으로 잡는다', () => {
    const r = run('숨고', null, empty);
    expect(r.overlaps.length).toBe(1);
    expect(r.overlaps[0]).toMatchObject({ name: '숨고', kind: 'exact', sameName: true });
    expect(r.overlaps[0].top1.length).toBe(8);
    expect(r.sameAsTop1).toBe(true);
  });
});

describe('진단 — 규칙 R2·R3·R4', () => {
  it('R2: 업종 공통 낱말이 이름에 없으면 붙인 후보를 제안', () => {
    const r = run('한빛', 'places-cafes', empty);
    const r2 = r.suggestions.find((s) => s.rule === 'R2')!;
    expect(r2.text).toBe("내 업종 1~3위 3개 중 2개가 '커피'를 이름에 넣습니다. '한빛커피'로 다시 진단해 보세요.");
    expect(r2.candidateQ).toBe('한빛커피');
    expect(r2.href).toBe('/?q=%ED%95%9C%EB%B9%9B%EC%BB%A4%ED%94%BC&cat=places-cafes');
  });

  it('R3: 업종 1~3위 길이 범위 밖이면 알려 준다', () => {
    const r = run('한빛커피전문점본점', 'places-cafes', empty);
    const r3 = r.suggestions.find((s) => s.rule === 'R3')!;
    expect(r3.text).toContain('이 업종 1~3위는 2~5글자인데 내 이름은 9글자입니다.');
  });

  it('R4: 괄호 설명이 있으면 떼어 낸 후보를 제안', () => {
    const r = run('바우하우스 (학교)', null, empty);
    const r4 = r.suggestions.find((s) => s.rule === 'R4')!;
    expect(r4.candidateQ).toBe('바우하우스');
    expect(r4.text).toContain('괄호 설명을 단 이름은 35개(5.5%)뿐입니다');
  });

  it('R4: 공백이 있으면 붙여 쓴 후보를 제안', () => {
    const r = run('한빛 커피', null, empty);
    const r4 = r.suggestions.find((s) => s.rule === 'R4')!;
    expect(r4.candidateQ).toBe('한빛커피');
    expect(r4.text).toContain('공백이 있는 이름은 255개(40.2%)입니다');
  });

  it('제안은 최대 3개, 모두 다시 진단 링크가 있다', () => {
    const r = run('한빛 커피 (본점)', 'places-cafes', empty);
    expect(r.suggestions.length).toBeLessThanOrEqual(3);
    for (const s of r.suggestions) {
      if (s.candidateQ) expect(s.href).toContain(`q=${encodeURIComponent(s.candidateQ)}`);
    }
  });
});

describe('copy 헬퍼', () => {
  it('splitShared: 공백을 건너뛰고 공통 글자를 표시한다', () => {
    expect(splitShared('메가커피', '커피')).toEqual({ before: '메가', hit: '커피', after: '' });
    expect(splitShared('한빛 커피', '커피')).toEqual({ before: '한빛 ', hit: '커피', after: '' });
    expect(splitShared('한빛커피', '없음')).toBeNull();
  });
});
