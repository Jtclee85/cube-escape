// E2E 전용 가짜 Supabase Auth: GET /auth/v1/user 만 흉내 낸다.
// 실제 이메일 매직 링크 발송은 검증하지 못하며, README 에 '미검증'으로 기록한다.
import { createServer } from 'node:http'

const PORT = Number(process.env.FAKE_AUTH_PORT ?? 54400)
const USERS = {
  'e2e-teacher-a': { id: 'aaaaaaaa-0000-4000-8000-000000000001', email: 'teacher-a@example.test' },
  'e2e-teacher-b': { id: 'bbbbbbbb-0000-4000-8000-000000000002', email: 'teacher-b@example.test' },
}
createServer((req, res) => {
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-headers', '*')
  if (req.method === 'OPTIONS') return res.end()
  if (req.url?.startsWith('/auth/v1/user')) {
    const token = (req.headers.authorization ?? '').replace(/^Bearer /, '')
    const u = USERS[token]
    res.statusCode = u ? 200 : 401
    res.setHeader('content-type', 'application/json')
    return res.end(JSON.stringify(u ? { ...u, aud: 'authenticated', role: 'authenticated' } : { msg: 'invalid' }))
  }
  if (req.url === '/health') return res.end('ok')
  res.statusCode = 404
  res.end('{}')
}).listen(PORT, () => console.log(`fake auth on ${PORT}`))
