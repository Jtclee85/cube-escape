import { describe, expect, it } from 'vitest'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { addCube, createBoard, redo, removeTop, resetBoard, undo } from '../../src/core/board'
import { DIFFICULTIES, DIFFICULTY_IDS } from '../../src/core/difficulty'
import {
  FALLBACK_PUZZLES,
  checkPuzzleQuality,
  generatePuzzle,
  targetSignature,
} from '../../src/core/generator'
import { cubesCausingExtra, isSolvable, judge, maximalSolution } from '../../src/core/judge'
import {
  displayColToWorld,
  projectBack,
  projectLeft,
  targetFromCubes,
} from '../../src/core/projection'
import { heightsToCubes, validateCubes } from '../../src/core/structure'
import type { BoardSize, Cube, Heights, Target } from '../../src/core/types'
import { VIEW_DIRECTIONS } from '../../src/three/views'

const S3: BoardSize = { w: 3, h: 3, d: 3 }

const fromHeights = (h: Heights) => heightsToCubes(h)

describe('투영', () => {
  it('뒤 투영은 z 를 무시하고 [y][x], 왼쪽 투영은 x 를 무시하고 [y][z] 이다', () => {
    const cubes: Cube[] = [
      { x: 0, y: 0, z: 2 },
      { x: 0, y: 1, z: 2 },
      { x: 2, y: 0, z: 0 },
    ]
    expect(projectBack(cubes, S3)).toEqual([
      [1, 0, 1],
      [1, 0, 0],
      [0, 0, 0],
    ])
    expect(projectLeft(cubes, S3)).toEqual([
      [1, 0, 1],
      [0, 0, 1],
      [0, 0, 0],
    ])
  })
})

