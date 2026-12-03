import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addCube, createBoard, redo, removeTop, resetBoard, undo, type BoardState } from '../core/board'
import {
  ANIMATION_MS,
  finishAnimation,
  initialGame,
  isExpired,
  receiveJudgement,
  remainingMs,
  retry,
  startGame,
  submit,
  type GameState,
  type GameTiming,
  type SubmitReason,
} from '../core/game'
import { cubesCausingExtra, explainDirection, judge, type JudgeResult } from '../core/judge'
import { projectBack, projectLeft } from '../core/projection'
import { countCubes, heightsToCubes } from '../core/structure'
import type { Heights, Target } from '../core/types'
import type { CameraCommand, EditMode } from '../three/Scene'
import { Legend, MaskGrid } from './TargetView'

const Scene = lazy(() => import('../three/Scene'))

export interface RemoteVerdict {
  /** 서버가 판정한 성공 여부 (학급 모드에서는 이것만 신뢰) */
  success: boolean
  timedOut: boolean
}

export interface GameScreenProps {
  target: Target
  timeLimitSec: number | null
  showHint: boolean
  title: string
  badge?: ReactNode
  now: () => number
  /** 진행 시작. 학급 모드는 서버가 시작·마감 시각을 정한다. */
  start: () => Promise<GameTiming>
  /** 학급 모드: 서버 판정. 없으면 로컬 판정(데모). */
  judgeRemote?: (snapshot: Heights, reason: SubmitReason) => Promise<RemoteVerdict>
  onExit: () => void
  exitLabel?: string
  onNext?: () => void
  nextLabel?: string
  /** 새로고침 후 진행 중인 시도를 이어서 할 때 */
  autoStart?: boolean
  /** 새로고침에도 보드를 유지할 sessionStorage 키 */
  persistKey?: string
}

function loadHeights(key: string | undefined, target: Target): Heights | null {
  if (!key) return null
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (
      Array.isArray(v) &&
      v.length === target.size.d &&
      v.every((r: unknown) => Array.isArray(r) && r.length === target.size.w && r.every((n) => Number.isInteger(n) && n >= 0 && n <= target.size.h))
    )
      return v
  } catch {
    /* 무시 */
  }
  return null
}

