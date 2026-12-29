// GenRank.com API v2 — 서버(Pages Function)에서만 부른다. 키는 env.GENRANK_API_KEY 에서만 읽는다.
// 이 앱이 쓰는 실시간 경로는 하나: GET /entities/search?q=&language=ko&limit=20
// (업종·통계·유사도·패턴은 전부 스냅샷 로컬 계산 — 호출 0회)

export const GENRANK_API = 'https://www.genrank.com/api/v2';
export const SEARCH_TIMEOUT_MS = 8_000;
/** 429 Retry-After 를 기다리는 최대 시간. 함수 응답이 너무 늦어지지 않게 상한을 둔다. */
export const MAX_RETRY_WAIT_MS = 6_000;

export interface SearchEntity {
  id?: string;
  slug: string;
  name: string;
  type?: string | null;
  aliases?: string[];
  categories?: { key: string; name_ko: string }[];
  match?: { kind: 'exact' | 'name' | 'alias' | 'sound' | 'semantic' | string; score: number };
}

export type SearchOutcome =
  | { ok: true; entities: SearchEntity[] }
  | { ok: false; code: 'timeout' | 'rate_limited' | 'http_error' | 'network' | 'no_key'; status?: number; retryAfter?: number };

export interface SearchOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  maxRetryWaitMs?: number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  if (Number.isFinite(n) && n >= 0) return n;
  const at = Date.parse(value);
  if (!Number.isNaN(at)) return Math.max(0, Math.round((at - Date.now()) / 1000));
  return undefined;
}

async function fetchOnce(q: string, apiKey: string, fetchImpl: typeof fetch, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${GENRANK_API}/entities/search?q=${encodeURIComponent(q)}&language=ko&limit=20`;
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.status === 200) {
      const body = (await res.json()) as { entities?: SearchEntity[] };
      return { kind: 'ok' as const, entities: Array.isArray(body.entities) ? body.entities : [] };
    }
    const retryAfter = parseRetryAfter(res.headers.get('retry-after'));
    // 본문에 키가 섞여 나오지 않도록 상태 코드만 남긴다
    return { kind: 'status' as const, status: res.status, retryAfter };
  } catch (err) {
    const aborted = err instanceof Error && (err.name === 'AbortError' || /abort/i.test(err.message));
    return { kind: aborted ? ('timeout' as const) : ('network' as const) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 이름 1개 검색. 429를 만나면 Retry-After(최대 6초)만큼 기다렸다 딱 1회만 다시 부른다.
 * 실패하면 호출한 쪽이 스냅샷만으로 결과를 보여 주도록 ok:false 를 돌려준다.
 */
export async function searchEntities(q: string, opts: SearchOptions = {}): Promise<SearchOutcome> {
  const apiKey = opts.apiKey;
  if (!apiKey) return { ok: false, code: 'no_key' };
  const fetchImpl = opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const sleep = opts.sleep ?? defaultSleep;
  const timeoutMs = opts.timeoutMs ?? SEARCH_TIMEOUT_MS;
  const maxWait = opts.maxRetryWaitMs ?? MAX_RETRY_WAIT_MS;

  const first = await fetchOnce(q, apiKey, fetchImpl, timeoutMs);
  if (first.kind === 'ok') return { ok: true, entities: first.entities };
  if (first.kind === 'timeout') return { ok: false, code: 'timeout' };
  if (first.kind === 'network') return { ok: false, code: 'network' };

  if (first.status === 429) {
    const waitSec = Math.min(first.retryAfter ?? 1, Math.ceil(maxWait / 1000));
    await sleep(waitSec * 1000);
    const second = await fetchOnce(q, apiKey, fetchImpl, timeoutMs);
    if (second.kind === 'ok') return { ok: true, entities: second.entities };
    if (second.kind === 'timeout') return { ok: false, code: 'timeout' };
    if (second.kind === 'network') return { ok: false, code: 'network' };
    if (second.status === 429) return { ok: false, code: 'rate_limited', status: 429, retryAfter: second.retryAfter ?? waitSec };
    return { ok: false, code: 'http_error', status: second.status };
  }

  return { ok: false, code: 'http_error', status: first.status };
}
