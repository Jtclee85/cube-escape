import react from '@vitejs/plugin-react'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite'

/** 서버 전용 변수: 개발 서버의 /api 미들웨어에서만 쓰고 브라우저 번들에는 넣지 않는다. */
const SERVER_ENV = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'RATE_LIMIT_SECRET', 'RETENTION_DAYS', 'CRON_SECRET']

type Handler = (req: Request) => Promise<Response>

async function bridge(req: IncomingMessage, res: ServerResponse, routes: Record<string, Handler>) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const handler = routes[url.pathname]
  if (!handler) {
    res.statusCode = 404
    res.end('{"error":{"code":"not_found","message":"없는 API 입니다."}}')
    return
  }
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
  if (!headers.has('x-forwarded-for') && req.socket.remoteAddress) headers.set('x-forwarded-for', req.socket.remoteAddress)
  const method = req.method ?? 'GET'
  const r = await handler(
    new Request(url, { method, headers, body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks) }),
  )
  res.statusCode = r.status
  r.headers.forEach((v, k) => res.setHeader(k, v))
  res.end(Buffer.from(await r.arrayBuffer()))
}

/** 로컬 개발·미리보기에서 Vercel 함수와 같은 핸들러를 /api 로 연결 */
function localApi(): Plugin {
  let load: () => Promise<Record<string, Handler>>
  const mount = (server: { middlewares: ViteDevServer['middlewares'] }) =>
    server.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/api/')) return next()
      load()
        .then((routes) => bridge(req, res, routes))
        .catch(next)
    })
  return {
    name: 'cube-escape-local-api',
    configureServer(server) {
      load = async () => (await server.ssrLoadModule('/server/routes.ts')).routes
      mount(server)
    },
    async configurePreviewServer(server) {
      const { createServer } = await import('vite')
      const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', configFile: false })
      load = async () => (await vite.ssrLoadModule('/server/routes.ts')).routes
      mount(server)
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const k of SERVER_ENV) if (env[k] && !process.env[k]) process.env[k] = env[k]
  return {
    plugins: [react(), localApi()],
    build: { chunkSizeWarningLimit: 1500 },
  }
})
