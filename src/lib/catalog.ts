// 주간 스냅샷(src/data/snapshot.json)을 읽어 이름 통계·색인을 메모리에서 만든다. API 호출 0회.
// 스냅샷 원본은 GenRank.com API v2 /categories?language=ko&limit=1000 응답(leaders 보유 635개 업종).
import snapshotJson from '../data/snapshot.json';
import { base, compareKey, features } from './name';

export interface Leader {
  slug: string;
  name: string;
}
export interface Category {
  key: string;
  name_ko: string;
  level: number;
  parent_key: string | null;
  leaders: Leader[];
}
export interface SnapshotMeta {
  week_start: string;
  methodology_version: string;
  generated_at: string;
  api_version: string;
  language: string;
  total_categories: number;
  categories_with_leaders: number;
}
export interface Snapshot {
  meta: SnapshotMeta;
  categories: Category[];
}

export const SITE = 'https://genrank-first-name.pages.dev';
export const BRAND = '1위의 이름';
export const GENRANK_SITE = 'https://www.genrank.com';
export const genrankEntityUrl = (slug: string): string => `${GENRANK_SITE}/ko-kr/e/${encodeURIComponent(slug)}`;
export const genrankCategoryUrl = (key: string): string => `${GENRANK_SITE}/ko-kr/c/${encodeURIComponent(key)}`;
export const localCategoryPath = (key: string): string => `/c/${encodeURIComponent(key)}`;
export const localBrandPath = (slug: string): string => `/b/${encodeURIComponent(slug)}`;

export const SNAPSHOT = snapshotJson as Snapshot;
export const WEEK_START = SNAPSHOT.meta.week_start;
export const METHODOLOGY = SNAPSHOT.meta.methodology_version;
export const CATEGORY_COUNT = SNAPSHOT.categories.length;

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** "2026-12-27" → "2026-12-27(일)" */
export function weekLabel(week: string): string {
  const d = new Date(`${week}T00:00:00Z`);
  return `${week}(${DAYS[d.getUTCDay()]})`;
}
export const WEEK_LABEL = weekLabel(WEEK_START);

/** 소수 첫째 자리 백분율 숫자 (15.6) */
export const pct = (n: number, total: number): number => Math.round((n / total) * 1000) / 10;
export const fmtPct = (n: number, total: number): string => pct(n, total).toFixed(1);

export interface CorpusEntry {
  slug: string;
  name: string;
  catKey: string;
  catName: string;
  rank: number;
  baseName: string;
  len: number;
}

export const CORPUS_TOP3: CorpusEntry[] = [];
for (const c of SNAPSHOT.categories) {
  c.leaders.forEach((l, i) => {
    const b = base(l.name);
    CORPUS_TOP3.push({
      slug: l.slug,
      name: l.name,
      catKey: c.key,
      catName: c.name_ko,
      rank: i + 1,
      baseName: b,
      len: Array.from(b.replace(/\s+/g, '')).length,
    });
  });
}

export const TOP1: CorpusEntry[] = CORPUS_TOP3.filter((e) => e.rank === 1);
export const N = TOP1.length;

export const BY_KEY: Map<string, Category> = new Map(SNAPSHOT.categories.map((c) => [c.key, c]));

/** entity slug → 그 브랜드가 1위인 업종 */
export const TOP1_BY_SLUG: Map<string, { key: string; name_ko: string }[]> = new Map();
export interface NameIndex {
  top1: { key: string; name_ko: string }[];
  top3: { key: string; name_ko: string; rank: number }[];
}
export const NAME_INDEX: Map<string, NameIndex> = new Map();

for (const e of CORPUS_TOP3) {
  const keys = new Set([compareKey(e.name), compareKey(e.baseName)]);
  for (const k of keys) {
    const idx = NAME_INDEX.get(k) ?? { top1: [], top3: [] };
    idx.top3.push({ key: e.catKey, name_ko: e.catName, rank: e.rank });
    if (e.rank === 1) idx.top1.push({ key: e.catKey, name_ko: e.catName });
    NAME_INDEX.set(k, idx);
  }
  if (e.rank === 1) {
    const list = TOP1_BY_SLUG.get(e.slug) ?? [];
    list.push({ key: e.catKey, name_ko: e.catName });
    TOP1_BY_SLUG.set(e.slug, list);
  }
}

