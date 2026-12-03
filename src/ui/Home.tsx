import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { navigate } from '../lib/router'
import { CubeMark, HomeArt } from './art'

export const PENDING_CODE_KEY = 'ce.pendingCode'

export function Wordmark({ to = '/' }: { to?: string }) {
  return (
    <button className="wordmark" onClick={() => navigate(to)} aria-label="Cube Escape 처음 화면으로">
      <CubeMark />
      쌓기나무 탈출
    </button>
  )
}

export function Foot() {
  return (
    <footer className="foot">
      <span>광고·추적 도구를 쓰지 않아요. 학생 이름은 묻지 않아요.</span>
      <a
        href="/privacy"
        onClick={(e) => {
          e.preventDefault()
          navigate('/privacy')
        }}
      >
        개인정보 처리 안내 (초안)
      </a>
    </footer>
  )
}

export default function Home() {
  const [code, setCode] = useState('')
  return (
    <div className="playfield">
      <div className="playfield-inner">
        <div className="topline">
          <Wordmark />
        </div>
        <main className="home">
          <div>
            <h1>쌓기나무 탈출</h1>
            <p className="lede">뒤와 왼쪽에서 구멍 뚫린 판이 다가와요. 두 구멍에 딱 맞게 쌓아서 빠져나가요!</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const c = code.replace(/[\s-]/g, '')
                if (c) sessionStorage.setItem(PENDING_CODE_KEY, c)
                navigate('/join')
              }}
            >
              <label className="code-label" htmlFor="home-code">
                선생님이 알려 준 학급코드 6자리
              </label>
              <div className="code-entry">
                <input
                  id="home-code"
                  className="code-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 8))}
                  placeholder="ABC234"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={8}
                />
                <button className="go big" data-testid="go-join">
                  입장 <ArrowRight aria-hidden />
                </button>
              </div>
            </form>
            <div className="home-alt">
              <button className="link" onClick={() => navigate('/demo')} data-testid="go-demo">
                코드 없이 연습하기
              </button>
              <button className="link" onClick={() => navigate('/teacher')} data-testid="go-teacher">
                선생님 로그인
              </button>
            </div>
          </div>
          <HomeArt className="home-art" />
        </main>
        <Foot />
      </div>
    </div>
  )
}
