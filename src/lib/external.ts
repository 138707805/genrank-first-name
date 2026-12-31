// 외부 공개 데이터 — 둘 다 0원·무키, 서버(Cloudflare Pages Function)에서만 부른다.
//  · OpenStreetMap Nominatim — 지도에 이미 있는 같은 이름 가게 (ODbL 1.0, © OpenStreetMap contributors)
//  · 한국어 위키백과 API — 이름에 든 낱말의 뜻 (CC BY-SA 4.0)
// 키가 필요한 곳(특허청 KIPRIS Plus·국립국어원 krdict/우리말샘·표준국어대사전 OpenAPI)은 키 없이 부르면
// 거절(INVALID_REQUEST_PARAMETER_ERROR / Unregistered key)되어 쓰지 않는다. README '외부 데이터' 참고.
import { base, normalize } from './name';

export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
export const WIKIMEDIA_API = 'https://ko.wikipedia.org/w/api.php';
/** Nominatim 이용 정책: 앱을 알릴 수 있는 User-Agent를 보낸다 */
export const EXT_UA = 'genrank-first-name/2.0 (https://genrank-first-name.pages.dev; contest demo)';
export const MAP_TTL_MS = 24 * 60 * 60 * 1000;
export const WIKI_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const EXT_TIMEOUT_MS = 4000;
/** Nominatim 이용 정책: 1초에 1회를 넘지 않는다 */
export const MAP_MIN_INTERVAL_MS = 1100;
/** 위키백과 문서로 인정할 최소 설명 길이 (넘겨주기 문서의 짧은 조각은 거른다) */
export const WIKI_MIN_EXTRACT = 30;

export interface MapPlace {
  name: string;
  /** 짧은 주소 (예: 서울특별시 송파구 마천2동 마천로41길 1) */
  address: string;
  /** 업태 (예: 카페) */
  kind: string;
  lat: number;
  lon: number;
  osmUrl: string;
}

export interface MapLookup {
  ok: boolean;
  source: 'OpenStreetMap';
  license: 'ODbL 1.0';
  q: string;
  /** 이름이 정확히 같은 곳의 수 */
  count: number;
  /** Nominatim이 돌려준 전체 수 (이름이 비슷한 곳 포함) */
  returned: number;
  places: MapPlace[];
  searchUrl: string;
  fetchedAt: string;
  code?: 'timeout' | 'http_error' | 'network';
}

export interface WikiWord {
  /** 이름 안에서 찾은 낱말 (예: 커피) */
  word: string;
  /** 위키백과 문서 제목 (넘겨주기면 최종 제목) */
  title: string;
  summary: string;
  url: string;
}

export interface WikiLookup {
  ok: boolean;
  source: '한국어 위키백과';
  license: 'CC BY-SA 4.0';
  q: string;
  /** 물어본 낱말 후보 수 */
  checked: number;
  words: WikiWord[];
  fetchedAt: string;
  code?: 'timeout' | 'http_error' | 'network';
}

const compact = (s: string): string => normalize(s).replace(/\s+/g, '').toLowerCase();

export function nominatimUrl(q: string): string {
  const p = new URLSearchParams({
    q,
    countrycodes: 'kr',
    format: 'jsonv2',
    addressdetails: '1',
    limit: '10',
    'accept-language': 'ko',
  });
  return `${NOMINATIM_URL}?${p.toString()}`;
}

