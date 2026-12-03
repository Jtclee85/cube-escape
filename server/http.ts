/** 공통 HTTP 유틸. 로그에 토큰·학급코드·요청 본문을 남기지 않는다. */
export class HttpError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: BASE_HEADERS })
}

export function errorResponse(e: HttpError): Response {
  return json({ error: { code: e.code, message: e.message } }, e.status)
}

const MAX_BODY = 32 * 1024

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get('content-length') ?? 0)
  if (len > MAX_BODY) throw new HttpError(413, 'too_large', '요청이 너무 큽니다.')
  const text = await req.text()
  if (text.length > MAX_BODY) throw new HttpError(413, 'too_large', '요청이 너무 큽니다.')
  try {
    const v = text ? JSON.parse(text) : {}
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error()
    return v as Record<string, unknown>
  } catch {
    throw new HttpError(400, 'bad_json', '요청 형식이 올바르지 않습니다.')
  }
}

export function bearer(req: Request): string | null {
  const h = req.headers.get('authorization')
  if (!h || !h.startsWith('Bearer ')) return null
  const t = h.slice(7).trim()
  return t.length > 0 && t.length < 4096 ? t : null
}

export function str(v: unknown, max = 200): string | null {
  return typeof v === 'string' && v.length <= max ? v : null
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function uuid(v: unknown): string {
  if (typeof v !== 'string' || !UUID_RE.test(v)) throw new HttpError(400, 'bad_id', '잘못된 식별자입니다.')
  return v
}

/** 핸들러 감싸기: 예상치 못한 오류는 일반 메시지로만 응답하고, 로그에는 오류 종류만 남긴다. */
export async function guard(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof HttpError) return errorResponse(e)
    const name = e instanceof Error ? e.name : 'unknown'
    const code = (e as { code?: string })?.code
    console.error('[api] unexpected error', name, code ?? '')
    return errorResponse(new HttpError(500, 'internal', '서버 오류가 발생했습니다. 잠시 후 다시 시도하세요.'))
  }
}
