import { DIFFICULTIES, type DifficultyConfig, type DifficultyId } from './difficulty.js'
import { isSolvable } from './judge.js'
import { maskCount, targetFromCubes } from './projection.js'
import { countCubes, emptyHeights, heightsToCubes } from './structure.js'
import type { Heights, Mask, Target } from './types.js'

/** seed 기반 재현 가능한 난수 (mulberry32) */
export function createRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function randomSeed(): number {
  const buf = new Uint32Array(1)
  globalThis.crypto.getRandomValues(buf)
  return buf[0]
}

export function maskSignature(m: Mask): string {
  return m.map((r) => r.join('')).join('/')
}

export function targetSignature(t: Target): string {
  return `${t.size.w}x${t.size.h}x${t.size.d}|${maskSignature(t.back)}|${maskSignature(t.left)}`
}

function isMirrorSymmetric(m: Mask): boolean {
  return m.every((row) => row.every((v, i) => v === row[row.length - 1 - i]))
}

function isFull(m: Mask): boolean {
  return m.every((row) => row.every((v) => v === 1))
}

export interface Puzzle {
  difficulty: DifficultyId
  seed: number
  target: Target
  /** 문제 생성에 쓴 원본 정답 (학생에게 보내지 않는다) */
  solution: Heights
  source: 'generated' | 'fallback'
}

export function checkPuzzleQuality(t: Target, cfg: DifficultyConfig, solution: Heights): string | null {
  const n = countCubes(solution)
  if (n === 0) return 'empty'
  if (n < cfg.minCubes || n > cfg.maxCubes) return 'cube_count'
  if (maskCount(t.back) < cfg.minMaskCells || maskCount(t.left) < cfg.minMaskCells) return 'too_simple'
  if (cfg.forbidFullMask && (isFull(t.back) || isFull(t.left))) return 'full_mask'
  if (cfg.requireAsymmetry && isMirrorSymmetric(t.back) && isMirrorSymmetric(t.left)) return 'symmetric'
  if (!isSolvable(t)) return 'unsolvable'
  return null
}

/**
 * 검증된 기본 문제. 자동 생성이 반복 실패할 때 사용한다.
 * heights[z][x] (z=0 이 뒤쪽 줄). 직접 설계했으며 테스트에서 품질 조건을 검사한다.
 */
export const FALLBACK_PUZZLES: Record<DifficultyId, Heights[]> = {
  tutorial: [
    [
      [2, 0],
      [1, 0],
    ],
    [
      [1, 1],
      [0, 2],
    ],
  ],
  easy: [
    [
      [2, 0, 0],
      [1, 1, 0],
      [0, 0, 1],
    ],
    [
      [0, 1, 3],
      [0, 0, 1],
      [1, 0, 0],
    ],
  ],
  medium: [
    [
      [3, 1, 0],
      [1, 2, 0],
      [0, 1, 1],
    ],
    [
      [0, 2, 1],
      [1, 3, 0],
      [2, 0, 1],
    ],
  ],
}

function fallbackPuzzle(difficulty: DifficultyId, seed: number): Puzzle {
  const cfg = DIFFICULTIES[difficulty]
  const list = FALLBACK_PUZZLES[difficulty]
  const solution = list[seed % list.length].map((r) => r.slice())
  return { difficulty, seed, solution, target: targetFromCubes(heightsToCubes(solution), cfg.size), source: 'fallback' }
}

function randomHeights(cfg: DifficultyConfig, rng: () => number): Heights {
  const { w, d, h } = cfg.size
  const heights = emptyHeights(cfg.size)
  const target = cfg.minCubes + Math.floor(rng() * (cfg.maxCubes - cfg.minCubes + 1))
  let placed = 0
  let guard = 0
  while (placed < target && guard++ < 200) {
    const x = Math.floor(rng() * w)
    const z = Math.floor(rng() * d)
    if (heights[z][x] < h) {
      heights[z][x]++
      placed++
    }
  }
  return heights
}

export interface GenerateOptions {
  /** 최근에 낸 문제 서명. 같은 문제가 반복되지 않게 한다. */
  avoid?: Iterable<string>
  maxTries?: number
}

/**
 * 먼저 쌓기 규칙을 지키는 정답 구조물을 만든 뒤 두 투영을 추출한다.
 * → 항상 풀 수 있는 문제만 나온다. 같은 seed 면 같은 문제.
 */
export function generatePuzzle(difficulty: DifficultyId, seed: number, opts: GenerateOptions = {}): Puzzle {
  const cfg = DIFFICULTIES[difficulty]
  const avoid = new Set(opts.avoid ?? [])
  const rng = createRng(seed)
  const tries = opts.maxTries ?? 300
  for (let i = 0; i < tries; i++) {
    const solution = randomHeights(cfg, rng)
    const target = targetFromCubes(heightsToCubes(solution), cfg.size)
    if (checkPuzzleQuality(target, cfg, solution)) continue
    if (avoid.has(targetSignature(target))) continue
    return { difficulty, seed, target, solution, source: 'generated' }
  }
  return fallbackPuzzle(difficulty, seed)
}
