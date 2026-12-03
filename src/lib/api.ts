import type { Cube, Target } from '../core/types'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      cache: 'no-store',
    })
  } catch {
    throw new ApiError(0, 'network', '서버에 연결할 수 없어요. 인터넷 연결을 확인하세요.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const e = data?.error
    throw new ApiError(res.status, e?.code ?? 'http_' + res.status, e?.message ?? `요청 실패 (${res.status})`)
  }
  return data as T
}

export async function classModeStatus(): Promise<'configured' | 'not_configured' | 'unreachable'> {
  try {
    const r = await fetch('/api/health', { cache: 'no-store' })
    if (!r.ok) return 'unreachable'
    const d = await r.json()
    return d.classMode === 'configured' ? 'configured' : 'not_configured'
  } catch {
    return 'unreachable'
  }
}

export interface PublicMission {
  id: string
  difficulty: string
  target: Target
  timeLimitSec: number | null
  showHint: boolean
}
export interface PublicAttempt {
  id: string
  status: 'open' | 'success' | 'fail' | 'timeout'
  startedAt: number
  deadlineAt: number | null
  solveMs: number | null
}
export interface StudentState {
  alias: string
  className: string
  serverNow: number
  mission: PublicMission | null
  attempt: PublicAttempt | null
  summary: { attempts: number; successes: number }
}

export const studentApi = {
  join: (code: string) => post<{ token: string; alias: string; className: string }>('/api/student', { action: 'join', code }),
  state: (token: string) => post<StudentState>('/api/student', { action: 'state' }, token),
  start: (token: string, missionId: string) =>
    post<{ attempt: PublicAttempt; serverNow: number; resumed: boolean }>('/api/student', { action: 'start', missionId }, token),
  submit: (token: string, attemptId: string, cubes: Cube[]) =>
    post<PublicAttempt & { duplicate: boolean }>('/api/student', { action: 'submit', attemptId, cubes }, token),
  leave: (token: string) => post<{ ok: boolean }>('/api/student', { action: 'leave' }, token),
}

export function teacherApi(token: string) {
  const call = <T>(action: string, extra: Record<string, unknown> = {}) => post<T>('/api/teacher', { action, ...extra }, token)
  return { call }
}
