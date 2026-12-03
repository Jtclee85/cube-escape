import postgres from 'postgres'

let cached: { url: string; sql: postgres.Sql } | null = null

/** 서버 전용 DB 연결. Supabase 트랜잭션 풀러(6543)를 위해 prepare: false. */
export function getSql(url: string): postgres.Sql {
  if (cached && cached.url === url) return cached.sql
  const sql = postgres(url, {
    prepare: false,
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
    // 쿼리 파라미터(토큰 해시 등)를 오류 메시지에 싣지 않는다
    debug: false,
  })
  cached = { url, sql }
  return sql
}

export type Sql = postgres.Sql
export type Tx = postgres.TransactionSql