describe('판정', () => {
  const solution: Heights = [
    [2, 0, 0],
    [1, 1, 0],
    [0, 0, 1],
  ]
  const target = targetFromCubes(fromHeights(solution), S3)

  it('1. 두 투영이 모두 정확히 같으면 성공한다', () => {
    const r = judge(fromHeights(solution), target)
    expect(r.success).toBe(true)
    expect(r.back.extra).toEqual([])
    expect(r.left.missing).toEqual([])
  })

  it('2. 한쪽만 같으면 실패한다', () => {
    // 뒤 투영은 같지만 왼쪽 투영이 다른 구조물
    const h: Heights = [
      [2, 1, 1],
      [0, 0, 0],
      [0, 0, 0],
    ]
    const r = judge(fromHeights(h), target)
    expect(r.back.ok).toBe(true)
    expect(r.left.ok).toBe(false)
    expect(r.success).toBe(false)
  })

  it('2. 목표의 부분집합(게이트를 통과하는 작은 구조물)이면 실패하고 부족한 셀을 알려 준다', () => {
    const h: Heights = [
      [1, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]
    const r = judge(fromHeights(h), target)
    expect(r.success).toBe(false)
    expect(r.back.extra).toEqual([])
    expect(r.left.extra).toEqual([])
    expect(r.back.missing).toContainEqual({ y: 1, col: 0 })
    expect(r.left.missing.length).toBeGreaterThan(0)
  })

  it('빈 구조물은 실패한다', () => {
    expect(judge([], target).success).toBe(false)
  })

  it('튀어나온 셀과 그 원인 큐브를 구별한다', () => {
    const h: Heights = solution.map((r) => r.slice())
    h[2][2] = 3 // (x=2,z=2) 기둥을 3층으로
    const cubes = fromHeights(h)
    const r = judge(cubes, target)
    expect(r.success).toBe(false)
    expect(r.back.extra).toEqual([
      { y: 1, col: 2 },
      { y: 2, col: 2 },
    ])
    const culprits = cubesCausingExtra(cubes, 'back', r.back.extra)
    expect(culprits).toEqual([
      { x: 2, y: 1, z: 2 },
      { x: 2, y: 2, z: 2 },
    ])
  })

  it('3. 원본과 다른 입체라도 두 투영을 만족하면 성공한다 (큐브 수가 달라도)', () => {
    const t = targetFromCubes(
      fromHeights([
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ]),
      S3,
    )
    const alt: Heights = [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ]
    const r = judge(fromHeights(alt), t)
    expect(r.success).toBe(true)
    const alt2: Heights = [
      [0, 0, 1],
      [0, 1, 0],
      [1, 0, 0],
    ]
    expect(judge(fromHeights(alt2), t).success).toBe(true)
  })

  it('큐브 개수가 같아도 모양이 다르면 실패한다 (개수 비교 금지)', () => {
    const same = fromHeights([
      [0, 0, 2],
      [0, 1, 1],
      [1, 0, 0],
    ])
    expect(same.length).toBe(fromHeights(solution).length)
    expect(judge(same, target).success).toBe(false)
  })

  it('maximalSolution 은 풀 수 있는지를 정확히 판단한다', () => {
    expect(isSolvable(target)).toBe(true)
    expect(judge(fromHeights(maximalSolution(target)), target).success).toBe(true)
    // 뒤에서는 3층까지 있는데 왼쪽에서는 1층만 → 불가능
    const bad: Target = {
      size: S3,
      back: [
        [1, 0, 0],
        [1, 0, 0],
        [1, 0, 0],
      ],
      left: [
        [1, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ],
    }
    expect(isSolvable(bad)).toBe(false)
  })
})

describe('4. 쌓기 규칙 검증 (서버와 동일 함수)', () => {
  it('공중 배치를 거부한다', () => {
    const r = validateCubes([{ x: 0, y: 1, z: 0 }], S3)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.code).toBe('floating')
  })
  it('겹침을 거부한다', () => {
    const r = validateCubes(
      [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 0 },
      ],
      S3,
    )
    expect(!r.ok && r.error.code).toBe('overlap')
  })
  it('범위 초과와 비정수 좌표를 거부한다', () => {
    expect(validateCubes([{ x: 3, y: 0, z: 0 }], S3).ok).toBe(false)
    expect(validateCubes([{ x: -1, y: 0, z: 0 }], S3).ok).toBe(false)
    expect(validateCubes([{ x: 0, y: 3, z: 0 }], S3).ok).toBe(false)
    expect(validateCubes([{ x: 0.5, y: 0, z: 0 }], S3).ok).toBe(false)
    expect(validateCubes([{ x: '0', y: 0, z: 0 }], S3).ok).toBe(false)
    expect(validateCubes('nope', S3).ok).toBe(false)
  })
  it('올바른 기둥 구조물은 순서와 무관하게 통과한다', () => {
    const r = validateCubes(
      [
        { x: 1, y: 1, z: 1 },
        { x: 1, y: 0, z: 1 },
      ],
      S3,
    )
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.heights[1][1]).toBe(2)
  })
  it('보드 편집: 추가·제거·실행 취소·다시 실행·초기화', () => {
    let b = createBoard({ w: 2, h: 2, d: 2 })
    const a1 = addCube(b, 1, 0)
    expect(a1.ok).toBe(true)
    if (!a1.ok) return
    b = a1.state
    const a2 = addCube(b, 1, 0)
    if (!a2.ok) throw new Error()
    b = a2.state
    expect(addCube(b, 1, 0)).toEqual({ ok: false, reason: 'full' })
    expect(addCube(b, 2, 0)).toEqual({ ok: false, reason: 'out_of_range' })
    expect(removeTop(b, 0, 0)).toEqual({ ok: false, reason: 'empty' })
    const r1 = removeTop(b, 1, 0)
    if (!r1.ok) throw new Error()
    b = r1.state
    expect(b.heights[0][1]).toBe(1)
    b = undo(b)
    expect(b.heights[0][1]).toBe(2)
    b = redo(b)
    expect(b.heights[0][1]).toBe(1)
    b = resetBoard(b)
    expect(b.heights.flat().every((v) => v === 0)).toBe(true)
    b = undo(b)
    expect(b.heights[0][1]).toBe(1)
  })
})

