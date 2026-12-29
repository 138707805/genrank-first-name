import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRANDS, SNAPSHOT } from '../lib/catalog';
import {
  brandPage,
  categoryPage,
  headTags,
  homeBody,
  notFoundPage,
  sitemapXml,
  statsPage,
} from '../lib/seo';

const ROOT = join(__dirname, '..', '..');

// QUALITY_GATE: 보안 금지어 24종 · AI 상투어 · 심사 빈말
const BANNED = [
  '군무원', '군인', '육군', '공군', '해군', '장교', '병역', '부대', '국방', '국과연', '방산', '위성', '관제',
  '지상국', '우주', '항공우주', 'KASA', 'KARI', '공무원', '공직', '현직', '직장', '명지', '이학사',
];
const CLICHE = [
  '혁신', '시너지', '끊임없', '극대화', '발자취', '뿐만 아니라', '통해', '귀사', '첫걸음',
  '완벽 분석', '궁합 점수', '브랜드 가치', '한눈에', '인사이트', '스마트한', 'AI 기반',
];

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) {
      if (['node_modules', 'dist', '.git', '.wrangler', '.tmp', 'data', 'fixtures'].includes(f)) continue;
      walk(p, out);
    } else if (/\.(ts|tsx|css|html|md|py|mjs|txt|json|svg)$/.test(f)) {
      if (f === 'snapshot.json' || f === 'package-lock.json' || f === 'quality.test.ts') continue;
      out.push(p);
    }
  }
  return out;
}

describe('품질 게이트 — 사람이 읽는 글', () => {
  const files = walk(ROOT);
  const texts = files.map((f) => ({ f: relative(ROOT, f), t: readFileSync(f, 'utf8') }));

  it('보안 금지어 24종 0건 (소스·README·화면 문구)', () => {
    const hits: string[] = [];
    for (const { f, t } of texts) {
      const low = t.toLowerCase();
      for (const w of BANNED) {
        if (low.includes(w.toLowerCase())) hits.push(`${f}: ${w}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('AI 상투어·심사 빈말 0건', () => {
    const hits: string[] = [];
    for (const { f, t } of texts) {
      for (const w of CLICHE) {
        if (t.includes(w)) hits.push(`${f}: ${w}`);
      }
    }
    expect(hits).toEqual([]);
  });
});

describe('화면 문구 — 필수 표기와 금지 표현', () => {
  it('모든 페이지 첫 HTML에 "출처: GenRank.com"', () => {
    const pages = [homeBody(), statsPage().body, categoryPage(SNAPSHOT.categories[0]).body, notFoundPage().body];
    for (const c of [SNAPSHOT.categories[0], SNAPSHOT.categories[10]]) pages.push(categoryPage(c).body);
    for (const slug of ['숨고', BRANDS.keys().next().value as string]) {
      const b = brandPage(slug);
      expect(b).not.toBeNull();
      pages.push(b!.body);
    }
    for (const p of pages) expect(p).toContain('출처: GenRank.com');
  });

  it('페이지마다 title · meta description · og:image · canonical', () => {
    const pages = [
      { path: '/', title: 't', description: 'd', ogImage: '/og/home.png' },
      { path: '/stats', title: 't', description: 'd', ogImage: '/og/stats.png' },
      { path: '/c/places-cafes', title: 't', description: 'd', ogImage: '/og/c/places-cafes.png' },
      { path: '/b/%EC%88%A8%EA%B3%A0', title: 't', description: 'd', ogImage: '/og/b/%EC%88%A8%EA%B3%A0.png' },
    ];
    for (const p of pages) {
      const h = headTags(p);
      expect(h).toContain('<title>t</title>');
      expect(h).toContain('<meta name="description" content="d" />');
      expect(h).toContain(`<meta property="og:image" content="https://genrank-first-name.pages.dev${p.ogImage}" />`);
      expect(h).toContain(`<link rel="canonical" href="https://genrank-first-name.pages.dev${p.path}" />`);
      expect(h).not.toContain('noindex');
    }
  });

  it('404 만 noindex', () => {
    expect(headTags(notFoundPage())).toContain('name="robots" content="noindex"');
  });

  it('업종 페이지 635개 · 이름 페이지 547개 모두 만들어진다', () => {
    expect(SNAPSHOT.categories.length).toBe(635);
    let c = 0;
    for (const cat of SNAPSHOT.categories) {
      const p = categoryPage(cat);
      expect(p.body).toContain('GenRank.com');
      expect(p.path).toBe(`/c/${cat.key}`);
      c++;
    }
    let b = 0;
    for (const slug of BRANDS.keys()) {
      const p = brandPage(slug);
      expect(p).not.toBeNull();
      expect(p!.body).toContain('출처: GenRank.com');
      b++;
    }
    expect(c).toBe(635);
    expect(b).toBe(547);
  });

  it('sitemap: 홈·통계·업종 635·이름 547 = 1,184 URL', () => {
    const xml = sitemapXml();
    expect((xml.match(/<url>/g) ?? []).length).toBe(1184);
    expect(xml).toContain('<loc>https://genrank-first-name.pages.dev/c/places-cafes</loc>');
    expect(xml).toContain('<loc>https://genrank-first-name.pages.dev/b/%EC%88%A8%EA%B3%A0</loc>');
  });

  it('화면 문구에 AI 추천 여부·언급률·인용 출처를 쓰지 않는다', () => {
    const pages = [homeBody(), statsPage().body, categoryPage(SNAPSHOT.categories[0]).body, brandPage('숨고')!.body];
    const all = pages.join('\n');
    expect(all).not.toMatch(/언급률|인용 출처|AI 추천|추천 여부/);
  });
});