export function osmSearchUrl(q: string): string {
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(q)}`;
}

const KIND_KO: Record<string, string> = {
  'amenity/cafe': '카페',
  'amenity/restaurant': '음식점',
  'amenity/fast_food': '패스트푸드',
  'amenity/pub': '주점',
  'amenity/bar': '바',
  'amenity/ice_cream': '아이스크림',
  'amenity/pharmacy': '약국',
  'amenity/hospital': '병원',
  'amenity/clinic': '의원',
  'amenity/dentist': '치과',
  'amenity/car_repair': '정비소',
  'amenity/car_wash': '세차장',
  'amenity/fuel': '주유소',
  'amenity/bank': '은행',
  'amenity/kindergarten': '유치원',
  'amenity/school': '학교',
  'shop/bakery': '빵집',
  'shop/pastry': '제과점',
  'shop/coffee': '커피',
  'shop/convenience': '편의점',
  'shop/clothes': '옷가게',
  'shop/beauty': '미용실',
  'shop/hairdresser': '미용실',
  'shop/shoes': '신발가게',
  'shop/florist': '꽃집',
  'shop/pet': '반려동물용품',
  'shop/mobile_phone': '휴대전화 매장',
  'shop/books': '서점',
  'shop/supermarket': '마트',
  'shop/grocery': '식료품점',
  'shop/car_repair': '정비소',
  'office/company': '사무실',
  'office/lawyer': '법률사무소',
  'office/estate_agent': '부동산',
  'tourism/hotel': '숙소',
  'leisure/fitness_centre': '운동시설',
  'healthcare/clinic': '의원',
  'healthcare/dentist': '치과',
  'craft/hairdresser': '미용실',
};

export function mapKindKo(category: string | undefined, type: string | undefined): string {
  const key = `${category ?? ''}/${type ?? ''}`;
  if (KIND_KO[key]) return KIND_KO[key];
  if (type) return type.replace(/_/g, ' ');
  return category ?? '';
}

interface NominatimItem {
  name?: string;
  display_name?: string;
  category?: string;
  class?: string;
  type?: string;
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  address?: Record<string, string>;
}

function shortAddress(item: NominatimItem): string {
  const a = item.address ?? {};
  const parts: string[] = [];
  const city = a.city || a.province || a.state || a.county;
  if (city) parts.push(city);
  if (a.borough) parts.push(a.borough);
  if (a.district) parts.push(a.district);
  const dong = a.suburb || a.quarter || a.village || a.neighbourhood;
  if (dong) parts.push(dong);
  const road = [a.road, a.house_number].filter(Boolean).join(' ');
  if (road) parts.push(road);
  if (parts.length) return parts.join(' ');
  const dn = (item.display_name ?? '').split(',').map((s) => s.trim());
  return dn.slice(1, 4).join(' ');
}

/** Nominatim jsonv2 응답 → 이름이 정확히 같은 곳만 남긴다 */
export function parseNominatim(q: string, json: unknown, fetchedAt: string): MapLookup {
  const list = Array.isArray(json) ? (json as NominatimItem[]) : [];
  const qKey = compact(q);
  const places: MapPlace[] = [];
  for (const item of list) {
    const name = (item.name ?? (item.display_name ?? '').split(',')[0] ?? '').trim();
    if (!name || compact(name) !== qKey) continue;
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    const osmType = item.osm_type;
    const osmId = item.osm_id;
    places.push({
      name,
      address: shortAddress(item),
      kind: mapKindKo(item.category ?? item.class, item.type),
      lat: Number.isFinite(lat) ? Math.round(lat * 1e5) / 1e5 : 0,
      lon: Number.isFinite(lon) ? Math.round(lon * 1e5) / 1e5 : 0,
      osmUrl: osmType && osmId ? `https://www.openstreetmap.org/${osmType}/${osmId}` : osmSearchUrl(q),
    });
  }
  return {
    ok: true,
    source: 'OpenStreetMap',
    license: 'ODbL 1.0',
    q,
    count: places.length,
    returned: list.length,
    places: places.slice(0, 5),
    searchUrl: osmSearchUrl(q),
    fetchedAt,
  };
}

/** 이름(괄호 설명 제거)과 그 안의 앞·뒤 부분 낱말(2글자 이상) — 위키백과에서 찾아볼 제목 후보 */
export function wikiCandidateTitles(q: string, max = 30): string[] {
  const chars = Array.from(base(q).replace(/\s+/g, ''));
  const out: string[] = [];
  const add = (w: string) => {
    if (Array.from(w).length >= 2 && !out.includes(w)) out.push(w);
  };
  add(chars.join(''));
  for (let i = 0; i < chars.length; i++) add(chars.slice(i).join('')); // 뒤에서부터 잘라 낸 낱말
  for (let i = 1; i <= chars.length; i++) add(chars.slice(0, i).join('')); // 앞에서부터 잘라 낸 낱말
  return out.slice(0, max);
}

export function wikiApiUrl(titles: string[]): string {
  const p = new URLSearchParams({
    action: 'query',
    titles: titles.join('|'),
    prop: 'extracts|info',
    exintro: '1',
    explaintext: '1',
    exsentences: '2',
    exlimit: 'max',
    redirects: '1',
    format: 'json',
    formatversion: '2',
  });
  return `${WIKIMEDIA_API}?${p.toString()}`;
}

