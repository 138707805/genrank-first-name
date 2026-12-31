import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearExternalCache,
  lookupMap,
  lookupWiki,
  mapKindKo,
  parseNominatim,
  parseWiki,
  trimSummary,
  wikiCandidateTitles,
} from '../lib/external';

const jsonRes = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => clearExternalCache());

describe('OpenStreetMap Nominatim — 지도에 이미 있는 같은 이름', () => {
  const sample = [
    {
      name: '메가커피',
      display_name: '메가커피, 1, 마천로41길, 마천동, 송파구, 서울특별시, 대한민국',
      category: 'shop',
      type: 'pastry',
      osm_type: 'node',
      osm_id: 13175766979,
      lat: '37.4974926',
      lon: '127.1473998',
      address: { house_number: '1', road: '마천로41길', quarter: '마천동', suburb: '마천2동', borough: '송파구', city: '서울특별시' },
    },
    {
      name: '메가커피',
      display_name: '메가커피, 504, 오금로, 거여동, 송파구, 서울특별시, 대한민국',
      category: 'amenity',
      type: 'cafe',
      osm_type: 'node',
      osm_id: 12060467384,
      lat: '37.4928926',
      lon: '127.1447126',
      address: { house_number: '504', road: '오금로', suburb: '거여2동', borough: '송파구', city: '서울특별시' },
    },
    { name: '메가커피 2호점', display_name: '메가커피 2호점, 어딘가', category: 'amenity', type: 'cafe', osm_type: 'node', osm_id: 9, lat: '37', lon: '127' },
  ];

  it('이름이 정확히 같은 곳만 세고, 비슷한 이름은 returned 에만 남긴다', () => {
    const m = parseNominatim('메가커피', sample, '2026-12-31T02:00:00.000Z');
    expect(m.ok).toBe(true);
    expect(m.count).toBe(2);
    expect(m.returned).toBe(3);
    expect(m.license).toBe('ODbL 1.0');
    expect(m.source).toBe('OpenStreetMap');
    expect(m.places[0]).toMatchObject({
      name: '메가커피',
      kind: '제과점',
      address: '서울특별시 송파구 마천2동 마천로41길 1',
      osmUrl: 'https://www.openstreetmap.org/node/13175766979',
    });
    expect(m.places[1]).toMatchObject({ kind: '카페', address: '서울특별시 송파구 거여2동 오금로 504' });
    expect(m.searchUrl).toBe('https://www.openstreetmap.org/search?query=%EB%A9%94%EA%B0%80%EC%BB%A4%ED%94%BC');
  });

  it('결과가 없으면 count 0 · 공백을 뺀 이름도 같은 이름으로 본다', () => {
    expect(parseNominatim('한빛커피', [], 'x').count).toBe(0);
    expect(parseNominatim('메가 커피', sample, 'x').count).toBe(2);
  });

  it('업태 라벨 — 모르는 유형은 type 을 그대로 쓴다', () => {
    expect(mapKindKo('amenity', 'cafe')).toBe('카페');
    expect(mapKindKo('shop', 'pastry')).toBe('제과점');
    expect(mapKindKo('amenity', 'bench')).toBe('bench');
    expect(mapKindKo(undefined, 'cafe')).toBe('cafe'); // 분류를 모르면 유형 이름 그대로
  });
});

