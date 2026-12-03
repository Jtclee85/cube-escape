/**
 * 좌표계 (게임 전체의 유일한 논리 기준)
 *
 *   x: 오른쪽(+)   y: 위쪽(+)   z: 앞쪽(+)
 *
 * - 큐브 (x, y, z)는 [x, x+1] × [y, y+1] × [z, z+1] 영역을 차지한다.
 * - 보드 크기 w(x 방향 칸 수) × h(y 방향 층 수) × d(z 방향 칸 수).
 * - 뒤 게이트: z가 작은 쪽(뒤)에서 +z 방향으로 다가온다.
 * - 왼쪽 게이트: x가 작은 쪽(왼쪽)에서 +x 방향으로 다가온다.
 * - 카메라를 돌려도 '뒤'와 '왼쪽'은 이 월드 좌표 기준으로 고정이다.
 */
export interface Cube {
  x: number
  y: number
  z: number
}

export interface BoardSize {
  /** x 방향 칸 수 */
  w: number
  /** y 방향(높이) 층 수 */
  h: number
  /** z 방향 칸 수 */
  d: number
}

/**
 * 이진 마스크. mask[y][col] 형태이며 값은 0 또는 1.
 * - 행 인덱스 y = 0 이 바닥 층이다.
 * - 열(col)의 의미는 마스크 종류마다 정해져 있다 (projection.ts 참고).
 */
export type Mask = number[][]

export interface Target {
  size: BoardSize
  /** 뒤 투영 B[y][x] (열 = 월드 x 인덱스) */
  back: Mask
  /** 왼쪽 투영 L[y][z] (열 = 월드 z 인덱스) */
  left: Mask
}

/** 바닥 칸마다 쌓인 기둥 높이. heights[z][x] */
export type Heights = number[][]

export type Direction = 'back' | 'left'

export interface CellRef {
  /** 층 (월드 y) */
  y: number
  /** 마스크 열: back 이면 월드 x, left 이면 월드 z */
  col: number
}
