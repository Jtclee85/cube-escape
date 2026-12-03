import { DEFAULT_RETENTION_DAYS } from '../src/core/policy.js'
import { HttpError } from './http.js'

/**
 * 서버 전용 환경 변수. 이 값들은 브라우저 번들에 들어가지 않는다 (VITE_ 접두사 없음).
 * 누락 시 성공처럼 꾸미지 않고 503 'not_configured' 로 응답한다.
 */
export interface ServerConfig {
  databaseUrl: string
  supabaseUrl: string
  supabaseAnonKey: string
  rateLimitSecret: string
  retentionDays: number
  cronSecret: string | null
}

export function readConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const missing: string[] = []
  const need = (k: string) => {
    const v = env[k]
    if (!v) missing.push(k)
    return v ?? ''
  }
  const cfg: ServerConfig = {
    databaseUrl: need('DATABASE_URL'),
    supabaseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, ''),
    supabaseAnonKey: env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '',
    rateLimitSecret: need('RATE_LIMIT_SECRET'),
    retentionDays: Number(env.RETENTION_DAYS) > 0 ? Math.floor(Number(env.RETENTION_DAYS)) : DEFAULT_RETENTION_DAYS,
    cronSecret: env.CRON_SECRET || null,
  }
  if (!cfg.supabaseUrl) missing.push('SUPABASE_URL')
  if (!cfg.supabaseAnonKey) missing.push('SUPABASE_ANON_KEY')
  if (missing.length) {
    // 변수 '이름'만 알려 준다 (값은 노출하지 않음)
    throw new HttpError(503, 'not_configured', `서버 설정이 완료되지 않았습니다: ${missing.join(', ')}`)
  }
  return cfg
}
