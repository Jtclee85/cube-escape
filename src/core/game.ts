import type { JudgeResult } from './judge.js'
import type { Heights } from './types.js'

/**
 * 게임 진행 상태: 준비 → 진행 → 판정 → 연출 → 결과
 * 시간은 모두 경과 시간(ms) 기준이며 프레임 수와 무관하다.
 */
export type Phase = 'ready' | 'playing' | 'judging' | 'animating' | 'result'

export interface GameTiming {
  /** 진행 시작 시각 (클라이언트 시계 ms, 학급 모드는 서버 시각을 보정해 넣음) */
  startedAt: number
  /** 마감 시각. null 이면 시간 제한 없음(연습) */
  deadlineAt: number | null
}

export type SubmitReason = 'early' | 'deadline'

export interface GameState {
  phase: Phase
  timing: GameTiming | null
  /** 판정용으로 고정된 구조물 (제출 후 수정 불가) */
  snapshot: Heights | null
  submitReason: SubmitReason | null
  /** 제출 시점의 게이트 진행률 (0~1) */
  submitProgress: number
  result: JudgeResult | null
  /** 서버 판정이 '시간 초과' 등 구조물 판정 없이 끝난 경우 */
  timedOut: boolean
  animStartedAt: number | null
}

export const ANIMATION_MS = 2600

export function initialGame(): GameState {
  return {
    phase: 'ready',
    timing: null,
    snapshot: null,
    submitReason: null,
    submitProgress: 0,
    result: null,
    timedOut: false,
    animStartedAt: null,
  }
}

export function startGame(s: GameState, timing: GameTiming): GameState {
  if (s.phase !== 'ready' && s.phase !== 'result') return s
  return { ...initialGame(), phase: 'playing', timing }
}

/** 게이트 진행률: 0 = 출발 위치, 1 = 판정 위치. 두 게이트가 같은 값을 쓴다. */
export function gateProgress(timing: GameTiming | null, now: number): number {
  if (!timing || timing.deadlineAt === null) return 0
  const total = timing.deadlineAt - timing.startedAt
  if (total <= 0) return 1
  return Math.min(1, Math.max(0, (now - timing.startedAt) / total))
}

export function remainingMs(timing: GameTiming | null, now: number): number | null {
  if (!timing || timing.deadlineAt === null) return null
  return Math.max(0, timing.deadlineAt - now)
}

export function isExpired(s: GameState, now: number): boolean {
  return s.phase === 'playing' && !!s.timing && s.timing.deadlineAt !== null && now >= s.timing.deadlineAt
}

/**
 * 구조물을 고정하고 판정 단계로 넘어간다. 진행 단계에서 한 번만 가능하다
 * (마감과 조기 제출이 겹쳐도 먼저 온 한 번만 반영).
 */
export function submit(s: GameState, heights: Heights, reason: SubmitReason, now: number): GameState {
  if (s.phase !== 'playing') return s
  return {
    ...s,
    phase: 'judging',
    snapshot: heights.map((r) => r.slice()),
    submitReason: reason,
    submitProgress: gateProgress(s.timing, now),
  }
}

export function receiveJudgement(s: GameState, result: JudgeResult | null, now: number, timedOut = false): GameState {
  if (s.phase !== 'judging') return s
  return { ...s, phase: 'animating', result, timedOut, animStartedAt: now }
}

export function finishAnimation(s: GameState): GameState {
  if (s.phase !== 'animating') return s
  return { ...s, phase: 'result' }
}

/** 연출 진행률 0~1 */
export function animationProgress(s: GameState, now: number): number {
  if (s.phase === 'result') return 1
  if (s.phase !== 'animating' || s.animStartedAt === null) return 0
  return Math.min(1, Math.max(0, (now - s.animStartedAt) / ANIMATION_MS))
}

export function retry(s: GameState): GameState {
  if (s.phase !== 'result') return s
  return initialGame()
}
