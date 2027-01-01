import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyGitHubOidc } from '../../worker/week-sync/src/github-oidc';
import worker from '../../worker/week-sync/src/index';
import { ResultView } from '../components/ResultView';
import { activateSnapshot, BUNDLED_SNAPSHOT, N, SNAPSHOT, STATS, WEEK_LABEL, type Snapshot } from '../lib/catalog';
import { diagnose, type DiagnoseResponse } from '../lib/diagnose';
import { handleDiagnose, handleSync, resetRateLimit } from '../lib/handle';
import { nextWeekStart } from '../lib/hub';
import { homeBody } from '../lib/seo';
import {
  checkWeekSync,
  fetchLatestWeek,
  LATEST_WEEK_KEY,
  putCachedSearch,
  readActiveSnapshot,
  REFRESH_CRON,
  refreshSnapshotToKv,
  resetWeekCache,
  searchCacheKey,
  SEARCH_CACHE_TTL_S,
  SNAPSHOT_KEY,
  SYNC_STATE_KEY,
  type KVLike,
} from '../lib/week-sync';

const KEY = 'grk_test_secret_value';
const HOUR = 3_600_000;
// 주간 갱신으로 스냅샷의 측정 주가 바뀌어도 그대로 통과하도록 날짜를 스냅샷에서 센다
const OLD = BUNDLED_SNAPSHOT.meta.week_start;
const NEW = nextWeekStart(OLD);
const NEXT = nextWeekStart(NEW);
/** 측정 주 시작(일요일 00:00 KST)에서 h시간 뒤 */
const at = (week: string, h: number) => Date.parse(`${week}T00:00:00+09:00`) + h * HOUR;
const NOW = at(OLD, 5 * 24 + 12); // 금요일 12:00 KST

const jsonRes = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** /categories 원본 모양 — 업종 n개, 1위 이름은 모두 다르다 */
const rawCategories = (n = 520) => ({
  meta: { methodology_version: '7.4', generated_at: '2027-01-03T10:00:00.000Z', api_version: 'v2', language: 'ko' },
  total: n + 1,
  categories: [
    ...Array.from({ length: n }, (_, i) => ({
      key: `cat-${i}`,
      name_ko: `업종${i}`,
      level: 2,
      parent_key: null,
      brands: 9,
      leaders: [1, 2, 3, 4].map((r) => ({ id: 'x', slug: `s${i}-${r}`, name: `새이름${i}-${r}`, score: 1 })),
    })),
    { key: 'empty', name_ko: '빈 업종', level: 2, parent_key: null, leaders: [] },
  ],
});

const smallSnapshot = (week: string, top: string): Snapshot => ({
  meta: {
    week_start: week,
    methodology_version: '7.4',
    generated_at: `${week}T10:00:00.000Z`,
    api_version: 'v2',
    language: 'ko',
    total_categories: 1,
    categories_with_leaders: 1,
  },
  categories: [{ key: 'c1', name_ko: '새 업종', level: 1, parent_key: null, leaders: [{ slug: top, name: top }] }],
});

function fakeKv(init: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  const ttl = new Map<string, number | undefined>();
  const kv: KVLike = {
    get: async (k) => data.get(k) ?? null,
    put: async (k, v, o) => {
      data.set(k, v);
      ttl.set(k, o?.expirationTtl);
    },
    delete: async (k) => void data.delete(k),
    list: async (o) => ({ keys: [...data.keys()].filter((k) => k.startsWith(o?.prefix ?? '')).map((name) => ({ name })) }),
  };
  return { kv, data, ttl, json: (k: string) => JSON.parse(data.get(k) ?? 'null') };
}

const brokenKv: KVLike = {
  get: () => Promise.reject(new Error('kv down')),
  put: () => Promise.reject(new Error('kv down')),
  delete: () => Promise.reject(new Error('kv down')),
  list: () => Promise.reject(new Error('kv down')),
};

/** GenRank API 흉내 — 경로별 호출 수를 센다 */
function fakeApi(opts: { week?: string; runs?: () => Response; categories?: () => Response; search?: () => Response } = {}) {
  const calls = { runs: 0, categories: 0, search: 0 };
  const api = { ...opts, calls };
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/runs?')) {
      calls.runs++;
      if (api.runs) return api.runs();
      const row = { scope: 'national', language: 'ko', status: 'completed' };
      return jsonRes(200, {
        runs: [
          { ...row, week_start: OLD },
          { ...row, week_start: api.week ?? OLD },
          { ...row, week_start: '2099-01-04', status: 'running' },
          { ...row, week_start: '2099-01-04', language: 'en' },
          { ...row, week_start: '2099-01-04', scope: 'regional' },
        ],
      });
    }
    if (url.includes('/categories?')) {
      calls.categories++;
      return api.categories ? api.categories() : jsonRes(200, rawCategories());
    }
    calls.search++;
    return api.search ? api.search() : jsonRes(200, { entities: [{ slug: 'a', name: '하늘커피', match: { kind: 'semantic', score: 0.6 } }] });
  };
  return Object.assign(api, { fetchImpl });
}

