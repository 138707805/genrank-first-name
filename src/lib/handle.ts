// /api/diagnose · /api/sync 처리 — Pages Function(functions/api/*.ts)과 단위 시험이 같이 쓴다.
import { activateSnapshot, BUNDLED_SNAPSHOT, isKnownCategory, SNAPSHOT, WEEK_START } from './catalog';
import { diagnose, validateQ, withMeta, type CacheInfo, type SyncInfo } from './diagnose';
import { lookupMap, lookupWiki, type MapLookup, type WikiLookup } from './external';
import { searchEntities } from './genrank';
import {
  checkWeekSync,
  getCachedSearch,
  putCachedSearch,
  readActiveSnapshot,
  readSyncState,
  REFRESH_CRON,
  refreshOnDetect,
  SEARCH_CACHE_PREFIX,
  SEARCH_CACHE_TTL_S,
  searchCacheKey,
  type KVLike,
} from './week-sync';

export interface Env {
  GENRANK_API_KEY?: string;
  /** Cloudflare KV 바인딩. 없으면 인스턴스 메모리로 대신한다 */
  GENRANK_KV?: KVLike;
}

/** 외부 공개 데이터(OpenStreetMap · 위키백과) 조회 함수. 단위 시험에서는 갈아 끼운다 */
export interface ExternalDeps {
  map?: (q: string) => Promise<MapLookup>;
  wiki?: (q: string) => Promise<WikiLookup>;
}

/** IP당 분 30회 — GenRank 한도(분 30)를 우리 쪽에서 먼저 지킨다. 인스턴스 메모리 기준(최선 노력). */
export const RATE_LIMIT = 30;
export const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

export function resetRateLimit(): void {
  hits.clear();
}

function checkRate(ip: string, now: number): { limited: boolean; retryAfter: number } {
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }
  const cur = hits.get(ip);
  if (!cur || cur.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { limited: false, retryAfter: 0 };
  }
  cur.count++;
  if (cur.count > RATE_LIMIT) return { limited: true, retryAfter: Math.max(1, Math.ceil((cur.resetAt - now) / 1000)) };
  return { limited: false, retryAfter: 0 };
}

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

export interface HandleDeps {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** false = 외부 공개 데이터를 부르지 않는다 (단위 시험). 생략하면 실제로 부른다 */
  external?: ExternalDeps | false;
  /** 응답을 보낸 뒤에도 끝까지 돌릴 작업 (Pages 의 ctx.waitUntil) */
  waitUntil?: (p: Promise<unknown>) => void;
}

async function safeExternal<T>(p: Promise<T> | null): Promise<T | null> {
  if (!p) return null;
  try {
    return await p;
  } catch {
    return null;
  }
}

/** KV 에 더 새 스냅샷이 있으면 그것으로 바꾼다. 오류면 지금 스냅샷 그대로 */
async function useNewestSnapshot(env: Env, deps: HandleDeps): Promise<void> {
  try {
    const snap = await readActiveSnapshot({ kv: env.GENRANK_KV, now: deps.now });
    if (snap && snap.meta.week_start > WEEK_START) activateSnapshot(snap);
  } catch {
    /* 이전 주 스냅샷으로 계속한다 */
  }
}

async function syncInfo(env: Env, deps: HandleDeps): Promise<SyncInfo> {
  const sync = await checkWeekSync({
    kv: env.GENRANK_KV,
    snapshotWeek: WEEK_START,
    apiKey: env.GENRANK_API_KEY,
    fetchImpl: deps.fetchImpl,
    now: deps.now,
  });
  return { auto: true, source: SNAPSHOT === BUNDLED_SNAPSHOT ? 'bundled' : 'kv', ...sync };
}

