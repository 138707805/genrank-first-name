// Cloudflare Pages Function — GET/POST /api/diagnose?q=&cat=
// GenRank.com API 키는 env.GENRANK_API_KEY(Cloudflare 시크릿)에서만 읽고 응답·오류에 넣지 않는다.
import { handleDiagnose, type Env } from '../../src/lib/handle';

interface Ctx {
  request: Request;
  env: Env;
}

export const onRequestGet = (ctx: Ctx): Promise<Response> => handleDiagnose(ctx.request, ctx.env);
export const onRequestPost = (ctx: Ctx): Promise<Response> => handleDiagnose(ctx.request, ctx.env);
