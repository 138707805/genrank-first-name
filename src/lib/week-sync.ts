// 측정 주 자동 갱신 · 이름 검색 주간 캐시 — Pages Function(/api/diagnose · /api/sync)과 예약 Worker(worker/week-sync)가 같이 쓴다.
//  · 새 측정 주 감지: GET /runs 를 6시간에 1회만 부른다
//  · 스냅샷 갱신: GET /categories → 검증 → KV 저장. 실패하면 이전 주 스냅샷을 그대로 둔다
//  · 검색 캐시: search:v1:<측정 주>:<이름> — 주가 바뀌면 키가 달라져 이전 주 응답을 다시 쓰지 않는다
// fetch · now · kv 는 주입한다. 키는 Authorization 헤더에만 쓰고 로그·응답·오류 문구에 넣지 않는다.
import type { Snapshot } from './catalog';
import type { SearchEntity, SearchOutcome } from './genrank';
import { normalize } from './name';

const API = 'https://www.genrank.com/api/v2';
const HOUR_MS = 3_600_000;
const WEEK_MS = 7 * 24 * HOUR_MS;

export const SEARCH_CACHE_PREFIX = 'search:v1:';
export const SEARCH_CACHE_TTL_S = 604_800;
export const SYNC_STATE_KEY = 'sync:state:v1';
export const LATEST_WEEK_KEY = 'sync:latest_week:v1';
export const SNAPSHOT_KEY = 'snapshot:current';
export const WEEK_CHECK_TTL_MS = 6 * HOUR_MS;
/** 매주 일요일 00:05 KST (worker/week-sync/wrangler.toml · weekly-snapshot.yml 과 같은 값) */
export const REFRESH_CRON = '5 15 * * 6';

const SNAPSHOT_MEMO_MS = 60_000;
/** /runs 가 실패했을 때 다시 부르기까지 — 장애 동안 진단마다 4초씩 기다리지 않게 한다 */
const CHECK_RETRY_MS = 5 * 60_000;
/** 진단 요청에서 시작한 갱신이 실패했을 때 다시 시도하기까지 — GenRank 하루 한도를 지킨다 */
const REFRESH_RETRY_MS = 10 * 60_000;
const MIN_TOP1 = 500;

/* ───────── KV (없거나 오류면 인스턴스 메모리) ───────── */

/** Cloudflare KV 중 여기서 쓰는 만큼 */
export interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list?(options?: { prefix?: string }): Promise<{ keys: { name: string }[] }>;
}

interface Base {
  kv?: KVLike;
  now?: () => number;
}
interface ApiDeps extends Base {
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

const MEM_MAX = 500;
const mem = new Map<string, { value: string; expiresAt: number }>();
let snapMemo: { at: number; value: Snapshot | null } | null = null;
let checkHoldUntil = 0;
let refreshHoldUntil = 0;

/** 단위 시험용 — 모듈 메모리를 비운다 */
export function resetWeekCache(): void {
  mem.clear();
  snapMemo = null;
  checkHoldUntil = 0;
  refreshHoldUntil = 0;
}

const defaultFetch: typeof fetch = (...args) => fetch(...args);

async function kvGet(kv: KVLike | undefined, key: string, t: number): Promise<string | null> {
  try {
    const v = await kv?.get(key);
    if (v) return v;
  } catch {
    /* 메모리로 */
  }
  const m = mem.get(key);
  if (m && m.expiresAt > t) return m.value;
  mem.delete(key);
  return null;
}

/** KV 에 쓴다. KV 가 없거나 실패하면 메모리에 두고, KV 가 있는데 실패했을 때만 false */
async function kvPut(kv: KVLike | undefined, key: string, value: string, t: number, ttlS?: number): Promise<boolean> {
  try {
    if (kv) {
      await kv.put(key, value, ttlS ? { expirationTtl: ttlS } : undefined);
      mem.delete(key);
      return true;
    }
  } catch {
    /* 메모리로 */
  }
  if (mem.size >= MEM_MAX) mem.delete(mem.keys().next().value!);
  mem.set(key, { value, expiresAt: ttlS ? t + ttlS * 1000 : Infinity });
  return !kv;
}

function parse<T>(raw: string | null): T | null {
  try {
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/* ───────── 모양 검사 ───────── */

const isWeek = (x: unknown): x is string =>
  typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));

export function isSnapshot(x: unknown): x is Snapshot {
  const s = x as Snapshot | null | undefined;
  return (
    isWeek(s?.meta?.week_start) &&
    Array.isArray(s?.categories) &&
    s.categories.length > 0 &&
    s.categories.every(
      (c) =>
        typeof c?.key === 'string' &&
        typeof c.name_ko === 'string' &&
        Array.isArray(c.leaders) &&
        c.leaders.length > 0 &&
        c.leaders.every((l) => typeof l?.slug === 'string' && typeof l.name === 'string'),
    )
  );
}

/* ───────── GenRank.com API ───────── */

/** 200 이 아니거나 시간 초과·네트워크 오류면 null (이유에 키가 섞일 수 있어 오류는 버린다) */
async function getJson(fetchImpl: typeof fetch, path: string, apiKey: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${API}/${path}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: controller.signal,
    });
    return res.status === 200 ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 완료된 전국·한국어 측정 중 가장 최신 week_start */
