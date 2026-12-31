// /api/diagnose 처리 — Pages Function(functions/api/diagnose.ts)과 단위 시험이 같이 쓴다.
import { BY_KEY } from './catalog';
import { diagnose, validateQ, withMeta } from './diagnose';
import { lookupMap, lookupWiki, type MapLookup, type WikiLookup } from './external';
import { searchEntities } from './genrank';

export interface Env {
  GENRANK_API_KEY?: string;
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
}

async function safeExternal<T>(p: Promise<T> | null): Promise<T | null> {
  if (!p) return null;
  try {
    return await p;
  } catch {
    return null;
  }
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

  const cat = typeof rawCat === 'string' && rawCat.trim() ? rawCat.trim() : null;
  if (cat && !BY_KEY.has(cat)) return json(400, { error: 'invalid_category' });

  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  const rl = checkRate(ip, (deps.now ?? Date.now)());
  if (rl.limited) {
    return json(429, { error: 'local_rate_limited', retryAfter: rl.retryAfter }, { 'Retry-After': String(rl.retryAfter) });
  }

  // GenRank 검색과 외부 공개 데이터 두 곳을 동시에 부른다 (0원·무키 · 실패해도 결과는 그대로)
  const extDeps = deps.external;
  const mapP = extDeps === false ? null : (extDeps?.map ?? lookupMap)(check.q);
  const wikiP = extDeps === false ? null : (extDeps?.wiki ?? lookupWiki)(check.q);
  const search = await searchEntities(check.q, { apiKey: env.GENRANK_API_KEY, fetchImpl: deps.fetchImpl, sleep: deps.sleep });
  const [map, wiki] = await Promise.all([safeExternal(mapP), safeExternal(wikiP)]);
  const result = diagnose({ q: check.q, cat, search, external: { map, wiki } });
  return json(200, withMeta(result));
}
