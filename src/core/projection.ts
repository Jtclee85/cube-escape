import type { BoardSize, Cube, Direction, Mask, Target } from './types.js'

/**
 * 투영 정의 (판정의 유일한 기준)
 *
 *   뒤 투영   B[y][x] = 어떤 z 에서든 (x, y, z) 가 있으면 1
 *   왼쪽 투영 L[y][z] = 어떤 x 에서든 (x, y, z) 가 있으면 1
 *
 * 마스크 열(col)은 항상 '월드 인덱스'다. (back → x, left → z)
 * 화면에 그릴 때만 아래 displayColToWorld 로 관찰자 시점 순서로 바꾼다.
 *
 * 게이트 구멍은 월드 좌표에 직접 만들기 때문에 좌우 반전이 생길 수 없다.
 */
export function emptyMask(rows: number, cols: number): Mask {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0))
}

export function projectBack(cubes: Cube[], size: BoardSize): Mask {
  const m = emptyMask(size.h, size.w)
  for (const c of cubes) m[c.y][c.x] = 1
  return m
}

export function projectLeft(cubes: Cube[], size: BoardSize): Mask {
  const m = emptyMask(size.h, size.d)
  for (const c of cubes) m[c.y][c.z] = 1
  return m
}

export function project(cubes: Cube[], size: BoardSize, dir: Direction): Mask {
  return dir === 'back' ? projectBack(cubes, size) : projectLeft(cubes, size)
}

export function maskCols(size: BoardSize, dir: Direction): number {
  return dir === 'back' ? size.w : size.d
}

export function targetFromCubes(cubes: Cube[], size: BoardSize): Target {
  return { size, back: projectBack(cubes, size), left: projectLeft(cubes, size) }
}

/** 마스크의 셀 개수 */
export function maskCount(m: Mask): number {
  let n = 0
  for (const row of m) for (const v of row) n += v ? 1 : 0
  return n
}

export function masksEqual(a: Mask, b: Mask): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].length !== b[i].length) return false
    for (let j = 0; j < a[i].length; j++) if ((a[i][j] ? 1 : 0) !== (b[i][j] ? 1 : 0)) return false
  }
  return true
}

/**
 * 2D 목표 화면의 열 순서 → 월드 인덱스.
 *
 * 2D 화면은 "그 게이트 쪽에 서서 구조물을 바라본 모습"으로 그린다.
 * - 뒤에서 볼 때(관찰자는 z 가 작은 쪽, +z 방향을 바라봄): 화면 오른쪽 = 월드 -x.
 *   따라서 화면 왼쪽 첫 열은 가장 큰 x 이다.
 * - 왼쪽에서 볼 때(관찰자는 x 가 작은 쪽, +x 방향을 바라봄): 화면 오른쪽 = 월드 +z.
 *   따라서 화면 왼쪽 첫 열은 z = 0 (가장 뒤) 이다.
 * 카메라의 '뒤 보기'·'왼쪽 보기' 버튼은 이와 같은 시점을 사용한다.
 */
export function displayColToWorld(displayCol: number, cols: number, dir: Direction): number {
  return dir === 'back' ? cols - 1 - displayCol : displayCol
}

export function worldToDisplayCol(worldCol: number, cols: number, dir: Direction): number {
  // 두 매핑 모두 자기 자신의 역함수다.
  return displayColToWorld(worldCol, cols, dir)
}

export function isValidMask(m: unknown, rows: number, cols: number): m is Mask {
  return (
    Array.isArray(m) &&
    m.length === rows &&
    m.every((r) => Array.isArray(r) && r.length === cols && r.every((v) => v === 0 || v === 1))
  )
}

export function isValidTarget(t: unknown): t is Target {
  if (!t || typeof t !== 'object') return false
  const tt = t as Target
  const s = tt.size
  if (!s || !Number.isInteger(s.w) || !Number.isInteger(s.h) || !Number.isInteger(s.d)) return false
  return isValidMask(tt.back, s.h, s.w) && isValidMask(tt.left, s.h, s.d)
}
