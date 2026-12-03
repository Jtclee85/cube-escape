import { cloneHeights, emptyHeights } from './structure.js'
import type { BoardSize, Heights } from './types.js'

/**
 * 학생 보드 편집 상태 (불변 객체).
 * MVP 쌓기 규칙: 바닥 칸 (x, z) 마다 연속된 기둥만 허용.
 *   - 추가: 선택한 기둥 맨 위에 1개 (높이 한도 초과 시 거부)
 *   - 제거: 선택한 기둥 맨 위 1개
 * 그러므로 공중 배치·겹침·범위 밖 배치가 원천적으로 불가능하다.
 */
export interface BoardState {
  size: BoardSize
  heights: Heights
  past: Heights[]
  future: Heights[]
}

export type EditResult = { ok: true; state: BoardState } | { ok: false; reason: 'out_of_range' | 'full' | 'empty' }

const HISTORY_LIMIT = 200

export function createBoard(size: BoardSize): BoardState {
  return { size, heights: emptyHeights(size), past: [], future: [] }
}

function inRange(s: BoardState, x: number, z: number) {
  return Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < s.size.w && z < s.size.d
}

function commit(s: BoardState, heights: Heights): BoardState {
  return { size: s.size, heights, past: [...s.past, s.heights].slice(-HISTORY_LIMIT), future: [] }
}

export function addCube(s: BoardState, x: number, z: number): EditResult {
  if (!inRange(s, x, z)) return { ok: false, reason: 'out_of_range' }
  if (s.heights[z][x] >= s.size.h) return { ok: false, reason: 'full' }
  const h = cloneHeights(s.heights)
  h[z][x]++
  return { ok: true, state: commit(s, h) }
}

export function removeTop(s: BoardState, x: number, z: number): EditResult {
  if (!inRange(s, x, z)) return { ok: false, reason: 'out_of_range' }
  if (s.heights[z][x] <= 0) return { ok: false, reason: 'empty' }
  const h = cloneHeights(s.heights)
  h[z][x]--
  return { ok: true, state: commit(s, h) }
}

export function undo(s: BoardState): BoardState {
  if (!s.past.length) return s
  const prev = s.past[s.past.length - 1]
  return { size: s.size, heights: prev, past: s.past.slice(0, -1), future: [s.heights, ...s.future] }
}

export function redo(s: BoardState): BoardState {
  if (!s.future.length) return s
  const [next, ...rest] = s.future
  return { size: s.size, heights: next, past: [...s.past, s.heights], future: rest }
}

export function resetBoard(s: BoardState): BoardState {
  if (s.heights.every((r) => r.every((v) => v === 0))) return s
  return commit(s, emptyHeights(s.size))
}
