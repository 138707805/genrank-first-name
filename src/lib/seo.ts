// 정적 HTML 조각 — 빌드 때 사전 렌더(src/scripts/prerender.ts)가 쓰는 문자열 페이지.
// 숫자와 문장은 모두 스냅샷(catalog.ts)에서 나오고, 측정 주·출처를 옆에 적는다.
// 홈 첫 화면의 구조는 React(App.tsx)와 같은 클래스 이름을 쓴다(index.css 한 벌).
import {
  BRANDS,
  BY_KEY,
  COMMON_WORDS,
  genrankCategoryUrl,
  genrankEntityUrl,
  localBrandPath,
  localCategoryPath,
  METHODOLOGY,
  N,
  SITE,
  SNAPSHOT,
  STATS,
  WEEK_LABEL,
  type Category,
} from './catalog';
import { T, kindsLine, myTraits } from './copy';
import { findSimilar } from './diagnose';
import { features } from './name';

export const esc = (s: string | number): string =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface PageHead {
  path: string;
  title: string;
  description: string;
  /** 사이트 루트 기준 og:image 경로 (예: /og/home.png) */
  ogImage: string;
  noindex?: boolean;
}

export function headTags(p: PageHead): string {
  const url = `${SITE}${p.path}`;
  const img = /^https?:\/\//.test(p.ogImage) ? p.ogImage : `${SITE}${p.ogImage}`;
  if (p.noindex) {
    return [
      `<title>${esc(p.title)}</title>`,
      `<meta name="description" content="${esc(p.description)}" />`,
      `<meta name="robots" content="noindex" />`,
    ].join('\n    ');
  }
  return [
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${T.BRAND}" />`,
    `<meta property="og:title" content="${esc(p.title)}" />`,
    `<meta property="og:description" content="${esc(p.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(img)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(p.title)}" />`,
    `<meta property="og:locale" content="ko_KR" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(p.title)}" />`,
    `<meta name="twitter:description" content="${esc(p.description)}" />`,
    `<meta name="twitter:image" content="${esc(img)}" />`,
  ].join('\n    ');
}

/* ───────── 공통 틀: 머리글·바닥글 ───────── */

export function headerHtml(): string {
  return `<header class="masthead">
  <a class="brand" href="/"><span class="seal" aria-hidden="true">1</span><span class="brand-name">${T.BRAND}</span></a>
  <nav class="nav" aria-label="안내"><a href="/stats">이름 지도</a></nav>
</header>`;
}

export function footerHtml(): string {
  return `<footer class="site-foot">
  <p class="source"><a href="https://www.genrank.com" target="_blank" rel="noopener noreferrer">${T.FOOTER_SOURCE}</a></p>
  <p class="foot-meta">${T.FOOTER_META}</p>
  <p class="foot-note">${T.DISCLAIMER}</p>
  <p class="foot-note">${T.RANK_NOTE}</p>
  <p class="foot-links"><a href="/">홈</a><span> · </span><a href="/stats">이름 지도</a></p>
</footer>`;
}

/* ───────── 이름 지도 조각 ───────── */

function bucketBars(): string {
  const max = Math.max(...STATS.buckets.map((b) => b.count));
  return `<div class="bars">${STATS.buckets
    .map(
      (b) =>
        `<div class="bar-row"><span class="bar-label">${esc(b.label)}</span><span class="bar-track"><i style="width:${Math.max(2, (b.count / max) * 100).toFixed(1)}%"></i></span><span class="bar-val">${b.count}개 <small>${b.pct.toFixed(1)}%</small></span></div>`,
    )
    .join('')}</div>`;
}

function charList(title: string, rows: [string, number][]): string {
  const max = Math.max(...rows.map((r) => r[1]));
  return `<div class="char-col"><h3 class="map-h3">${esc(title)}</h3><ol class="char-list">${rows
    .map(
      ([c, n], i) =>
        `<li><span class="char-rank">${i + 1}</span><span class="char-ch">${esc(c)}</span><span class="char-track"><i style="width:${Math.max(4, (n / max) * 100).toFixed(1)}%"></i></span><span class="char-n">${n}</span></li>`,
    )
    .join('')}</ol></div>`;
}