function setup(kv: KVLike | undefined, api: ReturnType<typeof fakeApi>) {
  const jobs: Promise<unknown>[] = [];
  const clock = { t: NOW };
  const deps = { fetchImpl: api.fetchImpl, now: () => clock.t, external: false as const, waitUntil: (p: Promise<unknown>) => void jobs.push(p) };
  const env = { GENRANK_API_KEY: KEY, GENRANK_KV: kv };
  return {
    clock,
    env,
    deps,
    /** 진단 1회 + 뒤에 남긴 작업까지 끝낸다 */
    async run(q = '한빛커피', cat?: string) {
      const url = `https://x/api/diagnose?q=${encodeURIComponent(q)}${cat ? `&cat=${cat}` : ''}`;
      const res = await handleDiagnose(new Request(url), env, deps);
      await Promise.all(jobs.splice(0));
      return { res, body: (await res.json()) as DiagnoseResponse };
    },
  };
}

beforeEach(() => {
  resetRateLimit();
  resetWeekCache();
});
afterEach(() => activateSnapshot(BUNDLED_SNAPSHOT));

describe('activateSnapshot — 서버에서 스냅샷을 통째로 바꾼다', () => {
  const search = { ok: true as const, entities: [] };

  it('다른 측정 주·다른 1위 이름으로 바꾸면 diagnose() 가 바뀌고, 되돌리면 원래대로다', () => {
    const before = diagnose({ q: '한빛커피', cat: 'places-cafes', search });
    activateSnapshot(smallSnapshot(NEW, '한빛카페'));
    expect([SNAPSHOT.meta.week_start, WEEK_LABEL, N, STATS.uniqueTop1]).toEqual([NEW, `${NEW}(일)`, 1, 1]);
    const r = diagnose({ q: '한빛커피', cat: 'c1', search });
    expect(r.weekStart).toBe(NEW);
    expect(r.methodology).toBe('7.4');
    expect(r.similar.map((s) => s.name)).toEqual(['한빛카페']);
    expect(r.pattern.lenCount).toBe(1);
    expect(r.catInfo?.name_ko).toBe('새 업종');
    expect(diagnose({ q: '한빛카페', search }).sameAsTop1).toBe(true);

    activateSnapshot(BUNDLED_SNAPSHOT);
    expect(SNAPSHOT).toBe(BUNDLED_SNAPSHOT);
    expect(diagnose({ q: '한빛커피', cat: 'places-cafes', search })).toEqual(before);
  });

  it('모양이 이상한 스냅샷은 무시한다', () => {
    const good = smallSnapshot(NEW, '가');
    const bad = [
      null,
      {},
      { meta: good.meta, categories: [] },
      { ...good, meta: { ...good.meta, week_start: '2027-13-99' } },
      { ...good, categories: [{ ...good.categories[0], leaders: [] }] },
      { ...good, categories: [{ ...good.categories[0], leaders: [{ slug: 'a' }] }] },
    ];
    for (const b of bad) activateSnapshot(b as unknown as Snapshot);
    expect(SNAPSHOT).toBe(BUNDLED_SNAPSHOT);
  });
});