/** 1위 이름 하나 → 1위 업종들 (같은 slug는 하나의 이름) */
export interface BrandGroup {
  slug: string;
  name: string;
  top1: { key: string; name_ko: string; entry: CorpusEntry }[];
  top3: { key: string; name_ko: string; rank: number }[];
  len: number;
  first: string;
  last: string;
}
export const BRANDS: Map<string, BrandGroup> = new Map();
for (const e of TOP1) {
  const g = BRANDS.get(e.slug) ?? {
    slug: e.slug,
    name: e.name,
    top1: [],
    top3: [],
    len: e.len,
    first: features(e.name).first,
    last: features(e.name).last,
  };
  g.top1.push({ key: e.catKey, name_ko: e.catName, entry: e });
  BRANDS.set(e.slug, g);
}
for (const g of BRANDS.values()) {
  const idx = NAME_INDEX.get(compareKey(g.name));
  g.top3 = (idx?.top3 ?? []).filter((t) => t.rank > 1);
}

/** 1위 이름(비교용 키) → BrandGroup */
export const BRAND_BY_NAME: Map<string, BrandGroup> = new Map(
  [...BRANDS.values()].map((g) => [compareKey(g.name), g]),
);

export interface Stats {
  n: number;
  uniqueTop1: number;
  top3Total: number;
  uniqueTop3: number;
  lenDist: Record<number, number>;
  buckets: { label: string; count: number; pct: number }[];
  avgLen: number;
  medianLen: number;
  modeLen: number;
  modeCount: number;
  modePct: number;
  firstTop: [string, number][];
  lastTop: [string, number][];
  firstFreq: Record<string, number>;
  lastFreq: Record<string, number>;
  firstExamples: Record<string, string[]>;
  lastExamples: Record<string, string[]>;
  kinds: { key: 'hangul' | 'latin' | 'digit' | 'space' | 'paren'; label: string; count: number; pct: number }[];
  multi: { name: string; slug: string; count: number; cats: { key: string; name_ko: string }[] }[];
  multiCount: number;
}

