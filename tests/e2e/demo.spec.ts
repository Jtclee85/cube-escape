import { expect, test } from '@playwright/test'
import { build, maximal, readTarget } from './helpers'

const BASE = 'http://localhost:5175'

test('외부 서비스 없이 데모: 연습 문제를 풀어 두 게이트 통과', async ({ page }) => {
  await page.goto(BASE + '/')
  await page.getByTestId('go-demo').click()
  await page.getByTestId('demo-medium-practice').click()
  await expect(page.getByText('데모 · 저장 안 됨')).toBeVisible()
  await expect(page.getByTestId('timer')).toContainText('시간 제한 없음')
  await page.getByTestId('start').click()
  const t = await readTarget(page)
  await build(page, maximal(t))
  await page.getByTestId('submit').click()
  await expect(page.getByTestId('result')).toContainText('탈출 성공', { timeout: 8000 })
})

test('목표보다 작은 구조물은 실패하고 ○ 부족 칸을 보여 준 뒤 다시 도전할 수 있다', async ({ page }) => {
  await page.goto(BASE + '/demo?d=easy&seed=777&m=practice')
  await page.getByTestId('start').click()
  const t = await readTarget(page)
  const full = maximal(t)
  // 가장 높은 기둥 하나만 1개로 쌓아 목표의 부분집합을 만든다
  const partial = full.map((r) => r.map(() => 0))
  outer: for (let z = 0; z < full.length; z++)
    for (let x = 0; x < full[z].length; x++)
      if (full[z][x] > 0) {
        partial[z][x] = 1
        break outer
      }
  await build(page, partial)
  await page.getByTestId('submit').click()
  const result = page.getByTestId('result')
  await expect(result).toContainText('실패', { timeout: 8000 })
  await expect(result).toContainText('아직 채우지 못한 구멍')
  // ○ 는 목표 카드와 같은 선 아이콘으로 그린다
  await expect(result.locator('.inline-mark.missing').first()).toBeVisible()
  await expect(page.locator('[data-testid=target-back] .cell.missing, [data-testid=target-left] .cell.missing').first()).toBeVisible()
  // 제출 후에는 수정 불가
  await expect(page.getByTestId('undo')).toBeDisabled()
  await expect(page.getByTestId('pad-0-0')).toBeDisabled()
  await page.getByTestId('retry').click()
  await page.getByTestId('start').click()
  // 보드는 유지된 채로 이어서 고칠 수 있다
  await build(page, full.map((r, z) => r.map((v, x) => v - partial[z][x])))
  await page.getByTestId('submit').click()
  await expect(page.getByTestId('result')).toContainText('탈출 성공', { timeout: 8000 })
})

test('튀어나온 큐브는 ✕ 로 표시된다', async ({ page }) => {
  await page.goto(BASE + '/demo?d=easy&seed=31337&m=practice')
  await page.getByTestId('start').click()
  const t = await readTarget(page)
  const full = maximal(t)
  // 빈 칸 하나를 골라 1개를 추가하면 적어도 한 방향에서 튀어나오거나 목표가 꽉 찬 경우만 예외
  const extra = full.map((r) => r.slice())
  let added = false
  for (let z = 0; z < extra.length && !added; z++)
    for (let x = 0; x < extra[z].length && !added; x++)
      if (extra[z][x] < t.back.length && !(t.back[extra[z][x]][x] && t.left[extra[z][x]][z])) {
        extra[z][x]++
        added = true
      }
  expect(added).toBe(true)
  await build(page, extra)
  await page.getByTestId('submit').click()
  await expect(page.getByTestId('result')).toContainText('구멍 밖으로 튀어나온 칸', { timeout: 8000 })
  await expect(page.getByTestId('result').locator('.inline-mark.extra').first()).toBeVisible()
  await expect(page.locator('.cell.extra').first()).toBeVisible()
  await expect(page.locator('.culprit-mark').first()).toBeVisible()
})

test('시간 제한: 마감 시각에 구조물이 고정되어 한 번만 판정된다', async ({ page }) => {
  await page.clock.install()
  await page.goto(BASE + '/demo?d=tutorial&seed=5&m=timed')
  await page.getByTestId('start').click()
  await expect(page.getByTestId('timer')).toContainText('60초')
  await build(page, [[1, 0], [0, 0]])
  await page.clock.fastForward(30_000)
  await expect(page.getByTestId('timer')).toContainText(/(2\d|3[01])초/)
  await page.clock.fastForward(31_000)
  await expect(page.getByTestId('submit')).toBeDisabled()
  await page.clock.fastForward(4_000)
  await expect(page.getByTestId('result')).toBeVisible()
  await expect(page.getByTestId('cube-count')).toContainText('1')
})

test('설정이 없으면 학급·교사 기능은 가짜 성공 없이 설정 필요를 안내한다', async ({ page }) => {
  await page.goto(BASE + '/join')
  await expect(page.getByTestId('class-not-configured')).toBeVisible()
  await page.getByTestId('code-input').fill('ABCDEF')
  await page.getByTestId('join').click()
  await expect(page.getByRole('alert')).toContainText('서버 설정이 완료되지 않았습니다')
  await page.goto(BASE + '/teacher')
  await expect(page.getByTestId('teacher-not-configured')).toBeVisible()
})
