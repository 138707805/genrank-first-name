// 이름 글자 계산 — 전부 오프라인(API 0회).
//  · normalize: NFC 정규화, 앞뒤 공백 제거, 연속 공백 1개
//  · base: 끝의 괄호 설명("(학교)", "(Canva)") 제거
//  · jamo: 한글 음절 → 초·중·종 3단위(종성 없으면 '_' 자리표시). 영문·숫자는 소문자 1단위. 공백은 뺀다.
//  · sim(a,b) = 0.6 × (1 − 자모 편집거리 / 최대 자모 길이) + 0.4 × (공유 음절 수 / 최대 음절 수)
//    (3단위 자리표시 덕분에 "한빛커피 ↔ 메가커피"가 0.50으로 나온다)

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';

export const normalize = (s: string): string => (s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');

/** 비교용 키 — 소문자 */
export const compareKey = (s: string): string => normalize(s).toLowerCase();

/** 끝에 붙은 괄호 설명 제거: "바우하우스 (학교)" → "바우하우스" */
export function base(s: string): string {
  let out = normalize(s);
  for (;;) {
    const next = out.replace(/\s*[(（][^()（）]*[)）]\s*$/, '').trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

/** 한글 음절 → 자모 3단위 배열 (종성 없는 음절도 '_'로 3단위) */
export function jamo(s: string): string[] {
  const out: string[] = [];
  for (const ch of base(s)) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0xac00 && cp <= 0xd7a3) {
      const t = cp - 0xac00;
      out.push(CHO[Math.floor(t / 588)]);
      out.push(JUNG[Math.floor((t % 588) / 28)]);
      const j = t % 28;
      out.push(j === 0 ? '_' : JONG[j - 1]);
    } else if (cp >= 0x1100 && cp <= 0x11ff) {
      // 낱자로 들어온 자모(ㄱ~ㅎ, ㅏ~ㅣ)는 그대로 1단위
      out.push(ch);
    } else if (!/\s/.test(ch)) {
      out.push(ch.toLowerCase());
    }
  }
  return out;
}

/** 표준 편집거리 */
export function lev(a: readonly string[], b: readonly string[]): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let cur = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  return prev[n];
}

/** 공백을 뺀 음절 배열 */
export const syllables = (s: string): string[] => Array.from(base(s).replace(/\s+/g, ''));

/** 이름 닮음 0~1 (자모 편집거리 60% + 공유 음절 40%) */
export function sim(a: string, b: string): number {
  const ja = jamo(a);
  const jb = jamo(b);
  const maxJ = Math.max(ja.length, jb.length);
  const jamoSim = maxJ === 0 ? 1 : 1 - lev(ja, jb) / maxJ;

  const sa = syllables(a);
  const sb = syllables(b);
  const maxS = Math.max(sa.length, sb.length);
  let sylSim = 1;
  if (maxS > 0) {
    const bag = new Map<string, number>();
    for (const c of sa) bag.set(c, (bag.get(c) ?? 0) + 1);
    let shared = 0;
    for (const c of sb) {
      const left = bag.get(c) ?? 0;
      if (left > 0) {
        shared++;
        bag.set(c, left - 1);
      }
    }
    sylSim = shared / maxS;
  }
  return 0.6 * jamoSim + 0.4 * sylSim;
}

/** 가장 긴 공통 부분문자열 (2글자 이상일 때만 쓴다) */
export function longestCommonSubstring(a: string, b: string): string {
  const x = Array.from(a);
  const y = Array.from(b);
  let bestLen = 0;
  let bestEnd = 0;
  let prev = new Array<number>(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i++) {
    const cur = new Array<number>(y.length + 1).fill(0);
    for (let j = 1; j <= y.length; j++) {
      if (x[i - 1] === y[j - 1]) {
        cur[j] = prev[j - 1] + 1;
        if (cur[j] > bestLen) {
          bestLen = cur[j];
          bestEnd = i;
        }
      }
    }
    prev = cur;
  }
  return bestLen >= 2 ? x.slice(bestEnd - bestLen, bestEnd).join('') : '';
}

export interface NameFeatures {
  /** 괄호 설명을 뗀 이름 */
  base: string;
  /** 괄호 설명을 떼고 공백도 뺀 이름 */
  compact: string;
  /** 글자 수(공백 제외) */
  len: number;
  first: string;
  last: string;
  hasHangul: boolean;
  hasLatin: boolean;
  hasDigit: boolean;
  hasSpace: boolean;
  hasParen: boolean;
}

export function features(s: string): NameFeatures {
  const b = base(s);
  const compact = b.replace(/\s+/g, '');
  const chars = Array.from(compact);
  return {
    base: b,
    compact,
    len: chars.length,
    first: chars[0] ?? '',
    last: chars[chars.length - 1] ?? '',
    hasHangul: /[가-힣]/.test(b),
    hasLatin: /[A-Za-z]/.test(b),
    hasDigit: /[0-9]/.test(b),
    hasSpace: /\s/.test(normalize(s)),
    hasParen: /[(（][^()（）]*[)）]/.test(s),
  };
}
