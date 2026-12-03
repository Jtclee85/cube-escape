import { supabaseTeacherVerifier, type TeacherVerifier } from './auth.js'
import { readConfig, type ServerConfig } from './config.js'
import { getSql, type Sql } from './db.js'

export interface Deps {
  sql: Sql
  cfg: ServerConfig
  verifyTeacher: TeacherVerifier
}

/** 환경 변수에서 의존성을 만든다. 설정이 없으면 503(not_configured). */
export function depsFromEnv(): Deps {
  const cfg = readConfig()
  return { cfg, sql: getSql(cfg.databaseUrl), verifyTeacher: supabaseTeacherVerifier(cfg.supabaseUrl, cfg.supabaseAnonKey) }
}
