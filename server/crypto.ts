import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto'

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export function sha256hex(s: string): string {
  return createHash('sha256').update(s).digest('hex')
}

/** 원문 IP 를 저장하지 않기 위한 키 HMAC */
export function hmacKey(secret: string, value: string): string {
  return createHmac('sha256', secret).update(value).digest('hex')
}

export function secureRandomInt(max: number): number {
  return randomInt(max)
}

export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return req.headers.get('x-real-ip') ?? 'unknown'
}

/** 비밀값 비교 (타이밍 공격 완화) */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return ha.equals(hb) && a.length === b.length
}