export function wikiPageUrl(title: string): string {
  return `https://ko.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

export function trimSummary(text: string, max = 150): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const chars = Array.from(t);
  if (chars.length <= max) return t;
  return `${chars.slice(0, max).join('').trim()}…`;
}

interface WikiPage {
  title: string;
  missing?: boolean;
  extract?: string;
}
interface WikiApiResponse {
  query?: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages?: WikiPage[];
  };
}

/** 한국어 위키백과 응답 → 이름 안에서 찾은 낱말의 뜻 (긴 낱말부터 최대 2개) */
export function parseWiki(q: string, json: unknown, askedTitles: string[], fetchedAt: string): WikiLookup {
  const body = (json ?? {}) as WikiApiResponse;
  const query = body.query ?? {};
  const norm = new Map((query.normalized ?? []).map((n) => [n.from, n.to]));
  const redir = new Map((query.redirects ?? []).map((r) => [r.from, r.to]));
  const pages = new Map<string, WikiPage>();
  for (const p of query.pages ?? []) if (!p.missing && p.extract) pages.set(p.title, p);

  const resolve = (t: string): string => {
    let cur = t;
    const seen = new Set<string>();
    for (;;) {
      if (seen.has(cur)) return cur;
      seen.add(cur);
      if (norm.has(cur)) cur = norm.get(cur)!;
      else if (redir.has(cur)) cur = redir.get(cur)!;
      else return cur;
    }
  };

  const byTitle = new Map<string, { idx: number; word: WikiWord }>();
  askedTitles.forEach((asked, idx) => {
    const finalTitle = resolve(asked);
    const page = pages.get(finalTitle);
    if (!page || !page.extract) return;
    if (Array.from(page.extract.trim()).length < WIKI_MIN_EXTRACT) return;
    const prev = byTitle.get(page.title);
    if (!prev || Array.from(asked).length > Array.from(prev.word.word).length) {
      byTitle.set(page.title, {
        idx: prev ? prev.idx : idx,
        word: {
          word: asked,
          title: page.title,
          summary: trimSummary(page.extract),
          url: wikiPageUrl(page.title),
        },
      });
    }
  });
  // 긴 낱말 먼저, 같은 길이면 뒤에서 잘라 낸 낱말(이름 끝말) 먼저 — 후보 목록은 이름 전체 → 꼬리 → 머리 순
  const words = [...byTitle.values()]
    .sort((a, b) => Array.from(b.word.word).length - Array.from(a.word.word).length || a.idx - b.idx)
    .map((x) => x.word);
  return {
    ok: true,
    source: '한국어 위키백과',
    license: 'CC BY-SA 4.0',
    q,
    checked: askedTitles.length,
    words: words.slice(0, 2),
    fetchedAt,
  };
}

/* ───────── 조회 (캐시·간격 제한·시간 제한) ───────── */

export interface FetchOptions {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  now?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Cached<T> = { at: number; value: T };
const mapCache = new Map<string, Cached<MapLookup>>();
const wikiCache = new Map<string, Cached<WikiLookup>>();
const MAX_CACHE = 500;

function cacheGet<T>(cache: Map<string, Cached<T>>, key: string, ttl: number, now: number): T | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (now - hit.at > ttl) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}
function cacheSet<T>(cache: Map<string, Cached<T>>, key: string, value: T, now: number): void {
  if (cache.size >= MAX_CACHE) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, { at: now, value });
}

async function fetchJson(
  url: string,
  opts: FetchOptions,
  headers: Record<string, string> = {},
): Promise<{ ok: true; json: unknown } | { ok: false; code: 'timeout' | 'http_error' | 'network' }> {
  const fetchImpl = opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? EXT_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { 'User-Agent': EXT_UA, Accept: 'application/json', ...headers },
      signal: controller.signal,
    });
    if (res.status !== 200) return { ok: false, code: 'http_error' };
    return { ok: true, json: await res.json() };
  } catch (err) {
    const aborted = err instanceof Error && (err.name === 'AbortError' || /abort/i.test(err.message));
    return { ok: false, code: aborted ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/** Nominatim 호출은 1초에 1회를 넘지 않게 줄 세운다 (같은 인스턴스 안에서) */
let mapChain: Promise<unknown> = Promise.resolve();
let lastMapAt = 0;

export async function lookupMap(q: string, opts: FetchOptions = {}): Promise<MapLookup> {
  const now = (opts.now ?? Date.now)();
  const key = compact(q);
  const cached = cacheGet(mapCache, key, MAP_TTL_MS, now);
  if (cached) return cached;
  const sleep = opts.sleep ?? defaultSleep;

  const run = async (): Promise<MapLookup> => {
    const wait = MAP_MIN_INTERVAL_MS - (Date.now() - lastMapAt);
    if (wait > 0) await sleep(wait);
    lastMapAt = Date.now();
    const fetchedAt = new Date().toISOString();
    const res = await fetchJson(nominatimUrl(q), opts, { 'Accept-Language': 'ko' });
    if (!res.ok) {
      return { ok: false, source: 'OpenStreetMap', license: 'ODbL 1.0', q, count: 0, returned: 0, places: [], searchUrl: osmSearchUrl(q), fetchedAt, code: res.code };
    }
    return parseNominatim(q, res.json, fetchedAt);
  };

  const p = mapChain.then(run, run);
  mapChain = p.then(
    () => undefined,
    () => undefined,
  );
  const value = await p;
  if (value.ok) cacheSet(mapCache, key, value, now);
  return value;
}

export async function lookupWiki(q: string, opts: FetchOptions = {}): Promise<WikiLookup> {
  const now = (opts.now ?? Date.now)();
  const key = compact(q);
  const cached = cacheGet(wikiCache, key, WIKI_TTL_MS, now);
  if (cached) return cached;
  const titles = wikiCandidateTitles(q);
  const fetchedAt = new Date().toISOString();
  const res = await fetchJson(wikiApiUrl(titles), opts);
  let value: WikiLookup;
  if (!res.ok) {
    value = { ok: false, source: '한국어 위키백과', license: 'CC BY-SA 4.0', q, checked: titles.length, words: [], fetchedAt, code: res.code };
  } else {
    value = parseWiki(q, res.json, titles, fetchedAt);
  }
  if (value.ok) cacheSet(wikiCache, key, value, now);
  return value;
}

export function clearExternalCache(): void {
  mapCache.clear();
  wikiCache.clear();
  lastMapAt = 0;
  mapChain = Promise.resolve();
}
