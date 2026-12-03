/**
 * 학급코드: 6자리, 영문 대문자+숫자, 혼동 문자(0 O 1 I L) 제외 → 31자 × 6자리 ≈ 8.87억 가지.
 * 암호학적으로 안전한 난수(crypto.getRandomValues)와 거부 샘플링으로 편향 없이 만든다.
 */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 6

export function generateClassCode(
  getRandomValues: (a: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (a) => globalThis.crypto.getRandomValues(a),
): string {
  const n = CODE_ALPHABET.length
  const limit = 256 - (256 % n) // 거부 샘플링 상한 (모듈로 편향 제거)
  let out = ''
  while (out.length < CODE_LENGTH) {
    const buf = getRandomValues(new Uint8Array(16))
    for (const b of buf) {
      if (b < limit && out.length < CODE_LENGTH) out += CODE_ALPHABET[b % n]
    }
  }
  return out
}

/** 입력 정규화: 공백·하이픈 제거, 대문자. 형식이 틀리면 null. */
export function normalizeClassCode(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 32) return null
  const s = input.replace(/[\s-]/g, '').toUpperCase()
  if (s.length !== CODE_LENGTH) return null
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null
  return s
}
