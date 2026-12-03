// E2E 용 DB 를 새로 만든다: Supabase 흉내(shim) + 저장소의 마이그레이션 + 가짜 교사 2명
import { readFileSync, readdirSync } from 'node:fs'
import postgres from 'postgres'

const admin = process.env.TEST_DATABASE_ADMIN_URL
if (!admin) throw new Error('TEST_DATABASE_ADMIN_URL 이 필요합니다')
const name = process.env.E2E_DB_NAME ?? 'cube_e2e'
const a = postgres(admin, { onnotice: () => {} })
await a.unsafe(`drop database if exists ${name} with (force)`)
await a.unsafe(`create database ${name}`)
await a.end()
const url = new URL(admin)
url.pathname = '/' + name
const sql = postgres(url.toString(), { onnotice: () => {} })
await sql.unsafe(readFileSync('tests/db/supabase-shim.sql', 'utf8'))
for (const f of readdirSync('supabase/migrations').sort()) await sql.unsafe(readFileSync('supabase/migrations/' + f, 'utf8'))
await sql`insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'teacher-a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'teacher-b@example.test')`
await sql.end()
console.log('e2e db ready:', name)