export async function handleDiagnose(request: Request, env: Env, deps: HandleDeps = {}): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' }, { Allow: 'GET, POST' });
  }

  let rawQ: unknown = null;
  let rawCat: unknown = null;
  if (request.method === 'GET') {
    const url = new URL(request.url);
    rawQ = url.searchParams.get('q');
    rawCat = url.searchParams.get('cat');
  } else {
    try {
      const body = (await request.json()) as { q?: unknown; cat?: unknown };
      rawQ = body?.q;
      rawCat = body?.cat ?? null;
    } catch {
      return json(400, { error: 'invalid_json' });
    }
  }

  const check = validateQ(rawQ);
  if (!check.ok) return json(400, { error: 'invalid_q', message: check.message });

  await useNewestSnapshot(env, deps);

  const cat = typeof rawCat === 'string' && rawCat.trim() ? rawCat.trim() : null;
  if (cat && !isKnownCategory(cat)) return json(400, { error: 'invalid_category' });

  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  const rl = checkRate(ip, (deps.now ?? Date.now)());
  if (rl.limited) {
    return json(429, { error: 'local_rate_limited', retryAfter: rl.retryAfter }, { 'Retry-After': String(rl.retryAfter) });
  }

  // GenRank 검색과 외부 공개 데이터 두 곳을 동시에 부른다 (0원·무키 · 실패해도 결과는 그대로)
  const extDeps = deps.external;
  const mapP = safeExternal(extDeps === false ? null : (extDeps?.map ?? lookupMap)(check.q));
  const wikiP = safeExternal(extDeps === false ? null : (extDeps?.wiki ?? lookupWiki)(check.q));

  const kv = env.GENRANK_KV;
  const { fetchImpl, now } = deps;
  const sync = await syncInfo(env, deps);
  if (sync.status === 'new_week_detected') {
    const job = refreshOnDetect({ kv, apiKey: env.GENRANK_API_KEY, fetchImpl, now }).catch(() => undefined);
    deps.waitUntil?.(job);
  }

  // 같은 이름은 측정 주마다 1회만 GenRank 에 묻는다. 새 주를 감지하면 키의 주가 바뀌어 이전 주 응답을 쓰지 않는다
  const week = sync.latestWeek;
  const cached = await getCachedSearch({ kv, week, q: check.q, now });
  const search = cached.hit
    ? cached.outcome
    : await searchEntities(check.q, { apiKey: env.GENRANK_API_KEY, fetchImpl, sleep: deps.sleep });
  if (!cached.hit && search.ok) {
    const stored = putCachedSearch({ kv, week, q: check.q, outcome: search, now });
    if (deps.waitUntil) deps.waitUntil(stored);
    else await stored;
  }
  const cache: CacheInfo = {
    status: cached.hit ? 'hit' : search.ok ? 'miss' : 'bypass',
    week,
    key: searchCacheKey(week, check.q),
    ttlSeconds: SEARCH_CACHE_TTL_S,
    ...(cached.hit ? { storedAt: cached.storedAt } : {}),
  };

  const [map, wiki] = await Promise.all([mapP, wikiP]);
  const result = diagnose({ q: check.q, cat, search, external: { map, wiki } });
  return json(200, withMeta(result, { sync, cache }), {
    'X-GenRank-Week': result.weekStart,
    'X-GenRank-Sync': sync.status,
    'X-GenRank-Cache': cache.status,
    'X-GenRank-Next-Refresh': sync.nextAutoRefresh,
  });
}

/** GET /api/sync — 측정 주 동기화 · 검색 캐시 · 예약 갱신 상태 */
export async function handleSync(env: Env, deps: HandleDeps = {}): Promise<Response> {
  await useNewestSnapshot(env, deps);
  const sync = await syncInfo(env, deps);
  const body = {
    ok: true,
    source: 'GenRank.com',
    auto: true,
    snapshotWeek: sync.snapshotWeek,
    latestWeek: sync.latestWeek,
    status: sync.status,
    checkedAt: sync.checkedAt,
    nextCheckAt: sync.nextCheckAt,
    nextAutoRefresh: sync.nextAutoRefresh,
    nextAutoRefreshLabel: sync.nextAutoRefreshLabel,
    cache: {
      driver: env.GENRANK_KV ? 'kv' : 'memory',
      weekKeyed: true,
      ttlSeconds: SEARCH_CACHE_TTL_S,
      invalidateOnNewWeek: true,
      keysPrefix: SEARCH_CACHE_PREFIX,
    },
    refresh: {
      schedule: '매주 일요일 00:05 KST',
      cron: REFRESH_CRON,
      runner: 'GitHub Actions weekly-snapshot.yml → Worker genrank-week-sync POST /run (GitHub OIDC) → KV(GENRANK_KV) · 새 주를 본 진단 요청도 자동 갱신',
      worker: 'https://genrank-week-sync.orbital-watch-push.workers.dev',
      trigger: 'GitHub OIDC → POST /run',
      workflow: '.github/workflows/weekly-snapshot.yml',
      onNewWeek: '이전 주 검색 캐시 무효화 → /runs·/categories 자동 갱신·검증 → KV 저장 → 다음 요청부터 새 측정 주 사용',
      onFailure: '이전 주 스냅샷 유지(폴백)',
    },
    lastRefresh: await readSyncState({ kv: env.GENRANK_KV, now: deps.now }),
  };
  return json(200, body, { 'X-GenRank-Week': sync.snapshotWeek, 'X-GenRank-Sync': sync.status });
}
