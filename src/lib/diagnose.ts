// 이름 진단 — /entities/search 1회 응답 + 스냅샷 로컬 계산(유사도·패턴·다음 행동).
// 이 파일은 순수 함수다: 같은 입력이면 같은 결과. API 호출은 genrank.ts 가 따로 한다.
import {
  BRAND_BY_NAME,
  BRANDS,
  BY_KEY,
  COMMON_WORDS,
  CORPUS_TOP3,
  genrankCategoryUrl,
  genrankEntityUrl,
  localBrandPath,
  METHODOLOGY,
  N,
  NAME_INDEX,
  pct,
  SNAPSHOT,
  STATS,
  TOP1_BY_SLUG,
  WEEK_START,
  type Stats,
} from './catalog';
import type { MapLookup, WikiLookup } from './external';
import type { SearchEntity, SearchOutcome } from './genrank';
import { compareKey, features, longestCommonSubstring, normalize, sim } from './name';
import type { WeekSync } from './week-sync';

export const Q_MIN = 2;
export const Q_MAX = 30;
export const SIM_CUTOFF = 0.34;

export interface QCheck {
  ok: boolean;
  q: string;
  message?: string;
}

export function validateQ(raw: unknown): QCheck {
  const q = normalize(typeof raw === 'string' ? raw : '');
  const len = Array.from(q).length;
  if (len < Q_MIN) return { ok: false, q, message: '이름은 2글자 이상 넣어 주세요.' };
  if (len > Q_MAX) return { ok: false, q, message: '이름은 30글자까지 넣을 수 있습니다.' };
  return { ok: true, q };
}

export interface OverlapItem {
  id: string;
  name: string;
  type: string | null;
  slug: string;
  kind: 'exact' | 'name' | 'alias';
  top1: { key: string; name_ko: string }[];
  top3: { key: string; name_ko: string; rank: number }[];
  categories: { key: string; name_ko: string }[];
  entityUrl: string;
  brandPath: string | null;
  /** 지금 진단한 이름과 같은 이름인가 (비교용 키 기준) */
  sameName: boolean;
}

/** GenRank 실시간 /entities/search 가 돌려준 의미·소리 유사 이름 (match.kind = semantic | sound) */
export interface ApiSimilarItem {
  name: string;
  kind: 'semantic' | 'sound';
  score: number;
  type: string | null;
  slug: string;
  categories: { key: string; name_ko: string }[];
  entityUrl: string;
  brandPath: string | null;
}

/** GenRank 실시간 검색이 돌려준 이름들로 본 패턴 — API 응답을 ③ 패턴에도 쓴다 */
export interface ApiPattern {
  returned: number;
  avgLen: number;
  sameLen: number;
  sameLenPct: number;
}

/** 외부 공개 데이터 (OpenStreetMap 지도 · 한국어 위키백과). 못 부르면 null */
export interface ExternalInfo {
  map: MapLookup | null;
  wiki: WikiLookup | null;
}

export interface SimilarItem {
  name: string;
  baseName: string;
  slug: string;
  catKey: string;
  catName: string;
  rank: number;
  /** 0~1 */
  sim: number;
  /** 0~100 정수 */
  pct: number;
  shared: string;
  entityUrl: string;
  categoryUrl: string;
  brandPath: string | null;
}

export type RuleId = 'R1' | 'R2' | 'R3' | 'R4';

export interface Suggestion {
  rule: RuleId;
  text: string;
  /** 바꿔서 다시 진단할 이름 (있으면 링크로 이어진다) */
  candidateQ?: string;
  href?: string;
}

export interface CatLeader {
  slug: string;
  name: string;
  rank: number;
  len: number;
  entityUrl: string;
  brandPath: string | null;
}

export interface CatInfo {
  key: string;
  name_ko: string;
  leaderCount: number;
  leaders: CatLeader[];
  commonWord: { word: string; count: number } | null;
  avgLen: number;
  minLen: number;
  maxLen: number;
  categoryUrl: string;
}

export interface PatternBlock {
  len: number;
  lenCount: number;
  lenPct: number;
  lenIsMode: boolean;
  modeLen: number;
  modeCount: number;
  modePct: number;
  firstChar: string;
  firstCount: number;
  firstExamples: string[];
  lastChar: string;
  lastCount: number;
  lastExamples: string[];
  kinds: Stats['kinds'];
  topFirst: [string, number][];
  topLast: [string, number][];
  my: { hangul: boolean; latin: boolean; digit: boolean; space: boolean; paren: boolean };
}