describe('측정 주 자동 갱신', () => {
  it('① 새 주 감지 → new_week_detected · 이전 주 캐시를 쓰지 않고 새 주 키로 저장 · 뒤에서 갱신해 다음 요청부터 새 주', async () => {
    const api = fakeApi({ week: NEW });
    const store = fakeKv();
    await putCachedSearch({ kv: store.kv, week: OLD, q: '한빛커피', outcome: { ok: true, entities: [] }, now: () => NOW });
    const s = setup(store.kv, api);

    const first = await s.run();
    expect(first.body.sync).toMatchObject({ status: 'new_week_detected', snapshotWeek: OLD, latestWeek: NEW, invalidated: true, source: 'bundled' });
    expect(first.body.cache).toEqual({ status: 'miss', week: NEW, key: `search:v1:${NEW}:한빛커피`, ttlSeconds: 604800 });
    expect(first.body.weekStart).toBe(OLD);
    expect(api.calls.search).toBe(1);
    expect(store.data.has(searchCacheKey(NEW, '한빛커피'))).toBe(true);
    expect(store.data.has(searchCacheKey(OLD, '한빛커피'))).toBe(false); // 갱신이 끝나며 지웠다

    const second = await s.run();
    expect(second.body.weekStart).toBe(NEW);
    expect(second.body.categoryCount).toBe(520);
    expect(second.body.sync).toMatchObject({ status: 'synced', snapshotWeek: NEW, source: 'kv', invalidated: false });
    expect(second.res.headers.get('x-genrank-week')).toBe(NEW);
    expect(api.calls).toMatchObject({ categories: 1, search: 1 });
  });

  it('② 같은 이름 두 번째 진단은 hit — /entities/search 0회, /runs 도 6시간에 1회', async () => {
    const api = fakeApi();
    const store = fakeKv();
    const s = setup(store.kv, api);
    const a = await s.run('한빛커피');
    s.clock.t += 5 * HOUR;
    const b = await s.run('  한빛커피 ');
    expect([a.body.cache?.status, b.body.cache?.status]).toEqual(['miss', 'hit']);
    expect(b.body.cache?.storedAt).toBe(new Date(NOW).toISOString());
    expect(api.calls).toEqual({ runs: 1, categories: 0, search: 1 });
    expect(b.body.apiSimilar).toEqual(a.body.apiSimilar);
    const h = (n: string) => b.res.headers.get(n);
    expect([h('x-genrank-week'), h('x-genrank-sync'), h('x-genrank-cache'), h('x-genrank-next-refresh')]).toEqual([OLD, 'synced', 'hit', NEW]);
    expect(h('cache-control')).toBe('no-store');
    // 6시간이 지나면 다시 확인한다
    s.clock.t = NOW + 6 * HOUR;
    await s.run('한빛커피');
    expect(api.calls.runs).toBe(2);
  });

  it('③ 주가 바뀌면 다른 키로 새로 부른다', async () => {
    const api = fakeApi();
    const store = fakeKv();
    const s = setup(store.kv, api);
    await s.run();
    api.week = NEW;
    s.clock.t = NOW + 7 * HOUR;
    const r = await s.run();
    expect(r.body.cache).toMatchObject({ status: 'miss', week: NEW });
    expect(api.calls.search).toBe(2);
  });

  it('④ /runs 실패·시간 초과 → check_failed, 이전 주 스냅샷으로 200 · 5분 동안은 다시 부르지 않는다', async () => {
    const abort = () => {
      throw Object.assign(new Error(`aborted ${KEY}`), { name: 'AbortError' });
    };
    for (const runs of [() => jsonRes(503, {}), abort, () => jsonRes(200, { runs: [] }), () => new Response('<html>')]) {
      resetWeekCache();
      const api = fakeApi({ runs });
      const s = setup(fakeKv().kv, api);
      const { res, body } = await s.run();
      expect(res.status).toBe(200);
      expect(body.sync).toMatchObject({ status: 'check_failed', snapshotWeek: OLD, latestWeek: OLD, invalidated: false });
      expect(body.weekStart).toBe(OLD);
      expect(body.similar.length).toBeGreaterThan(0);
      expect(body.cache?.status).toBe('miss');
      expect(JSON.stringify(body)).not.toContain(KEY);
      await s.run();
      expect(api.calls.runs).toBe(1);
      s.clock.t += 5 * 60_000;
      expect((await s.run()).body.cache?.status).toBe('hit');
      expect(api.calls.runs).toBe(2);
    }
    const hang: typeof fetch = (_u, init) =>
      new Promise((_ok, no) => init!.signal!.addEventListener('abort', () => no(new Error('aborted'))));
    expect(await fetchLatestWeek(hang, KEY, 5)).toBeNull();
  });

  it('④-2 확인에 실패해도 마지막으로 확인한 측정 주를 기억한다', async () => {
    const store = fakeKv({ [LATEST_WEEK_KEY]: { latestWeek: NEW, checkedAt: new Date(NOW - 7 * HOUR).toISOString() } });
    const api = fakeApi({ runs: () => jsonRes(500, {}) });
    const sync = await checkWeekSync({ kv: store.kv, snapshotWeek: OLD, apiKey: KEY, fetchImpl: api.fetchImpl, now: () => NOW });
    expect(sync).toMatchObject({ status: 'check_failed', latestWeek: NEW, invalidated: false });
  });

  it('⑤ KV 스냅샷이 더 새 주면 그것으로 진단한다 · 새 주에 없어진 업종을 골라도 200', async () => {
    const store = fakeKv({ [SNAPSHOT_KEY]: smallSnapshot(NEW, '한빛카페') });
    const s = setup(store.kv, fakeApi({ week: NEW }));
    const { res, body } = await s.run('한빛커피', 'places-cafes');
    expect(res.status).toBe(200);
    expect(body.weekStart).toBe(NEW);
    expect(body.similar[0].name).toBe('한빛카페');
    expect(body.cat).toBeNull();
    expect(body.sync).toMatchObject({ source: 'kv', status: 'synced', snapshotWeek: NEW });
    expect((await s.run('한빛커피', 'c1')).body.catInfo?.name_ko).toBe('새 업종');
    expect((await s.run('한빛커피', 'no-such-cat')).res.status).toBe(400);
  });

  it('⑤-2 KV 스냅샷이 더 오래됐거나 깨졌으면 빌드에 든 스냅샷을 쓴다', async () => {
    for (const snap of [smallSnapshot('2020-01-05', '옛이름'), { meta: { week_start: NEW } }, 'x']) {
      resetWeekCache();
      const { body } = await setup(fakeKv({ [SNAPSHOT_KEY]: snap }).kv, fakeApi()).run();
      expect([body.weekStart, body.sync?.source]).toEqual([OLD, 'bundled']);
    }
  });

  it('⑥ 갱신 성공 → 스냅샷·상태 저장, 이전 주 검색 키만 삭제 · 같은 주면 /categories 를 다시 부르지 않는다', async () => {
    const store = fakeKv({ [searchCacheKey(OLD, '가나')]: 1, [searchCacheKey(NEW, '가나')]: 1, 'other:key': 1 });
    const api = fakeApi({ week: NEW });
    const args = { kv: store.kv, apiKey: KEY, fetchImpl: api.fetchImpl, now: () => NOW };
    const state = await refreshSnapshotToKv(args);
    const iso = new Date(NOW).toISOString();
    expect(state).toEqual({ snapshotWeek: NEW, latestWeek: NEW, status: 'synced', checkedAt: iso, updatedAt: iso, source: 'GenRank.com' });
    expect(store.json(SYNC_STATE_KEY)).toEqual(state);
    const snap = store.json(SNAPSHOT_KEY) as Snapshot;
    expect(snap.meta).toEqual({
      week_start: NEW,
      methodology_version: '7.4',
      generated_at: '2027-01-03T10:00:00.000Z',
      api_version: 'v2',
      language: 'ko',
      total_categories: 521,
      categories_with_leaders: 520,
    });
    expect(snap.categories[0]).toEqual({
      key: 'cat-0',
      name_ko: '업종0',
      level: 2,
      parent_key: null,
      leaders: [1, 2, 3].map((r) => ({ slug: `s0-${r}`, name: `새이름0-${r}` })),
    });
    expect([...store.data.keys()].filter((k) => !k.startsWith('s'))).toEqual(['other:key']);
    expect(store.data.has(searchCacheKey(OLD, '가나'))).toBe(false);
    expect(store.data.has(searchCacheKey(NEW, '가나'))).toBe(true);

    await refreshSnapshotToKv({ ...args, now: () => NOW + HOUR });
    expect(api.calls).toMatchObject({ runs: 2, categories: 1 });
    expect(store.json(SYNC_STATE_KEY)).toMatchObject({ status: 'synced', updatedAt: iso });
  });

  it('⑥-2 검증 실패·API 오류·KV 저장 실패 → 이전 스냅샷 유지 + fallback_previous_week, 오류 문구에 키 없음', async () => {
    const dup = rawCategories();
    dup.categories.forEach((c) => c.leaders.forEach((l) => (l.name = '같은이름')));
    const cases = [
      { categories: () => jsonRes(200, { ...rawCategories(), total: 999 }) },
      { categories: () => jsonRes(200, rawCategories(100)) },
      { categories: () => jsonRes(200, dup) },
      { categories: () => jsonRes(500, { error: KEY }) },
      { runs: () => jsonRes(401, { error: KEY }) },
    ];
    for (const c of cases) {
      const store = fakeKv({ [SNAPSHOT_KEY]: smallSnapshot(OLD, '가') });
      const before = store.data.get(SNAPSHOT_KEY);
      const api = fakeApi({ week: NEW, ...c });
      const state = await refreshSnapshotToKv({ kv: store.kv, apiKey: KEY, fetchImpl: api.fetchImpl, now: () => NOW });
      expect(state).toMatchObject({ status: 'fallback_previous_week', snapshotWeek: OLD });
      expect(state.lastError).toBeTruthy();
      expect(store.data.get(SNAPSHOT_KEY)).toBe(before);
      expect(store.data.get(SYNC_STATE_KEY)).not.toContain(KEY);
    }
    const store = fakeKv({ [SNAPSHOT_KEY]: smallSnapshot(OLD, '가') });
    const put = store.kv.put;
    store.kv.put = (k, v, o) => (k === SNAPSHOT_KEY ? Promise.reject(new Error('quota')) : put(k, v, o));
    const state = await refreshSnapshotToKv({ kv: store.kv, apiKey: KEY, fetchImpl: fakeApi({ week: NEW }).fetchImpl, now: () => NOW });
    expect(state).toMatchObject({ status: 'fallback_previous_week', lastError: 'KV 저장 실패' });
    expect((await readActiveSnapshot({ kv: store.kv, now: () => NOW }))?.meta.week_start).toBe(OLD);
  });

  it('⑥-3 갱신이 계속 실패해도 진단은 200, /categories 는 10분에 1회만 부른다', async () => {
    const api = fakeApi({ week: NEW, categories: () => jsonRes(500, {}) });
    const s = setup(fakeKv().kv, api);
    for (let i = 0; i < 4; i++) {
      const { res, body } = await s.run();
      expect([res.status, body.weekStart, body.sync?.status]).toEqual([200, OLD, 'new_week_detected']);
    }
    expect(api.calls.categories).toBe(1);
    s.clock.t += 10 * 60_000;
    await s.run();
    expect(api.calls.categories).toBe(2);
  });

  it('실패한 검색은 저장하지 않는다 — bypass 다음 진단은 새로 부른다', async () => {
    const api = fakeApi({ search: () => jsonRes(503, {}) });
    const store = fakeKv();
    const s = setup(store.kv, api);
    const bad = await s.run();
    expect(bad.body.cache?.status).toBe('bypass');
    expect(bad.body.api).toEqual({ ok: false, code: 'http_error' });
    await putCachedSearch({ kv: store.kv, week: OLD, q: '한빛커피', outcome: { ok: false, code: 'rate_limited' }, now: () => NOW });
    expect(store.data.has(searchCacheKey(OLD, '한빛커피'))).toBe(false);
    api.search = undefined;
    expect((await s.run()).body.cache?.status).toBe('miss');
    expect((await s.run()).body.cache?.status).toBe('hit');
  });

  it('KV 가 없거나 모두 오류여도 200 — 인스턴스 메모리로 같은 캐시를 쓴다', async () => {
    for (const kv of [undefined, brokenKv]) {
      resetWeekCache();
      const api = fakeApi();
      const s = setup(kv, api);
      expect((await s.run()).body.cache?.status).toBe('miss');
      expect((await s.run()).body.cache?.status).toBe('hit');
      expect(api.calls).toMatchObject({ runs: 1, search: 1 });
      // 다음 일요일 00:00 KST 를 넘기면 메모리 캐시도 만료된다
      s.clock.t = at(NEW, 0) + 1000;
      expect((await s.run()).body.cache?.status).toBe('miss');
    }
  });

  it('검색 캐시 만료는 다음 일요일 00:00 KST (60초 ~ 7일) · 다음 갱신일은 지난 날짜를 말하지 않는다', async () => {
    const store = fakeKv();
    const ttlAt = async (t: number) => {
      await putCachedSearch({ kv: store.kv, week: OLD, q: '가나', outcome: { ok: true, entities: [] }, now: () => t });
      return store.ttl.get(searchCacheKey(OLD, '가나'));
    };
    expect(await ttlAt(at(OLD, 0))).toBe(SEARCH_CACHE_TTL_S);
    expect(await ttlAt(at(NEW, -1))).toBe(3600);
    expect(await ttlAt(at(NEW, 0) - 10_000)).toBe(60);
    expect(await ttlAt(Date.parse('2026-12-26T12:00:00+09:00'))).toBe(12 * 3600);

    const nextAt = async (t: number) => {
      resetWeekCache();
      const sync = await checkWeekSync({ snapshotWeek: OLD, apiKey: KEY, fetchImpl: fakeApi().fetchImpl, now: () => t });
      return sync.nextAutoRefreshLabel;
    };
    const fiveMin = 5 * 60_000;
    expect(await nextAt(NOW)).toBe(`${NEW}(일)`);
    expect(await nextAt(at(NEW, 0) + fiveMin - 1)).toBe(`${NEW}(일)`);
    expect(await nextAt(at(NEW, 0) + fiveMin)).toBe(`${NEXT}(일)`);
  });
});

