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
import { DirGlyph } from '../ui/art'
import { Legend, MaskGrid } from './TargetView'
import {
  Box,
  Check,
  Circle,
  Eraser,
  Grid2x2,
  Grid3x3,
  Hand,
  House,
  Infinity as InfinityIcon,
  LogOut,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Shapes,
  SquareDashed,
  Timer,
  TimerOff,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'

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
  /** 모드 안내 (예: 연습 · 기록 안 됨) */
  note?: ReactNode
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
  const hintVisible = props.showHint && hintOn && (game.phase === 'playing' || game.phase === 'ready')
  const showDiff = game.phase === 'result' && !!result && !game.timedOut
  const success = game.phase === 'result' && !!result?.success && !game.timedOut
  const n = countCubes(shown)
  const lines = (dir: 'back' | 'left') => (result ? explainDirection(dir === 'back' ? result.back : result.left, size) : [])

  return (
    <div className="game" data-phase={game.phase}>
      <div className="stage">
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
      </div>

      <div className="hud hud-tl">
        <div className="part title-chip">
          <h1>{props.title}</h1>
          {props.note && <span className="note">{props.note}</span>}
        </div>
        <MaskGrid
          dir="back"
          target={target.back}
          current={hintVisible ? curBack : null}
          extra={showDiff ? result!.back.extra : []}
          missing={showDiff ? result!.back.missing : []}
          title="뒤 게이트"
          testId="target-back"
        />
        <MaskGrid
          dir="left"
          target={target.left}
          current={hintVisible ? curLeft : null}
          extra={showDiff ? result!.left.extra : []}
          missing={showDiff ? result!.left.missing : []}
          title="왼쪽 게이트"
          testId="target-left"
        />
        {(hintVisible || showDiff) && <Legend showResult={showDiff} />}
        {props.showHint && game.phase === 'playing' && (
          <label className="hint-toggle">
            <input type="checkbox" checked={hintOn} onChange={(e) => setHintOn(e.target.checked)} /> 내 모양 겹쳐 보기
          </label>
        )}
        <ColumnPad heights={shown} size={size} editable={editable} mode={mode} onColumn={onColumn} />
      </div>

      <div className={`hud hud-tc part timer ${remain !== null && remain < 10000 ? 'urgent' : ''}`} data-testid="timer" aria-live="off">
        {limitMs === null ? (
          <span className="free">
            <InfinityIcon aria-hidden /> 시간 제한 없음 (연습)
          </span>
        ) : (
          <>
            <span className="label">남은 시간</span>
            <strong>{remain === null ? props.timeLimitSec : Math.ceil(remain / 1000)}초</strong>
            <span className="track" aria-hidden>
              <span className="fill" style={{ width: `${remain === null ? 100 : (remain / limitMs) * 100}%` }} />
            </span>
          </>
        )}
      </div>

      <div className="hud hud-tr">
        <div className="part count" data-testid="cube-count">
          <Box aria-hidden /> <span className="count-label">사용 큐브</span> <strong>{n}</strong>개
        </div>
        <button
          aria-label={props.exitLabel ?? '나가기'}
          title={props.exitLabel ?? '나가기'}
          onClick={() => {
            if (game.phase === 'playing' && !confirm('미션을 그만하고 나갈까요?')) return
            props.onExit()
          }}
        >
          <LogOut aria-hidden />
        </button>
      </div>

      <div className="hud hud-r part cam" role="group" aria-label="카메라">
        <button onClick={() => camera({ kind: 'view', view: 'home' })} aria-label="기본 시점">
          <House aria-hidden />
          기본
        </button>
        <button className="view-back" onClick={() => camera({ kind: 'view', view: 'back' })} aria-label="뒤 보기" data-testid="view-back">
          <DirGlyph dir="back" />뒤
        </button>
        <button className="view-left" onClick={() => camera({ kind: 'view', view: 'left' })} aria-label="왼쪽 보기" data-testid="view-left">
          <DirGlyph dir="left" />
          왼쪽
        </button>
        <button onClick={() => camera({ kind: 'view', view: 'top' })} aria-label="위 보기">
          <Grid2x2 aria-hidden />위
        </button>
        <div className="sep" />
        <div className="pair">
          <button aria-label="왼쪽으로 돌리기" onClick={() => camera({ kind: 'rotate', amount: -Math.PI / 4 })}>
            <RotateCcw aria-hidden />
          </button>
          <button aria-label="오른쪽으로 돌리기" onClick={() => camera({ kind: 'rotate', amount: Math.PI / 4 })}>
            <RotateCw aria-hidden />
          </button>
          <button aria-label="확대" onClick={() => camera({ kind: 'zoom', amount: 0.8 })}>
            <ZoomIn aria-hidden />
          </button>
          <button aria-label="축소" onClick={() => camera({ kind: 'zoom', amount: 1.25 })}>
            <ZoomOut aria-hidden />
          </button>
        </div>
      </div>

      <div className="hud hud-b">
        <div className="part tools" aria-label="조작">
          <div className="switch" role="radiogroup" aria-label="조작 모드">
            {(
              [
                ['add', '쌓기', Plus],
                ['remove', '빼기', Minus],
                ['camera', '돌리기', Hand],
              ] as const
            ).map(([m, label, Icon]) => (
              <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} data-testid={`mode-${m}`}>
                <Icon aria-hidden /> {label}
              </button>
            ))}
          </div>
          <div className="edit">
            <button onClick={() => setBoard(undo(board))} disabled={!editable || !board.past.length} aria-label="실행 취소" data-testid="undo">
              <Undo2 aria-hidden />
              취소
            </button>
            <button onClick={() => setBoard(redo(board))} disabled={!editable || !board.future.length} aria-label="다시 실행" data-testid="redo">
              <Redo2 aria-hidden />
              다시
            </button>
            <button
              onClick={() => {
                if (confirm('모든 큐브를 치울까요? (취소 버튼으로 되돌릴 수 있어요)')) setBoard(resetBoard(board))
              }}
              disabled={!editable || n === 0}
              aria-label="전체 초기화"
              data-testid="reset"
            >
              <Eraser aria-hidden />
              비우기
            </button>
          </div>
        </div>
        <button className="go submit" onClick={() => doSubmit('early')} disabled={!editable} data-testid="submit">
          <Check aria-hidden /> 완성!
        </button>
      </div>

      {editable && (
        <p className="mode-help" aria-live="polite">
          {mode === 'add' && '바닥 칸이나 큐브를 누르면 그 기둥 위에 하나 올라가요'}
          {mode === 'remove' && '큐브를 누르면 그 기둥의 맨 위 하나가 빠져요'}
          {mode === 'camera' && '끌어서 돌리고, 두 손가락이나 휠로 확대해요 · 큐브는 바뀌지 않아요'}
        </p>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}

      {game.phase === 'ready' && (
        <div className="overlay">
          <div className="plate">
            <h2>게이트가 다가와요</h2>
            <ul className="rules">
              <li>
                <span className="rule-icon b">
                  <Shapes aria-hidden />
                </span>
                파란 판과 노란 판의 구멍에 딱 맞게 쌓아요.
              </li>
              <li>
                <span className="rule-icon t">
                  <SquareDashed aria-hidden />
                </span>
                작아도 실패예요. 구멍을 빈틈없이 채워요.
              </li>
              <li>
                <span className="rule-icon w">
                  <Box aria-hidden />
                </span>
                큐브 개수는 상관없어요. 두 방향의 모양만 맞으면 돼요.
              </li>
              {limitMs !== null && (
                <li>
                  <span className="rule-icon b">
                    <Timer aria-hidden />
                  </span>
                  {props.timeLimitSec}초 안에 ‘완성!’을 눌러요. 시간이 다 되면 그대로 판정해요.
                </li>
              )}
            </ul>
            {error && <p className="error">{error}</p>}
            <button className="go" onClick={doStart} disabled={starting} data-testid="start">
              {starting ? '준비 중…' : '시작!'}
            </button>
          </div>
        </div>
      )}
      {game.phase === 'judging' && (
        <div className="overlay light">
          <div className="plate">
            <p className="judging">
              판정 중
              <span className="waiting-dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
            </p>
            {error && (
              <>
                <p className="error">{error}</p>
                <button className="primary" onClick={() => void runJudge(game.snapshot!, game.submitReason ?? 'early')}>
                  같은 모양 다시 보내기
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {game.phase === 'result' && (
        <section className={`result ${success ? 'ok' : 'fail'}`} data-testid="result" aria-live="polite">
          <div className="result-head">
            <span className="seal" aria-hidden>
              {success ? <Check /> : game.timedOut ? <TimerOff /> : <X />}
            </span>
            <div>
              <h2>{success ? '탈출 성공!' : game.timedOut ? '시간 초과' : '아깝다! 이번엔 실패'}</h2>
              <p className="result-sub">
                {success
                  ? `두 게이트를 모두 통과했어요. 큐브 ${n}개로 해냈어요.`
                  : game.timedOut
                    ? '마감 시각 안에 제출이 서버에 닿지 않아 시간 초과로 기록됐어요.'
                    : markText('쌓은 모양은 그대로 있어요. ✕ 칸은 빼고 ○ 칸은 채운 뒤 다시 도전해요.')}
              </p>
            </div>
          </div>
          {!game.timedOut && result && (
            <div className="dir-rows">
              {(['back', 'left'] as const).map((dir) => (
                <div className="dir-row" key={dir}>
                  <span className={`dir-chip ${dir}`}>
                    <DirGlyph dir={dir} />
                    {dir === 'back' ? '뒤' : '왼쪽'}
                  </span>
                  <ul>
                    {lines(dir)
                      .filter((l) => !l.startsWith('  '))
                      .map((l, i) => (
                        <li key={i} className={l.includes('✔') ? 'good' : ''}>
                          {markText(l.trim().replace(/^(뒤|왼쪽) 게이트: /, ''))}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {!game.timedOut && result && !result.success && (
            <details className="result-more">
              <summary>어느 칸인지 글로 보기</summary>
              {(['back', 'left'] as const).map((dir) => (
                <ul key={dir}>
                  {lines(dir)
                    .filter((l) => l.startsWith('  '))
                    .map((l, i) => (
                      <li key={i}>
                        {dir === 'back' ? '뒤' : '왼쪽'} · {markText(l.trim())}
                      </li>
                    ))}
                </ul>
              ))}
            </details>
          )}
          <div className="row">
            {!success && (
              <button
                className="go big"
                onClick={() => {
                  setGame((g) => retry(g))
                  setError(null)
                }}
                data-testid="retry"
              >
                <RotateCcw aria-hidden /> 다시 도전
              </button>
            )}
            {props.onNext && (
              <button className={success ? 'go big' : 'big'} onClick={props.onNext} data-testid="next">
                {props.nextLabel ?? '다음 문제'}
              </button>
            )}
            <button className="big" onClick={props.onExit}>
              {props.exitLabel ?? '나가기'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

/** 판정 문장 속 ✕ · ○ 를 목표 카드와 같은 선 아이콘으로 바꿔 그린다 (글자 기호와 그림 기호가 섞이지 않게) */
function markText(text: string): ReactNode {
  return text.split(/([✕○])/).map((part, i) =>
    part === '✕' ? (
      <X key={i} className="inline-mark extra" aria-label="튀어나온 칸" strokeWidth={3} />
    ) : part === '○' ? (
      <Circle key={i} className="inline-mark missing" aria-label="못 채운 칸" strokeWidth={3} />
    ) : (
      part
    ),
  )
}

/**
 * 버튼으로 쌓기: 위에서 내려다본 바닥 (키보드·스위치 사용자용 대체 조작).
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
  return (
    <details className="column-pad">
      <summary>
        <Grid3x3 aria-hidden /> 버튼으로 쌓기
      </summary>
      <div className="pad-body">
        <div className="pad-edge back" style={{ paddingLeft: 20 }}>
          뒤쪽
        </div>
        <div className="pad-wrap">
          <div className="pad-edge left">왼쪽</div>
          <div className="pad" style={{ gridTemplateColumns: `repeat(${size.w}, 1fr)` }} role="grid" aria-label="바닥 칸 (위에서 본 모습)">
            {heights.map((row, z) =>
              row.map((h, x) => (
                <button
                  key={`${x},${z}`}
                  className={h > 0 ? 'filled' : ''}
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
        <div className="pad-edge" style={{ paddingLeft: 20 }}>
          앞쪽
        </div>
      </div>
    </details>
  )
}