export default function GameScreen(props: GameScreenProps) {
  const { target, now } = props
  const size = target.size
  const [board, setBoard] = useState<BoardState>(() => {
    const b = createBoard(size)
    const saved = loadHeights(props.persistKey, target)
    return saved ? { ...b, heights: saved } : b
  })
  const [game, setGame] = useState<GameState>(initialGame)
  const [mode, setMode] = useState<EditMode>('add')
  const [cam, setCam] = useState<CameraCommand | null>(null)
  const [tick, setTick] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [hintOn, setHintOn] = useState(true)
  const gameRef = useRef(game)
  gameRef.current = game
  const boardRef = useRef(board)
  boardRef.current = board
  const localResult = useRef<JudgeResult | null>(null)

  useEffect(() => {
    if (props.persistKey) sessionStorage.setItem(props.persistKey, JSON.stringify(board.heights))
  }, [board.heights, props.persistKey])

  const camera = (c: Omit<CameraCommand, 'nonce'>) => setCam({ ...c, nonce: Math.random() })

  const doStart = useCallback(async () => {
    setStarting(true)
    setError(null)
    try {
      const timing = await props.start()
      setGame((g) => startGame(g, timing))
    } catch (e) {
      setError(e instanceof Error ? e.message : '시작하지 못했어요.')
    } finally {
      setStarting(false)
    }
  }, [props])

  useEffect(() => {
    if (props.autoStart) void doStart()
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const runJudge = useCallback(
    async (snapshot: Heights, reason: SubmitReason) => {
      const local = judge(heightsToCubes(snapshot), target)
      localResult.current = local
      if (!props.judgeRemote) {
        setGame((g) => receiveJudgement(g, local, now()))
        return
      }
      setError(null)
      let lastErr: unknown
      for (let i = 0; i < 3; i++) {
        try {
          const v = await props.judgeRemote(snapshot, reason)
          // 서버 판정을 그대로 따른다. 세부 차이는 같은 규칙의 로컬 계산으로 보여 준다.
          setGame((g) => receiveJudgement(g, { ...local, success: v.success }, now(), v.timedOut))
          return
        } catch (e) {
          lastErr = e
          await new Promise((r) => setTimeout(r, 600 * (i + 1)))
        }
      }
      setError(
        (lastErr instanceof Error ? lastErr.message : '통신 오류') +
          ' — 제출이 서버에 확인되지 않았어요. 아래 버튼으로 같은 구조물을 다시 보내세요. (마감 후 3초가 지나면 시간 초과로 기록됩니다)',
      )
    },
    [props, target, now],
  )

  const doSubmit = useCallback(
    (reason: SubmitReason) => {
      const g = gameRef.current
      if (g.phase !== 'playing') return
      const next = submit(g, boardRef.current.heights, reason, now())
      setGame(next)
      gameRef.current = next
      void runJudge(next.snapshot!, reason)
    },
    [now, runJudge],
  )

  // 경과 시간 기반 타이머 (탭이 숨겨져도 마감 시각은 바뀌지 않음)
  useEffect(() => {
    const id = setInterval(() => {
      setTick((t) => t + 1)
      const g = gameRef.current
      if (isExpired(g, now())) doSubmit('deadline')
      if (g.phase === 'animating' && g.animStartedAt !== null && now() - g.animStartedAt >= ANIMATION_MS) {
        setGame((s) => finishAnimation(s))
      }
    }, 100)
    return () => clearInterval(id)
  }, [doSubmit, now])

  const editable = game.phase === 'playing'
  const onColumn = (x: number, z: number) => {
    if (!editable) return
    const r = mode === 'add' ? addCube(board, x, z) : removeTop(board, x, z)
    if (r.ok) {
      setBoard(r.state)
      setMessage(null)
    } else setMessage(r.reason === 'full' ? `최대 ${size.h}층까지 쌓을 수 있어요.` : r.reason === 'empty' ? '뺄 큐브가 없어요.' : null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (gameRef.current.phase !== 'playing') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        setBoard((b) => (e.shiftKey ? redo(b) : undo(b)))
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        setBoard((b) => redo(b))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const shown = game.snapshot ?? board.heights
  const cubes = useMemo(() => heightsToCubes(shown), [shown])
  const curBack = useMemo(() => projectBack(cubes, size), [cubes, size])
  const curLeft = useMemo(() => projectLeft(cubes, size), [cubes, size])
  const result = game.phase === 'result' || game.phase === 'animating' ? game.result : null
  const culprits = useMemo(
    () => ({
      back: result && !result.back.ok ? cubesCausingExtra(cubes, 'back', result.back.extra) : [],
      left: result && !result.left.ok ? cubesCausingExtra(cubes, 'left', result.left.extra) : [],
    }),
    [result, cubes],
  )

  const t = now()
  void tick
  const remain = remainingMs(game.timing, t)
  const limitMs = props.timeLimitSec ? props.timeLimitSec * 1000 : null
  const hintVisible = props.showHint && hintOn && game.phase === 'playing'
  const showDiff = game.phase === 'result' && result && !game.timedOut
  const success = game.phase === 'result' && !!result?.success && !game.timedOut

  return (
    <div className="game" data-phase={game.phase}>
      <header className="game-top">
        <div className="title">
          <h1>{props.title}</h1>
          {props.badge}
        </div>
        <div className="stats">
          <div className={`timer ${remain !== null && remain < 10000 ? 'urgent' : ''}`} data-testid="timer" aria-live="off">
            {limitMs === null ? (
              <span>시간 제한 없음 (연습)</span>
            ) : (
              <>
                <span className="label">남은 시간</span>
                <strong>{remain === null ? props.timeLimitSec : Math.ceil(remain / 1000)}초</strong>
                <span className="bar" aria-hidden>
                  <span style={{ width: `${remain === null ? 100 : (remain / limitMs) * 100}%` }} />
                </span>
              </>
            )}
          </div>
          <div className="count" data-testid="cube-count">
            사용 큐브 <strong>{countCubes(shown)}</strong>개
          </div>
        </div>
      </header>

      <div className="game-body">
        <aside className="targets">
          <div className="target-pair">
            <MaskGrid
              dir="back"
              target={target.back}
              current={hintVisible ? curBack : null}
              extra={showDiff ? result!.back.extra : []}
              missing={showDiff ? result!.back.missing : []}
              title="뒤 게이트 구멍"
              testId="target-back"
            />
            {hintVisible && <MaskGrid dir="back" target={curBack} title="지금 뒤 모양" compact testId="current-back" />}
          </div>
          <div className="target-pair">
            <MaskGrid
              dir="left"
              target={target.left}
              current={hintVisible ? curLeft : null}
              extra={showDiff ? result!.left.extra : []}
              missing={showDiff ? result!.left.missing : []}
              title="왼쪽 게이트 구멍"
              testId="target-left"
            />
            {hintVisible && <MaskGrid dir="left" target={curLeft} title="지금 왼쪽 모양" compact testId="current-left" />}
          </div>
          <Legend showResult={!!showDiff} />
          <p className="small">각 그림은 그 게이트 쪽에 서서 바라본 모습이에요. ‘뒤 보기’·‘왼쪽 보기’ 화면과 같아요.</p>
          <ColumnPad heights={shown} size={size} editable={editable} mode={mode} onColumn={onColumn} />
          {props.showHint && game.phase === 'playing' && (
            <label className="toggle">
              <input type="checkbox" checked={hintOn} onChange={(e) => setHintOn(e.target.checked)} /> 지금 내 모양 보기
            </label>
          )}
        </aside>

        <main className="stage">
          <Suspense fallback={<div className="loading">3D 화면을 불러오는 중…</div>}>
            <Scene
              size={size}
              heights={shown}
              back={target.back}
              left={target.left}
              game={game}
              now={now}
              mode={mode}
              editable={editable}
              culprits={culprits}
              onColumn={onColumn}
              camera={cam}
            />
          </Suspense>
          <div className="view-buttons" role="group" aria-label="시점">
            <button onClick={() => camera({ kind: 'view', view: 'home' })}>기본 시점</button>
            <button onClick={() => camera({ kind: 'view', view: 'back' })} data-testid="view-back">
              뒤 보기
            </button>
            <button onClick={() => camera({ kind: 'view', view: 'left' })} data-testid="view-left">
              왼쪽 보기
            </button>
            <button onClick={() => camera({ kind: 'view', view: 'top' })}>위 보기</button>
          </div>
          <div className="cam-buttons" role="group" aria-label="카메라">
            <button aria-label="왼쪽으로 돌리기" onClick={() => camera({ kind: 'rotate', amount: -Math.PI / 4 })}>
              ⟲
            </button>
            <button aria-label="오른쪽으로 돌리기" onClick={() => camera({ kind: 'rotate', amount: Math.PI / 4 })}>
              ⟳
            </button>
            <button aria-label="확대" onClick={() => camera({ kind: 'zoom', amount: 0.8 })}>
              ＋
            </button>
            <button aria-label="축소" onClick={() => camera({ kind: 'zoom', amount: 1.25 })}>
              －
            </button>
          </div>
          {message && (
            <div className="toast" role="status">
              {message}
            </div>
          )}

          {game.phase === 'ready' && (
            <div className="overlay">
              <div className="card">
                <h2>미션 준비</h2>
                <p>
                  뒤와 왼쪽에서 게이트가 다가와요. 두 구멍 모양에 <b>정확히</b> 맞는 구조물을 쌓으세요.
                </p>
                <ul className="small">
                  <li>너무 작아도 실패! 구멍을 빈틈없이 채워야 해요.</li>
                  <li>큐브 개수는 상관없어요. 두 방향에서 본 모양만 맞으면 돼요.</li>
                  {limitMs !== null && <li>제한 시간 {props.timeLimitSec}초. 다 됐으면 ‘완성!’을 눌러 먼저 낼 수 있어요.</li>}
                </ul>
                {error && <p className="error">{error}</p>}
                <button className="primary big" onClick={doStart} disabled={starting} data-testid="start">
                  {starting ? '준비 중…' : '시작!'}
                </button>
              </div>
            </div>
          )}
          {game.phase === 'judging' && (
            <div className="overlay light">
              <div className="card">
                <h2>판정 중…</h2>
                {error && (
                  <>
                    <p className="error">{error}</p>
                    <button className="primary" onClick={() => void runJudge(game.snapshot!, game.submitReason ?? 'early')}>
                      다시 보내기
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {game.phase === 'result' && (
        <section className={`result ${success ? 'ok' : 'fail'}`} data-testid="result" aria-live="polite">
          <h2>{success ? '🎉 탈출 성공! 두 게이트를 모두 통과했어요.' : game.timedOut ? '⏰ 시간 초과' : '💥 실패 — 게이트에 걸렸어요'}</h2>
          {game.timedOut ? (
            <p>마감 시각 안에 제출이 서버에 도착하지 않아 시간 초과로 기록됐어요.</p>
          ) : (
            result && (
              <ul className="explain">
                {[...explainDirection(result.back, size), ...explainDirection(result.left, size)].map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )
          )}
          {!success && !game.timedOut && <p className="small">빨간 ✕ 큐브와 목표 그림의 ✕·○ 칸을 확인한 뒤 다시 도전해 보세요.</p>}
          <div className="row">
            {!success && (
              <button
                className="primary big"
                onClick={() => {
                  setGame((g) => retry(g))
                  setError(null)
                }}
                data-testid="retry"
              >
                다시 도전
              </button>
            )}
            {props.onNext && (
              <button className={success ? 'primary big' : 'big'} onClick={props.onNext} data-testid="next">
                {props.nextLabel ?? '다음 문제'}
              </button>
            )}
            <button className="big" onClick={props.onExit}>
              {props.exitLabel ?? '나가기'}
            </button>
          </div>
        </section>
      )}

      <footer className="toolbar" aria-label="조작">
        <div className="seg" role="radiogroup" aria-label="조작 모드">
          {(
            [
              ['add', '＋ 쌓기'],
              ['remove', '－ 빼기'],
              ['camera', '✋ 화면 돌리기'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              className={mode === m ? 'on' : ''}
              onClick={() => setMode(m)}
              data-testid={`mode-${m}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="seg">
          <button onClick={() => setBoard(undo(board))} disabled={!editable || !board.past.length} data-testid="undo">
            ↶ 실행 취소
          </button>
          <button onClick={() => setBoard(redo(board))} disabled={!editable || !board.future.length} data-testid="redo">
            ↷ 다시 실행
          </button>
          <button
            onClick={() => {
              if (confirm('모든 큐브를 지울까요? (실행 취소로 되돌릴 수 있어요)')) setBoard(resetBoard(board))
            }}
            disabled={!editable}
            data-testid="reset"
          >
            ⟲ 전체 초기화
          </button>
        </div>
        <button className="primary big submit" onClick={() => doSubmit('early')} disabled={!editable} data-testid="submit">
          완성!
        </button>
      </footer>
      <p className="mode-help small">
        {mode === 'add' && '쌓기: 바닥 칸이나 기둥을 누르면 그 기둥 맨 위에 1개를 올려요.'}
        {mode === 'remove' && '빼기: 기둥을 누르면 맨 위 큐브 1개를 빼요.'}
        {mode === 'camera' && '화면 돌리기: 끌어서 돌리고, 두 손가락이나 휠로 확대·축소해요. 이 모드에서는 큐브가 바뀌지 않아요.'}
      </p>
    </div>
  )
}

/**
 * 바닥 칸 버튼 (위에서 내려다본 배치, 키보드·스위치 사용자용 대체 조작).
 * 위쪽 줄 = 뒤(z=0), 왼쪽 열 = 왼쪽(x=0). 숫자는 기둥 높이.
 */
function ColumnPad({
  heights,
  size,
  editable,
  mode,
  onColumn,
}: {
  heights: Heights
  size: Target['size']
  editable: boolean
  mode: EditMode
  onColumn: (x: number, z: number) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <details className="column-pad" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>버튼으로 쌓기 (위에서 본 바닥)</summary>
      <div className="pad-edge" style={{ color: 'var(--back)' }}>
        ▲ 뒤
      </div>
      <div className="row" style={{ alignItems: 'stretch', flexWrap: 'nowrap' }}>
        <div className="pad-edge" style={{ color: 'var(--left)', writingMode: 'vertical-rl', alignSelf: 'center' }}>
          ◀ 왼쪽
        </div>
        <div className="pad" style={{ gridTemplateColumns: `repeat(${size.w}, 1fr)` }} role="grid" aria-label="바닥 칸">
          {heights.map((row, z) =>
            row.map((h, x) => (
              <button
                key={`${x},${z}`}
                disabled={!editable || mode === 'camera'}
                onClick={() => onColumn(x, z)}
                aria-label={`뒤에서 ${z + 1}번째 줄, 왼쪽에서 ${x + 1}번째 칸, 높이 ${h}. ${mode === 'remove' ? '빼기' : '쌓기'}`}
                data-testid={`pad-${x}-${z}`}
              >
                {h}
              </button>
            )),
          )}
        </div>
      </div>
      <div className="pad-edge">▼ 앞</div>
    </details>
  )
}