describe('⑦ GET /api/sync · 예약 Worker · 화면', () => {
  it('/api/sync — 동기화·캐시·예약 갱신 상태를 보여 주고 키는 넣지 않는다', async () => {
    const store = fakeKv();
    const s = setup(store.kv, fakeApi());
    await refreshSnapshotToKv({ kv: store.kv, apiKey: KEY, fetchImpl: s.deps.fetchImpl, now: s.deps.now });
    const res = await handleSync(s.env, s.deps);
    const text = await res.text();
    expect(text).not.toContain(KEY);
    expect(JSON.parse(text)).toEqual({
      ok: true,
      source: 'GenRank.com',
      auto: true,
      snapshotWeek: OLD,
      latestWeek: OLD,
      status: 'synced',
      checkedAt: new Date(NOW).toISOString(),
      nextCheckAt: new Date(NOW + 6 * HOUR).toISOString(),
      nextAutoRefresh: NEW,
      nextAutoRefreshLabel: `${NEW}(일)`,
      cache: { driver: 'kv', weekKeyed: true, ttlSeconds: 604800, invalidateOnNewWeek: true, keysPrefix: 'search:v1:' },
      refresh: {
        schedule: '매주 일요일 00:05 KST',
        cron: '5 15 * * 6',
        runner: 'GitHub Actions weekly-snapshot.yml → Worker genrank-week-sync POST /run (GitHub OIDC) → KV(GENRANK_KV) · 새 주를 본 진단 요청도 자동 갱신',
        worker: 'https://genrank-week-sync.orbital-watch-push.workers.dev',
        trigger: 'GitHub OIDC → POST /run',
        workflow: '.github/workflows/weekly-snapshot.yml',
        onNewWeek: '이전 주 검색 캐시 무효화 → /runs·/categories 자동 갱신·검증 → KV 저장 → 다음 요청부터 새 측정 주 사용',
        onFailure: '이전 주 스냅샷 유지(폴백)',
      },
      lastRefresh: store.json(SYNC_STATE_KEY),
    });
    expect([res.headers.get('x-genrank-week'), res.headers.get('x-genrank-sync'), res.headers.get('cache-control')]).toEqual([OLD, 'synced', 'no-store']);

    // KV·키가 모두 없어도 200
    resetWeekCache();
    const bare = await handleSync({}, { now: s.deps.now });
    expect(bare.status).toBe(200);
    expect(await bare.json()).toMatchObject({ status: 'check_failed', cache: { driver: 'memory' }, lastRefresh: null });
  });

  it('예약 Worker 는 상태를 KV 에 남기고 GET 으로 보여 준다', async () => {
    const store = fakeKv();
    const realFetch = globalThis.fetch;
    const realLog = console.log;
    const logs: string[] = [];
    globalThis.fetch = fakeApi({ week: NEW }).fetchImpl;
    console.log = (m: string) => void logs.push(m);
    try {
      await worker.scheduled({}, { GENRANK_KV: store.kv, GENRANK_API_KEY: KEY });
    } finally {
      globalThis.fetch = realFetch;
      console.log = realLog;
    }
    expect(store.json(SYNC_STATE_KEY)).toMatchObject({ status: 'synced', snapshotWeek: NEW });
    expect(logs.join()).not.toContain(KEY);
    const res = await worker.fetch(new Request('https://w/'), { GENRANK_KV: store.kv, GENRANK_API_KEY: KEY });
    expect(await res.json()).toMatchObject({ ok: true, cron: REFRESH_CRON, snapshotWeek: NEW, lastRefresh: { status: 'synced' } });
  });

  it('예약 시각·Worker 주소·KV id 가 코드·Worker·Pages·GitHub Actions 에서 같다', async () => {
    const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
    const toml = read('worker/week-sync/wrangler.toml');
    expect(toml).not.toMatch(/^\s*(\[triggers\]|crons)/m); // Workers Free 계정 한도 — cron trigger 를 등록하지 않는다
    const workflow = read('.github/workflows/weekly-snapshot.yml');
    expect(workflow.match(/^ +- cron: '([^']+)'/m)?.[1]).toBe(REFRESH_CRON);
    const { refresh } = (await (await handleSync({})).json()) as { refresh: { worker: string } };
    expect(workflow).toContain(`curl -fsS -X POST ${refresh.worker}/run -H`);
    const id = toml.match(/binding = "GENRANK_KV"\nid = "([0-9a-f]{32})"/)?.[1];
    expect(id).toBeTruthy();
    expect(read('wrangler.toml')).toContain(`binding = "GENRANK_KV"\nid = "${id}"`);
  });

  it('첫 HTML 에 자동 동기화 문구와 /api/sync 링크, 진단 결과에는 응답 기반 한 줄', async () => {
    const html = homeBody();
    expect(html).toContain(`측정 주 ${OLD} 자동 동기화 · 검색 응답 캐시: 신규/재사용 · 다음 자동 갱신 예정일 ${NEW}(일)`);
    expect(html).toContain('6시간마다 /runs 확인 · 매주 일 00:05 KST 자동 갱신 · 실패 시 이전 주 유지');
    expect(html).toContain('href="/api/sync"');
    expect(html).toContain(`측정 주 ${OLD}(일) 시작`);

    const s = setup(fakeKv({ [SNAPSHOT_KEY]: smallSnapshot(NEW, '한빛카페') }).kv, fakeApi({ week: NEW }));
    const view = (r: DiagnoseResponse) =>
      renderToStaticMarkup(createElement(ResultView, { r, loading: false, onNav: () => {}, onRetry: () => {} }));
    const first = (await s.run('한빛커피', 'c1')).body;
    const again = (await s.run('한빛커피', 'c1')).body;
    activateSnapshot(BUNDLED_SNAPSHOT); // 브라우저에는 빌드 때 스냅샷만 있다
    expect(view(first)).toContain(`측정 주 ${NEW} 자동 동기화 · 검색 응답 캐시: 신규 · 다음 자동 갱신 예정일 ${NEXT}(일)`);
    expect(view(again)).toContain('검색 응답 캐시: 재사용');
    // 새 주 결과 옆의 측정 주·업종 수도 응답을 따른다
    expect(view(first)).toContain(`측정 주 ${NEW}(일)</span>`);
    expect(view(first)).toContain('1위 이름 1개 중');
  });
});