export interface DiagnoseResult {
  q: string;
  baseQ: string;
  cat: string | null;
  weekStart: string;
  methodology: string;
  api: { ok: boolean; code?: string; retryAfter?: number };
  overlaps: OverlapItem[];
  /** 실시간 /entities/search 의 semantic·sound 일치 (최대 4개) */
  apiSimilar: ApiSimilarItem[];
  /** 실시간 /entities/search 가 돌려준 이름들의 길이 요약 (없으면 null) */
  apiPattern: ApiPattern | null;
  /** 지도(OpenStreetMap) · 위키백과 실시간 조회 결과 */
  external: ExternalInfo;
  /** 지금 이름과 똑같은 1위 브랜드가 있는가 */
  sameAsTop1: boolean;
  /** 겹침 결과 중 2개 이상 업종에서 1위인 이름 (가장 많은 것) */
  multiTop1: { name: string; cats: { key: string; name_ko: string }[] } | null;
  similar: SimilarItem[];
  pattern: PatternBlock;
  catInfo: CatInfo | null;
  suggestions: Suggestion[];
}

const hrefFor = (candidateQ: string, cat: string | null): string =>
  `/?q=${encodeURIComponent(candidateQ)}${cat ? `&cat=${encodeURIComponent(cat)}` : ''}`;

function dedupeCats(list: { key: string; name_ko: string }[]): { key: string; name_ko: string }[] {
  const seen = new Set<string>();
  return list.filter((c) => (seen.has(c.key) ? false : (seen.add(c.key), true)));
}

function toOverlap(e: SearchEntity, qKey: string): OverlapItem {
  const kind = e.match?.kind === 'exact' || e.match?.kind === 'alias' ? e.match.kind : 'name';
  const idx = NAME_INDEX.get(compareKey(e.name));
  const top1 = dedupeCats(TOP1_BY_SLUG.get(e.slug) ?? idx?.top1 ?? []);
  const top3 = (idx?.top3 ?? []).map((t) => ({ key: t.key, name_ko: t.name_ko, rank: t.rank }));
  const categories = e.categories?.length
    ? e.categories.map((c) => ({ key: c.key, name_ko: c.name_ko }))
    : top1.length
      ? top1
      : top3.slice(0, 1).map((t) => ({ key: t.key, name_ko: t.name_ko }));
  return {
    id: e.id || e.slug,
    name: e.name,
    type: e.type ?? null,
    slug: e.slug,
    kind,
    top1,
    top3,
    categories,
    entityUrl: genrankEntityUrl(e.slug),
    brandPath: BRANDS.has(e.slug) ? localBrandPath(e.slug) : null,
    sameName: compareKey(e.name) === qKey,
  };
}

function buildPattern(q: string): PatternBlock {
  const f = features(q);
  const lenCount = STATS.lenDist[f.len] ?? 0;
  return {
    len: f.len,
    lenCount,
    lenPct: pct(lenCount, N),
    lenIsMode: f.len === STATS.modeLen,
    modeLen: STATS.modeLen,
    modeCount: STATS.modeCount,
    modePct: STATS.modePct,
    firstChar: f.first,
    firstCount: STATS.firstFreq[f.first] ?? 0,
    firstExamples: (STATS.firstExamples[f.first] ?? []).slice(0, 6),
    lastChar: f.last,
    lastCount: STATS.lastFreq[f.last] ?? 0,
    lastExamples: (STATS.lastExamples[f.last] ?? []).slice(0, 6),
    kinds: STATS.kinds,
    topFirst: STATS.firstTop.slice(0, 3),
    topLast: STATS.lastTop.slice(0, 3),
    my: { hangul: f.hasHangul, latin: f.hasLatin, digit: f.hasDigit, space: f.hasSpace, paren: f.hasParen },
  };
}