function buildStats(): Stats {
  const lenDist: Record<number, number> = {};
  const firstFreq: Record<string, number> = {};
  const lastFreq: Record<string, number> = {};
  const firstExamples: Record<string, string[]> = {};
  const lastExamples: Record<string, string[]> = {};
  const kindCount = { hangul: 0, latin: 0, digit: 0, space: 0, paren: 0 };
  const lens: number[] = [];

  for (const e of TOP1) {
    const f = features(e.name);
    lenDist[f.len] = (lenDist[f.len] ?? 0) + 1;
    lens.push(f.len);
    if (f.first) {
      firstFreq[f.first] = (firstFreq[f.first] ?? 0) + 1;
      (firstExamples[f.first] ??= []).push(e.name);
    }
    if (f.last) {
      lastFreq[f.last] = (lastFreq[f.last] ?? 0) + 1;
      (lastExamples[f.last] ??= []).push(e.name);
    }
    if (f.hasHangul) kindCount.hangul++;
    if (f.hasLatin) kindCount.latin++;
    if (f.hasDigit) kindCount.digit++;
    if (f.hasSpace) kindCount.space++;
    if (f.hasParen) kindCount.paren++;
  }

  const bucketCount = (lo: number, hi: number) => {
    let c = 0;
    for (let i = lo; i <= hi; i++) c += lenDist[i] ?? 0;
    return c;
  };
  const b1 = bucketCount(1, 1);
  const b25 = bucketCount(2, 5);
  const b68 = bucketCount(6, 8);
  const b9 = Object.entries(lenDist).reduce((acc, [k, v]) => acc + (Number(k) >= 9 ? v : 0), 0);

  let modeLen = 0;
  let modeCount = 0;
  for (const [k, v] of Object.entries(lenDist)) {
    const n = Number(k);
    if (v > modeCount || (v === modeCount && n < modeLen)) {
      modeLen = n;
      modeCount = v;
    }
  }
  const sorted = [...lens].sort((a, b) => a - b);
  const medianLen = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const avgLen = Math.round((lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length)) * 100) / 100;

  const topOf = (freq: Record<string, number>, limit: number): [string, number][] =>
    Object.entries(freq)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, limit);

  const multiMap = new Map<string, { name: string; slug: string; cats: { key: string; name_ko: string }[] }>();
  for (const e of TOP1) {
    const k = compareKey(e.name);
    const m = multiMap.get(k) ?? { name: e.name, slug: e.slug, cats: [] };
    m.cats.push({ key: e.catKey, name_ko: e.catName });
    multiMap.set(k, m);
  }
  const multi = [...multiMap.values()]
    .filter((m) => m.cats.length >= 2)
    .map((m) => ({ ...m, count: m.cats.length }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    n: TOP1.length,
    uniqueTop1: new Set(TOP1.map((e) => compareKey(e.name))).size,
    top3Total: CORPUS_TOP3.length,
    uniqueTop3: new Set(CORPUS_TOP3.map((e) => compareKey(e.name))).size,
    lenDist,
    buckets: [
      { label: '1자', count: b1, pct: pct(b1, N) },
      { label: '2~5자', count: b25, pct: pct(b25, N) },
      { label: '6~8자', count: b68, pct: pct(b68, N) },
      { label: '9자 이상', count: b9, pct: pct(b9, N) },
    ],
    avgLen,
    medianLen,
    modeLen,
    modeCount,
    modePct: pct(modeCount, N),
    firstTop: topOf(firstFreq, 15),
    lastTop: topOf(lastFreq, 15),
    firstFreq,
    lastFreq,
    firstExamples,
    lastExamples,
    kinds: [
      { key: 'hangul', label: '한글', count: kindCount.hangul, pct: pct(kindCount.hangul, N) },
      { key: 'latin', label: '영문 포함', count: kindCount.latin, pct: pct(kindCount.latin, N) },
      { key: 'digit', label: '숫자 포함', count: kindCount.digit, pct: pct(kindCount.digit, N) },
      { key: 'space', label: '공백 포함', count: kindCount.space, pct: pct(kindCount.space, N) },
      { key: 'paren', label: '괄호 설명', count: kindCount.paren, pct: pct(kindCount.paren, N) },
    ],
    multi,
    multiCount: multi.length,
  };
}

export const STATS: Stats = buildStats();

/** 업종 1~3위 이름 2개 이상이 함께 쓰는 가장 긴 2글자 이상 낱말 (예: 카페 및 베이커리 → '커피', 2개) */
export function commonWordOf(leaders: Leader[]): { word: string; count: number } | null {
  if (leaders.length < 2) return null;
  const names = leaders.map((l) => Array.from(base(l.name).replace(/\s+/g, '')));
  const hits = new Map<string, { set: Set<number>; suffix: number }>();
  names.forEach((chars, idx) => {
    for (let i = 0; i < chars.length; i++) {
      for (let len = 2; len <= chars.length - i; len++) {
        const w = chars.slice(i, i + len).join('');
        const h = hits.get(w) ?? { set: new Set<number>(), suffix: 0 };
        if (!h.set.has(idx)) {
          h.set.add(idx);
          if (i + len === chars.length) h.suffix++;
        }
        hits.set(w, h);
      }
    }
  });
  let best: { word: string; count: number; len: number; suffix: number } | null = null;
  for (const [word, h] of hits) {
    if (h.set.size < 2) continue;
    const len = Array.from(word).length;
    const cand = { word, count: h.set.size, len, suffix: h.suffix };
    if (
      !best ||
      cand.count > best.count ||
      (cand.count === best.count &&
        (cand.len > best.len ||
          (cand.len === best.len && (cand.suffix > best.suffix || (cand.suffix === best.suffix && cand.word < best.word)))))
    ) {
      best = cand;
    }
  }
  return best ? { word: best.word, count: best.count } : null;
}

export const COMMON_WORDS: Map<string, { word: string; count: number } | null> = new Map(
  SNAPSHOT.categories.map((c) => [c.key, commonWordOf(c.leaders)]),
);
