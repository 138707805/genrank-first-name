import { describe, expect, it } from 'vitest';
import { base, compareKey, features, jamo, lev, longestCommonSubstring, normalize, sim } from '../lib/name';

describe('name.ts — 정규화·괄호·자모·유사도', () => {
  it('normalize: NFC, 앞뒤 공백 제거, 연속 공백 1개', () => {
    expect(normalize('  한빛   커피 😀 ')).toBe('한빛 커피 😀');
    expect(normalize('한빛커피'.normalize('NFD'))).toBe('한빛커피');
  });

  it('base: 끝의 괄호 설명만 뗀다', () => {
    expect(base('바우하우스 (학교)')).toBe('바우하우스');
    expect(base('전지적 독자 시점 (웹툰)')).toBe('전지적 독자 시점');
    expect(base('와요 (WAYO) 펫시터')).toBe('와요 (WAYO) 펫시터');
    expect(base('한빛커피')).toBe('한빛커피');
  });

  it('jamo: 한글 음절은 초·중·종 3단위(종성 없는 음절은 _)', () => {
    expect(jamo('가')).toEqual(['ㄱ', 'ㅏ', '_']);
    expect(jamo('빛')).toEqual(['ㅂ', 'ㅣ', 'ㅊ']);
    expect(jamo('한빛커피').length).toBe(12);
    expect(jamo('메가커피').length).toBe(12);
    expect(jamo('abc 12')).toEqual(['a', 'b', 'c', '1', '2']);
    expect(jamo('')).toEqual([]);
  });

  it('lev: 표준 편집거리', () => {
    expect(lev([], [])).toBe(0);
    expect(lev(['a', 'b'], ['a', 'b'])).toBe(0);
    expect(lev(['a', 'b'], ['b', 'a'])).toBe(2);
    expect(lev(jamo('한빛커피'), jamo('메가커피'))).toBe(6);
  });

  it('sim: 한빛커피 기준 실측 예시 — 메가커피 50%, 모모스커피 40%, 컴포즈커피 40%', () => {
    expect(sim('한빛커피', '메가커피')).toBeCloseTo(0.5, 5);
    expect(sim('한빛커피', '모모스커피')).toBeCloseTo(0.4, 5);
    expect(sim('한빛커피', '컴포즈커피')).toBeCloseTo(0.4, 5);
    expect(sim('한빛커피', '한빛커피')).toBe(1);
    expect(sim('한빛', '한우')).toBeCloseTo(0.5, 5);
  });

  it('longestCommonSubstring: 2글자 이상만', () => {
    expect(longestCommonSubstring('한빛커피', '메가커피')).toBe('커피');
    expect(longestCommonSubstring('한빛커피', '김빛내리')).toBe('');
    expect(longestCommonSubstring('abcdef', 'xyz')).toBe('');
  });

  it('features: 길이(공백 제외)·첫/끝 글자·글자 종류', () => {
    const f = features('한빛커피');
    expect(f.len).toBe(4);
    expect(f.first).toBe('한');
    expect(f.last).toBe('피');
    expect(f.hasHangul).toBe(true);
    expect(f.hasLatin).toBe(false);
    expect(f.hasDigit).toBe(false);
    expect(f.hasSpace).toBe(false);
    expect(f.hasParen).toBe(false);

    const g = features('Canva (캔바) 2호');
    expect(g.base).toBe('Canva (캔바) 2호');
    expect(g.len).toBe(11);
    expect(g.hasLatin).toBe(true);
    expect(g.hasDigit).toBe(true);
    expect(g.hasSpace).toBe(true);
    expect(g.hasParen).toBe(true);

    const h = features('바우하우스 (학교)');
    expect(h.base).toBe('바우하우스');
    expect(h.len).toBe(5);
    expect(h.hasParen).toBe(true);
    expect(compareKey('ChatGPT')).toBe('chatgpt');
  });
});