describe('한국어 위키백과 — 이름에 든 낱말의 뜻', () => {
  it('찾아볼 제목: 이름 전체 + 뒤에서 잘라 낸 낱말 + 앞에서 잘라 낸 낱말 (2글자 이상)', () => {
    expect(wikiCandidateTitles('한빛커피')).toEqual(['한빛커피', '빛커피', '커피', '한빛', '한빛커']);
    expect(wikiCandidateTitles('숨고')).toEqual(['숨고']);
  });

  const raw = {
    query: {
      redirects: [{ from: '메가커피', to: '메가MGC커피' }],
      pages: [
        { title: '메가MGC커피', pageid: 1, extract: '메가MGC커피는 대한민국의 저가 커피 체인점이다. 프랜차이즈 형식으로 운영되며, 2015년에 설립되었다.' },
        { title: '커피', pageid: 2, extract: '커피는 커피 나무 열매의 씨를 볶아 가루로 낸 것을 따뜻한 물로 우려내어 마시는 음료이다.' },
        { title: '메가', pageid: 3, extract: '메가(mega)는 SI 단위계에서 100만을 나타내는 접두어이다. 이는 그리스어에서 온 말이다.' },
        { title: '빛', missing: true },
        { title: '한빛', pageid: 4, extract: '박한빛' },
      ],
    },
  };

  it('넘겨주기는 최종 문서로 잇고, 긴 낱말부터 최대 2개 · 너무 짧은 문서는 거른다', () => {
    const w = parseWiki('메가커피', raw, ['메가커피', '가커피', '커피', '메가', '한빛'], '2026-12-31T02:00:00.000Z');
    expect(w.ok).toBe(true);
    expect(w.checked).toBe(5);
    expect(w.words.map((x) => [x.word, x.title])).toEqual([
      ['메가커피', '메가MGC커피'],
      ['커피', '커피'],
    ]);
    expect(w.words[0].url).toBe('https://ko.wikipedia.org/wiki/%EB%A9%94%EA%B0%80MGC%EC%BB%A4%ED%94%BC');
    expect(w.words[0].summary.length).toBeLessThanOrEqual(151);
    expect(w.words.some((x) => x.title === '한빛')).toBe(false); // '박한빛' 3글자 문서는 낱말 뜻으로 쓰지 않는다
  });

  it('문서가 없으면 words 가 비고 ok 는 true', () => {
    const w = parseWiki('없는말', { query: { pages: [{ title: '없는말', missing: true }] } }, ['없는말'], 'x');
    expect(w.ok).toBe(true);
    expect(w.words).toEqual([]);
  });

  it('긴 설명은 150자에서 자른다', () => {
    expect(trimSummary('가'.repeat(200)).length).toBe(151);
    expect(trimSummary(' 짧은   설명 ')).toBe('짧은 설명');
  });
});

describe('실시간 조회 — 실패해도 던지지 않고 ok:false, 캐시·간격 지킴', () => {
  it('네트워크 오류 · 500 이면 ok:false 와 code', async () => {
    const netErr: typeof fetch = async () => {
      throw new Error('offline');
    };
    const m = await lookupMap('테스트이름', { fetchImpl: netErr, sleep: async () => undefined });
    expect(m.ok).toBe(false);
    expect(m.code).toBe('network');
    expect(m.count).toBe(0);

    const w = await lookupWiki('테스트이름', { fetchImpl: async () => jsonRes(500, {}) });
    expect(w.ok).toBe(false);
    expect(w.code).toBe('http_error');
    expect(w.words).toEqual([]);
  });

  it('한 번 부른 이름은 캐시에서 돌려주고, Nominatim 은 1초 간격을 둔다', async () => {
    const waits: number[] = [];
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls++;
      return jsonRes(200, []);
    };
    await lookupMap('가나다', { fetchImpl, sleep: async (ms) => void waits.push(ms) });
    await lookupMap('가나다', { fetchImpl, sleep: async (ms) => void waits.push(ms) });
    expect(calls).toBe(1); // 두 번째는 캐시
    await lookupMap('라마바', { fetchImpl, sleep: async (ms) => void waits.push(ms) });
    expect(calls).toBe(2);
    expect(waits.length).toBeGreaterThanOrEqual(1);
    expect(waits[waits.length - 1]).toBeGreaterThan(0);
    expect(waits[waits.length - 1]).toBeLessThanOrEqual(1100);
  });

  it('요청 헤더에 앱을 알리는 User-Agent 를 보낸다', async () => {
    let seenUA: string | null = null;
    const fetchImpl: typeof fetch = async (_input, init) => {
      seenUA = new Headers(init?.headers).get('user-agent');
      return jsonRes(200, { query: { pages: [] } });
    };
    await lookupWiki('숨고', { fetchImpl });
    expect(seenUA).toContain('genrank-first-name/2.0');
    expect(seenUA).toContain('genrank-first-name.pages.dev');
  });
});