function multiListHtml(limit: number): string {
  return STATS.multi
    .slice(0, limit)
    .map(
      (m) =>
        `<li class="multi-row"><a class="multi-name" href="${localBrandPath(m.slug)}">${esc(m.name)}</a><span class="multi-count">${m.count}개 업종</span><span class="multi-cats">${m.cats
          .slice(0, 4)
          .map((c) => esc(c.name_ko))
          .join(' · ')}${m.cats.length > 4 ? ' 외' : ''}</span><a class="out-link" href="${genrankEntityUrl(m.slug)}" target="_blank" rel="noopener noreferrer">GenRank →</a></li>`,
    )
    .join('');
}

/** 홈 아래 접힌 '이름 지도' 요약 (React는 HomeMap 컴포넌트가 같은 내용을 그린다) */
export function homeMapHtml(): string {
  const top = Math.min(5, STATS.multiCount);
  return `<details class="name-map">
  <summary><span class="map-title">이름 지도</span><span class="map-sub">1위 이름 ${N}개의 생김새</span></summary>
  <div class="map-body">
    <p class="map-intro">GenRank.com이 1위라고 부른 업종 ${N}개(고유 이름 ${STATS.uniqueTop1}개)를 세어 봤습니다. 측정 주 ${WEEK_LABEL} · 한국어판 · 방법론 ${METHODOLOGY}.</p>
    ${bucketBars()}
    <div class="two-col">${charList('첫 글자 상위 10', STATS.firstTop.slice(0, 10))}${charList('끝 글자 상위 10', STATS.lastTop.slice(0, 10))}</div>
    <p class="kinds-line">${kindsLine(STATS.kinds)}</p>
    <h3 class="map-h3">여러 업종에서 1위인 이름 ${STATS.multiCount}개 중 ${top}개</h3>
    <ul class="multi-list">${multiListHtml(top)}</ul>
    <p class="map-more"><a href="/stats">이름 지도 전체 보기 →</a></p>
  </div>
</details>`;
}

/** 첫 화면(결과 없음) 본문 — 사전 렌더 index.html의 #root 안에 들어간다 */
export function homeBody(): string {
  return `<div class="page">
${headerHtml()}
<main class="main">
  <section class="hero">
    <h1 class="hero-title">${esc(T.H1)}</h1>
    <p class="hero-lead">${esc(T.LEAD)}</p>
  </section>
  <form class="form" action="/" method="get" role="search" aria-label="이름 진단">
    <div class="field">
      <label class="label" for="q">${esc(T.NAME_LABEL)}</label>
      <input class="name-input" id="q" name="q" type="text" placeholder="${esc(T.NAME_PLACEHOLDER)}" autocomplete="off" autofocus maxlength="30" minlength="2" required />
      <p class="hint">${esc(T.NAME_HINT)}</p>
    </div>
    <noscript><p class="hint">업종을 고르는 칸은 자바스크립트가 켜졌을 때 보입니다.</p></noscript>
    <button class="submit" type="submit">${esc(T.SUBMIT)}</button>
    <p class="measure">${esc(T.MEASURE_LINE)}</p>
  </form>
  ${homeMapHtml()}
</main>
${footerHtml()}
</div>`;
}

/* ───────── /stats ───────── */