export async function fetchLatestWeek(fetchImpl: typeof fetch, apiKey: string | undefined, timeoutMs = 4_000): Promise<string | null> {
  if (!apiKey) return null;
  const body = (await getJson(fetchImpl, 'runs?language=ko&weeks=4', apiKey, timeoutMs)) as {
    runs?: { status?: string; scope?: string | null; language?: string | null; week_start?: unknown }[];
  } | null;
  if (!Array.isArray(body?.runs)) return null;
  const weeks = body.runs
    .filter((r) => r?.status === 'completed' && (r.scope ?? 'national') === 'national' && (r.language ?? 'ko') === 'ko')
    .map((r) => r.week_start)
    .filter(isWeek)
    .sort();
  return weeks.at(-1) ?? null;
}

interface RawCategories {
  meta?: { methodology_version?: string | null; generated_at?: string | null; api_version?: string | null; language?: string | null };
  total?: number;
  categories?: (Omit<Snapshot['categories'][number], 'leaders'> & { leaders?: { slug: string; name: string }[] | null })[];
}

/** scripts/refresh-snapshot.mjs 와 같은 축약본. 검증을 못 넘으면 null */
export async function fetchSnapshotFromApi(fetchImpl: typeof fetch, apiKey: string | undefined, week: string): Promise<Snapshot | null> {
  if (!apiKey) return null;
  const raw = (await getJson(fetchImpl, 'categories?language=ko&limit=1000', apiKey, 15_000)) as RawCategories | null;
  if (!Array.isArray(raw?.categories)) return null;
  const total = raw.total ?? raw.categories.length;
  const categories = raw.categories.flatMap((c) =>
    Array.isArray(c?.leaders) && c.leaders.length > 0
      ? [
          {
            key: c.key,
            name_ko: c.name_ko,
            level: c.level,
            parent_key: c.parent_key ?? null,
            leaders: c.leaders.slice(0, 3).map((l) => ({ slug: l?.slug, name: l?.name })),
          },
        ]
      : [],
  );
  const snap = {
    meta: {
      week_start: week,
      methodology_version: raw.meta?.methodology_version ?? '-',
      generated_at: raw.meta?.generated_at ?? new Date().toISOString(),
      api_version: raw.meta?.api_version ?? 'v2',
      language: raw.meta?.language ?? 'ko',
      total_categories: total,
      categories_with_leaders: categories.length,
    },
    categories,
  };
  const ok =
    raw.categories.length === total &&
    categories.length >= MIN_TOP1 &&
    new Set(categories.map((c) => c.leaders[0].name)).size >= MIN_TOP1 &&
    isSnapshot(snap);
  return ok ? snap : null;
}

/* ───────── 새 측정 주 감지 ───────── */

export interface WeekSync {
  status: 'synced' | 'new_week_detected' | 'check_failed';
  snapshotWeek: string;
  latestWeek: string;
  checkedAt: string;
  nextCheckAt: string;
  nextAutoRefresh: string;
  nextAutoRefreshLabel: string;
  /** 새 측정 주로 키가 바뀌어 이전 주 검색 캐시를 쓰지 않게 됐는가 */
  invalidated: boolean;
}

/** weekStart + 7일. 그 일요일 00:05 KST 가 이미 지났으면 다음 일요일 */
function nextRefreshDate(weekStart: string, t: number): string {
  let at = Date.parse(`${weekStart}T00:05:00+09:00`) + WEEK_MS;
  while (at <= t) at += WEEK_MS;
  return new Date(at + 9 * HOUR_MS).toISOString().slice(0, 10);
}

