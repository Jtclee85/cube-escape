import { expect, test } from '@playwright/test'

const BASE = 'http://localhost:5175'

test('마우스: 클릭 배치·제거, 실행 취소·다시 실행·초기화, 드래그 회전과 시점 버튼', async ({ page }) => {
  await page.goto(BASE + '/demo?d=easy&seed=9&m=practice')
  await page.getByTestId('start').click()
  await page.getByRole('button', { name: '위 보기' }).click()
  await page.waitForTimeout(1200)
  const box = (await page.locator('canvas').boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await page.mouse.click(cx, cy)
  await page.mouse.click(cx, cy)
  await expect(page.getByTestId('cube-count')).toContainText('2')
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('cube-count')).toContainText('1')
  await page.getByTestId('redo').click()
  await expect(page.getByTestId('cube-count')).toContainText('2')
  await page.getByTestId('mode-remove').click()
  await page.mouse.click(cx, cy)
  await expect(page.getByTestId('cube-count')).toContainText('1')
  // 쌓기 모드에서 드래그하면 카메라가 돌지 않고 큐브도 놓이지 않는다
  await page.getByTestId('mode-add').click()
  const s0 = await page.locator('canvas').screenshot()
  await page.mouse.move(cx - 100, cy)
  await page.mouse.down()
  await page.mouse.move(cx + 100, cy, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByTestId('cube-count')).toContainText('1')
  // 화면 돌리기 모드에서는 드래그로 회전
  await page.getByTestId('mode-camera').click()
  await page.mouse.move(cx - 100, cy)
  await page.mouse.down()
  await page.mouse.move(cx + 100, cy, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  const s1 = await page.locator('canvas').screenshot()
  expect(Buffer.compare(s0, s1)).not.toBe(0)
  await expect(page.getByTestId('cube-count')).toContainText('1')
  await page.getByTestId('view-back').click()
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'test-results/view-back.png' })
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('reset').click()
  await expect(page.getByTestId('cube-count')).toContainText('0')
})
