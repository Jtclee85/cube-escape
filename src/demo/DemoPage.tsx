import { useCallback, useMemo, useState } from 'react'
import { DEFAULT_TIME_LIMIT_SEC, DIFFICULTIES, DIFFICULTY_IDS, type DifficultyId } from '../core/difficulty'
import { generatePuzzle, randomSeed, targetSignature } from '../core/generator'
import GameScreen from '../game/GameScreen'
import { navigate } from '../lib/router'

type DemoMode = 'practice' | 'timed'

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
  const [recent, setRecent] = useState<string[]>([])
  const [round, setRound] = useState(0)

  const puzzle = useMemo(() => (cfg ? generatePuzzle(cfg.difficulty, cfg.seed, { avoid: recent }) : null), [cfg])
  const now = useCallback(() => Date.now(), [])

  if (!cfg || !puzzle) {
    return (
      <div className="page demo-setup">
        <button className="link" onClick={() => navigate('/')}>
          ← 처음으로
        </button>
        <h1>데모 모드</h1>
        <p className="notice">이 모드는 이 기기 안에서만 동작하며 기록이 저장되지 않아요. 학급 미션은 ‘학생 — 학급코드로 입장’을 이용하세요.</p>
        <DemoChooser onPick={(difficulty, mode) => setCfg({ difficulty, mode, seed: randomSeed() })} />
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
      title={`${DIFFICULTIES[cfg.difficulty].label} · ${cfg.mode === 'timed' ? '시간 제한 미션' : '연습'}`}
      badge={
        <span className="badge demo" title={`문제 번호(seed) ${cfg.seed}`}>
          데모 · 저장 안 됨
        </span>
      }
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

function DemoChooser({ onPick }: { onPick: (d: DifficultyId, m: DemoMode) => void }) {
  return (
    <div className="chooser">
      {DIFFICULTY_IDS.map((id) => {
        const d = DIFFICULTIES[id]
        return (
          <div key={id} className="choice">
            <h2>{d.label}</h2>
            <p>{d.description}</p>
            <div className="row">
              <button className="primary" onClick={() => onPick(id, 'practice')} data-testid={`demo-${id}-practice`}>
                연습 (시간 제한 없음)
              </button>
              <button onClick={() => onPick(id, 'timed')} data-testid={`demo-${id}-timed`}>
                시간 제한 {DEFAULT_TIME_LIMIT_SEC}초
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
