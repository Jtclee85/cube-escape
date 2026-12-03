import { defineConfig, devices } from '@playwright/test'

/**
 * E2E 실행 조건: 로컬 PostgreSQL (TEST_DATABASE_ADMIN_URL).
 *  - 5174: 학급 기능이 설정된 개발 서버 (가짜 Auth + E2E DB)
 *  - 5175: 아무 설정 없는 개발 서버 (데모 + '설정 필요' 안내 확인)
 */
const ADMIN = process.env.TEST_DATABASE_ADMIN_URL ?? 'postgres://postgres@localhost:54329/postgres'
const e2eDb = new URL(ADMIN)
e2eDb.pathname = '/cube_e2e'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    trace: 'off',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', testIgnore: /touch\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    {
      name: 'tablet-touch',
      testMatch: /touch\.spec\.ts/,
      use: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: false, deviceScaleFactor: 1 },
    },
  ],
  webServer: [
    {
      command: 'node tests/e2e/fake-auth.mjs',
      url: 'http://localhost:54400/health',
      reuseExistingServer: false,
    },
    {
      command: 'node tests/e2e/setup-db.mjs && npx vite --port 5174 --strictPort --bypass-lock',
      url: 'http://localhost:5174',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        TEST_DATABASE_ADMIN_URL: ADMIN,
        DATABASE_URL: e2eDb.toString(),
        SUPABASE_URL: 'http://localhost:54400',
        SUPABASE_ANON_KEY: 'e2e-anon-key',
        VITE_SUPABASE_URL: 'http://localhost:54400',
        VITE_SUPABASE_ANON_KEY: 'e2e-anon-key',
        RATE_LIMIT_SECRET: 'e2e-rate-secret',
      },
    },
    {
      command: 'npx vite --port 5175 --strictPort --bypass-lock',
      url: 'http://localhost:5175',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        DATABASE_URL: '',
        SUPABASE_URL: '',
        SUPABASE_ANON_KEY: '',
        VITE_SUPABASE_URL: '',
        VITE_SUPABASE_ANON_KEY: '',
        RATE_LIMIT_SECRET: '',
      },
    },
  ],
})
