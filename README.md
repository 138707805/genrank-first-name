# 1위의 이름

> AI가 1위라고 부른 635개 업종 이름 사이에, 내 이름을 넣어 보세요.

가게 이름을 짓기 전날 밤, 간판·명함을 발주하기 전 3분 동안 예비 창업자가 자기 이름을 **GenRank.com이 1위라고 부른 635개 업종 이름**과 견줘 보는 도구입니다.

- 라이브: <https://genrank-first-name.pages.dev>
- 이름 지도(통계): <https://genrank-first-name.pages.dev/stats>
- 측정 주 2026-12-27(일) 시작 · 한국어판 · GenRank.com API v2 · 방법론 7.3
- **출처: GenRank.com**

## 무엇을 보여 주나

이름 하나를 넣으면 네 가지를 보여 줍니다.

1. **겹침** — `GET /entities/search`로 지금 이름이 GenRank.com 색인에 있는지, 1위 브랜드와 이름이 같은지, 2개 이상 업종에서 1위인 이름인지 확인합니다(예: 숨고는 8개 업종에서 1위).
2. **닮음** — 1~3위 이름 1,905개와 견줘 자모 편집거리 60% + 같은 글자 40%로 닮은 이름 5개를 뽑습니다. `한빛커피` → 메가커피 50%(카페 및 베이커리 3위, '커피'가 같음).
3. **패턴** — 내 이름의 길이·첫 글자·끝 글자·글자 종류가 1위 이름 635개에서 몇 개인지 숫자로 알려 줍니다. `한빛커피` → 4글자 99개(15.6%) · '피'로 끝나는 이름 2개(만개의레시피, 컴포즈커피) · '한'으로 시작하는 이름 6개.
4. **다음 행동** — 겹침·업종 공통 낱말·길이·표기 규칙으로 최대 3개의 바꿔 볼 후보를 제안하고, 누르면 새 이름으로 바로 다시 진단합니다.

업종을 고르면 그 업종 1~3위 이름 3개와 1~3위가 함께 쓰는 낱말, 평균 길이를 함께 보여 줍니다.

검색 색인용 정적 페이지도 있습니다.

- `/stats` — 1위 이름 635개의 길이 분포·첫/끝 글자·여러 업종 1위 통계 (이름 지도)
- `/c/{업종 key}` 635개 — 업종마다 1~3위 이름 3개와 특징 (전체 순위는 GenRank.com으로 링크)
- `/b/{이름 slug}` 547개 — 그 이름이 1위인 업종 목록
- `sitemap.xml` 1,184 URL · `robots.txt` 허용 · 페이지마다 title · meta description · og:image(PNG)

## 지킨 선

- **업종 전체 순위 목록 페이지를 두지 않습니다.** 업종 페이지에는 1~3위 이름 3개까지만 싣고 "전체 순위는 GenRank.com에서" 링크를 답니다. 스냅샷 JSON을 통째로 내려받는 경로도 없습니다.
- **AI 추천 여부·언급률·인용 출처를 표시하지 않습니다.** `/entities/search` 응답의 `score_summary`는 화면에 쓰지 않습니다.
- **GenRank.com API는 서버(Cloudflare Pages Function `/api/diagnose`)에서만 부릅니다.** 키는 Cloudflare 시크릿 `GENRANK_API_KEY`에서만 읽고 브라우저 번들·응답·오류 메시지에 넣지 않습니다. `PUBLIC_` 접두 변수도 쓰지 않습니다.
- **호출은 진단 1회당 1회**(`/entities/search`)입니다. 업종 찾기·유사도·패턴·통계는 모두 빌드 때 만든 스냅샷 로컬 계산이라 API 0회입니다. IP당 분 30회 제한을 우리 쪽에서 먼저 걸고(GenRank 한도와 같음), 429를 만나면 `Retry-After`만큼(최대 6초) 기다려 1회만 다시 부르고, 그래도 안 되면 스냅샷만으로 결과를 보여 주며 화면에 알립니다.
- **모든 데이터 옆에 측정 주와 출처를 적습니다.** 화면 끝에 `출처: GenRank.com`, 페이지마다 `측정 주 2026-12-27(일) 시작 · 한국어판 · 방법론 7.3`.
- 이 결과는 이름 **표기**를 견줘 본 것이며 상표 등록·권리 침해를 판단하지 않습니다.
- GenRank.com이 AI 서비스 6곳의 답변에 나온 브랜드를 세어 만든 주간 순위이며 품질이나 판매 순위가 아닙니다.
- 계정·로그인·쿠키·광고·제휴 0, 개인정보를 받지 않습니다.

## 쓴 GenRank.com API 경로

Base URL `https://www.genrank.com/api/v2` · 모두 GET · `Authorization: Bearer <GENRANK_API_KEY>` · `language=ko` 고정.

| 경로 | 언제 | 호출 수 | 쓰는 필드 |
|---|---|---|---|
| `GET /entities/search?q={이름}&language=ko&limit=20` | 진단 1회마다 (`/api/diagnose`) | 1 | `entities[].name·slug·type·categories·match.kind` |
| `GET /categories?language=ko&limit=1000` | 주 1회 스냅샷 갱신 (`npm run snapshot`) | 1 | `categories[].key·name_ko·level·parent_key·leaders[0..2]` |
| `GET /runs?language=ko&weeks=4` | 주 1회 스냅샷 갱신 (측정 주 확정) | 1 | `runs[]` 중 `completed`·`national`·`ko` 최신 `week_start` |

