// 첫 화면에 박아 두는 예시 진단 결과 — 빌드 때 실제 응답(src/data/examples.json)으로 진단을 돌린 것과 똑같이 계산한다.
// · ①~④ 진단은 diagnose() 순수 함수로 — 사용자가 이름을 넣었을 때와 같은 코드다.
// · 겹침의 근거가 되는 /entities/search 응답, 지도(OpenStreetMap)·위키백과 응답은 2026-12-31 실측 원문이다.
import examplesJson from '../data/examples.json';
import { diagnose, withMeta, type DiagnoseResponse } from './diagnose';
import { parseNominatim, parseWiki, type MapLookup, type WikiLookup } from './external';
import type { SearchEntity } from './genrank';

interface RawExample {
  key: string;
  q: string;
  cat: string | null;
  tab: string;
  badge: string;
  search_fetched_at: string;
  search: { entities: SearchEntity[] };
  map: { fetched_at: string; url: string; status: number; raw: unknown };
  wiki: { fetched_at: string; url: string; status: number; titles: string[]; raw: unknown };
}

interface ExamplesFile {
  note: string;
  fetched_at: string;
  raw_file: string;
  raw_sha256: string;
  examples: RawExample[];
}

const FILE = examplesJson as unknown as ExamplesFile;

export interface ExampleDef {
  key: string;
  q: string;
  cat: string | null;
  /** 탭에 보이는 이름 */
  tab: string;
  /** 탭 옆 한 줄 설명 */
  badge: string;
  /** 예시 응답을 받은 시각 (ISO) */
  fetchedAt: string;
  result: DiagnoseResponse;
}

export const EXAMPLES_META = {
  fetchedAt: FILE.fetched_at,
  rawFile: FILE.raw_file,
  rawSha256: FILE.raw_sha256,
};

function externalOf(raw: RawExample): { map: MapLookup; wiki: WikiLookup } {
  return {
    map: parseNominatim(raw.q, raw.map.raw, raw.map.fetched_at),
    wiki: parseWiki(raw.q, raw.wiki.raw, raw.wiki.titles, raw.wiki.fetched_at),
  };
}

export const EXAMPLES: ExampleDef[] = FILE.examples.map((raw) => {
  const external = externalOf(raw);
  const result = withMeta(
    diagnose({
      q: raw.q,
      cat: raw.cat,
      search: { ok: true, entities: raw.search.entities },
      external,
    }),
  );
  return {
    key: raw.key,
    q: raw.q,
    cat: raw.cat,
    tab: raw.tab,
    badge: raw.badge,
    fetchedAt: raw.search_fetched_at,
    result,
  };
});

export const EXAMPLE_BY_KEY: Map<string, ExampleDef> = new Map(EXAMPLES.map((e) => [e.key, e]));
