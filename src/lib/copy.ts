// 화면 문구 — 숫자와 사실만 쓴다. 심사 페이지가 '빈말'로 꼽은 표현과 AI 상투어는 쓰지 않는다
// (src/test/quality.test.ts 가 금지 목록으로 검사한다).
import { N, STATS, METHODOLOGY, WEEK_START, weekLabel, type Stats } from './catalog';
import type { ApiPattern, DiagnoseResponse, DiagnoseResult, OverlapItem, SimilarItem } from './diagnose';
import { nextWeekStart } from './hub';
import { features } from './name';

/** 결과를 받으면 그 결과의 측정 주로 다시 만든다 — 서버 스냅샷이 빌드 때보다 새로울 수 있다 */
export const measureLine = (week: string, methodology: string): string =>
  `측정 주 ${weekLabel(week)} 시작 · 한국어판 · 방법론 ${methodology}`;
export const footerMeta = (week: string, methodology: string): string =>
  `GenRank.com API v2 · 측정 주 ${weekLabel(week)} 시작 · 방법론 ${methodology}`;

const syncLine = (week: string, cache: string, nextLabel: string): string =>
  `측정 주 ${week} 자동 동기화 · 검색 응답 캐시: ${cache} · 다음 자동 갱신 예정일 ${nextLabel}`;

export const T = {
  BRAND: '1위의 이름',
  HOME_TITLE: `1위의 이름 — AI가 1위라고 부른 ${N}개 업종 이름과 내 이름 견주기`,
  HOME_DESCRIPTION: `가게 이름을 짓기 전날 밤, 내 이름을 GenRank.com이 1위라고 부른 ${N}개 업종 이름과 견줘 봅니다. 겹침·닮음·길이·첫 글자와 끝 글자 패턴을 3분 만에 확인합니다. 출처: GenRank.com`,
  H1: `AI가 1위라고 부른 ${N}개 업종 이름 사이에, 내 이름을 넣어 보세요.`,
  LEAD: '간판·명함을 발주하기 전날 밤, 예비 창업자가 3분 만에 겹침·닮음·길이를 확인합니다.',
  NAME_LABEL: '내 가게·서비스 이름',
  NAME_PLACEHOLDER: '예: 한빛커피',
  NAME_HINT: '2~30자 · 한글·영문·숫자·공백',
  CAT_LABEL: '업종 (선택)',
  CAT_PLACEHOLDER: '업종을 고르면 그 업종 1~3위와 견줍니다',
  CAT_ALL: '전체 업종 (선택 안 함)',
  SUBMIT: '진단하기',
  MEASURE_LINE: measureLine(WEEK_START, METHODOLOGY),
  SYNC_LINE: syncLine(WEEK_START, '신규/재사용', weekLabel(nextWeekStart(WEEK_START))),
  SYNC_HOW: '6시간마다 /runs 확인 · 매주 일 00:05 KST 자동 갱신 · 실패 시 이전 주 유지',
  FOOTER_SOURCE: '출처: GenRank.com',
  FOOTER_META: footerMeta(WEEK_START, METHODOLOGY),
  DISCLAIMER: '이 결과는 이름 표기를 견줘 본 것이며 상표 등록·권리 침해를 판단하지 않습니다.',
  RANK_NOTE:
    'GenRank.com이 AI 서비스 6곳의 답변에 나온 브랜드를 세어 만든 주간 순위입니다. 품질이나 판매 순위가 아닙니다.',
  NEW_NAME: 'GenRank.com 색인에 없는 새 이름입니다 — 이 이름으로 1위인 기존 브랜드는 없습니다.',
  SAME_AS_TOP1: '같은 이름의 1위 브랜드가 이미 있습니다. 업종이 달라도 손님이 헷갈릴 수 있습니다.',
  API_ERROR: 'GenRank.com 검색이 잠시 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요.',
  API_BANNER: '겹침 결과를 불러오지 못했습니다',
  API_RATE: (sec: number) => `GenRank.com 요청 한도에 걸렸습니다. ${sec}초 뒤에 다시 시도해 주세요.`,
  API_RATE_BANNER: 'GenRank.com 요청 한도에 걸렸습니다',
  SIM_EMPTY: `1~3위 이름 ${STATS.top3Total.toLocaleString('ko-KR')}개 중 닮은 이름이 없습니다(기준 34% 이상).`,
  SIM_NOTE: '닮음은 자모 편집거리 60%와 같은 글자 40%를 섞어 계산합니다(0~100%).',
  SUG_EMPTY: '지금 이름은 겹침·닮음·길이에서 눈에 띄는 점이 없습니다.',
  BLOCK1: '겹침',
  BLOCK2: '닮음',
  BLOCK3: '패턴',
  BLOCK4: '이렇게 바꿔 보세요',
  BLOCK_CAT: '내 업종 1~3위',
  EX_KICKER: '예시 진단 결과 · 첫 화면에서 바로',
  EX_LEAD: '아래는 2026-12-31에 실제 GenRank.com API로 돌린 결과를 같은 코드로 다시 계산한 것입니다. 내 이름을 넣고 [진단하기]를 누르면 이 자리가 내 결과로 바뀝니다.',
  EX_NOTE: (q: string) => `예시: '${q}'`, 
  THINK_MAP: '지도에 이미 있는 같은 이름',
  THINK_WIKI: '이 이름에 들어간 낱말의 뜻',
  SIM_SNAPSHOT_H: '글자 닮음 — 스냅샷 1~3위 이름 1,905개와 자모 편집거리',
  SIM_API_H: '실시간 검색 — GenRank /entities/search가 함께 돌려준 이름',
  SIM_API_EMPTY: 'GenRank 실시간 검색(/entities/search)은 이 이름과 의미·소리가 비슷한 이름을 돌려주지 않았습니다.',
  SIM_API_OFF: 'GenRank 실시간 검색을 부르지 못해 스냅샷 1~3위 1,905개와의 글자 닮음만 보여 줍니다.',
  SIM_API_NOTE: '실시간 검색의 match.kind가 semantic(의미 벡터) 또는 sound(같은 소리 뼈대)인 이름과 match.score(0~1)를 백분율로 적었습니다.',
};