export function statsPage(): PageHead & { body: string } {
  const lenRows = Object.entries(STATS.lenDist)
    .map(([k, v]) => [Number(k), v] as const)
    .filter(([k]) => k >= 9)
    .reduce((acc, [, v]) => acc + v, 0);
  const detail = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => `${k}글자 ${STATS.lenDist[k] ?? 0}개`).join(' · ') + ` · 9자 이상 ${lenRows}개`;

  const kindRows = STATS.kinds
    .map(
      (k) =>
        `<li><span class="kind-label">${esc(k.label)}</span><span class="kind-count">${k.count}개</span><span class="kind-pct">${k.pct.toFixed(1)}%</span></li>`,
    )
    .join('');

  const body = `<div class="page">
${headerHtml()}
<main class="main">
  <nav class="crumbs" aria-label="위치"><a href="/">1위의 이름</a><span>›</span><span>이름 지도</span></nav>
  <article class="sheet">
    <p class="kicker">이름 지도 · 측정 주 ${WEEK_LABEL} 시작</p>
    <h1 class="sheet-title">1위 이름 ${N}개의 생김새</h1>
    <p class="sheet-lead">GenRank.com이 1위라고 부른 업종 ${N}개(고유 이름 ${STATS.uniqueTop1}개)와 1~3위 이름 ${STATS.top3Total.toLocaleString('ko-KR')}개(고유 ${STATS.uniqueTop3.toLocaleString('ko-KR')}개)의 길이·첫 글자·끝 글자·여러 업종 1위를 세어 봤습니다. 이름이 1위를 만든다는 뜻이 아니라, 1위 이름에 어떤 표기가 많은지 보여 주는 숫자입니다.</p>

    <section class="sheet-sec">
      <h2 class="sub">길이</h2>
      ${bucketBars()}
      <p class="sheet-p">${esc(detail)}</p>
      <p class="sheet-p">평균 ${STATS.avgLen}글자 · 중앙값 ${STATS.medianLen}글자 · 가장 많은 길이 ${STATS.modeLen}글자(${STATS.modeCount}개, ${STATS.modePct.toFixed(1)}%). 괄호 설명을 떼고 공백을 뺀 글자 수입니다.</p>
    </section>

    <section class="sheet-sec">
      <h2 class="sub">첫 글자와 끝 글자</h2>
      <div class="two-col">${charList('첫 글자 상위 15', STATS.firstTop.slice(0, 15))}${charList('끝 글자 상위 15', STATS.lastTop.slice(0, 15))}</div>
      <p class="sheet-p">가장 많은 첫 글자는 ${STATS.firstTop
        .slice(0, 3)
        .map(([c, n]) => `'${esc(c)}'(${n}개)`)
        .join(' · ')}이고, 가장 많은 끝 글자는 ${STATS.lastTop
        .slice(0, 3)
        .map(([c, n]) => `'${esc(c)}'(${n}개)`)
        .join(' · ')}입니다. 1위 이름 635개 중 '스'로 끝나는 이름은 ${STATS.lastFreq['스']}개, '피'로 끝나는 이름은 ${STATS.lastFreq['피']}개입니다.</p>
    </section>

    <section class="sheet-sec">
      <h2 class="sub">글자 종류</h2>
      <ul class="kind-list">${kindRows}</ul>
      <p class="sheet-p">이름 하나에 여러 종류가 섞일 수 있어(예: 한글+영문) 합이 ${N}개를 넘습니다. 괄호 설명은 끝의 '(…)'를 뺀 이름 기준입니다.</p>
    </section>

    <section class="sheet-sec">
      <h2 class="sub">여러 업종에서 1위인 이름 ${STATS.multiCount}개</h2>
      <p class="sheet-p">${N}개의 1위 이름 중 ${STATS.multiCount}개는 두 개 이상 업종에서 1위입니다. 가장 많은 것은 숨고(8개 업종), 유니클로(6개)입니다. 상위 15개만 싣습니다.</p>
      <ul class="multi-list">${multiListHtml(15)}</ul>
    </section>

    <p class="back"><a class="cta" href="/">내 이름으로 진단하기 →</a></p>
  </article>
</main>
${footerHtml()}
</div>`;
  return {
    path: '/stats',
    title: `1위 이름 ${N}개의 생김새 — 이름 지도 · ${T.BRAND}`,
    description: `GenRank.com이 1위라고 부른 업종 ${N}개 이름의 길이 분포(4글자 99개, 15.6%), 첫 글자·끝 글자 상위, 여러 업종 1위 이름(숨고 8개 업종) 통계. 측정 주 ${WEEK_LABEL}. 출처: GenRank.com`,
    ogImage: '/og/stats.png',
    body,
  };
}

