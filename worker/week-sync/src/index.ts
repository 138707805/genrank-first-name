// 스냅샷 갱신 Worker — GitHub Actions(weekly-snapshot.yml)가 매주 일요일 00:05 KST 에 POST /run 을 부르면 새 측정 주 스냅샷을 KV(GENRANK_KV)에 저장한다.
// 갱신·검증·상태 기록은 src/lib/week-sync.ts 를 그대로 쓴다. GENRANK_API_KEY 는 Worker 시크릿이다.
import { readActiveSnapshot, readSyncState, REFRESH_CRON, refreshSnapshotToKv, type KVLike } from '../../../src/lib/week-sync';
import { verifyGitHubOidc } from './github-oidc';

const REPO = '138707805/genrank-first-name';

interface Env {
  GENRANK_KV: KVLike;
  GENRANK_API_KEY?: string;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

const sha256 = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).join();

/** Bearer 값이 서버 키와 같거나(수동 호출) 이 저장소 main 워크플로의 GitHub OIDC 토큰이면 허용 */
async function authorized(request: Request, apiKey: string): Promise<boolean> {
  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return false;
  // 해시끼리 견줘 응답 시간으로 키를 짐작하지 못하게 한다
  return (await sha256(token)) === (await sha256(apiKey)) || verifyGitHubOidc(token, { repo: REPO });
}

async function run(request: Request, env: Env): Promise<Response> {
  if (!env.GENRANK_API_KEY) return json(503, { ok: false, error: 'not_configured' });
  if (!(await authorized(request, env.GENRANK_API_KEY))) return json(401, { ok: false, error: 'unauthorized' });
  return json(200, { ok: true, result: await refreshSnapshotToKv({ kv: env.GENRANK_KV, apiKey: env.GENRANK_API_KEY }) });
}

async function status(env: Env): Promise<Response> {
  const kv = env.GENRANK_KV;
  const [snap, lastRefresh] = await Promise.all([readActiveSnapshot({ kv }), readSyncState({ kv })]);
  return json(200, {
    ok: true,
    worker: 'genrank-week-sync',
    cron: REFRESH_CRON,
    schedule: '매주 일요일 00:05 KST',
    snapshotWeek: snap?.meta.week_start ?? null,
    lastRefresh,
  });
}

export default {
  // 지금은 cron trigger 를 달지 않았다(wrangler.toml 참고). 달면 그대로 동작한다
  async scheduled(_event: unknown, env: Env): Promise<void> {
    // 결과는 refreshSnapshotToKv 가 KV(sync:state:v1)에 남긴다
    const state = await refreshSnapshotToKv({ kv: env.GENRANK_KV, apiKey: env.GENRANK_API_KEY });
    console.log(JSON.stringify(state));
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/run' && request.method === 'POST') return run(request, env);
    if (pathname === '/' || pathname === '/status') return status(env);
    return json(404, { ok: false, error: 'not_found' });
  },
};
