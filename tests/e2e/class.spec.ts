import { expect, test, type Browser, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { build, maximal, readTarget } from './helpers'

const BASE = 'http://localhost:5174'

/** 가짜 Auth 서버가 인정하는 토큰으로 supabase-js 세션을 심는다 (실제 메일 발송은 검증 범위 밖) */
async function teacherPage(browser: Browser, token = 'e2e-teacher-a') {
  const ctx = await browser.newContext({ acceptDownloads: true })
  const id = token === 'e2e-teacher-a' ? 'aaaaaaaa-0000-4000-8000-000000000001' : 'bbbbbbbb-0000-4000-8000-000000000002'
  const session = {
    access_token: token,
    refresh_token: 'e2e-refresh',
    token_type: 'bearer',
    expires_in: 3600 * 24,
    expires_at: Math.floor(Date.now() / 1000) + 3600 * 24,
    user: { id, aud: 'authenticated', role: 'authenticated', email: `${token}@example.test`, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  }
  await ctx.addInitScript((s) => localStorage.setItem('sb-localhost-auth-token', s), JSON.stringify(session))
  const page = await ctx.newPage()
  await page.goto(BASE + '/teacher')
  return page
}

async function studentJoin(browser: Browser, code: string): Promise<Page> {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await page.goto(BASE + '/')
  await page.getByTestId('go-join').click()
  await page.getByTestId('code-input').fill(code.toLowerCase().slice(0, 3) + ' ' + code.slice(3))
  await page.getByTestId('join').click()
  await expect(page.getByTestId('alias')).toBeVisible()
  await page.getByTestId('alias-ok').click()
  return page
}

test('교사 로그인 → 학급 생성 → 코드 발급 → 학생 입장 → 미션 배포·풀이 → 새로고침 → 결과·CSV', async ({ browser }) => {
  const t = await teacherPage(browser)
  await t.getByTestId('class-name').fill('E2E 4학년 1반')
  await t.getByTestId('create-class').click()
  await t.getByTestId('open-class').first().click()
  await t.getByTestId('issue-code').click()
  const code = (await t.getByTestId('join-code').textContent())!.replace(/\s/g, '')
  expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/)

  // 다른 교사는 이 학급을 보지 못한다
  const other = await teacherPage(browser, 'e2e-teacher-b')
  await expect(other.getByText('아직 학급이 없어요')).toBeVisible()

  const s = await studentJoin(browser, code)
  await expect(s.getByTestId('lobby-waiting')).toBeVisible()
  expect(s.url()).toBe(BASE + '/join')

  // 교사 접속 현황에 별칭이 '최근 접속'으로 보인다
  const alias = (await s.getByTestId('lobby-alias').textContent())!.trim()
  await expect(t.getByTestId('students')).toContainText(alias)
  await expect(t.getByTestId('students')).toContainText('최근 접속')

  // 미션 배포 (초급, 60초)
  await t.getByTestId('difficulty').selectOption('easy')
  await t.getByTestId('time-limit').fill('60')
  await t.getByTestId('publish').click()
  await expect(t.getByTestId('active-mission')).toBeVisible()

  await expect(s.getByTestId('lobby-mission')).toBeVisible({ timeout: 10_000 })
  await s.getByTestId('enter-mission').click()
  await s.getByTestId('start').click()
  await expect(s.getByTestId('timer')).toContainText(/[56]\d초/)

  // 첫 시도: 일부러 실패 (아무것도 쌓지 않고 완성)
  await s.getByTestId('submit').click()
  await expect(s.getByTestId('result')).toContainText('실패', { timeout: 10_000 })

  // 다시 도전 → 새로고침해도 마감 시각이 늘어나지 않는다
  await s.getByTestId('retry').click()
  await s.getByTestId('start').click()
  await s.waitForTimeout(3000)
  const before = Number((await s.getByTestId('timer').locator('strong').textContent())!.replace('초', ''))
  await s.reload()
  await expect(s.getByTestId('timer')).toBeVisible()
  const after = Number((await s.getByTestId('timer').locator('strong').textContent())!.replace('초', ''))
  expect(after).toBeLessThanOrEqual(before)
  expect(after).toBeGreaterThan(40)
  // 탭 전환(숨김→보임)도 시간을 늘리지 않는다
  await s.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  const afterVis = Number((await s.getByTestId('timer').locator('strong').textContent())!.replace('초', ''))
  expect(afterVis).toBeLessThanOrEqual(after)

  const target = await readTarget(s)
  await build(s, maximal(target))
  await s.getByTestId('submit').click()
  await expect(s.getByTestId('result')).toContainText('탈출 성공', { timeout: 10_000 })

  // 교사 결과: 도전 2번, 성공 1번, 50%
  await expect(t.getByTestId('results')).toContainText(alias)
  await expect(t.getByTestId('results').locator('tr', { hasText: alias })).toContainText('50%', { timeout: 10_000 })
  const [download] = await Promise.all([t.waitForEvent('download'), t.getByTestId('csv').click()])
  const csv = readFileSync((await download.path())!, 'utf8')
  expect(csv.charCodeAt(0)).toBe(0xfeff)
  expect(csv).toContain(alias)
  expect(csv).toContain('"2","1"')

  // 미션 종료 → 학생 대기실, 접속 종료 → 학생 세션 종료
  t.once('dialog', (d) => d.accept())
  await t.getByTestId('close-mission').click()
  await s.getByRole('button', { name: '대기실로' }).click()
  await expect(s.getByTestId('lobby-waiting')).toBeVisible({ timeout: 10_000 })
  t.once('dialog', (d) => d.accept())
  await t.getByRole('button', { name: '접속 종료' }).click()
  await expect(s.getByText('접속이 종료되었습니다')).toBeVisible({ timeout: 10_000 })

  // 학급 삭제
  t.once('dialog', (d) => d.accept())
  await t.getByTestId('delete-class').click()
  await expect(t.getByText('아직 학급이 없어요')).toBeVisible()
})

test('잘못된 학급코드는 거부되고 안내 문구가 나온다', async ({ page }) => {
  await page.goto(BASE + '/join')
  await page.getByTestId('code-input').fill('ZZZZZZ')
  await page.getByTestId('join').click()
  await expect(page.getByRole('alert')).toContainText('찾을 수 없어요')
})