export const blockKicker: Record<1 | 2 | 3 | 4, string> = { 1: '①', 2: '②', 3: '③', 4: '④' };

/** 겹침 항목의 배지 문구 */
export function overlapBadge(o: OverlapItem): string {
  if (o.top1.length >= 2) return `${o.top1.length}개 업종 1위`;
  if (o.top1.length === 1) return `${o.top1[0].name_ko} 1위`;
  if (o.top3.length > 0) return `${o.top3[0].name_ko} ${o.top3[0].rank}위`;
  return 'GenRank 색인에 있는 이름';
}

/** 겹침 항목 이름 옆 설명 — API 유형은 영문이라 업종 이름을 쓴다 */
export function overlapKindText(o: OverlapItem): string {
  const names = (o.categories.length ? o.categories : o.top1).map((c) => c.name_ko).slice(0, 2);
  if (names.length) return names.join(' · ');
  return o.type ? o.type : '';
}

export function multiTop1Sentence(r: DiagnoseResult): string | null {
  if (!r.multiTop1) return null;
  const { name, cats } = r.multiTop1;
  const shown = cats.slice(0, 6).map((c) => c.name_ko).join(' · ');
  const more = cats.length > 6 ? ` 외 ${cats.length - 6}개` : '';
  return `이 이름은 ${cats.length}개 업종에서 1위입니다 — ${shown}${more} (${name})`;
}

export function similarSentence(s: SimilarItem, qLenCompact: number): string {
  if (!s.shared) return '두 글자 이상 겹치는 글자는 없고, 자모 소리가 비슷합니다.';
  return `${qLenCompact}글자 중 ${Array.from(s.shared).length}글자('${s.shared}')가 같아요.`;
}

/** 긴 이름 안에서 공통 글자 부분을 잘라 낸다 (공백은 건너뛰고 찾는다) */
export function splitShared(raw: string, shared: string): { before: string; hit: string; after: string } | null {
  if (!shared) return null;
  const idx = raw.replace(/\s+/g, '').indexOf(shared);
  if (idx < 0) return null;
  let ci = 0;
  let start = -1;
  for (let i = 0; i < raw.length; i++) {
    if (/\s/.test(raw[i])) continue;
    if (ci === idx) start = i;
    if (ci === idx + Array.from(shared).length) {
      return { before: raw.slice(0, start), hit: raw.slice(start, i), after: raw.slice(i) };
    }
    ci++;
  }
  // 공통 글자가 끝까지 갈 때
  if (start >= 0 && ci === idx + Array.from(shared).length) {
    return { before: raw.slice(0, start), hit: raw.slice(start), after: '' };
  }
  return null;
}

export function lenSentence(p: DiagnoseResult['pattern'], total: number = N): string {
  const head = `${p.len}글자 — 1위 이름 ${total}개 중 ${p.lenCount}개(${p.lenPct.toFixed(1)}%)`;
  if (p.lenIsMode) return `${head}로, 가장 많은 구간입니다.`;
  return `${head}입니다. 가장 많은 구간은 ${p.modeLen}글자(${p.modeCount}개, ${p.modePct.toFixed(1)}%)입니다.`;
}

