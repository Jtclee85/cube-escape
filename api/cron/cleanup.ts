import { routes } from '../../server/routes.js'

/** Vercel Cron 이 GET 으로 호출한다 (vercel.json 의 crons 참고). */
export function GET(request: Request) {
  return routes['/api/cron/cleanup'](request)
}
