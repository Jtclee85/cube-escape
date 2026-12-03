import { navigate } from '../lib/router'

export default function Home() {
  return (
    <div className="page home">
      <header className="hero">
        <h1>Cube Escape</h1>
        <p className="sub">쌓기나무 탈출 — 두 방향에서 본 모양으로 입체를 만들어 게이트를 통과하세요!</p>
      </header>
      <div className="home-cards">
        <button className="home-card student" onClick={() => navigate('/join')} data-testid="go-join">
          <span className="big-emoji" aria-hidden>
            🧒
          </span>
          <strong>학생 — 학급코드로 입장</strong>
          <span>선생님이 알려 준 6자리 코드를 입력해요.</span>
        </button>
        <button className="home-card demo" onClick={() => navigate('/demo')} data-testid="go-demo">
          <span className="big-emoji" aria-hidden>
            🧊
          </span>
          <strong>데모로 해 보기</strong>
          <span>로그인 없이 이 기기에서만 연습해요. 기록은 저장되지 않아요.</span>
        </button>
        <button className="home-card teacher" onClick={() => navigate('/teacher')} data-testid="go-teacher">
          <span className="big-emoji" aria-hidden>
            🧑‍🏫
          </span>
          <strong>교사 로그인</strong>
          <span>학급을 만들고 미션을 배포하고 결과를 봐요.</span>
        </button>
      </div>
      <footer className="home-foot">
        <a
          href="/privacy"
          onClick={(e) => {
            e.preventDefault()
            navigate('/privacy')
          }}
        >
          개인정보 처리 안내(초안)
        </a>
        <span> · 광고·추적 도구를 사용하지 않습니다.</span>
      </footer>
    </div>
  )
}
