// Cloudflare Pages Function — GET/POST /api/diagnose?q=&cat=
// GenRank.com API 키는 env.GENRANK_API_KEY(Cloudflare 시크릿)에서만 읽고 응답·오류에 넣지 않는다.
import { handleDiagnose, type Env } from '../../src/lib/handle';

interface Ctx {
  request: Request;
  env: Env;
  waitUntil: (p: Promise<unknown>) => void;
}

const run = (ctx: Ctx): Promise<Response> => handleDiagnose(ctx.request, ctx.env, { waitUntil: (p) => ctx.waitUntil(p) });
export const onRequestGet = run;
export const onRequestPost = run;
