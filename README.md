# 1위의 이름

> AI가 1위라고 부른 635개 업종 이름 사이에, 내 이름을 넣어 보세요.

가게 이름을 짓기 전날 밤, 간판·명함을 발주하기 전 3분 동안 예비 창업자가 자기 이름을 **GenRank.com이 1위라고 부른 635개 업종 이름**과 견줘 보는 도구입니다.

라이브: <https://genrank-first-name.pages.dev>

## 실제 화면

**휴대전화 390×844**

| 첫 화면 | 진단 결과 | 저장함 · 비교표 · .ics 알림 | 예시 결과 탭 |
|---|---|---|---|
| ![첫 화면 — 휴대전화 390×844](docs/screenshots/mobile-390-home.png) | ![진단 결과 — 휴대전화 390×844](docs/screenshots/mobile-390-result.png) | ![저장함·비교표·알림 — 휴대전화 390×844](docs/screenshots/mobile-390-hub.png) | ![예시 결과 탭 — 휴대전화 390×844](docs/screenshots/mobile-390-example.png) |

**데스크톱 1280×720**

| 첫 화면 · 저장함과 비교표 | 진단 결과 · 예시 결과 탭 |
|---|---|
| ![첫 화면 — 데스크톱 1280×720](docs/screenshots/desktop-1280-home.png) | ![진단 결과 — 데스크톱 1280×720](docs/screenshots/desktop-1280-result.png) |
| ![저장함·비교표·알림 — 데스크톱 1280×720](docs/screenshots/desktop-1280-hub.png) | ![예시 결과 탭 — 데스크톱 1280×720](docs/screenshots/desktop-1280-example.png) |

2027-01-01에 v3.0.0 빌드본에서 찍었습니다. 진단 결과 두 장만 2026-12-31 실시간 진단 화면입니다(데스크톱은 1280×800 원본의 위쪽 720px). 전체 페이지(데스크톱): [desktop-1280-home-full.png](docs/screenshots/desktop-1280-home-full.png)

## 빠른 시작 — 실행·빌드·시험·환경변수·배포

요구사항: Node 22 · npm · Python 3(Pillow: og:image PNG)

```bash
npm install
npm run dev            # Vite 개발 서버 — 화면만(/api/diagnose는 아래 wrangler 또는 배포본)
npm test               # vitest 단위 시험 109개 전부(오프라인)
npm run build          # tsc --noEmit → vite build → 정적 페이지·sitemap·홈 정적 HTML → og:image PNG
npx wrangler pages dev dist --ip 127.0.0.1 --binding GENRANK_API_KEY=<발급 키>   # 로컬에서 Pages Function /api/diagnose까지
npx wrangler pages deploy dist --project-name genrank-first-name --branch main   # Cloudflare Pages 배포
```

| 환경변수 | 어디에 두나 | 누가 읽나 |
|---|---|---|
| `GENRANK_API_KEY` (이것 하나뿐) | Cloudflare Pages 프로젝트 시크릿(Production · Preview) | 서버 함수 `functions/api/`(`diagnose.ts` · `sync.ts`)만 |
| 같은 이름, 스냅샷 갱신 때만 | 로컬 환경변수 — `GENRANK_API_KEY=... npm run snapshot` | `scripts/refresh-snapshot.mjs` |

- 키는 브라우저 번들·저장소 파일·화면에 두지 않고, `PUBLIC_` 접두 변수도 없습니다. 시험과 빌드에는 키가 필요 없습니다.
- `npm run build`의 마지막 단계(`scripts/make-og.py`)는 `/usr/share/fonts/pickle-hwp/`의 `NotoSerifCJKkr-Regular.ttf` · `NotoSansCJKkr-Regular.ttf`를 읽습니다. 글꼴이 없으면 이 단계에서 오류로 멈추고, 그 앞 단계의 정적 HTML·sitemap은 `dist/`에 남습니다.

## 링크와 출처

- 이름 지도(통계): <https://genrank-first-name.pages.dev/stats>
- 측정 주 2026-12-27(일) 시작 · 한국어판 · GenRank.com API v2 · 방법론 7.3
- **출처: GenRank.com** · 지도 데이터 © OpenStreetMap contributors (ODbL 1.0) · 낱말 뜻 한국어 위키백과 (CC BY-SA 4.0)

## 첫 화면에 무엇이 있나 (자바스크립트 전 정적 HTML에도 그대로)

