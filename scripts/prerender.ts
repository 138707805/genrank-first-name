// 빌드 뒤 정적 HTML 만들기: dist/index.html(홈, 템플릿에 채움) · dist/stats.html · dist/c/{key}.html (635) ·
// dist/b/{slug}.html (547) · dist/404.html · dist/sitemap.xml · dist/screenshots/*.png · dist/ics/genrank-weekly-*.ics.
// Cloudflare Pages는 /c/{key} 요청에 같은 이름의 .html을 리디렉션 없이 돌려준다.
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRANDS, SITE, SNAPSHOT, localBrandPath, localCategoryPath } from '../src/lib/catalog';
import { T } from '../src/lib/copy';
import { ICS_FILENAME, buildWeeklyIcs } from '../src/lib/hub';
import {
  brandPage,
  categoryPage,
  headTags,
  homeBody,
  notFoundPage,
  sitemapXml,
  staticDoc,
  statsPage,
} from '../src/lib/seo';

const DIST = 'dist';
const template = readFileSync(join(DIST, 'index.html'), 'utf8');
const HEAD = /<!-- seo:head -->[\s\S]*?<!-- \/seo:head -->/;
const BODY = /<!-- seo:body -->[\s\S]*?<!-- \/seo:body -->/;
if (!HEAD.test(template) || !BODY.test(template)) throw new Error('dist/index.html에 seo:head / seo:body 표시가 없습니다');

const head = headTags({
  path: '/',
  title: T.HOME_TITLE,
  description: T.HOME_DESCRIPTION,
  ogImage: '/og/home.png',
});
const home = template
  .replace(HEAD, () => `<!-- seo:head -->\n    ${head}\n    <!-- /seo:head -->`)
  .replace(BODY, () => `<!-- seo:body -->${homeBody()}<!-- /seo:body -->`);
writeFileSync(join(DIST, 'index.html'), home);

// 홈 정적 HTML이 가리키는 파일: 실제 화면 PNG와 저장 후보 없는 예시 .ics
cpSync(join('docs', 'screenshots'), join(DIST, 'screenshots'), { recursive: true });
const weekStart = SNAPSHOT.meta.week_start;
mkdirSync(join(DIST, 'ics'), { recursive: true });
writeFileSync(join(DIST, 'ics', ICS_FILENAME(weekStart)), buildWeeklyIcs({ weekStart, candidates: [], site: SITE }));

const stats = statsPage();
writeFileSync(join(DIST, 'stats.html'), staticDoc(stats));

mkdirSync(join(DIST, 'c'), { recursive: true });
let cCount = 0;
for (const c of SNAPSHOT.categories) {
  writeFileSync(join(DIST, 'c', `${c.key}.html`), staticDoc(categoryPage(c)));
  cCount++;
}

mkdirSync(join(DIST, 'b'), { recursive: true });
let bCount = 0;
for (const slug of BRANDS.keys()) {
  const page = brandPage(slug);
  if (!page) continue;
  writeFileSync(join(DIST, 'b', `${slug}.html`), staticDoc(page));
  bCount++;
}

writeFileSync(join(DIST, '404.html'), staticDoc(notFoundPage()));
writeFileSync(join(DIST, 'sitemap.xml'), sitemapXml());

// Cloudflare Pages 한도: 배포 하나에 파일 20,000개
const count = (d: string): number =>
  readdirSync(d).reduce((n, f) => n + (statSync(join(d, f)).isDirectory() ? count(join(d, f)) : 1), 0);
const files = count(DIST);
if (files > 19000) throw new Error(`dist 파일 ${files}개 — Cloudflare Pages 한도에 가깝습니다`);
const urls = 2 + SNAPSHOT.categories.length + BRANDS.size;
console.log(
  `사전 렌더: 홈 1 + 통계 1 + 업종 ${cCount} + 이름 ${bCount} + 404 1 · sitemap URL ${urls}개 (${localCategoryPath('places-cafes')}, ${localBrandPath('숨고')} …) · dist 파일 ${files}개`,
);
