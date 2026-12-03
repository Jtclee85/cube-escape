import { expect, type Page } from '@playwright/test'

/** 화면의 2D 목표(DOM)에서 목표 마스크를 읽는다 (data-y, data-col 은 월드 인덱스) */
export async function readTarget(page: Page) {
  const read = (id: string) =>
    page.$$eval(`[data-testid=${id}] .cell`, (cs) =>
      cs.map((c) => ({ y: Number((c as HTMLElement).dataset.y), col: Number((c as HTMLElement).dataset.col), t: c.classList.contains('target') })),
    )
  const toMask = (cells: { y: number; col: number; t: boolean }[]) => {
    const rows = Math.max(...cells.map((c) => c.y)) + 1
    const cols = Math.max(...cells.map((c) => c.col)) + 1
    const m = Array.from({ length: rows }, () => Array(cols).fill(0))
    for (const c of cells) m[c.y][c.col] = c.t ? 1 : 0
    return m as number[][]
  }
  return { back: toMask(await read('target-back')), left: toMask(await read('target-left')) }
}

/** 두 투영을 만족하는 가장 큰 기둥 구조물 heights[z][x] */
export function maximal(t: { back: number[][]; left: number[][] }) {
  const H = t.back.length
  const W = t.back[0].length
  const D = t.left[0].length
  const h: number[][] = []
  for (let z = 0; z < D; z++) {
    h.push([])
    for (let x = 0; x < W; x++) {
      let y = 0
      while (y < H && t.back[y][x] && t.left[y][z]) y++
      h[z].push(y)
    }
  }
  return h
}

export async function openPad(page: Page) {
  const pad = page.locator('details.column-pad')
  if (!(await pad.evaluate((d) => (d as HTMLDetailsElement).open))) await pad.locator('summary').click()
}

/** 바닥 칸 버튼으로 구조물을 쌓는다 (쌓기 모드) */
export async function build(page: Page, heights: number[][]) {
  await openPad(page)
  const before = Number((await page.getByTestId('cube-count').locator('strong').textContent()) ?? 0)
  await page.getByTestId('mode-add').click()
  for (let z = 0; z < heights.length; z++)
    for (let x = 0; x < heights[z].length; x++)
      for (let i = 0; i < heights[z][x]; i++) await page.getByTestId(`pad-${x}-${z}`).click()
  const total = heights.flat().reduce((a, b) => a + b, 0)
  await expect(page.getByTestId('cube-count')).toContainText(String(before + total))
}

/**
 * 화면에서 보드 중심 좌표. 넓은 화면(≥900px)에서는 Scene 의 CameraRig 가 목표 카드 열을 피하려고
 * 시야를 오른쪽으로 min(140, 폭×0.09)px, 위로 높이×0.03 만큼 옮긴다 (setViewOffset).
 */
export async function boardCenter(page: Page) {
  const box = (await page.locator('canvas').boundingBox())!
  const shift = box.width >= 900 ? Math.min(140, box.width * 0.09) : 0
  const lift = box.width >= 900 ? box.height * 0.03 : 0
  return { x: box.x + box.width / 2 + shift, y: box.y + box.height / 2 - lift }
}