`dist/index.html`의 첫 응답(빌드 때 `renderToStaticMarkup`으로 구운 정적 HTML)에는 아래가 **이미 들어 있습니다**. 자바스크립트가 오면 React가 같은 화면을 이어받고, 이름을 넣고 [진단하기]를 누르면 그 자리에서 내 결과로 바뀝니다.

1. **한 줄 예시 진단** — `한빛커피 (카페 및 베이커리)` → ① GenRank 색인에 없음 · 지도 0곳 ② 메가커피 50%(카페 및 베이커리 3위) ③ 4글자 — 1위 이름 635개 중 99개(15.6%) ④ 후보 '한빛'
2. **예시 진단 결과 ①~④ 전체** — 탭 3개: `한빛커피`(색인에 없는 새 이름) · `숨고`(8개 업종 1위) · `메가커피`(지도 10곳 · 3위). 실제 `/entities/search` 응답과 같은 `diagnose()` 코드로 계산하며, GenRank 브랜드·업종 원문 링크를 그대로 답니다.
3. **의외의 발견 3** — 1위 이름 635개에서 바로 센 실숫자와 GenRank 원문 링크
   - 이름에 `커피`가 들어간 1위 이름은 635개 중 **1개**(컴포즈커피). 카페 및 베이커리 1~3위는 컴포즈커피 · 투썸 · 메가커피.
   - 1위 이름의 첫 글자에서 가장 많은 것은 한글이 아니라 영문 **`C` 20개** (`S` 18 · `아` 18).
   - **`숨고` 하나가 8개 업종에서 1위** (2개 이상 업종 1위 이름은 63개, 다음은 유니클로 6개).
4. **다시 올 이유** —
   - **후보 저장함**: 진단 결과의 [☆ 이 후보 저장] → `localStorage`에 최대 8개(로그인 0 · 서버 저장 0)
   - **후보 A vs B 나란히 비교**: 저장한 두 후보의 ①~④를 한 표에서 견줌 (저장 전에는 예시 `한빛커피` vs `숨고`)
   - **다음 주 GenRank 측정 알림**: 측정 주는 일요일 00:00 KST 시작 → 다음 측정 주 `2027-01-03(일)` 09:00 KST 일정을 담은 `.ics` 파일 1클릭 내려받기 + 진단 주소(`/?q=한빛커피&cat=places-cafes`)를 즐겨찾기용으로 안내. 정적 HTML에서는 빌드 때 만든 예시 파일 `/ics/genrank-weekly-2027-01-03.ics`로 가는 내려받기 링크이고, 자바스크립트가 오면 저장한 후보를 담아 브라우저에서 만드는 단추로 바뀝니다.
   - 첫 화면 위쪽 링크 **후보 저장함 · 비교표 · 주간 점검 .ics 알림**이 이 자리(`#hub`)로 바로 갑니다.
5. **실제 화면** — 휴대전화 390×844 3장과 데스크톱 1280×720 3장. 빌드 때 `docs/screenshots/`를 `dist/screenshots/`로 복사해 같은 출처에서 보여 줍니다.

6. **측정 주 자동 동기화 안내** — 맨 아래에 `측정 주 2026-12-27 자동 동기화 · 검색 응답 캐시: 신규/재사용 · 다음 자동 갱신 예정일 2027-01-03(일)`과 상태 주소 `/api/sync` 링크. 진단 결과 아래에는 그 응답의 실제 상태가 같은 모양으로 붙습니다.

## 무엇을 보여 주나

이름 하나를 넣으면 네 가지를 보여 줍니다.

1. **겹침** — `GET /entities/search`로 지금 이름이 GenRank.com 색인에 있는지, 1위 브랜드와 이름이 같은지, 2개 이상 업종에서 1위인 이름인지 확인합니다(예: 숨고는 8개 업종에서 1위). 같은 블록 아래에 **지도에 이미 있는 같은 이름**(OpenStreetMap)을 붙입니다.
2. **닮음** — 두 갈래를 나란히 보여 줍니다. ① 1~3위 이름 1,905개와 견준 자모 편집거리 60% + 같은 글자 40%(`한빛커피` → 메가커피 50%, 카페 및 베이커리 3위, '커피'가 같음). ② **같은 `/entities/search` 응답**이 돌려준 의미 유사(`match.kind=semantic`)·소리 유사(`sound`) 이름과 `match.score`(예: `하늘카페` → 하우리오 카페 62%).
3. **패턴** — 내 이름의 길이·첫 글자·끝 글자·글자 종류가 1위 이름 635개에서 몇 개인지 숫자로 알려 줍니다(`한빛커피` → 4글자 99개(15.6%) · '피'로 끝나는 이름 2개 · '한'으로 시작 6개). 같은 표에 **실시간 검색이 돌려준 이름들의 길이**(예: 20개 평균 6.1글자, 내 이름과 같은 2글자 4개)와 **이름에 든 낱말의 뜻**(한국어 위키백과, `한빛커피` → `커피`)을 더합니다.
4. **다음 행동** — 겹침·업종 공통 낱말·길이·표기 규칙으로 최대 3개의 바꿔 볼 후보를 제안하고, 누르면 새 이름으로 바로 다시 진단합니다.

