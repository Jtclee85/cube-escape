import { safeEqual } from './crypto.js'
import type { Deps } from './deps.js'
import { HttpError, bearer, json } from './http.js'

/**
 * 보관 기간 자동 삭제. Vercel Cron 이 Authorization: Bearer <CRON_SECRET> 으로 호출한다.
 * CRON_SECRET 이 설정되지 않으면 실행하지 않는다.
 */
export async function handleCleanup(req: Request, deps: Deps): Promise<Response> {
  const secret = deps.cfg.cronSecret
  if (!secret) throw new HttpError(503, 'not_configured', 'CRON_SECRET 이 설정되지 않아 정리 작업을 실행하지 않습니다.')
  const token = bearer(req)
  if (!token || !safeEqual(token, secret)) throw new HttpError(401, 'unauthorized', '권한이 없습니다.')
  const [{ result }] = await deps.sql<{ result: Record<string, number> }[]>`
    select public.cleanup_expired_data(${deps.cfg.retentionDays}::int) as result`
  return json({ ok: true, retentionDays: deps.cfg.retentionDays, deleted: result })
}