/* ───────── /c/{key} ───────── */

export function categoryPage(c: Category): PageHead & { body: string } {
  const top = c.leaders;
  const lens = top.map((l) => features(l.name).len);
  const minLen = Math.min(...lens);
  const maxLen = Math.max(...lens);
  const avgLen = Math.round((lens.reduce((a, b) => a + b, 0) / lens.length) * 10) / 10;
  const cw = COMMON_WORDS.get(c.key) ?? null;
  const parent = c.parent_key ? BY_KEY.get(c.parent_key) : undefined;
  const tf = features(top[0].name);
  const traits = myTraits({ hangul: tf.hasHangul, latin: tf.hasLatin, digit: tf.hasDigit, space: tf.hasSpace, paren: tf.hasParen });
  const siblings = SNAPSHOT.categories
    .filter((x) => x.key !== c.key && (x.parent_key ?? null) === (c.parent_key ?? null))
    .slice(0, 8);

  const leaderRows = top
    .map(
      (l, i) => {
        const len = features(l.name).len;
        const nameHtml =
          i === 0 && BRANDS.has(l.slug)
            ? `<a class="leader-name" href="${localBrandPath(l.slug)}">${esc(l.name)}</a>`
            : `<span class="leader-name">${esc(l.name)}</span>`;
        return `<li class="leader-row"><span class="rank">${i + 1}</span><div class="leader-body">${nameHtml}<span class="leader-meta">${len}글자 · <a class="out-link" href="${genrankEntityUrl(l.slug)}" target="_blank" rel="noopener noreferrer">GenRank 브랜드 페이지 →</a></span></div></li>`;
      },
    )
    .join('');

  const commonLine = cw
    ? `${c.name_ko} 1~3위 ${top.length}개 중 ${cw.count}개가 '${esc(cw.word)}'를 이름에 넣었습니다.`
    : `${c.name_ko} 1~3위 ${top.length}개가 함께 쓰는 낱말은 없습니다.`;

  const body = `<div class="page">
${headerHtml()}
<main class="main">
  <nav class="crumbs" aria-label="위치"><a href="/">1위의 이름</a><span>›</span><a href="/stats">이름 지도</a>${parent ? `<span>›</span><span>${esc(parent.name_ko)}</span>` : ''}<span>›</span><span>${esc(c.name_ko)}</span></nav>
  <article class="sheet">
    <p class="kicker">업종 1~3위 · 측정 주 ${WEEK_LABEL} 시작 · GenRank.com</p>
    <h1 class="sheet-title">${esc(c.name_ko)} 1~3위 이름</h1>
    <p class="sheet-lead">GenRank.com이 ${esc(c.name_ko)}에서 1~3위로 꼽은 이름은 ${top.map((l) => `'${esc(l.name)}'`).join(', ')}입니다. 측정 주 ${WEEK_LABEL} 기준입니다.</p>

    <ol class="leader-list">${leaderRows}</ol>
    <p class="sheet-p">${commonLine}</p>
    <p class="sheet-p">1~3위 이름은 평균 ${avgLen}글자이고 ${minLen}~${maxLen}글자입니다. 1위 이름 '${esc(top[0].name)}'의 표기는 ${esc(traits)}입니다.</p>
    <p class="sheet-p"><a class="out-link" href="${genrankCategoryUrl(c.key)}" target="_blank" rel="noopener noreferrer">GenRank.com에서 ${esc(c.name_ko)} 전체 순위 보기 →</a></p>

    <form class="inline-form" action="/" method="get" role="search" aria-label="${esc(c.name_ko)} 이름 진단">
      <label class="label" for="q">${esc(c.name_ko)}에 낼 이름을 진단해 보세요</label>
      <div class="inline-row">
        <input class="name-input" id="q" name="q" type="text" placeholder="${esc(T.NAME_PLACEHOLDER)}" autocomplete="off" maxlength="30" minlength="2" required />
        <input type="hidden" name="cat" value="${esc(c.key)}" />
        <button class="submit" type="submit">${esc(T.SUBMIT)}</button>
      </div>
    </form>

    ${
      siblings.length
        ? `<section class="sheet-sec">
      <h2 class="sub">같은 분류의 다른 업종</h2>
      <ul class="link-list">${siblings.map((s) => `<li><a href="${localCategoryPath(s.key)}">${esc(s.name_ko)}</a></li>`).join('')}</ul>
    </section>`
        : ''
    }
  </article>
</main>
${footerHtml()}
</div>`;

  return {
    path: `/c/${encodeURIComponent(c.key)}`,
    title: `${c.name_ko} 1~3위 이름 — ${top.map((l) => l.name).join(' · ')} · ${T.BRAND}`,
    description: `GenRank.com이 1위라고 부른 ${c.name_ko} 1~3위: ${top.map((l) => l.name).join(', ')}. 이름 길이·첫 글자·끝 글자 특징과 함께 내 이름을 견줘 보세요. 측정 주 ${WEEK_LABEL} · 출처: GenRank.com`,
    ogImage: `/og/c/${encodeURIComponent(c.key)}.png`,
    body,
  };
}