export function charSentence(kind: 'first' | 'last', p: DiagnoseResult['pattern']): string {
  const ch = kind === 'first' ? p.firstChar : p.lastChar;
  const count = kind === 'first' ? p.firstCount : p.lastCount;
  const examples = kind === 'first' ? p.firstExamples : p.lastExamples;
  if (!ch) return '';
  // 받침이 있으면 '으로', 없으면 '로' (한 → '한'으로, 아 → '아'로)
  const cp = ch.codePointAt(0) ?? 0;
  const batchim = cp >= 0xac00 && cp <= 0xd7a3 && (cp - 0xac00) % 28 !== 0;
  const verb = kind === 'first' ? `${batchim ? '으로' : '로'} 시작하는` : `${batchim ? '으로' : '로'} 끝나는`;
  if (count === 0) return `'${ch}'${verb} 1위 이름은 없습니다.`;
  const list = examples.length ? ` (${examples.join(', ')}${count > examples.length ? ' 외' : ''})` : '';
  return `'${ch}'${verb} 1위 이름은 ${count}개${list}.`;
}

export function topCharSentence(kind: 'first' | 'last', p: DiagnoseResult['pattern']): string {
  const list = kind === 'first' ? p.topFirst : p.topLast;
  const label = kind === 'first' ? '첫 글자' : '끝 글자';
  return `가장 많은 ${label}는 ${list.map(([c, n]) => `'${c}'(${n}개)`).join(' · ')}입니다.`;
}

export function kindsLine(kinds: Stats['kinds']): string {
  return kinds.map((k) => `${k.label} ${k.count}개(${k.pct.toFixed(1)}%)`).join(' · ');
}

export interface Traits {
  hangul: boolean;
  latin: boolean;
  digit: boolean;
  space: boolean;
  paren: boolean;
}

export function myTraits(p: Traits): string {
  const parts: string[] = [];
  parts.push(p.hangul ? '한글' : '한글 없음');
  if (p.latin) parts.push('영문');
  if (p.digit) parts.push('숫자');
  parts.push(p.space ? '공백 있음' : '공백 없음');
  parts.push(p.paren ? '괄호 설명 있음' : '괄호 없음');
  return parts.join(' · ');
}

export function catCommonSentence(r: DiagnoseResult): string | null {
  const c = r.catInfo;
  if (!c) return null;
  const names = c.leaders.map((l) => l.name).join(' · ');
  const head = `${c.name_ko} 1~3위 — ${names}`;
  if (c.commonWord) {
    return `${head} (${c.leaderCount}개 중 ${c.commonWord.count}개가 '${c.commonWord.word}'를 이름에 넣었어요)`;
  }
  return head;
}

export function catRangeSentence(r: DiagnoseResult): string | null {
  const c = r.catInfo;
  if (!c) return null;
  const range = c.minLen === c.maxLen ? `${c.minLen}글자` : `${c.minLen}~${c.maxLen}글자`;
  return `${c.name_ko} 1~3위는 ${range} · 평균 ${c.avgLen}글자입니다.`;
}

/** 겹침 항목이 2개 이상 업종 1위일 때 강조 문장 */
export function overlapSentence(o: OverlapItem): string | null {
  if (o.top1.length < 2) return null;
  const shown = o.top1.slice(0, 6).map((c) => c.name_ko).join(' · ');
  const more = o.top1.length > 6 ? ` 외 ${o.top1.length - 6}개` : '';
  return `이 이름은 ${o.top1.length}개 업종에서 1위입니다 — ${shown}${more} (${o.name})`;
}

/** 이름 특징 요약 (예: '한빛커피' → 4글자) */
export const compactLen = (q: string): number => features(q).len;

/** ISO 시각 → "2026-12-31 11:05 KST" (빌드·브라우저 어디서나 같은 문자열) */
export function kstStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())} KST`;
}

export const apiSimilarKind = (kind: 'semantic' | 'sound'): string => (kind === 'semantic' ? '의미 유사' : '소리 유사');

/** ③ 패턴의 '실시간 검색' 줄 — /entities/search 응답을 패턴 진단에도 쓴다 */
export function apiPatternSentence(ap: ApiPattern | null, len: number, apiOk: boolean): string {
  if (!apiOk) return 'GenRank 실시간 검색을 부르지 못해 스냅샷 635개 통계만 보여 줍니다.';
  if (!ap) return 'GenRank 실시간 검색이 돌려준 이름이 없어 스냅샷 635개 1위 이름 통계만 보여 줍니다.';
  return `GenRank 실시간 검색(/entities/search)이 돌려준 이름 ${ap.returned}개의 평균 길이는 ${ap.avgLen}글자이고, 내 이름과 같은 ${len}글자는 ${ap.sameLen}개(${ap.sameLenPct.toFixed(1)}%)입니다.`;
}

/** 진단 결과 아래 한 줄 — 어느 측정 주로 계산했고 검색 응답을 새로 불렀는가. 정적 예시에는 없다 */
export function resultSyncLine(r: DiagnoseResponse): string | null {
  if (!r.sync || !r.cache) return null;
  const cache = { hit: '재사용', miss: '신규', bypass: '건너뜀' }[r.cache.status];
  return syncLine(r.weekStart, cache, r.sync.nextAutoRefreshLabel);
}

export const SITE_META_LINE = T.MEASURE_LINE;