describe('5. 문제 생성', () => {
  it('같은 seed 는 같은 문제를 만든다', () => {
    for (const d of DIFFICULTY_IDS) {
      expect(targetSignature(generatePuzzle(d, 12345).target)).toBe(targetSignature(generatePuzzle(d, 12345).target))
    }
  })
  it('생성 문제는 항상 유효한 해를 가지고 품질 조건을 만족한다 (난이도별 500개)', () => {
    for (const d of DIFFICULTY_IDS) {
      const cfg = DIFFICULTIES[d]
      const sigs = new Set<string>()
      for (let seed = 1; seed <= 500; seed++) {
        const p = generatePuzzle(d, seed)
        expect(p.target.size).toEqual(cfg.size)
        // 원본 정답은 쌓기 규칙을 지킨다
        const v = validateCubes(heightsToCubes(p.solution), cfg.size)
        expect(v.ok).toBe(true)
        expect(judge(heightsToCubes(p.solution), p.target).success).toBe(true)
        expect(isSolvable(p.target)).toBe(true)
        expect(checkPuzzleQuality(p.target, cfg, p.solution)).toBeNull()
        sigs.add(targetSignature(p.target))
      }
      // 다양성: 튜토리얼(2×2×2)도 여러 문제가 나와야 한다
      expect(sigs.size).toBeGreaterThan(d === 'tutorial' ? 5 : 50)
    }
  })
  it('최근 문제를 피한다', () => {
    const first = generatePuzzle('easy', 7)
    const next = generatePuzzle('easy', 7, { avoid: [targetSignature(first.target)] })
    expect(targetSignature(next.target)).not.toBe(targetSignature(first.target))
  })
  it('생성이 실패하면 검증된 기본 문제를 사용한다', () => {
    const p = generatePuzzle('medium', 3, { maxTries: 0 })
    expect(p.source).toBe('fallback')
    expect(isSolvable(p.target)).toBe(true)
  })
  it('기본 문제는 모두 품질 조건을 만족한다', () => {
    for (const d of DIFFICULTY_IDS) {
      for (const h of FALLBACK_PUZZLES[d]) {
        const cfg = DIFFICULTIES[d]
        expect(validateCubes(heightsToCubes(h), cfg.size).ok).toBe(true)
        const t = targetFromCubes(heightsToCubes(h), cfg.size)
        expect(checkPuzzleQuality(t, cfg, h)).toBeNull()
      }
    }
  })
})

describe('6. 비대칭 문제에서 좌우 반전이 없다', () => {
  // ㄱ자 비대칭 구조물: 오른쪽 뒤에 3층 기둥, 왼쪽 앞에 1층
  const h: Heights = [
    [0, 0, 3],
    [0, 0, 1],
    [1, 0, 0],
  ]
  const cubes = fromHeights(h)
  const t = targetFromCubes(cubes, S3)

  /** 카메라로 실제 투영한 화면 좌표에서 (열, 층) 을 계산한다 (렌더링 없이 three.js 수학만 사용). */
  function cameraView(dir: 'back' | 'left') {
    const v = VIEW_DIRECTIONS[dir]
    const center = new Vector3(S3.w / 2, S3.h / 2, S3.d / 2)
    const cam = new PerspectiveCamera(30, 1, 0.1, 100)
    cam.position.copy(center).add(new Vector3(...v.offset).multiplyScalar(30))
    cam.up.set(0, 1, 0)
    cam.lookAt(center)
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()
    const m = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    return { m }
  }

  it('2D 목표의 표시 열 순서가 해당 방향 카메라 화면의 왼→오 순서와 같다', () => {
    for (const dir of ['back', 'left'] as const) {
      const { m } = cameraView(dir)
      const cols = dir === 'back' ? S3.w : S3.d
      const screenXs: number[] = []
      for (let dc = 0; dc < cols; dc++) {
        const world = displayColToWorld(dc, cols, dir)
        const p =
          dir === 'back'
            ? new Vector3(world + 0.5, 0.5, 1.5).applyMatrix4(m)
            : new Vector3(1.5, 0.5, world + 0.5).applyMatrix4(m)
        screenXs.push(p.x)
      }
      // 표시 열이 커질수록 화면에서 오른쪽에 있어야 한다
      for (let i = 1; i < screenXs.length; i++) expect(screenXs[i]).toBeGreaterThan(screenXs[i - 1])
    }
  })

  it('목표 마스크 = 실제 투영, 그리고 거울상 구조물은 실패한다', () => {
    expect(t.back).toEqual(projectBack(cubes, S3))
    // 월드 x 기준: 3층 기둥은 x=2
    expect(t.back[2]).toEqual([0, 0, 1])
    // 왼쪽 투영: 3층 기둥은 z=0 (뒤쪽 줄)
    expect(t.left[2]).toEqual([1, 0, 0])
    const mirrored = fromHeights(h.map((r) => r.slice().reverse()))
    expect(judge(mirrored, t).success).toBe(false)
    const mirroredZ = fromHeights(h.slice().reverse())
    expect(judge(mirroredZ, t).success).toBe(false)
  })
})