/* ───────── /b/{slug} ───────── */

export function brandPage(slug: string): (PageHead & { body: string }) | null {
  const g = BRANDS.get(slug);
  if (!g) return null;
  const f = features(g.name);
  const similar = findSimilar(g.name, 3);
  const firstCount = STATS.firstFreq[f.first] ?? 0;
  const lastCount = STATS.lastFreq[f.last] ?? 0;
  const traits = myTraits({ hangul: f.hasHangul, latin: f.hasLatin, digit: f.hasDigit, space: f.hasSpace, paren: f.hasParen });

  const topRows = g.top1
    .map(
      (t) =>
        `<li class="leader-row"><span class="rank rank-sm">1위</span><div class="leader-body"><a class="leader-name" href="${localCategoryPath(t.key)}">${esc(t.name_ko)}</a><span class="leader-meta"><a class="out-link" href="${genrankCategoryUrl(t.key)}" target="_blank" rel="noopener noreferrer">GenRank 업종 페이지 →</a></span></div></li>`,
    )
    .join('');

  const top3Rows = g.top3.length
    ? `<section class="sheet-sec">
      <h2 class="sub">그 밖에 2~3위로 오른 업종</h2>
      <ul class="link-list">${g.top3
        .map((t) => `<li><a href="${localCategoryPath(t.key)}">${esc(t.name_ko)}</a> <span class="muted">${t.rank}위</span></li>`)
        .join('')}</ul>
    </section>`
    : '';

  const simRows = similar.length
    ? `<section class="sheet-sec">
      <h2 class="sub">닮은 1~3위 이름</h2>
      <ol class="sim-list compact">${similar
        .map(
          (s) =>
            `<li class="sim-row"><span class="sim-pct">${s.pct}<small>%</small></span><div class="sim-body"><span class="sim-name">${esc(s.name)}</span><span class="sim-meta">${esc(s.catName)} ${s.rank}위${s.shared ? ` · '${esc(s.shared)}'가 같아요` : ''}</span><span class="sim-links"><a class="out-link" href="${s.entityUrl}" target="_blank" rel="noopener noreferrer">GenRank 브랜드 페이지 →</a></span></div></li>`,
        )
        .join('')}</ol>
    </section>`
    : '';

  const body = `<div class="page">
${headerHtml()}
<main class="main">
  <nav class="crumbs" aria-label="위치"><a href="/">1위의 이름</a><span>›</span><a href="/stats">이름 지도</a><span>›</span><span>${esc(g.name)}</span></nav>
  <article class="sheet">
    <p class="kicker">1위 이름 · 측정 주 ${WEEK_LABEL} 시작 · GenRank.com</p>
    <h1 class="sheet-title">${esc(g.name)} — 어느 업종에서 1위인가</h1>
    <p class="sheet-lead">GenRank.com이 1위라고 부른 이름 ${N}개 중 '${esc(g.name)}'이 1위인 업종은 ${g.top1.length}개입니다.</p>

    <ol class="leader-list">${topRows}</ol>
    ${top3Rows}

    <section class="sheet-sec">
      <h2 class="sub">이 이름의 생김새</h2>
      <p class="sheet-p">${f.len}글자 · 첫 글자 '${esc(f.first)}' · 끝 글자 '${esc(f.last)}' · ${esc(traits)}</p>
      <p class="sheet-p">1위 이름 ${N}개 중 '${esc(f.first)}'로 시작하는 이름은 ${firstCount}개, '${esc(f.last)}'로 끝나는 이름은 ${lastCount}개입니다.</p>
    </section>

    ${simRows}

    <p class="back"><a class="cta" href="/?q=${encodeURIComponent(g.name)}">'${esc(g.name)}'로 진단하기 →</a></p>
  </article>
</main>
${footerHtml()}
</div>`;

  return {
    path: `/b/${encodeURIComponent(slug)}`,
    title: `${g.name} — 어느 업종에서 1위인가 · ${T.BRAND}`,
    description: `GenRank.com 1위 이름 635개 중 '${g.name}'은 ${g.top1.length}개 업종에서 1위(${g.top1
      .slice(0, 4)
      .map((t) => t.name_ko)
      .join(', ')}). 측정 주 ${WEEK_LABEL} · 출처: GenRank.com`,
    ogImage: `/og/b/${encodeURIComponent(slug)}.png`,
    body,
  };
}