export async function checkWeekSync({
  kv,
  snapshotWeek,
  apiKey,
  fetchImpl = defaultFetch,
  now = Date.now,
}: ApiDeps & { snapshotWeek: string }): Promise<WeekSync> {
  const t = now();
  const cached = parse<{ latestWeek?: unknown; checkedAt?: string }>(await kvGet(kv, LATEST_WEEK_KEY, t));
  let latest = isWeek(cached?.latestWeek) ? cached.latestWeek : null;
  let checkedAt = Date.parse(cached?.checkedAt ?? '');
  let nextCheckAt = checkedAt + WEEK_CHECK_TTL_MS;
  let failed = false;

  if (!latest || !(t < nextCheckAt)) {
    const fresh = t < checkHoldUntil ? null : await fetchLatestWeek(fetchImpl, apiKey);
    if (fresh) {
      latest = fresh;
      checkedAt = t;
      nextCheckAt = t + WEEK_CHECK_TTL_MS;
      await kvPut(kv, LATEST_WEEK_KEY, JSON.stringify({ latestWeek: fresh, checkedAt: new Date(t).toISOString() }), t);
    } else {
      failed = true;
      if (t >= checkHoldUntil) checkHoldUntil = t + CHECK_RETRY_MS;
      checkedAt = checkHoldUntil - CHECK_RETRY_MS;
      nextCheckAt = checkHoldUntil;
    }
  }

  // 예약 갱신이 먼저 끝나 스냅샷이 더 새로우면 스냅샷의 주가 최신이다
  const latestWeek = latest && latest > snapshotWeek ? latest : snapshotWeek;
  const isNew = !failed && latestWeek > snapshotWeek;
  const nextAutoRefresh = nextRefreshDate(latestWeek, t);
  return {
    status: failed ? 'check_failed' : isNew ? 'new_week_detected' : 'synced',
    snapshotWeek,
    latestWeek,
    checkedAt: new Date(checkedAt).toISOString(),
    nextCheckAt: new Date(nextCheckAt).toISOString(),
    nextAutoRefresh,
    nextAutoRefreshLabel: `${nextAutoRefresh}(${'일월화수목금토'[new Date(nextAutoRefresh).getUTCDay()]})`,
    invalidated: isNew,
  };
}

/* ───────── 스냅샷 갱신 ───────── */

export interface SyncState {
  snapshotWeek: string | null;
  latestWeek: string | null;
  status: 'synced' | 'fallback_previous_week';
  /** 마지막으로 갱신을 시도한 시각 */
  checkedAt: string;
  /** 스냅샷을 마지막으로 바꿔 쓴 시각 */
  updatedAt: string | null;
  source: 'GenRank.com';
  lastError?: string;
}

async function loadSnapshot(kv: KVLike | undefined, t: number): Promise<Snapshot | null> {
  const snap = parse<unknown>(await kvGet(kv, SNAPSHOT_KEY, t));
  return isSnapshot(snap) ? snap : null;
}

/** 저장된 스냅샷 (60초 메모리 캐시). 없거나 모양이 이상하면 null */
export async function readActiveSnapshot({ kv, now = Date.now }: Base): Promise<Snapshot | null> {
  const t = now();
  if (!snapMemo || t - snapMemo.at >= SNAPSHOT_MEMO_MS) snapMemo = { at: t, value: await loadSnapshot(kv, t) };
  return snapMemo.value;
}

export async function readSyncState({ kv, now = Date.now }: Base): Promise<SyncState | null> {
  return parse<SyncState>(await kvGet(kv, SYNC_STATE_KEY, now()));
}

/** 이전 주 검색 캐시를 지운다. 못 지운 키도 주 경계에서 만료되므로 첫 쪽(최대 1,000개)만 본다 */
async function dropOldSearches(kv: KVLike | undefined, week: string): Promise<void> {
  const isOld = (k: string) => k.startsWith(SEARCH_CACHE_PREFIX) && !k.startsWith(`${SEARCH_CACHE_PREFIX}${week}:`);
  for (const k of mem.keys()) if (isOld(k)) mem.delete(k);
  try {
    const page = await kv?.list?.({ prefix: SEARCH_CACHE_PREFIX });
    const old = (page?.keys ?? []).map((k) => k.name).filter(isOld);
    // Worker 1회 실행의 외부 작업 한도(1,000) 안에 둔다
    await Promise.all(old.slice(0, 900).map((k) => kv!.delete(k)));
  } catch {
    /* 만료로 사라진다 */
  }
}

