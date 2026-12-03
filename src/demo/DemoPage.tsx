import { useCallback, useMemo, useState } from 'react'
import { DEFAULT_TIME_LIMIT_SEC, DIFFICULTIES, DIFFICULTY_IDS, type DifficultyId } from '../core/difficulty'
import { generatePuzzle, randomSeed, targetSignature } from '../core/generator'
import GameScreen from '../game/GameScreen'
import { LevelArt } from '../ui/art'
import { Foot, Wordmark } from '../ui/Home'

type DemoMode = 'practice' | 'timed'

/** 레벨 썸네일용 예시 구조 (문제와 무관한 그림) */
const LEVEL_PICS: Record<DifficultyId, number[][]> = {
  tutorial: [
    [1, 2],
    [0, 1],
  ],
  easy: [
    [1, 2, 1],
    [0, 1, 0],
    [0, 1, 0],
  ],
  medium: [
    [2, 3, 1],
    [1, 2, 0],
    [0, 1, 2],
  ],
}

/**
 * 로컬 데모 모드: 외부 서비스 없이 이 브라우저 안에서만 동작한다.
 * 문제 생성·판정이 모두 로컬에서 이루어지며 어떤 기록도 서버로 보내지 않는다.
 */
export default function DemoPage() {
  const params = new URLSearchParams(location.search)
  const initialSeed = Number(params.get('seed')) || null
  const [cfg, setCfg] = useState<{ difficulty: DifficultyId; mode: DemoMode; seed: number } | null>(() => {
    const d = params.get('d')
    if (initialSeed && d && (DIFFICULTY_IDS as string[]).includes(d)) {
      return { difficulty: d as DifficultyId, mode: params.get('m') === 'timed' ? 'timed' : 'practice', seed: initialSeed }
    }
    return null
  })
  const [mode, setMode] = useState<DemoMode>('practice')
  const [recent, setRecent] = useState<string[]>([])
  const [round, setRound] = useState(0)

  const puzzle = useMemo(() => (cfg ? generatePuzzle(cfg.difficulty, cfg.seed, { avoid: recent }) : null), [cfg])
  const now = useCallback(() => Date.now(), [])

  if (!cfg || !puzzle) {
    return (
      <div className="playfield">
        <div className="playfield-inner">
          <div className="topline">
            <Wordmark />
            <div className="switch" role="radiogroup" aria-label="연습 방식">
              <button role="radio" aria-checked={mode === 'practice'} onClick={() => setMode('practice')} data-testid="demo-mode-practice">
                시간 제한 없이
              </button>
              <button role="radio" aria-checked={mode === 'timed'} onClick={() => setMode('timed')} data-testid="demo-mode-timed">
                {DEFAULT_TIME_LIMIT_SEC}초 도전
              </button>
            </div>
          </div>
          <main>
            <h1 className="page-title">연습장</h1>
            <p className="page-lede">이 기기 안에서만 풀어요. 기록은 어디에도 저장되지 않아요.</p>
            <div className="levels">
              {DIFFICULTY_IDS.map((id) => {
                const d = DIFFICULTIES[id]
                return (
                  <button key={id} className="level" onClick={() => setCfg({ difficulty: id, mode, seed: randomSeed() })} data-testid={`demo-${id}-${mode}`}>
                    <LevelArt className="level-art" heights={LEVEL_PICS[id]} />
                    <strong>{d.label}</strong>
                    <span>{d.description}</span>
                  </button>
                )
              })}
            </div>
          </main>
          <Foot />
        </div>
      </div>
    )
  }

  const timeLimit = cfg.mode === 'timed' ? DEFAULT_TIME_LIMIT_SEC : null
  return (
    <GameScreen
      key={`${cfg.seed}-${round}`}
      target={puzzle.target}
      timeLimitSec={timeLimit}
      showHint={DIFFICULTIES[cfg.difficulty].defaultHint}
      title={DIFFICULTIES[cfg.difficulty].label}
      note={<span title={`문제 번호 ${cfg.seed}`}>데모 · 저장 안 됨</span>}
      now={now}
      start={async () => {
        const t = Date.now()
        return { startedAt: t, deadlineAt: timeLimit ? t + timeLimit * 1000 : null }
      }}
      onExit={() => setCfg(null)}
      exitLabel="난이도 다시 고르기"
      onNext={() => {
        setRecent((r) => [...r.slice(-20), targetSignature(puzzle.target)])
        setCfg({ ...cfg, seed: randomSeed() })
        setRound((n) => n + 1)
      }}
    />
  )
}
