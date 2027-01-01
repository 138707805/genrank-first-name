// 예약 갱신 Worker — 매주 일요일 00:05 KST 에 새 측정 주 스냅샷을 KV(GENRANK_KV)에 저장한다.
// 갱신·검증·상태 기록은 src/lib/week-sync.ts 를 그대로 쓴다. GENRANK_API_KEY 는 Worker 시크릿이다.
import { readActiveSnapshot, readSyncState, REFRESH_CRON, refreshSnapshotToKv, type KVLike } from '../../../src/lib/week-sync';

interface Env {
  GENRANK_KV: KVLike;
  GENRANK_API_KEY?: string;
}

export default {
  async scheduled(_event: unknown, env: Env): Promise<void> {
    // 결과는 refreshSnapshotToKv 가 KV(sync:state:v1)에 남긴다
    const state = await refreshSnapshotToKv({ kv: env.GENRANK_KV, apiKey: env.GENRANK_API_KEY });
    console.log(JSON.stringify(state));
  },

  async fetch(_request: Request, env: Env): Promise<Response> {
    const kv = env.GENRANK_KV;
    const [snap, lastRefresh] = await Promise.all([readActiveSnapshot({ kv }), readSyncState({ kv })]);
    return new Response(
      JSON.stringify({
        ok: true,
        worker: 'genrank-week-sync',
        cron: REFRESH_CRON,
        schedule: '매주 일요일 00:05 KST',
        snapshotWeek: snap?.meta.week_start ?? null,
        lastRefresh,
      }),
      { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  },
};