/** /runs → (새 주이거나 저장본이 없으면) /categories → 검증 → 저장. 실패하면 이전 스냅샷을 그대로 둔다 */
export async function refreshSnapshotToKv({ kv, apiKey, fetchImpl = defaultFetch, now = Date.now }: ApiDeps): Promise<SyncState> {
  const t = now();
  const checkedAt = new Date(t).toISOString();
  const prev = await readSyncState({ kv, now });
  const current = await loadSnapshot(kv, t);
  const save = async (s: Omit<SyncState, 'checkedAt' | 'source'>): Promise<SyncState> => {
    const state: SyncState = { ...s, checkedAt, source: 'GenRank.com' };
    await kvPut(kv, SYNC_STATE_KEY, JSON.stringify(state), t);
    return state;
  };
  const fail = (lastError: string, latestWeek: string | null) =>
    save({
      snapshotWeek: current?.meta.week_start ?? null,
      latestWeek,
      status: 'fallback_previous_week',
      updatedAt: prev?.updatedAt ?? null,
      lastError,
    });

  const latestWeek = await fetchLatestWeek(fetchImpl, apiKey);
  if (!latestWeek) return fail(apiKey ? '/runs 확인 실패' : 'API 키 없음', prev?.latestWeek ?? null);
  await kvPut(kv, LATEST_WEEK_KEY, JSON.stringify({ latestWeek, checkedAt }), t);

  if (current && latestWeek <= current.meta.week_start) {
    return save({ snapshotWeek: current.meta.week_start, latestWeek, status: 'synced', updatedAt: prev?.updatedAt ?? null });
  }
  const snap = await fetchSnapshotFromApi(fetchImpl, apiKey, latestWeek);
  if (!snap) return fail('/categories 응답 없음 또는 검증 실패', latestWeek);
  if (!(await kvPut(kv, SNAPSHOT_KEY, JSON.stringify(snap), t))) return fail('KV 저장 실패', latestWeek);
  snapMemo = { at: t, value: snap };
  await dropOldSearches(kv, latestWeek);
  return save({ snapshotWeek: latestWeek, latestWeek, status: 'synced', updatedAt: checkedAt });
}

/** 진단 요청에서 새 측정 주를 봤을 때 — 실패가 이어져도 10분에 1회만 갱신을 시도한다 */
export async function refreshOnDetect(deps: ApiDeps): Promise<void> {
  const t = (deps.now ?? Date.now)();
  if (t < refreshHoldUntil) return;
  refreshHoldUntil = t + REFRESH_RETRY_MS;
  const last = await readSyncState(deps);
  if (last?.status === 'fallback_previous_week' && t - Date.parse(last.checkedAt) < REFRESH_RETRY_MS) return;
  await refreshSnapshotToKv(deps);
}

/* ───────── 이름 검색 주간 캐시 ───────── */

export const searchCacheKey = (week: string, q: string): string => `${SEARCH_CACHE_PREFIX}${week}:${normalize(q)}`;

/** 다음 일요일 00:00 KST 까지 남은 초 (최소 60 — KV 하한, 최대 604,800) */
function secondsToNextWeek(t: number): number {
  const passed = (t - Date.parse('2026-12-27T00:00:00+09:00')) % WEEK_MS;
  const left = Math.ceil((WEEK_MS - (passed < 0 ? passed + WEEK_MS : passed)) / 1000);
  return Math.min(SEARCH_CACHE_TTL_S, Math.max(60, left));
}

interface SearchKey extends Base {
  week: string;
  q: string;
}

export type CachedSearch =
  | { hit: true; outcome: { ok: true; entities: SearchEntity[] }; storedAt: string }
  | { hit: false };

export async function getCachedSearch({ kv, week, q, now = Date.now }: SearchKey): Promise<CachedSearch> {
  const v = parse<{ ok?: boolean; entities?: SearchEntity[]; storedAt?: string }>(await kvGet(kv, searchCacheKey(week, q), now()));
  if (!v?.ok || !Array.isArray(v.entities) || !v.storedAt) return { hit: false };
  return { hit: true, outcome: { ok: true, entities: v.entities }, storedAt: v.storedAt };
}

/** 성공한 응답만 저장한다 (한도·오류 응답은 다음 진단에서 다시 부른다) */
export async function putCachedSearch({ kv, week, q, outcome, now = Date.now }: SearchKey & { outcome: SearchOutcome }): Promise<void> {
  if (!outcome.ok) return;
  const t = now();
  const value = JSON.stringify({ ok: true, entities: outcome.entities, storedAt: new Date(t).toISOString() });
  await kvPut(kv, searchCacheKey(week, q), value, t, secondsToNextWeek(t));
}
