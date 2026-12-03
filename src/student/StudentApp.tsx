import { useCallback, useEffect, useRef, useState } from 'react'
import { DIFFICULTIES, isDifficultyId } from '../core/difficulty'
import { HEARTBEAT_INTERVAL_MS } from '../core/policy'
import { heightsToCubes } from '../core/structure'
import GameScreen from '../game/GameScreen'
import { ApiError, classModeStatus, studentApi, type PublicMission, type StudentState } from '../lib/api'
import { navigate } from '../lib/router'

/**
 * 학생 세션은 sessionStorage 에만 둔다: 새로고침에는 유지되고, 탭(브라우저)을 닫으면 사라져
 * 공용 기기에서 다음 사람에게 남지 않는다. URL 에는 어떤 학생 정보도 넣지 않는다.
 */
const KEY = 'ce.student'
interface Session {
  token: string
  alias: string
  className: string
  confirmed: boolean
}
const loadSession = (): Session | null => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
const saveSession = (s: Session | null) => (s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY))

export default function StudentApp() {
  const [session, setSession] = useState<Session | null>(loadSession)
  const [ended, setEnded] = useState<string | null>(null)
  const update = (s: Session | null) => {
    saveSession(s)
    setSession(s)
  }
  const onEnded = useCallback((msg: string) => {
    saveSession(null)
    setSession(null)
    setEnded(msg)
  }, [])

  if (!session) return <JoinForm onJoined={(s) => update({ ...s, confirmed: false })} notice={ended} />
  if (!session.confirmed) return <AliasConfirm session={session} onOk={() => update({ ...session, confirmed: true })} />
  return (
    <Classroom
      session={session}
      onEnded={onEnded}
      onLeave={async () => {
        await studentApi.leave(session.token).catch(() => {})
        update(null)
        navigate('/')
      }}
    />
  )
}

function JoinForm({ onJoined, notice }: { onJoined: (s: Omit<Session, 'confirmed'>) => void; notice: string | null }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  useEffect(() => {
    classModeStatus().then(setStatus)
  }, [])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onJoined(await studentApi.join(code))
    } catch (err) {
      setError(err instanceof Error ? err.message : '입장하지 못했어요.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="page">
      <button className="link" onClick={() => navigate('/')}>
        ← 처음으로
      </button>
      <h1>학급코드로 입장</h1>
      {notice && <p className="notice">{notice}</p>}
      {status === 'not_configured' && (
        <p className="notice" data-testid="class-not-configured">
          이 사이트의 학급 기능이 아직 설정되지 않았어요(서버 설정 필요). 지금은 <b>데모 모드</b>만 이용할 수 있어요.
        </p>
      )}
      {status === 'unreachable' && <p className="notice">학급 서버에 연결할 수 없어요. 잠시 후 다시 시도하세요.</p>}
      <form onSubmit={submit} className="panel">
        <label htmlFor="code">
          선생님이 알려 준 <b>6자리 코드</b>
        </label>
        <div className="row" style={{ marginTop: '0.5rem' }}>
          <input
            id="code"
            className="code-input"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 8))}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={8}
            data-testid="code-input"
          />
          <button className="primary big" disabled={busy || code.replace(/[\s-]/g, '').length !== 6} data-testid="join">
            {busy ? '확인 중…' : '입장'}
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="small">이름·이메일·전화번호 같은 개인정보는 묻지 않아요. 입장하면 자동으로 별칭이 정해져요.</p>
      </form>
    </div>
  )
}

function AliasConfirm({ session, onOk }: { session: Session; onOk: () => void }) {
  return (
    <div className="page">
      <div className="panel" style={{ textAlign: 'center' }}>
        <p>
          <b>{session.className}</b>에 입장했어요.
        </p>
        <p>오늘 나의 별칭은</p>
        <p className="alias" data-testid="alias">
          {session.alias}
        </p>
        <p className="small">선생님 화면에는 이 별칭으로 보여요. 별칭은 자동으로 정해지며 바꿀 수 없어요.</p>
        <button className="primary big" onClick={onOk} data-testid="alias-ok">
          확인
        </button>
      </div>
    </div>
  )
}