function buildCatInfo(cat: string | null): CatInfo | null {
  if (!cat) return null;
  const c = BY_KEY.get(cat);
  if (!c || c.leaders.length === 0) return null;
  const leaders: CatLeader[] = c.leaders.map((l, i) => {
    const f = features(l.name);
    return {
      slug: l.slug,
      name: l.name,
      rank: i + 1,
      len: f.len,
      entityUrl: genrankEntityUrl(l.slug),
      brandPath: BRANDS.has(l.slug) ? localBrandPath(l.slug) : null,
    };
  });
  const lens = leaders.map((l) => l.len);
  return {
    key: c.key,
    name_ko: c.name_ko,
    leaderCount: leaders.length,
    leaders,
    commonWord: COMMON_WORDS.get(cat) ?? null,
    avgLen: Math.round((lens.reduce((a, b) => a + b, 0) / lens.length) * 10) / 10,
    minLen: Math.min(...lens),
    maxLen: Math.max(...lens),
    categoryUrl: genrankCategoryUrl(c.key),
  };
}

function buildSuggestions(q: string, cat: string | null, similar: SimilarItem[], catInfo: CatInfo | null): Suggestion[] {
  const out: Suggestion[] = [];
  const f = features(q);

  // R1 — 닮음 1위와 2글자 이상 겹치는 글자를 빼 본다
  for (const s of similar) {
    if (Array.from(s.shared).length < 2) continue;
    const candidate = normalize(f.base.split(s.shared).join(' ').replace(/\s+/g, ' ')).trim();
    const candLen = Array.from(candidate).length;
    if (candLen < Q_MIN || candLen > Q_MAX || compareKey(candidate) === compareKey(f.base)) continue;
    const hit = NAME_INDEX.get(compareKey(candidate))?.top1[0];
    const hitText = hit ? ` 1위 이름 중에 '${candidate}'(${hit.name_ko})가 있습니다.` : '';
    out.push({
      rule: 'R1',
      text: `닮음 1위 '${s.name}'(${s.catName} ${s.rank}위)와 '${s.shared}'가 겹칩니다. '${s.shared}'를 빼면 '${candidate}'입니다.${hitText}`,
      candidateQ: candidate,
      href: hrefFor(candidate, cat),
    });
    break;
  }

  // R2 — 내 업종 1~3위가 함께 쓰는 낱말이 내 이름에 없다
  if (catInfo?.commonWord) {
    const w = catInfo.commonWord;
    if (!f.compact.includes(w.word)) {
      const candidate = Array.from(f.compact + w.word).slice(0, Q_MAX).join('');
      const candLen = Array.from(candidate).length;
      const okCand = candLen >= Q_MIN && compareKey(candidate) !== compareKey(f.base);
      out.push({
        rule: 'R2',
        text: `내 업종 1~3위 ${catInfo.leaderCount}개 중 ${w.count}개가 '${w.word}'를 이름에 넣습니다.${
          okCand ? ` '${candidate}'로 다시 진단해 보세요.` : ''
        }`,
        ...(okCand ? { candidateQ: candidate, href: hrefFor(candidate, cat) } : {}),
      });
    }
  }

  // R3 — 길이
  if (catInfo) {
    if (f.len < catInfo.minLen || f.len > catInfo.maxLen) {
      const baseLen = Array.from(f.base.replace(/\s+/g, '')).length;
      const canShorten = f.base !== normalize(q) && baseLen >= Q_MIN && baseLen <= Q_MAX;
      out.push({
        rule: 'R3',
        text: `이 업종 1~3위는 ${catInfo.minLen}~${catInfo.maxLen}글자인데 내 이름은 ${f.len}글자입니다.${
          canShorten ? ` 괄호 설명을 떼면 ${baseLen}글자입니다.` : ' 괄호·설명을 떼고 부르는 이름만 남겨 보세요.'
        }`,
        ...(canShorten ? { candidateQ: f.base, href: hrefFor(f.base, cat) } : {}),
      });
    }
  } else if (f.len >= 9) {
    const b9 = STATS.buckets[3];
    const canShorten = f.base !== normalize(q);
    out.push({
      rule: 'R3',
      text: `1위 이름 ${N}개 중 9자 이상은 ${b9.count}개(${b9.pct.toFixed(1)}%)뿐입니다. 가장 많은 구간은 ${STATS.modeLen}글자(${STATS.modeCount}개, ${STATS.modePct.toFixed(1)}%)입니다.${
        canShorten ? ` 괄호 설명을 떼면 ${Array.from(f.base.replace(/\s+/g, '')).length}글자입니다.` : ''
      }`,
      ...(canShorten ? { candidateQ: f.base, href: hrefFor(f.base, cat) } : {}),
    });
  }

  // R4 — 표기 (괄호·공백)
  const paren = STATS.kinds.find((k) => k.key === 'paren')!;
  const space = STATS.kinds.find((k) => k.key === 'space')!;
  if (f.hasParen) {
    const candidate = f.base;
    if (Array.from(candidate).length >= Q_MIN && compareKey(candidate) !== compareKey(normalize(q))) {
      out.push({
        rule: 'R4',
        text: `1위 이름 중 괄호 설명을 단 이름은 ${paren.count}개(${paren.pct.toFixed(1)}%)뿐입니다. 간판·명함에는 괄호를 뺀 이름만 쓰세요.`,
        candidateQ: candidate,
        href: hrefFor(candidate, cat),
      });
    }
  } else if (f.hasSpace) {
    const candidate = f.compact;
    if (Array.from(candidate).length >= Q_MIN && compareKey(candidate) !== compareKey(normalize(q))) {
      out.push({
        rule: 'R4',
        text: `1위 이름 중 공백이 있는 이름은 ${space.count}개(${space.pct.toFixed(1)}%)입니다. 간판에는 붙여 쓴 이름이 읽기 쉽습니다.`,
        candidateQ: candidate,
        href: hrefFor(candidate, cat),
      });
    }
  }

  return out.slice(0, 3);
}