업종을 고르면 그 업종 1~3위 이름 3개와 1~3위가 함께 쓰는 낱말, 평균 길이를 함께 보여 줍니다. 진단 결과 위에는 [☆ 이 후보 저장]과 [진단 주소 복사]가 있습니다.

검색 색인용 정적 페이지도 있습니다.

- `/stats` — 1위 이름 635개의 길이 분포·첫/끝 글자·여러 업종 1위 통계 (이름 지도)
- `/c/{업종 key}` 635개 — 업종마다 1~3위 이름 3개와 특징 (전체 순위는 GenRank.com으로 링크)
- `/b/{이름 slug}` 547개 — 그 이름이 1위인 업종 목록
- `sitemap.xml` 1,184 URL · `robots.txt` 허용 · 페이지마다 title · meta description · og:image(PNG)

## 외부 공개 데이터 (0원 · 무키 · 서버에서 실시간)

키 없이 실제로 동작하는 공개 데이터 두 곳을 `/api/diagnose` 안에서 GenRank.com 검색과 **동시에** 부릅니다(GenRank 1회 + 지도 1회 + 위키 1회, 같은 주에 이미 찾은 이름이면 GenRank 0회 · 실패해도 나머지 결과는 그대로).

| 데이터 | 무엇을 붙이나 | 약관·출처 | 부르는 법 | 실패 시 |
|---|---|---|---|---|
| **OpenStreetMap Nominatim** | 지도에 이미 있는 같은 이름의 가게 — 이름이 정확히 같은 곳만 세고 최대 10곳까지(주소·업태·지도 링크) | ODbL 1.0 · © OpenStreetMap contributors | `GET nominatim.openstreetmap.org/search?q={이름}&countrycodes=kr&format=jsonv2&addressdetails=1&limit=10` · `User-Agent`에 앱 이름 · **1초 1회 간격** · 24시간 캐시 | "지도 조회 결과 없음/실패" 한 줄, 결과는 그대로 |
| **한국어 위키백과 API** | 이름에 든 낱말의 뜻 — 이름 전체와 앞·뒤 부분 낱말(2글자 이상)을 한 번에 물어, 긴 낱말부터 최대 2개(넘겨주기 따라감 · 30자 미만 문서는 거름) | CC BY-SA 4.0 | `GET ko.wikipedia.org/w/api.php?action=query&titles=…&prop=extracts&exintro=1&explaintext=1&redirects=1` · 7일 캐시 | "위키백과 조회 실패" 한 줄, 결과는 그대로 |

- **키가 필요해 못 쓴 곳(2026-12-31 직접 확인)**: 특허청 KIPRIS Plus 상표 검색(키 없이 `INVALID_REQUEST_PARAMETER_ERROR`), 국립국어원 krdict(한국어기초사전)·우리말샘 OpenAPI(`Unregistered key 020`), 표준국어대사전 웹 API(키 필요). 키를 만들 수 없는 0원 조건이라 위 두 곳으로 갔습니다.
- 서버(Cloudflare Pages Function)에서만 부르고 브라우저는 `/api/diagnose` 한 곳만 봅니다(CSP `connect-src 'self'`). 보내는 값은 입력한 이름 하나이고 개인정보·IP는 어디에도 저장하지 않습니다. 검색 응답 캐시에는 입력한 이름·GenRank 응답·저장 시각만 그 주 끝까지(최대 7일) 남습니다.
- **예시 데이터의 원문**: `data/examples-raw-2026-12-31.json` (GenRank `/entities/search` 응답 원문 + Nominatim + 위키백과 응답 원문) SHA-256 `5f3db1ec8bebc0edce89378640f895eab013ff72476575c44dda0b744ef2a89c`. 앱이 쓰는 축약본은 `src/data/examples.json`(SHA-256 `raw_sha256` 필드에 기록)이고, 예시의 숫자는 이 원문에서 `diagnose()`로 계산합니다.