/* ───────── 404 ───────── */

export function notFoundPage(): PageHead & { body: string } {
  const body = `<div class="page">
${headerHtml()}
<main class="main">
  <article class="sheet">
    <p class="kicker">404</p>
    <h1 class="sheet-title">찾는 페이지가 없습니다</h1>
    <p class="sheet-lead">주소가 바뀌었거나 없는 업종·이름입니다. 첫 화면에서 이름을 진단해 보세요.</p>
    <p class="back"><a class="cta" href="/">첫 화면으로 →</a></p>
  </article>
</main>
${footerHtml()}
</div>`;
  return {
    path: '/404',
    title: `찾는 페이지가 없습니다 · ${T.BRAND}`,
    description: '주소가 바뀌었거나 없는 페이지입니다.',
    ogImage: '/og/home.png',
    noindex: true,
    body,
  };
}

/* ───────── 문서 틀(정적 페이지) ───────── */

export function staticDoc(p: PageHead & { body: string }): string {
  return `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#F6F2EA" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700&family=Noto+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="/assets/app.css" />
    ${headTags(p)}
  </head>
  <body>
    ${p.body}
  </body>
</html>
`;
}

export function sitemapXml(): string {
  const paths: string[] = ['/', '/stats'];
  for (const c of SNAPSHOT.categories) paths.push(localCategoryPath(c.key));
  for (const slug of BRANDS.keys()) paths.push(localBrandPath(slug));
  const lastmod = SNAPSHOT.meta.generated_at.slice(0, 10);
  const urls = paths
    .map((p) => `  <url><loc>${esc(SITE + p)}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** React 앱과 정적 페이지가 함께 쓰는 값 */
export const WEEK_INFO = { weekStart: SNAPSHOT.meta.week_start, weekLabel: WEEK_LABEL };
export type { Category };
