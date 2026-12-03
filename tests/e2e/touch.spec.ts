import { expect, test, type Page } from '@playwright/test'

const BASE = 'http://localhost:5175'

async function canvasCenter(page: Page) {
  const box = (await page.locator('canvas').boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('터치: 쌓기 모드에서 탭하면 쌓이고, 화면 돌리기 모드에서는 쌓이지 않는다', async ({ page }) => {
  await page.goto(BASE + '/demo?d=easy&seed=9&m=practice')
  await page.getByTestId('start').click()
  await page.getByRole('button', { name: '위 보기' }).click()
  await page.waitForTimeout(1200)
  const c = await canvasCenter(page)
  await page.touchscreen.tap(c.x, c.y)
  await expect(page.getByTestId('cube-count')).toContainText('1')
  await page.touchscreen.tap(c.x, c.y)
  await expect(page.getByTestId('cube-count')).toContainText('2')
  await page.getByTestId('mode-remove').click()
  await page.touchscreen.tap(c.x, c.y)
  await expect(page.getByTestId('cube-count')).toContainText('1')
  await page.getByTestId('mode-camera').click()
  const before = await page.locator('canvas').screenshot()
  await page.touchscreen.tap(c.x, c.y)
  await expect(page.getByTestId('cube-count')).toContainText('1')
  // 버튼으로 카메라 회전 (호버·드래그 없이도 가능)
  await page.getByRole('button', { name: '오른쪽으로 돌리기' }).click()
  await page.waitForTimeout(600)
  const after = await page.locator('canvas').screenshot()
  expect(Buffer.compare(before, after)).not.toBe(0)
  await page.screenshot({ path: 'test-results/touch-tablet.png' })
})
