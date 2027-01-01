// Cloudflare Pages Function — GET /api/sync
// 측정 주 동기화 · 검색 응답 캐시 · 다음 자동 갱신 예정일을 JSON 으로 보여 준다 (키·비밀값은 넣지 않는다).
import { handleSync, type Env } from '../../src/lib/handle';

export const onRequestGet = (ctx: { env: Env }): Promise<Response> => handleSync(ctx.env);