`/categories/{key}/rankings`, `/entities/{id}/overview` 등 다른 경로는 쓰지 않습니다(전체 순위는 GenRank.com 페이지 링크로 안내). 자세한 API 문서: <https://www.genrank.com/api/v2/docs.md>

## 데이터·스냅샷

- `data/categories-ko.json` — `/categories?language=ko&limit=1000` 응답 원본(657개 업종, 그중 leaders 보유 635개). 기록용이며 사이트가 내려받는 경로는 없습니다.
- `src/data/snapshot.json` — 앱이 쓰는 축약본(meta + 635개 업종의 leaders 3개: `slug`, `name`). 빌드·서버 번들에 들어갑니다.
- 갱신: `GENRANK_API_KEY=... npm run snapshot` → `/runs` + `/categories` 2회 호출 → 검증(총 657 · leaders 보유 635 · 1위 고유 이름 547) → 파일 다시 쓰기 → `npm test` → `npm run build` → 배포.
- 통계는 모두 스냅샷에서 계산합니다: 1위 이름 635개(고유 547개), 1~3위 이름 1,905개(고유 1,586개), 2개 이상 업종 1위 이름 63개, 길이 분포, 첫·끝 글자, 글자 종류.

## 실행 방법

Node 22 · npm · Python 3(Pillow: og:image PNG 만들기) 필요.

```bash
npm install
npm test                 # 단위 시험 48개 (오프라인)
npm run build            # tsc → vite build → 정적 1,183쪽 + sitemap → og:image 1,184장
npx wrangler pages dev dist --binding GENRANK_API_KEY=grk_…   # 로컬에서 Pages Function까지
```

- `npm run dev`(Vite)는 화면만 띄웁니다. `/api/diagnose`는 `wrangler pages dev`나 배포본에서 동작합니다.
- 스냅샷만 다시 만들 때(API 호출 0): `node scripts/refresh-snapshot.mjs --from data/categories-ko.json --week 2026-12-27 --methodology 7.3`

## 배포 (Cloudflare Pages)

1. 프로젝트 `genrank-first-name` (Production branch `main`), 빌드 `npm run build`, 출력 `dist`.
2. Secret `GENRANK_API_KEY` = GenRank.com API 키. 소스·저장소·화면에 키를 두지 않습니다.
3. `npx wrangler pages deploy dist --project-name genrank-first-name --branch main`
4. `functions/api/diagnose.ts`가 `/api/diagnose` 로 자동 배포됩니다(GET·POST).

## 파일 구조

```
index.html                 Vite 템플릿 (seo:head / seo:body 자리표시자)
functions/api/diagnose.ts   Cloudflare Pages Function → /api/diagnose (GET·POST)
src/
  App.tsx                   첫 화면: 입력 1개 + 업종 고르기 + 결과 4블록 (?q=&cat= 공유·뒤로가기)
  components/               CategoryPicker(로컬 635개 검색) · ResultView · HomeMap · Chrome
  lib/name.ts               normalize · base · jamo · lev · sim · features
  lib/catalog.ts            스냅샷 로드 · 이름 통계 · 색인 (API 0회)
  lib/diagnose.ts           4블록 규칙 + 다음 행동(R1~R4)
  lib/genrank.ts            /entities/search 호출 (8초 타임아웃, 429 1회 재시도)
  lib/handle.ts             /api/diagnose 처리 (입력 검증·IP당 분 30회 제한)
  lib/copy.ts               화면 문구와 문장 만들기
  lib/seo.ts                정적 HTML: 홈 · /stats · /c · /b · 404 · sitemap
  index.css                 손 CSS (종이 #F6F2EA · 먹 #1B1B18 · 인주 #C2412B)
scripts/
  refresh-snapshot.mjs      주간 스냅샷 갱신
  prerender.ts              빌드 뒤 정적 페이지 1,183쪽 + sitemap
  make-og.py                og:image PNG 1,184장 (Pillow)
src/test/                   name · diagnose · handle · quality (48개)
```

## 출처와 라이선스

- 데이터: **GenRank.com API v2** (<https://www.genrank.com>) — 측정 주 2026-12-27(일) 시작, 방법론 7.3. 모든 화면에 `출처: GenRank.com`을 적고, GenRank.com이 이 앱을 보증한다고 암시하지 않습니다. GenRank.com 데이터의 권리는 GenRank.com에 있으며 이 저장소는 데이터 지수를 재배포하지 않습니다.
- 코드: MIT (`LICENSE`).
- AI 도구: 코드·시험·문구 작성에 AI 보조(비서 에이전트)를 썼습니다. 도구 구성은 TypeScript · Vite · React · Cloudflare Pages(Functions) · Pillow 입니다. 숫자와 사실은 GenRank.com API 응답에서 계산했고 시험(`src/test/`)으로 고정했습니다.
