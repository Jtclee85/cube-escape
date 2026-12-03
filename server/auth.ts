import { HttpError } from './http.js'

export interface Teacher {
  id: string
}

export type TeacherVerifier = (accessToken: string) => Promise<Teacher | null>

/**
 * 교사 인증: Supabase Auth 가 발급한 access token 을 Supabase Auth 서버에 직접 확인한다
 * (GET /auth/v1/user). 대칭·비대칭 JWT 서명 방식 모두에서 동작하고, 서버에 JWT 비밀키가 필요 없다.
 */
export function supabaseTeacherVerifier(supabaseUrl: string, anonKey: string): TeacherVerifier {
  return async (token) => {
    let res: Response
    try {
      res = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: { authorization: `Bearer ${token}`, apikey: anonKey },
        signal: AbortSignal.timeout(8000),
      })
    } catch {
      throw new HttpError(503, 'auth_unavailable', '인증 서버에 연결할 수 없습니다.')
    }
    if (res.status === 401 || res.status === 403) return null
    if (!res.ok) throw new HttpError(503, 'auth_unavailable', '인증 서버 오류입니다.')
    const body = (await res.json()) as { id?: unknown; is_anonymous?: unknown }
    // 익명 사용자는 교사로 인정하지 않는다
    if (typeof body.id !== 'string' || body.is_anonymous === true) return null
    return { id: body.id }
  }
}