## 지킨 선

- **업종 전체 순위 목록 페이지를 두지 않습니다.** 업종 페이지에는 1~3위 이름 3개까지만 싣고 "전체 순위는 GenRank.com에서" 링크를 답니다. 스냅샷 JSON을 통째로 내려받는 경로도 없습니다.
- **AI 추천 여부·언급률·인용 출처를 표시하지 않습니다.** `/entities/search` 응답의 `score_summary`는 화면에 쓰지 않습니다(예시 데이터에서도 덜어 냄).
- **GenRank.com API는 서버(Cloudflare Pages Function · 갱신 Worker · GitHub Actions)에서만 부릅니다.** 키는 Cloudflare 시크릿 `GENRANK_API_KEY`에서만 읽고 브라우저 번들·응답·오류 메시지에 넣지 않습니다. `PUBLIC_` 접두 변수도 쓰지 않습니다.
- **GenRank 검색은 이름당 측정 주 1회**(`/entities/search`)입니다. 같은 주에 같은 이름은 캐시를 다시 써서 0회이고, 새 측정 주 확인(`/runs`)은 6시간에 1회입니다. 업종 찾기·글자 닮음·패턴·통계는 스냅샷 로컬 계산이라 API 0회이고, 같은 응답을 의미·소리 유사와 실시간 검색 길이에도 씁니다. IP당 분 30회 제한을 우리 쪽에서 먼저 걸고(GenRank 한도와 같음), 429를 만나면 `Retry-After`만큼(최대 6초) 기다려 1회만 다시 부르고, 그래도 안 되면 스냅샷만으로 결과를 보여 주며 화면에 알립니다.
- **모든 데이터 옆에 측정 주와 출처를 적습니다.** 화면 끝에 `출처: GenRank.com`, 지도에는 `© OpenStreetMap contributors (ODbL 1.0)`, 위키백과에는 `CC BY-SA 4.0`, 페이지마다 `측정 주 2026-12-27(일) 시작 · 한국어판 · 방법론 7.3`.
- 이 결과는 이름 **표기**를 견줘 본 것이며 상표 등록·권리 침해를 판단하지 않습니다. 지도 결과는 OpenStreetMap 기여자가 등록한 곳만 담습니다.
- 저장함·비교·캘린더 알림은 브라우저 안에서만 돕니다(`localStorage` + Blob `.ics`). 정적 HTML의 예시 `.ics`만 빌드 때 만든 파일입니다. 계정·로그인·쿠키·광고·제휴 0, 개인정보를 받지 않습니다.

## GenRank.com 연결 — 측정 주 자동 갱신

GenRank.com이 새 측정 주를 내면 사람이 손대지 않아도 진단이 새 주로 넘어갑니다. 지금 상태는 <https://genrank-first-name.pages.dev/api/sync>에서 JSON으로 볼 수 있습니다.

| 단계 | 무엇을 하나 | 어디에서 |
|---|---|---|
| ① 감지 | 진단 요청이 오면 `GET /runs`로 완료된 최신 측정 주를 확인합니다. 결과는 **6시간** 캐시합니다. | `checkWeekSync` · `/api/diagnose` |
| ② 캐시 무효화 | 검색 캐시 키가 `search:v1:<측정 주>:<이름>`이라, 새 주를 감지한 순간부터 이전 주 응답을 쓰지 않습니다. 갱신이 끝나면 이전 주 키를 지웁니다. | `getCachedSearch` · `putCachedSearch` |
| ③ 스냅샷 갱신 | `GET /categories` → 검증(개수 일치 · 1~3위 보유 업종 500개 이상 · 1위 고유 이름 500개 이상) → Cloudflare KV에 저장합니다. | GitHub Actions(**매주 일요일 00:05 KST**) → Worker `POST /run`(GitHub OIDC 검증) → KV · ①에서 새 주를 본 진단 요청 |
| ④ 사용 | 다음 진단 요청부터 KV의 새 스냅샷으로 통계·색인을 다시 만들어 계산합니다(다른 지역 서버는 보통 1~2분 안). | `activateSnapshot` |
| ⑤ 폴백 | 어느 단계든 실패하면 **이전 주 스냅샷을 그대로** 쓰고 진단은 200으로 답합니다. 실패 이유는 `/api/sync`의 `lastRefresh.lastError`에 남습니다. | `fallback_previous_week` · `check_failed` |

