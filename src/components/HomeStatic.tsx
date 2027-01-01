import { SNAPSHOT } from '../lib/catalog';
import { T } from '../lib/copy';
import { Footer, Header, SyncNote } from './Chrome';
import { ExamplePanelStatic, ExampleTeaser } from './ExamplePanel';
import { HomeMap } from './HomeMap';
import { InsightStrip } from './Insights';
import { RevisitHubStatic } from './RevisitHub';
import { HubJump, ScreensSection } from './Screens';

/**
 * 첫 화면(결과 없음)의 정적 HTML — 빌드 때 renderToStaticMarkup 으로 dist/index.html 의 #root 에 들어간다.
 * 자바스크립트가 오기 전에도 예시 진단 결과(①~④)·의외의 발견 3·저장/비교/알림 안내가 첫 HTML에 그대로 있다.
 */
export function HomeStatic() {
  return (
    <div className="page">
      <Header />
      <main className="main">
        <section className="hero">
          <h1 className="hero-title">{T.H1}</h1>
          <p className="hero-lead">{T.LEAD}</p>
          <HubJump />
        </section>

        <form className="form" action="/" method="get" role="search" aria-label="이름 진단">
          <div className="field">
            <label className="label" htmlFor="q">
              {T.NAME_LABEL}
            </label>
            <input
              className="name-input"
              id="q"
              name="q"
              type="text"
              placeholder={T.NAME_PLACEHOLDER}
              autoComplete="off"
              maxLength={30}
              minLength={2}
              required
            />
            <p className="hint">{T.NAME_HINT}</p>
          </div>
          <noscript>
            <p className="hint">업종을 고르는 칸은 자바스크립트가 켜졌을 때 보입니다.</p>
          </noscript>
          <button className="submit" type="submit">
            {T.SUBMIT}
          </button>
          <p className="measure">{T.MEASURE_LINE}</p>
        </form>

        <ExampleTeaser />
        <InsightStrip />
        <ExamplePanelStatic />
        <RevisitHubStatic weekStart={SNAPSHOT.meta.week_start} />
        <ScreensSection />
        <HomeMap />
        <SyncNote />
      </main>
      <Footer />
    </div>
  );
}
