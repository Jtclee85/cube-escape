import type { BoardSize } from './types.js'

export type DifficultyId = 'tutorial' | 'easy' | 'medium'

export interface DifficultyConfig {
  id: DifficultyId
  label: string
  description: string
  size: BoardSize
  /** 생성 정답 구조물의 큐브 수 범위 */
  minCubes: number
  maxCubes: number
  /** 각 투영 마스크가 가져야 할 최소 셀 수 (지나치게 단순한 문제 방지) */
  minMaskCells: number
  /** 두 마스크 중 하나 이상은 좌우 비대칭이어야 하는지 */
  requireAsymmetry: boolean
  /** 꽉 찬 직사각형 마스크(구멍이 보드 전체) 금지 */
  forbidFullMask: boolean
  /** 현재 투영 힌트 기본값 (교사가 변경 가능) */
  defaultHint: boolean
}

/** 난이도와 보드 크기는 이 데이터로만 정한다. 새 난이도는 여기에 추가한다. */
export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  tutorial: {
    id: 'tutorial',
    label: '입문 튜토리얼',
    description: '2×2×2 보드에서 투영을 익혀요.',
    size: { w: 2, h: 2, d: 2 },
    minCubes: 2,
    maxCubes: 5,
    minMaskCells: 2,
    requireAsymmetry: true,
    forbidFullMask: false,
    defaultHint: true,
  },
  easy: {
    id: 'easy',
    label: '초급',
    description: '3×3×3 보드, 현재 투영 힌트가 기본으로 켜져요.',
    size: { w: 3, h: 3, d: 3 },
    minCubes: 3,
    maxCubes: 7,
    minMaskCells: 3,
    requireAsymmetry: true,
    forbidFullMask: true,
    defaultHint: true,
  },
  medium: {
    id: 'medium',
    label: '중급',
    description: '3×3×3 보드, 더 복잡한 모양이에요.',
    size: { w: 3, h: 3, d: 3 },
    minCubes: 5,
    maxCubes: 12,
    minMaskCells: 5,
    requireAsymmetry: true,
    forbidFullMask: true,
    defaultHint: false,
  },
}

export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[]

export function isDifficultyId(v: unknown): v is DifficultyId {
  return typeof v === 'string' && (DIFFICULTY_IDS as string[]).includes(v)
}

export const DEFAULT_TIME_LIMIT_SEC = 60
export const MIN_TIME_LIMIT_SEC = 20
export const MAX_TIME_LIMIT_SEC = 600