- **검색은 이름당 측정 주 1회** — 같은 주에 같은 이름을 다시 진단하면 저장한 응답을 재사용해 `/entities/search`를 부르지 않습니다(적중 시 0회). 오류·한도 응답은 저장하지 않습니다.
- **응답에서 확인하기** — `/api/diagnose` JSON의 `sync` · `cache`, 헤더 `X-GenRank-Week` · `X-GenRank-Sync` · `X-GenRank-Cache`(`hit`/`miss`/`bypass`) · `X-GenRank-Next-Refresh`. 화면에는 결과 맨 아래 한 줄로 나옵니다.
- **일요일 00:05에 새 주 측정이 아직 끝나지 않았다면** 이전 주를 유지하고, 측정이 끝난 뒤 6시간 안의 진단 요청이 ①~③을 이어서 합니다.
- **GitHub Actions**(`.github/workflows/weekly-snapshot.yml`, 매주 일요일 00:05 KST + 수동 실행)는 두 일을 차례로 합니다.
  1. **라이브 KV 갱신 — 저장소 시크릿 없이 동작합니다.** GitHub가 실행마다 발급하는 OIDC 토큰으로 Worker `POST /run`을 부르고, Worker가 자기 시크릿으로 `/runs` · `/categories`를 읽어 KV를 바꿉니다.
  2. **저장소 스냅샷 파일 커밋 — 선택입니다.** 저장소 시크릿 `GENRANK_API_KEY`를 둔 경우에만 `npm run snapshot` → `tsc` → `npm test`를 돌리고, 모두 통과하면 커밋합니다. 없으면 이 단계를 건너뛰고 정상 종료합니다. 시험이 측정 주와 실측 숫자(635 · 547 · 99개 등)를 고정해 두어서 새 주 숫자가 들어오면 여기서 멈추고, 사람이 정적 페이지 문구와 숫자를 확인한 뒤 커밋·배포합니다.
- GitHub 예약 실행은 몇 분 늦을 수 있고, 공개 저장소에 60일 동안 활동이 없으면 GitHub가 예약을 끕니다. 그때도 ①의 진단 요청이 새 주를 보고 갱신합니다.
- **정적 페이지**(첫 화면 · `/stats` · `/c` · `/b`)는 배포할 때의 측정 주를 보여 줍니다. 진단 결과는 응답의 측정 주를 따릅니다.
- **시크릿은 `GENRANK_API_KEY` 하나**이고 Cloudflare(Pages · Worker)에만 있으면 됩니다. `GENRANK_KV`는 비밀값이 아니라 KV 바인딩 이름이고, KV가 없거나 오류면 서버 인스턴스 메모리로 대신합니다.
- `/api/sync`의 `refresh.worker`는 갱신 Worker 주소, `refresh.trigger`는 부르는 방법(`GitHub OIDC → POST /run`)입니다.

갱신 Worker 배포(`worker/week-sync/`):

```bash
npx wrangler secret put GENRANK_API_KEY --config worker/week-sync/wrangler.toml
npx wrangler deploy --config worker/week-sync/wrangler.toml
```

- **cron trigger는 `wrangler.toml`에 넣지 않았습니다.** Workers Free는 cron trigger가 계정 전체에 5개까지라, 같은 시각에 GitHub Actions가 `POST /run`을 부릅니다. `scheduled` 핸들러는 남겨 두었습니다.
- **`POST /run`은 두 가지만 허용합니다.** ① 이 저장소 `main` 브랜치 워크플로의 GitHub OIDC 토큰(RS256 서명 · `iss` · `aud=genrank-week-sync` · `repository` · `ref` · 만료를 모두 확인) ② `Authorization: Bearer <GENRANK_API_KEY>`(수동 호출). 나머지는 401, Worker에 키가 없으면 503입니다.
- `GET /`(또는 `/status`)는 누구나 볼 수 있는 상태 JSON입니다.

## 쓴 GenRank.com API 경로

Base URL `https://www.genrank.com/api/v2` · 모두 GET · `Authorization: Bearer <GENRANK_API_KEY>` · `language=ko` 고정.

