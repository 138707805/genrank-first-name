/** docs/screenshots/ 의 PNG — prerender.ts 가 dist/screenshots/ 로 복사한다. w·h 는 원본 픽셀(휴대전화는 2배 해상도) */
const SHOTS = {
  'mobile-390-home': { w: 780, h: 1688, alt: '휴대전화 첫 화면 — 이름 입력칸과 업종 고르기, 예시 진단 한 줄 요약', cap: '첫 화면' },
  'mobile-390-result': { w: 780, h: 1688, alt: "휴대전화 진단 결과 — '한빛커피'의 ① 겹침과 ② 닮음, 위쪽에 후보 저장 단추", cap: '진단 결과 ①②' },
  'mobile-390-hub': { w: 780, h: 1688, alt: '휴대전화 저장함 — 저장한 후보 두 개와 비교표, 캘린더 알림 .ics 받기 단추', cap: '저장함 · 비교표 · .ics 알림' },
  'desktop-1280-home': { w: 1280, h: 720, alt: '데스크톱 첫 화면 — 이름 입력칸과 업종 고르기, 예시 진단 한 줄 요약', cap: '첫 화면' },
  'desktop-1280-example': { w: 1280, h: 720, alt: "데스크톱 예시 진단 결과 — '숨고' 탭의 ① 겹침, 8개 업종 1위", cap: '예시 진단 결과' },
  'desktop-1280-hub': { w: 1280, h: 720, alt: '데스크톱 저장함 — 저장한 후보 두 개와 비교표, 캘린더 알림 .ics 받기 단추', cap: '저장함 · 비교표 · .ics 알림' },
};
type ShotKey = keyof typeof SHOTS;

function Shots({ keys, eager, label }: { keys: ShotKey[]; eager?: ShotKey; label: string }) {
  return (
    <div className="shots" role="group" aria-label={label} tabIndex={0}>
      {keys.map((k) => {
        const s = SHOTS[k];
        const mobile = k.startsWith('mobile');
        return (
          <figure className={mobile ? 'shot is-mobile' : 'shot'} key={k}>
            <img
              src={`/screenshots/${k}.png`}
              width={s.w}
              height={s.h}
              alt={s.alt}
              loading={k === eager ? undefined : 'lazy'}
              decoding={k === eager ? undefined : 'async'}
            />
            <figcaption>
              <strong>{s.cap}</strong> {mobile ? '390×844 휴대전화 실제 화면' : '1280×720 데스크톱 실제 화면'}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

/** 첫 화면 위쪽에서 저장함·비교표·.ics 알림(#hub)으로 바로 가는 링크 */
export function HubJump() {
  return (
    <p className="hub-jump">
      <a href="#hub">후보 저장함 · 비교표 · 주간 점검 .ics 알림 ↓</a>
    </p>
  );
}

/** '실제 화면' — 휴대전화와 데스크톱에서 찍은 화면 */
export function ScreensSection() {
  return (
    <section className="home-sec" id="screens" aria-labelledby="screens-title">
      <header className="sec-head">
        <p className="kicker">실제 화면</p>
        <h2 className="sec-title" id="screens-title">
          휴대전화와 데스크톱에서 찍은 화면
        </h2>
        <p className="sec-lead">폭 390 휴대전화에서는 발견 카드 3장이 세로로 쌓이고, 폭 1280 데스크톱에서는 3칸으로 나란히 놓입니다. 사진은 옆으로 밀어 봅니다.</p>
      </header>
      <Shots
        label="휴대전화 실제 화면 3장"
        keys={['mobile-390-home', 'mobile-390-result', 'mobile-390-hub']}
        eager="mobile-390-home"
      />
      <Shots label="데스크톱 실제 화면 3장" keys={['desktop-1280-home', 'desktop-1280-example', 'desktop-1280-hub']} />
    </section>
  );
}

/** 정적 HTML의 #hub 안 — 저장함·비교표·.ics 단추가 실제 화면에 있는 모습 */
export function HubShots() {
  return <Shots label="저장함·비교표·알림 실제 화면 2장" keys={['mobile-390-hub', 'desktop-1280-hub']} />;
}