/** ② 닮음 — 1~3위 이름 1,905개와 견줘 본다 (API 0회). 다른 이름을 빼고 sim 내림차순. */
export function findSimilar(q: string, limit = 5): SimilarItem[] {
  const f = features(q);
  const qKey = compareKey(f.base);
  const rawQ = compareKey(q);
  const list: SimilarItem[] = [];
  for (const e of CORPUS_TOP3) {
    if (compareKey(e.baseName) === qKey || compareKey(e.name) === rawQ) continue;
    const s = sim(f.base, e.baseName);
    if (s < SIM_CUTOFF) continue;
    const shared = longestCommonSubstring(f.base.replace(/\s+/g, ''), e.baseName.replace(/\s+/g, ''));
    list.push({
      name: e.name,
      baseName: e.baseName,
      slug: e.slug,
      catKey: e.catKey,
      catName: e.catName,
      rank: e.rank,
      sim: Math.round(s * 1000) / 1000,
      pct: Math.round(s * 100),
      shared,
      entityUrl: genrankEntityUrl(e.slug),
      categoryUrl: genrankCategoryUrl(e.catKey),
      brandPath: e.rank === 1 && BRANDS.has(e.slug) ? localBrandPath(e.slug) : null,
    });
  }
  list.sort((a, b) => b.sim - a.sim || a.name.localeCompare(b.name, 'ko') || a.rank - b.rank);
  return list.slice(0, limit);
}

export interface DiagnoseInput {
  q: string;
  cat?: string | null;
  search: SearchOutcome;
  /** 외부 공개 데이터 조회 결과 (없으면 null 로 둔다) */
  external?: Partial<ExternalInfo> | null;
}

