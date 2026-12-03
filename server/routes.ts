import { handleCleanup } from './cleanup.js'
import { depsFromEnv } from './deps.js'
import { guard, json } from './http.js'
import { handleStudent } from './student.js'
import { handleTeacher } from './teacher.js'

/** Vercel 함수(api/*.ts)와 로컬 개발 서버가 같은 핸들러를 쓴다. */
export const routes: Record<string, (req: Request) => Promise<Response>> = {
  '/api/student': (req) => guard(async () => handleStudent(req, depsFromEnv())),
  '/api/teacher': (req) => guard(async () => handleTeacher(req, depsFromEnv())),
  '/api/cron/cleanup': (req) => guard(async () => handleCleanup(req, depsFromEnv())),
  '/api/health': (req) =>
    guard(async () => {
      void req
      // 설정 여부만 알려 준다 (값은 노출하지 않음)
      try {
        depsFromEnv()
        return json({ classMode: 'configured' })
      } catch {
        return json({ classMode: 'not_configured' })
      }
    }),
}