function Classroom({ session, onEnded, onLeave }: { session: Session; onEnded: (m: string) => void; onLeave: () => void }) {
  const [state, setState] = useState<StudentState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [playing, setPlaying] = useState<{ mission: PublicMission; resume: boolean } | null>(null)
  const playingRef = useRef(playing)
  playingRef.current = playing

  const refresh = useCallback(async () => {
    try {
      const s = await studentApi.state(session.token)
      setState(s)
      setError(null)
      // 새로고침 직후 진행 중인 시도가 있으면 바로 이어서 한다 (시간은 서버 기준이라 늘어나지 않음)
      if (!playingRef.current && s.mission && s.attempt?.status === 'open') setPlaying({ mission: s.mission, resume: true })
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onEnded(e.message)
      else setError(e instanceof Error ? e.message : '상태를 불러오지 못했어요.')
    }
  }, [session.token, onEnded])

  useEffect(() => {
    void refresh()
    const id = setInterval(refresh, playing ? HEARTBEAT_INTERVAL_MS : 5000)
    const onVis = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [refresh, playing])

  if (playing) {
    const closed = state && state.mission?.id !== playing.mission.id
    return (
      <>
        {closed && (
          <div className="notice floating" role="status">
            선생님이 이 미션을 종료했어요. 지금 제출하면 기록되지 않아요.
          </div>
        )}
        <ClassMission
          mission={playing.mission}
          resume={playing.resume}
          token={session.token}
          alias={session.alias}
          onExit={() => {
            setPlaying(null)
            void refresh()
          }}
        />
      </>
    )
  }

  const m = state?.mission
  return (
    <div className="page">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <span className="badge class">학급 모드</span> <b>{session.className}</b> · 나의 별칭 <b data-testid="lobby-alias">{session.alias}</b>
        </div>
        <button onClick={onLeave}>나가기</button>
      </div>
      {error && <p className="error">{error}</p>}
      {!state ? (
        <p className="loading">불러오는 중…</p>
      ) : !m ? (
        <div className="panel" data-testid="lobby-waiting">
          <h2>대기실</h2>
          <p>선생님이 미션을 시작하면 여기에 나타나요. 잠시 기다려 주세요… ⏳</p>
        </div>
      ) : (
        <div className="panel" data-testid="lobby-mission">
          <h2>미션이 시작됐어요!</h2>
          <p>
            난이도 <b>{isDifficultyId(m.difficulty) ? DIFFICULTIES[m.difficulty].label : m.difficulty}</b> · 보드 {m.target.size.w}×{m.target.size.h}×
            {m.target.size.d} · {m.timeLimitSec ? `제한 시간 ${m.timeLimitSec}초` : '시간 제한 없음'}
          </p>
          <p className="small">
            지금까지 도전 {state.summary.attempts}번 · 성공 {state.summary.successes}번
          </p>
          <button className="primary big" onClick={() => setPlaying({ mission: m, resume: false })} data-testid="enter-mission">
            미션 하러 가기
          </button>
        </div>
      )}
    </div>
  )
}

function ClassMission({
  mission,
  resume,
  token,
  alias,
  onExit,
}: {
  mission: PublicMission
  resume: boolean
  token: string
  alias: string
  onExit: () => void
}) {
  const offset = useRef(0)
  const attemptId = useRef<string | null>(null)
  const now = useCallback(() => Date.now() + offset.current, [])
  return (
    <GameScreen
      target={mission.target}
      timeLimitSec={mission.timeLimitSec}
      showHint={mission.showHint}
      title={`${isDifficultyId(mission.difficulty) ? DIFFICULTIES[mission.difficulty].label : ''} 미션`}
      badge={<span className="badge class">학급 모드 · {alias}</span>}
      now={now}
      persistKey={`ce.board.${mission.id}`}
      start={async () => {
        const t0 = Date.now()
        const r = await studentApi.start(token, mission.id)
        const t1 = Date.now()
        // 서버 시각 보정 (왕복 시간의 절반을 가정)
        offset.current = r.serverNow - (t0 + t1) / 2
        attemptId.current = r.attempt.id
        return { startedAt: r.attempt.startedAt, deadlineAt: r.attempt.deadlineAt }
      }}
      judgeRemote={async (snapshot) => {
        if (!attemptId.current) throw new Error('도전 정보가 없어요.')
        const r = await studentApi.submit(token, attemptId.current, heightsToCubes(snapshot))
        return { success: r.status === 'success', timedOut: r.status === 'timeout' }
      }}
      autoStart={resume}
      onExit={onExit}
      exitLabel="대기실로"
    />
  )
}