export function diagnose(input: DiagnoseInput): DiagnoseResult {
  const check = validateQ(input.q);
  const q = check.q;
  const cat = input.cat && BY_KEY.has(input.cat) ? input.cat : null;
  const f = features(q);
  const qKey = compareKey(f.base);

  const search = input.search;
  const entities = search.ok ? search.entities : [];
  const api = search.ok
    ? { ok: true }
    : { ok: false, code: search.code, ...(search.retryAfter !== undefined ? { retryAfter: search.retryAfter } : {}) };

  const overlaps: OverlapItem[] = [];
  const apiSimilar: ApiSimilarItem[] = [];
  if (search.ok) {
    for (const e of entities) {
      const kind = e.match?.kind ?? '';
      if (kind === 'exact' || kind === 'name' || kind === 'alias') {
        if (overlaps.length < 5) overlaps.push(toOverlap(e, qKey));
      } else if (kind === 'semantic' || kind === 'sound') {
        apiSimilar.push({
          name: e.name,
          kind,
          score: Math.round((e.match?.score ?? 0) * 100) / 100,
          type: e.type ?? null,
          slug: e.slug,
          categories: (e.categories ?? []).map((c) => ({ key: c.key, name_ko: c.name_ko })),
          entityUrl: genrankEntityUrl(e.slug),
          brandPath: BRANDS.has(e.slug) ? localBrandPath(e.slug) : null,
        });
      }
    }
    // API 색인에 없더라도 스냅샷 1위 이름과 똑같으면 겹침으로 보여 준다
    if (!overlaps.some((o) => o.sameName)) {
      const brand = BRAND_BY_NAME.get(compareKey(q)) ?? BRAND_BY_NAME.get(qKey);
      if (brand) {
        overlaps.unshift({
          id: `snapshot:${brand.slug}`,
          name: brand.name,
          type: null,
          slug: brand.slug,
          kind: 'exact',
          top1: brand.top1.map((t) => ({ key: t.key, name_ko: t.name_ko })),
          top3: brand.top3.map((t) => ({ key: t.key, name_ko: t.name_ko, rank: t.rank })),
          categories: brand.top1.map((t) => ({ key: t.key, name_ko: t.name_ko })),
          entityUrl: genrankEntityUrl(brand.slug),
          brandPath: localBrandPath(brand.slug),
          sameName: true,
        });
      }
    }
  }

  const sameAsTop1 = (NAME_INDEX.get(qKey)?.top1.length ?? 0) > 0 || BRAND_BY_NAME.has(qKey);

  let multiTop1: { name: string; cats: { key: string; name_ko: string }[] } | null = null;
  for (const o of overlaps) {
    if (o.top1.length >= 2 && (!multiTop1 || o.top1.length > multiTop1.cats.length)) {
      multiTop1 = { name: o.name, cats: o.top1 };
    }
  }

  // ② 닮음 — 실시간 검색이 돌려준 의미·소리 유사(의미 먼저, 점수 높은 순) + 스냅샷 1~3위 1,905개와 견줌
  apiSimilar.sort((a, b) =>
    a.kind === b.kind ? b.score - a.score : a.kind === 'semantic' ? -1 : 1,
  );
  const topApiSimilar = apiSimilar.slice(0, 4);

  // ③ 패턴 — 실시간 검색이 돌려준 이름들의 길이도 함께 센다
  let apiPattern: ApiPattern | null = null;
  if (search.ok && entities.length > 0) {
    const lens = entities.map((e) => features(e.name).len);
    const sum = lens.reduce((a, b) => a + b, 0);
    const sameLen = lens.filter((l) => l === f.len).length;
    apiPattern = {
      returned: entities.length,
      avgLen: Math.round((sum / lens.length) * 10) / 10,
      sameLen,
      sameLenPct: pct(sameLen, entities.length),
    };
  }

  const topSimilar = findSimilar(q, 5);

  const pattern = buildPattern(q);
  const catInfo = buildCatInfo(cat);
  const suggestions = buildSuggestions(q, cat, topSimilar, catInfo);
  const external: ExternalInfo = { map: input.external?.map ?? null, wiki: input.external?.wiki ?? null };

  return {
    q,
    baseQ: f.base,
    cat,
    weekStart: WEEK_START,
    methodology: METHODOLOGY,
    api,
    overlaps,
    apiSimilar: topApiSimilar,
    apiPattern,
    external,
    sameAsTop1,
    multiTop1,
    similar: topSimilar,
    pattern,
    catInfo,
    suggestions,
  };
}

/** 측정 주 동기화 상태 — 어느 스냅샷으로 계산했고 다음 갱신이 언제인가 */
export interface SyncInfo extends WeekSync {
  auto: true;
  source: 'kv' | 'bundled';
}

/** 이름 검색 주간 캐시 상태 (bypass = 검색이 실패해 저장하지 않음) */
export interface CacheInfo {
  status: 'hit' | 'miss' | 'bypass';
  week: string;
  key: string;
  ttlSeconds: number;
  /** hit 일 때, 재사용한 응답을 저장한 시각 */
  storedAt?: string;
}

/** 결과 JSON을 화면에 바로 쓰기 좋게 감싼 형태 (API 응답) */
export interface DiagnoseResponse extends DiagnoseResult {
  source: 'GenRank.com';
  categoryCount: number;
  totalCategories: number;
  /** /api/diagnose 응답에만 있다 (정적 예시에는 없음) */
  sync?: SyncInfo;
  cache?: CacheInfo;
}
export const withMeta = (r: DiagnoseResult, live: { sync?: SyncInfo; cache?: CacheInfo } = {}): DiagnoseResponse => ({
  ...r,
  ...live,
  source: 'GenRank.com',
  categoryCount: SNAPSHOT.categories.length,
  totalCategories: SNAPSHOT.meta.total_categories,
});