| 경로 | 언제 | 호출 수 | 쓰는 필드 |
|---|---|---|---|
| `GET /entities/search?q={이름}&language=ko&limit=20` | 진단할 때 (`/api/diagnose`) — 같은 측정 주에 같은 이름이면 캐시 재사용 | 이름당 주 1 (적중 시 0) | `entities[].name·slug·type·categories·match.kind·match.score` → ① 겹침(exact·name·alias), ② 닮음(semantic·sound), ③ 패턴(돌려준 이름들의 길이) |
| `GET /categories?language=ko&limit=1000` | 새 측정 주 스냅샷 자동 갱신 (GitHub Actions → Worker `POST /run` 매주 일 00:05 KST · 새 주를 감지한 진단 요청) | 갱신마다 1 | `categories[].key·name_ko·level·parent_key·leaders[0..2]` |
| `GET /runs?language=ko&weeks=4` | 새 측정 주 자동 감지 (진단 요청, 6시간 캐시) · 자동 갱신 때 측정 주 확정 | 6시간에 1 + 갱신마다 1 | `runs[]` 중 `completed`·`national`·`ko` 최신 `week_start` |

`/categories/{key}/rankings`, `/entities/{id}/overview` 등 다른 경로는 쓰지 않습니다(전체 순위는 GenRank.com 페이지 링크로 안내). 자세한 API 문서: <https://www.genrank.com/api/v2/docs.md>

## 데이터·스냅샷

