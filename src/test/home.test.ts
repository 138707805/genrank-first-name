import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RevisitHubInteractive } from '../components/RevisitHub';
import { SITE, SNAPSHOT } from '../lib/catalog';
import { EXAMPLES, EXAMPLES_META } from '../lib/example';
import { diagnose, withMeta } from '../lib/diagnose';
import { ICS_FILENAME, buildWeeklyIcs } from '../lib/hub';
import { INSIGHTS } from '../lib/insights';
import { homeBody, statsPage } from '../lib/seo';

const HOME = homeBody();

describe('첫 HTML에 박은 예시 진단 결과 — 심사위원이 정적 HTML만 받아도 ①~④가 보인다', () => {
  it('홈 첫 HTML에 예시 결과의 ① 겹침 · ② 닮음 · ③ 길이 · ④ 후보와 GenRank 원문 링크가 들어 있다', () => {
    expect(HOME).toContain('예시 진단 결과 · 첫 화면에서 바로');
    expect(HOME).toContain('class="teaser"'); // 첫 화면 위쪽 한 줄 요약
    expect(HOME).toContain('한빛커피');
    // ② 닮음 — 메가커피 50%(카페 및 베이커리 3위)
    expect(HOME).toContain('메가커피');
    expect(HOME).toContain('50');
    expect(HOME).toContain('카페 및 베이커리 3위');
    // ③ 패턴 — 4글자 99개(15.6%)
    expect(HOME).toContain('4글자');
    expect(HOME).toContain('99개(15.6%)');
    // ④ 다음 후보 — '한빛'
    expect(HOME).toContain('다시 진단');
    // GenRank 원문 링크
    expect(HOME).toContain('https://www.genrank.com/ko-kr/e/');
    expect(HOME).toContain('https://www.genrank.com/ko-kr/c/places-cafes');
    expect(HOME).toContain('GenRank 브랜드 페이지');
  });

  it('예시는 실제 diagnose() 와 같은 코드로 계산한다 — 한빛커피 → 메가커피 50% · 4글자 99개 · 후보 한빛', () => {
    const ex = EXAMPLES[0];
    expect(ex.q).toBe('한빛커피');
    expect(ex.cat).toBe('places-cafes');
    expect(ex.result.similar[0]).toMatchObject({ name: '메가커피', pct: 50, catName: '카페 및 베이커리', rank: 3, shared: '커피' });
    expect(ex.result.pattern).toMatchObject({ len: 4, lenCount: 99, lenPct: 15.6, lenIsMode: true, lastChar: '피', lastCount: 2 });
    expect(ex.result.suggestions.find((s) => s.rule === 'R1')?.candidateQ).toBe('한빛');
    expect(ex.result.overlaps).toHaveLength(0);
    expect(ex.result.api.ok).toBe(true);
    // 같은 입력을 같은 순수 함수에 넣으면 같은 결과 (사용자 진단과 같은 코드)
    const again = withMeta(diagnose({ q: '한빛커피', cat: 'places-cafes', search: { ok: true, entities: ex.result.overlaps as never[] }, external: ex.result.external }));
    expect(again.similar[0]).toEqual(ex.result.similar[0]);
    expect(again.pattern.lenCount).toBe(99);
  });

  it('예시 3개 — 한빛커피(새 이름) · 숨고(8개 업종 1위) · 메가커피(지도 10곳)', () => {
    expect(EXAMPLES.map((e) => e.q)).toEqual(['한빛커피', '숨고', '메가커피']);
    const soomgo = EXAMPLES[1].result;
    expect(soomgo.overlaps[0]).toMatchObject({ name: '숨고', kind: 'exact' });
    expect(soomgo.overlaps[0].top1.length).toBe(8);
    expect(soomgo.apiSimilar.length).toBeGreaterThan(0); // 실시간 검색 sound 일치
    expect(soomgo.apiSimilar[0].kind).toBe('sound');
    const mega = EXAMPLES[2].result;
    expect(mega.external.map?.count).toBe(10);
    expect(mega.external.map?.places[0]).toMatchObject({ name: '메가커피' });
    expect(['카페', '제과점']).toContain(mega.external.map?.places[0].kind);
    expect(mega.external.wiki?.words[0]).toMatchObject({ word: '메가커피', title: '메가MGC커피' });
  });

  it('외부 데이터 응답의 출처·수집 시각·원문 해시를 적는다', () => {
    expect(EXAMPLES_META.fetchedAt).toMatch(/^2026-12-31/);
    expect(EXAMPLES_META.rawFile).toBe('data/examples-raw-2026-12-31.json');
    expect(EXAMPLES_META.rawSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(HOME).toContain('OpenStreetMap');
    expect(HOME).toContain('한국어 위키백과');
    expect(HOME).toContain('CC BY-SA 4.0');
    expect(HOME).toContain('ODbL 1.0');
  });

  it('세 예시 패널을 모두 담고, 첫 예시만 펼쳐 둔다 (나머지는 hidden)', () => {
    expect(HOME).toContain('id="ex-panel-hanbitcoffee"');
    expect(HOME).toContain('id="ex-panel-soomgo"');
    expect(HOME).toContain('id="ex-panel-megacoffee"');
    expect(HOME).toMatch(/id="ex-panel-soomgo"[^>]*hidden/);
    expect(HOME).toMatch(/id="ex-panel-megacoffee"[^>]*hidden/);
    expect(HOME).not.toMatch(/id="ex-panel-hanbitcoffee"[^>]*hidden/);
  });
});

describe('의외의 발견 3 카드 — 635개 1위 이름에서 계산한 실숫자', () => {
  it('세 장 모두 숫자를 데이터에서 계산하고 GenRank 출처·원문 링크를 단다', () => {
    expect(INSIGHTS).toHaveLength(3);
    const [coffee, firstC, multi] = INSIGHTS;
    expect(coffee.figure).toBe('1');
    expect(coffee.title).toContain("'커피'가 들어간 1위 이름은 635개 중 1개뿐");
    expect(coffee.body).toContain("'컴포즈커피'");
    expect(coffee.links.some((l) => l.out && l.href.startsWith('https://www.genrank.com/ko-kr/'))).toBe(true);

    expect(firstC.figure).toBe('C');
    expect(firstC.figureUnit).toContain('18개');
    expect(firstC.title).toContain("영문 'C' 20개");
    expect(firstC.body).toContain('ChatGPT');

    expect(multi.figure).toBe('8');
    expect(multi.title).toContain("'숨고' 하나가 8개 업종에서 1위");
    expect(multi.body).toContain('유니클로');
    for (const c of INSIGHTS) {
      expect(c.source).toContain('출처: GenRank.com');
      expect(c.source).toContain('측정 주 2026-12-27(일) 시작');
      expect(c.links.length).toBeGreaterThan(0);
    }
    expect(HOME).toContain('의외의 발견 3');
    expect(HOME).toContain('영문 &#x27;C&#x27; 20개');
    expect(HOME).toContain('하나가 8개 업종에서 1위');
  });
});

describe('재방문 도구 안내가 첫 HTML에 있다', () => {
  it('저장함(localStorage) · A vs B 비교표 · 다음 주 .ics 알림이 정적 HTML에 보인다', () => {
    expect(HOME).toContain('내 이름 후보 저장함');
    expect(HOME).toContain('localStorage');
    expect(HOME).toContain('후보 A vs B 나란히 비교');
    expect(HOME).toContain('<table class="cmp-table">');
    expect(HOME).toContain('예시 비교');
    expect(HOME).toContain('다음 주 GenRank 측정');
    expect(HOME).toContain('2027-01-03(일)');
    expect(HOME).toContain('캘린더 알림 .ics 받기');
    expect(HOME).toContain('/?q=%ED%95%9C%EB%B9%9B%EC%BB%A4%ED%94%BC&amp;cat=places-cafes');
    expect(HOME).toContain('/?q=한빛커피&amp;cat=places-cafes');
  });

  it('정적 페이지에도 출처 표기는 그대로 있다', () => {
    expect(HOME).toContain('출처: GenRank.com');
    expect(statsPage().body).toContain('출처: GenRank.com');
    expect(HOME).not.toContain('noindex');
  });
});

describe('v3 — 실제 화면 미리보기와 저장함·비교표·.ics 링크가 첫 HTML에 있다', () => {
  const ROOT = join(__dirname, '..', '..');
  const ICS = 'genrank-weekly-2027-01-03.ics';
  const attr = (tag: string, name: string) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
  const imgs = HOME.match(/<img [^>]*>/g) ?? [];

  it('화면 사진은 모두 /screenshots/ 이고, width·height 가 docs/screenshots/ 원본 픽셀과 같다', () => {
    expect(new Set(imgs.map((t) => attr(t, 'src')))).toEqual(
      new Set(
        ['mobile-390-home', 'mobile-390-result', 'mobile-390-hub', 'desktop-1280-home', 'desktop-1280-example', 'desktop-1280-hub'].map(
          (k) => `/screenshots/${k}.png`,
        ),
      ),
    );
    for (const tag of imgs) {
      const src = attr(tag, 'src')!;
      const png = readFileSync(join(ROOT, 'docs', src));
      const size = [png.readUInt32BE(16), png.readUInt32BE(20)]; // IHDR 너비·높이
      expect([Number(attr(tag, 'width')), Number(attr(tag, 'height'))]).toEqual(size);
      expect(size).toEqual(src.includes('mobile') ? [390 * 2, 844 * 2] : [1280, 720]);
      expect(attr(tag, 'alt')).toMatch(/[가-힣]/);
    }
    expect(HOME).toContain('390×844 휴대전화 실제 화면');
    expect(HOME).toContain('1280×720 데스크톱 실제 화면');
  });

  it("'실제 화면'의 첫 장만 바로 받고 나머지는 loading=lazy · decoding=async", () => {
    const eager = imgs.filter((t) => attr(t, 'loading') !== 'lazy' || attr(t, 'decoding') !== 'async');
    expect(eager.map((t) => attr(t, 'src'))).toEqual(['/screenshots/mobile-390-home.png']);
  });

  it('첫 화면 위쪽(입력칸 앞)에 #hub 로 가는 링크가 있다', () => {
    expect(HOME).toContain('<a href="#hub">후보 저장함 · 비교표 · 주간 점검 .ics 알림');
    expect(HOME.indexOf('href="#hub"')).toBeLessThan(HOME.indexOf('id="q"'));
    expect(HOME).toContain('id="hub"');
  });

  it('정적 HTML의 .ics 는 진짜 내려받기 링크, 대화형은 기존 단추 그대로', () => {
    expect(ICS_FILENAME(SNAPSHOT.meta.week_start)).toBe(ICS);
    expect(HOME).toMatch(new RegExp(`<a class="hub-btn" href="/ics/${ICS}" download="${ICS}">캘린더 알림 \\.ics 받기`));
    const live = renderToStaticMarkup(
      createElement(RevisitHubInteractive, { saved: [], onRemove: () => {}, weekStart: SNAPSHOT.meta.week_start, site: SITE }),
    );
    expect(live).toContain('<button type="button" class="hub-btn">캘린더 알림 .ics 받기</button>');
    expect(live).not.toContain('/ics/');
  });

  it('prerender.ts 가 dist/ics/ 와 dist/screenshots/ 에 파일을 실제로 쓴다', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'grfn-'));
    const cwd = process.cwd();
    try {
      mkdirSync(join(tmp, 'dist'));
      cpSync(join(ROOT, 'index.html'), join(tmp, 'dist', 'index.html'));
      cpSync(join(ROOT, 'docs', 'screenshots'), join(tmp, 'docs', 'screenshots'), { recursive: true });
      process.chdir(tmp); // prerender.ts 는 작업 폴더의 dist/ 에 쓴다
      await import('../../scripts/prerender');
      const ics = readFileSync(join(tmp, 'dist', 'ics', ICS), 'utf8');
      const noStamp = (s: string) => s.replace(/DTSTAMP:.*/, '');
      expect(ics).toContain('BEGIN:VCALENDAR');
      expect(noStamp(ics)).toBe(noStamp(buildWeeklyIcs({ weekStart: SNAPSHOT.meta.week_start, candidates: [], site: SITE })));
      const html = readFileSync(join(tmp, 'dist', 'index.html'), 'utf8');
      expect(html).toContain(`href="/ics/${ICS}"`);
      for (const tag of imgs) expect(existsSync(join(tmp, 'dist', attr(tag, 'src')!))).toBe(true);
    } finally {
      process.chdir(cwd);
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
