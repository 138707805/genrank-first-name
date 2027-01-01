// GitHub Actions OIDC 토큰(JWT) 검증 — 저장소 시크릿 없이 main 브랜치의 워크플로만 POST /run 을 부를 수 있게 한다.
const ISSUER = 'https://token.actions.githubusercontent.com';
const AUDIENCE = 'genrank-week-sync';
const JWKS_TTL_MS = 60_000;
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

type Jwk = JsonWebKey & { kid?: string };
let jwks: { at: number; keys: Jwk[] } | null = null;

const bytes = (b64url: string) => Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const decode = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part)));

async function loadJwks(jwksFetch: typeof fetch, t: number): Promise<Jwk[]> {
  if (!jwks || t - jwks.at >= JWKS_TTL_MS) {
    const res = await jwksFetch(`${ISSUER}/.well-known/jwks`, { signal: AbortSignal.timeout(4_000) });
    if (!res.ok) throw new Error(`jwks ${res.status}`);
    jwks = { at: t, keys: ((await res.json()) as { keys: Jwk[] }).keys };
  }
  return jwks.keys;
}

/** 서명·발급자·대상·저장소·브랜치·만료가 모두 맞을 때만 true. 형식이 틀리거나 공개키를 못 받아도 false */
export async function verifyGitHubOidc(
  token: string,
  { repo, jwksFetch = fetch, now = Date.now }: { repo: string; jwksFetch?: typeof fetch; now?: () => number },
): Promise<boolean> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [header, claims] = parts.slice(0, 2).map(decode);
    const t = now();
    // 내용부터 본다 — 엉뚱한 토큰으로는 공개키 주소를 부르지 않는다
    const expected =
      header.alg === 'RS256' &&
      claims.iss === ISSUER &&
      [claims.aud].flat().includes(AUDIENCE) &&
      claims.repository === repo &&
      claims.ref === 'refs/heads/main' &&
      typeof claims.exp === 'number' &&
      claims.exp * 1000 > t;
    if (!expected) return false;
    const jwk = (await loadJwks(jwksFetch, t)).find((k) => k.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, RS256, false, ['verify']);
    return await crypto.subtle.verify(RS256, key, bytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  } catch {
    return false;
  }
}