- `data/categories-ko.json` — `/categories?language=ko&limit=1000` 응답 원본(657개 업종, 그중 leaders 보유 635개). 기록용이며 사이트가 내려받는 경로는 없습니다.
- `data/examples-raw-2026-12-31.json` — 예시 진단에 쓰는 실측 응답 원문(GenRank 검색 · Nominatim · 위키백과). SHA-256은 위 '외부 공개 데이터'에 적었습니다.
- `src/data/examples.json` — 예시 3개의 축약본(검색 엔티티 + 지도·위키 원문). 빌드·서버 번들에 들어갑니다.
- `src/data/snapshot.json` — 앱이 쓰는 축약본(meta + 635개 업종의 leaders 3개: `slug`, `name`). 빌드·서버 번들에 들어갑니다.
- 자동 갱신은 [측정 주 자동 갱신](#genrankcom-연결--측정-주-자동-갱신)에 있습니다. 손으로 할 때: `GENRANK_API_KEY=... npm run snapshot` → `/runs` + `/categories` 2회 호출 → 검증(총 657 · leaders 보유 635 · 1위 고유 이름 547) → 파일 다시 쓰기 → `npm test` → `npm run build` → 배포.
- 통계는 모두 스냅샷에서 계산합니다: 1위 이름 635개(고유 547개), 1~3위 이름 1,905개(고유 1,586개), 2개 이상 업종 1위 이름 63개, 길이 분포, 첫·끝 글자, 글자 종류.

## 실행 방법

명령어와 환경변수는 맨 위 [빠른 시작](#빠른-시작--실행빌드시험환경변수배포)에 있습니다. 여기에는 덧붙일 것만 적습니다.

- `npm run build`가 만드는 것: 정적 1,183쪽 + sitemap + 홈 정적 HTML + `dist/screenshots/` + `dist/ics/` → og:image 1,184장.
- `npm test`는 외부 데이터를 캐시 없이 mock으로 돌립니다.
- 스냅샷만 다시 만들 때(API 호출 0): `node scripts/refresh-snapshot.mjs --from data/categories-ko.json --week 2026-12-27 --methodology 7.3`

## 배포 (Cloudflare Pages)

배포 명령과 시크릿 이름은 맨 위 [빠른 시작](#빠른-시작--실행빌드시험환경변수배포)에 있습니다.

1. 프로젝트 `genrank-first-name` (Production branch `main`), 빌드 `npm run build`, 출력 `dist`.
2. `functions/api/diagnose.ts`가 `/api/diagnose`(GET·POST)로, `functions/api/sync.ts`가 `/api/sync`(GET)로 자동 배포됩니다.
3. KV 바인딩 `GENRANK_KV`는 `wrangler.toml`에 적혀 있어 배포할 때 함께 붙습니다.

## 파일 구조

```
index.html                 Vite 템플릿 (seo:head / seo:body 자리표시자)
functions/api/diagnose.ts   Cloudflare Pages Function → /api/diagnose (GET·POST)
functions/api/sync.ts       Cloudflare Pages Function → /api/sync (GET, 동기화 상태)
worker/week-sync/           갱신 Worker — POST /run(GitHub OIDC 검증) → 스냅샷 갱신 → KV
.github/workflows/          weekly-snapshot.yml — 매주 일 00:05 KST Worker 호출 · (시크릿이 있으면) 저장소 스냅샷 커밋
data/                      categories-ko.json(스냅샷 원본) · examples-raw-2026-12-31.json(예시 원문)
docs/screenshots/          실측 스크린샷 (휴대전화 390×844 · 데스크톱 1280×720)
src/
  App.tsx                   첫 화면: 입력 1개 + 업종 고르기 + 결과 4블록 + 저장 막대 (?q=&cat= 공유·뒤로가기)
  components/               HomeStatic(정적 첫 화면) · ExamplePanel(예시 3탭+한 줄 요약) · Insights(의외의 발견 3)
                            RevisitHub(저장함·비교·.ics) · Screens(실제 화면) · ResultView · CategoryPicker · HomeMap · Chrome
  lib/name.ts               normalize · base · jamo · lev · sim · features
  lib/catalog.ts            스냅샷 로드 · 이름 통계 · 색인 (API 0회) · activateSnapshot(서버에서 새 주로 교체)
  lib/week-sync.ts          새 측정 주 감지 · 스냅샷 갱신·검증 · 이름 검색 주간 캐시 (KV 또는 메모리)
  lib/diagnose.ts           4블록 규칙 + 다음 행동(R1~R4) + 실시간 검색(apiSimilar·apiPattern)
  lib/external.ts           OpenStreetMap Nominatim · 한국어 위키백과 조회 (캐시·간격·시간 제한)
  lib/example.ts            예시 진단 결과 — 실제 응답으로 diagnose() 를 돌린 값
  lib/insights.ts           의외의 발견 3 — 스냅샷에서 바로 센 실숫자
  lib/hub.ts                저장함 · 비교표 · 다음 주 .ics (브라우저 안에서만)
  lib/genrank.ts            /entities/search 호출 (8초 타임아웃, 429 1회 재시도)
  lib/handle.ts             /api/diagnose · /api/sync 처리 (입력 검증·IP당 분 30회 제한·동기화·외부 데이터 동시 조회)
  lib/copy.ts               화면 문구와 문장 만들기
  lib/seo.ts                정적 HTML: 홈(HomeStatic을 문자열로)·/stats · /c · /b · 404 · sitemap
  index.css                 손 CSS (종이 #F6F2EA · 먹 #1B1B18 · 인주 #C2412B)
scripts/
  refresh-snapshot.mjs      주간 스냅샷 갱신
  prerender.ts              빌드 뒤 정적 페이지 1,183쪽 + sitemap + screenshots/ + ics/
  make-og.py                og:image PNG 1,184장 (Pillow)
src/test/                   name · diagnose · handle · week-sync · external · hub · home · quality (109개)
```

## 출처와 라이선스

- 데이터: **GenRank.com API v2** (<https://www.genrank.com>) — 측정 주 2026-12-27(일) 시작, 방법론 7.3. 모든 화면에 `출처: GenRank.com`을 적고, GenRank.com이 이 앱을 보증한다고 암시하지 않습니다. GenRank.com 데이터의 권리는 GenRank.com에 있으며 이 저장소는 데이터 지수를 재배포하지 않습니다.
- 지도: **© OpenStreetMap contributors**, [ODbL 1.0](https://www.openstreetmap.org/copyright). Nominatim은 앱을 알리는 User-Agent, 1초 1회 간격, 캐시로 이용 정책을 지켜 부릅니다.
- 낱말 뜻: **한국어 위키백과** ([CC BY-SA 4.0](https://ko.wikipedia.org/wiki/%EC%9C%84%ED%82%A4%EB%B0%B1%EA%B3%BC:%EC%A0%80%EC%9E%91%EA%B6%8C)). 요약은 첫 두 문장까지, 150자에서 자릅니다.
- 코드: MIT (`LICENSE`).
- AI 도구: 코드·시험·문구 작성에 AI 보조(비서 에이전트)를 썼습니다. 도구 구성은 TypeScript · Vite · React · Cloudflare Pages(Functions) · Pillow · Playwright(스크린샷) 입니다. 숫자와 사실은 GenRank.com API 응답과 공개 API 실측값에서 계산했고 시험(`src/test/`)으로 고정했습니다.