describe('⑧ Worker POST /run — 서버 키 또는 GitHub OIDC 만 허용', () => {
  const REPO = '138707805/genrank-first-name';
  const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
  const b64 = (x: unknown) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  let signer: CryptoKeyPair;
  let stranger: CryptoKeyPair;
  let keys: unknown[];

  beforeAll(async () => {
    [signer, stranger] = await Promise.all([0, 1].map(() => crypto.subtle.generateKey(RSA, true, ['sign', 'verify'])));
    const { kty, n, e } = await crypto.subtle.exportKey('jwk', signer.publicKey);
    keys = [{ kid: 'other', kty: 'RSA', n: 'AQAB', e: 'AQAB' }, { kid: 'k1', kty, n, e, alg: 'RS256', use: 'sig', x5t: 'k1', x5c: ['AAAA'] }];
  });
  afterEach(() => void vi.unstubAllGlobals());

  async function jwt(claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}, by = signer): Promise<string> {
    const body = `${b64({ typ: 'JWT', alg: 'RS256', kid: 'k1', ...header })}.${b64({
      iss: 'https://token.actions.githubusercontent.com',
      aud: 'genrank-week-sync',
      repository: REPO,
      ref: 'refs/heads/main',
      exp: Math.floor(Date.now() / 1000) + 300,
      ...claims,
    })}`;
    const sig = await crypto.subtle.sign(RSA.name, by.privateKey, new TextEncoder().encode(body));
    return `${body}.${Buffer.from(sig).toString('base64url')}`;
  }
  const verify = (token: string, now = Date.now) => verifyGitHubOidc(token, { repo: REPO, now, jwksFetch: async () => jsonRes(200, { keys }) });

  it('이 저장소 main 워크플로의 토큰은 통과 (aud 는 문자열·배열 모두)', async () => {
    expect(await verify(await jwt())).toBe(true);
    expect(await verify(await jwt({ aud: ['x', 'genrank-week-sync'] }))).toBe(true);
  });

  it('내용·서명·만료 중 하나라도 틀리면 거부', async () => {
    const good = await jwt();
    const [h, p, sig] = good.split('.');
    const forged = b64({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), run_id: '2' });
    const flipped = `${sig[0] === 'A' ? 'B' : 'A'}${sig.slice(1)}`;
    const bad: Record<string, string> = {
      iss: await jwt({ iss: 'https://evil.example' }),
      aud: await jwt({ aud: 'genrank-week-sync-2' }),
      'aud 배열': await jwt({ aud: ['x'] }),
      'aud 없음': await jwt({ aud: undefined }),
      repository: await jwt({ repository: 'someone/genrank-first-name' }),
      ref: await jwt({ ref: 'refs/pull/1/merge' }),
      만료: await jwt({ exp: Math.floor(Date.now() / 1000) - 1 }),
      'exp 없음': await jwt({ exp: undefined }),
      'alg none': await jwt({}, { alg: 'none' }),
      'alg HS256': await jwt({}, { alg: 'HS256' }),
      '모르는 kid': await jwt({}, { kid: 'k2' }),
      '다른 키로 서명': await jwt({}, {}, stranger),
      '내용 변조': `${h}.${forged}.${sig}`,
      '서명 변조': `${h}.${p}.${flipped}`,
      '서명 없음': `${h}.${p}.`,
      '조각 2개': `${h}.${p}`,
      'JWT 아님': 'a.b.c',
    };
    for (const [name, token] of Object.entries(bad)) expect([name, await verify(token)]).toEqual([name, false]);
    expect(await verify(good, () => Date.now() + 301_000)).toBe(false);
  });

  it('공개키는 60초 캐시하고, 내용이 틀린 토큰으로는 부르지 않으며, 못 받으면 거부한다', async () => {
    let calls = 0;
    let status = 200;
    let t = Date.now() + HOUR;
    const jwksFetch: typeof fetch = async (url) => {
      expect(String(url)).toBe('https://token.actions.githubusercontent.com/.well-known/jwks');
      calls++;
      return jsonRes(status, { keys });
    };
    const check = async (claims = {}) =>
      verifyGitHubOidc(await jwt({ exp: t / 1000 + 300, ...claims }), { repo: REPO, jwksFetch, now: () => t });
    expect([await check({ repository: 'a/b' }), calls]).toEqual([false, 0]);
    expect([await check(), calls]).toEqual([true, 1]);
    t += 59_999;
    expect([await check(), calls]).toEqual([true, 1]);
    t += 1;
    status = 500;
    expect([await check(), calls]).toEqual([false, 2]);
    status = 200;
    expect([await check(), calls]).toEqual([true, 3]);
  });

  /** Worker 를 한 번 부른다 — 응답 어디에도 키가 없어야 한다 */
  async function call(path: string, method: string, auth?: string, env: { GENRANK_API_KEY?: string } = { GENRANK_API_KEY: KEY }) {
    const store = fakeKv();
    const api = fakeApi({ week: NEW });
    vi.stubGlobal('fetch', (async (input, init) =>
      String(input).endsWith('/.well-known/jwks') ? jsonRes(200, { keys }) : api.fetchImpl(input, init)) as typeof fetch);
    const log = vi.spyOn(console, 'log');
    const headers: Record<string, string> = auth === undefined ? {} : { Authorization: auth };
    const res = await worker.fetch(new Request(`https://w${path}`, { method, headers }), { GENRANK_KV: store.kv, ...env });
    const text = await res.text();
    expect(text + JSON.stringify([...res.headers]) + [...store.data.values()].join() + log.mock.calls.join()).not.toContain(KEY);
    log.mockRestore();
    expect(res.headers.get('cache-control')).toBe('no-store');
    return { status: res.status, body: JSON.parse(text), store, calls: api.calls };
  }

  it('서버 키·OIDC 토큰이면 KV 스냅샷을 갱신하고 그 상태를 돌려준다', async () => {
    for (const auth of [`Bearer ${KEY}`, `Bearer ${await jwt()}`]) {
      const r = await call('/run', 'POST', auth);
      expect([r.status, r.body]).toEqual([200, { ok: true, result: r.store.json(SYNC_STATE_KEY) }]);
      expect(r.body.result).toMatchObject({ status: 'synced', snapshotWeek: NEW, latestWeek: NEW });
      expect(r.store.json(SNAPSHOT_KEY).meta.week_start).toBe(NEW);
    }
  });

  it('권한이 없으면 401, 서버 키가 없으면 503 — 둘 다 갱신하지 않는다', async () => {
    const none = { runs: 0, categories: 0, search: 0 };
    for (const auth of [undefined, '', 'Bearer', KEY, `Basic ${KEY}`, `Bearer ${KEY}x`, `Bearer ${KEY.slice(1)}`, `Bearer ${await jwt({ repository: 'a/b' })}`]) {
      const r = await call('/run', 'POST', auth);
      expect([auth, r.status, r.body, r.calls]).toEqual([auth, 401, { ok: false, error: 'unauthorized' }, none]);
    }
    for (const auth of [undefined, 'Bearer undefined', `Bearer ${await jwt()}`]) {
      const r = await call('/run', 'POST', auth, {});
      expect([r.status, r.body, r.calls]).toEqual([503, { ok: false, error: 'not_configured' }, none]);
    }
  });

  it('GET / · /status 는 상태만 보여 주고, GET /run 은 갱신하지 않는다', async () => {
    for (const path of ['/', '/status']) {
      const r = await call(path, 'GET');
      expect([r.status, r.body]).toMatchObject([200, { ok: true, worker: 'genrank-week-sync', cron: REFRESH_CRON, lastRefresh: null }]);
    }
    const r = await call('/run', 'GET', `Bearer ${KEY}`);
    expect([r.status, r.calls.runs]).toEqual([404, 0]);
  });
});
