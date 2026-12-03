import type { BoardSize, Cube, Heights } from './types.js'

export const MAX_BOARD_DIM = 6

export function emptyHeights(size: BoardSize): Heights {
  return Array.from({ length: size.d }, () => Array.from({ length: size.w }, () => 0))
}

export function cloneHeights(h: Heights): Heights {
  return h.map((row) => row.slice())
}

/** 기둥 높이 → 점유 큐브 집합 (판정은 항상 큐브 집합 기준) */
export function heightsToCubes(heights: Heights): Cube[] {
  const cubes: Cube[] = []
  for (let z = 0; z < heights.length; z++) {
    for (let x = 0; x < heights[z].length; x++) {
      for (let y = 0; y < heights[z][x]; y++) cubes.push({ x, y, z })
    }
  }
  return cubes
}

export function countCubes(heights: Heights): number {
  let n = 0
  for (const row of heights) for (const v of row) n += v
  return n
}

export function isValidBoardSize(size: unknown): size is BoardSize {
  if (!size || typeof size !== 'object') return false
  const s = size as Record<string, unknown>
  return (['w', 'h', 'd'] as const).every(
    (k) => Number.isInteger(s[k]) && (s[k] as number) >= 1 && (s[k] as number) <= MAX_BOARD_DIM,
  )
}

export type StructureError =
  | { code: 'not_array' }
  | { code: 'too_many'; max: number }
  | { code: 'bad_coord'; index: number }
  | { code: 'out_of_range'; cube: Cube }
  | { code: 'overlap'; cube: Cube }
  | { code: 'floating'; cube: Cube }

export type ValidationResult = { ok: true; cubes: Cube[]; heights: Heights } | { ok: false; error: StructureError }

/**
 * 외부(클라이언트·서버 요청)에서 온 큐브 목록을 검증한다.
 * - 정수 좌표, 보드 범위 안
 * - 겹침 금지
 * - MVP 쌓기 규칙: 각 바닥 칸 (x, z)의 큐브는 y = 0 부터 빈틈없이 연속(기둥)이어야 한다.
 *   → 공중에 뜬 큐브 금지
 */
export function validateCubes(input: unknown, size: BoardSize): ValidationResult {
  if (!Array.isArray(input)) return { ok: false, error: { code: 'not_array' } }
  const max = size.w * size.h * size.d
  if (input.length > max) return { ok: false, error: { code: 'too_many', max } }
  const seen = new Set<string>()
  const cubes: Cube[] = []
  for (let i = 0; i < input.length; i++) {
    const c = input[i] as Record<string, unknown> | null
    if (!c || typeof c !== 'object') return { ok: false, error: { code: 'bad_coord', index: i } }
    const { x, y, z } = c
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) {
      return { ok: false, error: { code: 'bad_coord', index: i } }
    }
    const cube = { x: x as number, y: y as number, z: z as number }
    if (cube.x < 0 || cube.x >= size.w || cube.y < 0 || cube.y >= size.h || cube.z < 0 || cube.z >= size.d) {
      return { ok: false, error: { code: 'out_of_range', cube } }
    }
    const key = `${cube.x},${cube.y},${cube.z}`
    if (seen.has(key)) return { ok: false, error: { code: 'overlap', cube } }
    seen.add(key)
    cubes.push(cube)
  }
  const heights = emptyHeights(size)
  for (const c of cubes) {
    if (c.y > 0 && !seen.has(`${c.x},${c.y - 1},${c.z}`)) {
      return { ok: false, error: { code: 'floating', cube: c } }
    }
    heights[c.z][c.x] = Math.max(heights[c.z][c.x], c.y + 1)
  }
  return { ok: true, cubes, heights }
}

export function structureErrorMessage(e: StructureError): string {
  switch (e.code) {
    case 'not_array':
      return '구조물 형식이 올바르지 않습니다.'
    case 'too_many':
      return `큐브가 너무 많습니다 (최대 ${e.max}개).`
    case 'bad_coord':
      return '큐브 좌표가 정수가 아닙니다.'
    case 'out_of_range':
      return '보드 범위를 벗어난 큐브가 있습니다.'
    case 'overlap':
      return '같은 자리에 겹친 큐브가 있습니다.'
    case 'floating':
      return '공중에 뜬 큐브가 있습니다.'
  }
}
