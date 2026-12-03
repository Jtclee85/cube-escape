import { displayColToWorld, maskCols, masksEqual, projectBack, projectLeft, worldToDisplayCol } from './projection.js'
import { emptyHeights } from './structure.js'
import type { BoardSize, CellRef, Cube, Direction, Heights, Mask, Target } from './types.js'

export interface DirectionResult {
  dir: Direction
  ok: boolean
  /** 현재 투영에는 있지만 목표에는 없는 셀 = 게이트에 부딪혀 튀어나온 부분 */
  extra: CellRef[]
  /** 목표에는 있지만 현재 투영에 없는 셀 = 채우지 못한 구멍 */
  missing: CellRef[]
  current: Mask
}

export interface JudgeResult {
  success: boolean
  back: DirectionResult
  left: DirectionResult
}

function diff(dir: Direction, current: Mask, target: Mask): DirectionResult {
  const extra: CellRef[] = []
  const missing: CellRef[] = []
  for (let y = 0; y < target.length; y++) {
    for (let col = 0; col < target[y].length; col++) {
      const c = current[y]?.[col] ? 1 : 0
      const t = target[y][col] ? 1 : 0
      if (c && !t) extra.push({ y, col })
      if (!c && t) missing.push({ y, col })
    }
  }
  return { dir, ok: extra.length === 0 && missing.length === 0 && masksEqual(current, target), extra, missing, current }
}

/**
 * 정확한 투영 판정.
 * 두 방향 투영이 목표 마스크와 '모든 셀'에서 같아야 성공이다.
 * 큐브 개수·최대 높이·카메라 화면은 사용하지 않는다.
 * 원본(문제 생성용) 입체와 달라도 두 투영이 같으면 정답이다.
 */
export function judge(cubes: Cube[], target: Target): JudgeResult {
  const back = diff('back', projectBack(cubes, target.size), target.back)
  const left = diff('left', projectLeft(cubes, target.size), target.left)
  return { success: back.ok && left.ok, back, left }
}

/** 튀어나온 셀을 만든 큐브들 (실패 연출에서 강조) */
export function cubesCausingExtra(cubes: Cube[], dir: Direction, cells: CellRef[]): Cube[] {
  const keys = new Set(cells.map((c) => `${c.y},${c.col}`))
  return cubes.filter((c) => keys.has(`${c.y},${dir === 'back' ? c.x : c.z}`))
}

const DIR_KO: Record<Direction, string> = { back: '뒤', left: '왼쪽' }

/** 학생에게 보여 줄 설명 문구 (색상 외에 문장으로도 안내) */
export function explainDirection(r: DirectionResult, size: BoardSize): string[] {
  const cols = maskCols(size, r.dir)
  const name = DIR_KO[r.dir]
  if (r.ok) return [`${name} 게이트: 구멍 모양과 정확히 같아요. ✔`]
  const lines: string[] = []
  const where = (c: CellRef) => `${c.y + 1}층 · ${name}에서 볼 때 왼쪽에서 ${worldToDisplayCol(c.col, cols, r.dir) + 1}번째 칸`
  if (r.extra.length) {
    lines.push(`${name} 게이트: ✕ 구멍 밖으로 튀어나온 칸 ${r.extra.length}개 — 빨간 ✕ 큐브를 빼 보세요.`)
    for (const c of r.extra.slice(0, 4)) lines.push(`  ✕ ${where(c)}`)
  }
  if (r.missing.length) {
    lines.push(`${name} 게이트: ○ 아직 채우지 못한 구멍 ${r.missing.length}개 — 목표 화면의 ○ 칸을 채워 보세요.`)
    for (const c of r.missing.slice(0, 4)) lines.push(`  ○ ${where(c)}`)
  }
  return lines
}

/**
 * 두 투영을 만족하는 '가장 큰' 기둥 구조물.
 * 기둥 (x,z) 의 높이 = B[y][x] 와 L[y][z] 가 y = 0 부터 연속으로 모두 1 인 층 수.
 * 어떤 정답이든 이 구조물에 포함되므로, 이것의 투영이 목표와 같지 않으면 정답이 존재하지 않는다.
 */
export function maximalSolution(target: Target): Heights {
  const { size } = target
  const h = emptyHeights(size)
  for (let z = 0; z < size.d; z++) {
    for (let x = 0; x < size.w; x++) {
      let y = 0
      while (y < size.h && target.back[y][x] && target.left[y][z]) y++
      h[z][x] = y
    }
  }
  return h
}

export function isSolvable(target: Target): boolean {
  const h = maximalSolution(target)
  const cubes: Cube[] = []
  for (let z = 0; z < target.size.d; z++)
    for (let x = 0; x < target.size.w; x++) for (let y = 0; y < h[z][x]; y++) cubes.push({ x, y, z })
  return judge(cubes, target).success
}

export { displayColToWorld }
