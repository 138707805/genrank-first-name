import { beforeEach, describe, expect, it } from 'vitest';
import { handleDiagnose, resetRateLimit, RATE_LIMIT } from '../lib/handle';

const KEY = 'grk_test_secret_value';

function req(q: string, cat?: string, ip = '1.1.1.1'): Request {
  const url = new URL('https://genrank-first-name.pages.dev/api/diagnose');
  url.searchParams.set('q', q);
  if (cat) url.searchParams.set('cat', cat);
  return new Request(url, { headers: { 'cf-connecting-ip': ip } });
}

const jsonRes = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

beforeEach(() => resetRateLimit());

describe('GET /api/diagnose', () => {
  it('GenRank 검색 1회 — URL·헤더(키는 서버에서만)·언어·limit 확인', async () => {
    let seen: { url: string; auth: string | null } | null = null;
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      seen = { url, auth: new Headers(init?.headers).get('authorization') };
      return jsonRes(200, { entities: [] });
    };
    const res = await handleDiagnose(req('한빛커피', 'places-cafes'), { GENRANK_API_KEY: KEY }, { fetchImpl });
    expect(res.status).toBe(200);
    expect(seen!.url).toBe(
      'https://www.genrank.com/api/v2/entities/search?q=%ED%95%9C%EB%B9%9B%EC%BB%A4%ED%94%BC&language=ko&limit=20',
    );
    expect(seen!.auth).toBe(`Bearer ${KEY}`);
    const body = await res.json();
    expect(body.q).toBe('한빛커피');
    expect(body.source).toBe('GenRank.com');
    expect(body.similar[0].name).toBe('메가커피');
    expect(body.similar[0].pct).toBe(50);
    expect(body.pattern.lenCount).toBe(99);
    expect(body.catInfo.commonWord).toEqual({ word: '커피', count: 2 });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(JSON.stringify(body)).not.toContain(KEY);
  });

  it('입력 오류는 400 — 1글자·30자 초과·모르는 업종', async () => {
    const env = { GENRANK_API_KEY: KEY };
    expect((await handleDiagnose(req('한'), env, { fetchImpl: async () => jsonRes(200, { entities: [] }) })).status).toBe(400);
    expect((await handleDiagnose(req('가'.repeat(31)), env)).status).toBe(400);
    const bad = await handleDiagnose(req('한빛', 'no-such-cat'), env);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'invalid_category' });
  });

  it('POST JSON 본문도 받는다', async () => {
    const request = new Request('https://genrank-first-name.pages.dev/api/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '1.1.1.1' },
      body: JSON.stringify({ q: '한빛', cat: null }),
    });
    const res = await handleDiagnose(request, { GENRANK_API_KEY: KEY }, { fetchImpl: async () => jsonRes(200, { entities: [] }) });
    expect(res.status).toBe(200);
    expect((await res.json()).q).toBe('한빛');
  });

  it('429 → Retry-After 만큼 기다렸다 1회만 다시 부른다', async () => {
    let calls = 0;
    const waits: number[] = [];
    const fetchImpl: typeof fetch = async () => {
      calls++;
      if (calls === 1) return jsonRes(429, { error: 'RATE_LIMITED' }, { 'Retry-After': '2' });
      return jsonRes(200, { entities: [] });
    };
    const res = await handleDiagnose(
      req('한빛커피', 'places-cafes'),
      { GENRANK_API_KEY: KEY },
      { fetchImpl, sleep: async (ms) => void waits.push(ms) },
    );
    expect(calls).toBe(2);
    expect(waits).toEqual([2000]);
    const body = await res.json();
    expect(body.api).toEqual({ ok: true });
    expect(body.similar[0].name).toBe('메가커피');
  });

  it('429 가 두 번이면 스냅샷만으로 결과 + 남은 대기 초', async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls++;
      return jsonRes(429, { error: 'RATE_LIMITED' }, { 'Retry-After': '3' });
    };
    const res = await handleDiagnose(
      req('한빛커피', 'places-cafes'),
      { GENRANK_API_KEY: KEY },
      { fetchImpl, sleep: async () => undefined },
    );
    expect(res.status).toBe(200);
    expect(calls).toBe(2);
    const body = await res.json();
    expect(body.api).toEqual({ ok: false, code: 'rate_limited', retryAfter: 3 });
    expect(body.overlaps).toEqual([]);
    expect(body.similar[0].name).toBe('메가커피');
    expect(body.pattern.lenCount).toBe(99);
  });

  it('503 이면 http_error, 타임아웃이면 timeout, 키가 없으면 no_key', async () => {
    const r503 = await handleDiagnose(req('한빛', undefined, '2.2.2.2'), { GENRANK_API_KEY: KEY }, { fetchImpl: async () => jsonRes(503, {}) });
    expect((await r503.json()).api).toEqual({ ok: false, code: 'http_error' });

    const aborting: typeof fetch = async () => {
      const e = new Error('aborted');
      e.name = 'AbortError';
      throw e;
    };
    const rt = await handleDiagnose(req('한빛', undefined, '3.3.3.3'), { GENRANK_API_KEY: KEY }, { fetchImpl: aborting });
    expect((await rt.json()).api).toEqual({ ok: false, code: 'timeout' });

    const rk = await handleDiagnose(req('한빛', undefined, '4.4.4.4'), {}, {});
    expect((await rk.json()).api).toEqual({ ok: false, code: 'no_key' });
  });

  it('IP당 분 30회 제한 — 31번째는 429, 다른 IP 는 통과', async () => {
    const env = { GENRANK_API_KEY: KEY };
    const deps = { fetchImpl: async () => jsonRes(200, { entities: [] }) };
    for (let i = 0; i < RATE_LIMIT; i++) {
      const r = await handleDiagnose(req('한빛', undefined, '9.9.9.9'), env, deps);
      expect(r.status).toBe(200);
    }
    const blocked = await handleDiagnose(req('한빛', undefined, '9.9.9.9'), env, deps);
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error).toBe('local_rate_limited');
    expect(blocked.headers.get('retry-after')).toBeTruthy();
    const other = await handleDiagnose(req('한빛', undefined, '8.8.8.8'), env, deps);
    expect(other.status).toBe(200);
  });

  it('허용하지 않는 메서드는 405', async () => {
    const res = await handleDiagnose(new Request('https://x/api/diagnose', { method: 'DELETE' }), {});
    expect(res.status).toBe(405);
  });
});
