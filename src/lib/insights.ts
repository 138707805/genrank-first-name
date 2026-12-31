// 첫 화면 '의외의 발견 3' 카드 — 모두 스냅샷(1위 이름 635개)에서 바로 세어 만든 실숫자와 GenRank 원문 링크.
// 문구에 숫자를 손으로 적지 않고 데이터에서 계산한다.
import {
  BRAND_BY_NAME,
  BRANDS,
  BY_KEY,
  genrankCategoryUrl,
  genrankEntityUrl,
  localBrandPath,
  localCategoryPath,
  METHODOLOGY,
  N,
  STATS,
  TOP1,
  WEEK_LABEL,
  type CorpusEntry,
} from './catalog';
import { compareKey, features } from './name';

export interface InsightLink {
  label: string;
  href: string;
  /** GenRank.com 원문(바깥 링크)이면 true */
  out?: boolean;
}

export interface InsightCard {
  key: 'coffee' | 'first-c' | 'multi';
  eyebrow: string;
  /** 크게 보이는 숫자·글자 하나 */
  figure: string;
  figureUnit: string;
  title: string;
  body: string;
  links: InsightLink[];
  source: string;
}

const SOURCE = `출처: GenRank.com API v2 · 측정 주 ${WEEK_LABEL} 시작 · 방법론 ${METHODOLOGY}`;

function brandLinks(name: string): InsightLink[] {
  const g = BRAND_BY_NAME.get(compareKey(name));
  if (!g) return [];
  const out: InsightLink[] = [];
  if (BRANDS.has(g.slug)) out.push({ label: `'${g.name}' 이름 페이지`, href: localBrandPath(g.slug) });
  out.push({ label: 'GenRank 브랜드 페이지', href: genrankEntityUrl(g.slug), out: true });
  return out;
}

function coffeeCard(): InsightCard {
  const withCoffee = TOP1.filter((e) => features(e.name).compact.includes('커피'));
  const cafe = BY_KEY.get('places-cafes');
  const leaders = cafe?.leaders ?? [];
  const leadersWith = leaders.filter((l) => features(l.name).compact.includes('커피'));
  const first = withCoffee[0];
  const leaderNames = leaders.map((l) => `'${l.name}'`).join(', ');
  const links: InsightLink[] = [];
  if (first) links.push(...brandLinks(first.name));
  if (cafe) {
    links.push({ label: `카페 및 베이커리 업종 페이지`, href: localCategoryPath(cafe.key) });
    links.push({ label: 'GenRank 업종 순위 원문', href: genrankCategoryUrl(cafe.key), out: true });
  }
  return {
    key: 'coffee',
    eyebrow: '커피라는 말',
    figure: String(withCoffee.length),
    figureUnit: `개 / 1위 이름 ${N}개`,
    title: `이름에 '커피'가 들어간 1위 이름은 ${N}개 중 ${withCoffee.length}개뿐`,
    body:
      `${cafe ? `${cafe.name_ko} 1~3위는 ${leaderNames}. ` : ''}` +
      `이 중 ${leadersWith.length}개가 '커피'를 넣었는데, 1위 이름 ${N}개 전체로 넓히면 ` +
      (first
        ? `'커피'가 들어간 1위 이름은 '${first.name}'(${first.catName}) 하나입니다.`
        : `'커피'가 들어간 1위 이름은 없습니다.`),
    links,
    source: SOURCE,
  };
}

function firstCCard(): InsightCard {
  const [top1, top2, top3] = STATS.firstTop;
  const cEntries: CorpusEntry[] = TOP1.filter((e) => features(e.name).first === top1[0]);
  const seen = new Set<string>();
  const distinct: string[] = [];
  for (const e of cEntries) {
    const k = compareKey(e.name);
    if (seen.has(k)) continue;
    seen.add(k);
    distinct.push(e.name);
  }
  const sample = distinct.slice(0, 5).join(' · ');
  const links: InsightLink[] = [];
  for (const n of distinct.slice(0, 2)) links.push(...brandLinks(n).slice(0, 1));
  links.push({ label: '이름 지도(전체 통계)', href: '/stats' });
  return {
    key: 'first-c',
    eyebrow: '첫 글자',
    figure: top1[0],
    figureUnit: `${top2[0]} ${top2[1]}개 · ${top3[0]} ${top3[1]}개`,
    title: `1위 이름의 첫 글자, 가장 많은 건 영문 '${top1[0]}' ${top1[1]}개`,
    body:
      `한글 '${top3[0]}'(${top3[1]}개)와 영문 '${top2[0]}'(${top2[1]}개)가 뒤를 이었습니다. ` +
      `'${top1[0]}'로 시작하는 1위 이름은 ${distinct.length}개(업종 ${cEntries.length}개): ${sample}${distinct.length > 5 ? ' …' : ''}.`,
    links,
    source: SOURCE,
  };
}

function multiCard(): InsightCard {
  const [first, second] = STATS.multi;
  const g = BRANDS.get(first.slug);
  const cats = (g?.top1 ?? []).map((t) => t.name_ko);
  const links: InsightLink[] = [...brandLinks(first.name), { label: '이름 지도(전체 통계)', href: '/stats' }];
  return {
    key: 'multi',
    eyebrow: '여러 업종 1위',
    figure: String(first.count),
    figureUnit: '개 업종 1위',
    title: `'${first.name}' 하나가 ${first.count}개 업종에서 1위`,
    body:
      `2개 이상 업종에서 1위인 이름은 ${STATS.multiCount}개(고유 1위 이름 ${STATS.uniqueTop1}개 중). ` +
      `'${first.name}': ${cats.join(' · ')}. 다음은 ${second ? `'${second.name}'(${second.count}개 업종)` : ''}입니다.`,
    links,
    source: SOURCE,
  };
}

export function insightCards(): InsightCard[] {
  return [coffeeCard(), firstCCard(), multiCard()];
}

export const INSIGHTS = insightCards();
