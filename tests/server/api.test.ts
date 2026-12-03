/**
 * 서버 함수 통합 테스트 (실제 PostgreSQL 필요).
 * TEST_DATABASE_ADMIN_URL 이 없으면 건너뛴다. 예:
 *   TEST_DATABASE_ADMIN_URL=postgres://postgres@localhost:54329/postgres npm run test:server
 * 매 실행마다 임시 DB 를 만들고, Supabase 역할 흉내(shim) + 저장소의 마이그레이션을 적용한다.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { maximalSolution } from '../../src/core/judge'
import { heightsToCubes } from '../../src/core/structure'
import type { Target } from '../../src/core/types'
import type { Deps } from '../../server/deps'
import { guard } from '../../server/http'
import { handleStudent } from '../../server/student'
import { handleTeacher } from '../../server/teacher'
import { handleCleanup } from '../../server/cleanup'
import { JOIN_FAILURE_LIMIT } from '../../src/core/policy'

const ADMIN = process.env.TEST_DATABASE_ADMIN_URL
const dbName = `cube_it_${process.pid}_${Date.now()}`
const TEACHER_A = '11111111-1111-4111-8111-111111111111'
const TEACHER_B = '22222222-2222-4222-8222-222222222222'

let admin: postgres.Sql
let sql: postgres.Sql
let deps: Deps

function call(handler: typeof handleStudent, body: unknown, opts: { token?: string; ip?: string } = {}) {
  const req = new Request('http://local/api', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      'x-forwarded-for': opts.ip ?? '10.0.0.1',
    },
    body: JSON.stringify(body),
  })
  return guard(() => handler(req, deps)).then(async (r) => ({ status: r.status, body: (await r.json()) as any }))
}
const student = (body: unknown, token?: string, ip?: string) => call(handleStudent, body, { token, ip })
const teacher = (body: unknown, token: string) => call(handleTeacher, body, { token })

describe.skipIf(!ADMIN)('서버 함수 + DB (통합)', () => {
  beforeAll(async () => {
    admin = postgres(ADMIN!, { onnotice: () => {} })
    await admin.unsafe(`create database ${dbName}`)
    const url = new URL(ADMIN!)
    url.pathname = `/${dbName}`
    sql = postgres(url.toString(), { onnotice: () => {}, prepare: false })
    await sql.unsafe(readFileSync('tests/db/supabase-shim.sql', 'utf8'))
    for (const f of readdirSync('supabase/migrations').sort()) {
      await sql.unsafe(readFileSync(join('supabase/migrations', f), 'utf8'))
    }
    await sql`insert into auth.users (id, email) values (${TEACHER_A}, 'a@example.test'), (${TEACHER_B}, 'b@example.test')`
    deps = {
      sql,
      cfg: {
        databaseUrl: url.toString(),
        supabaseUrl: 'http://unused',
        supabaseAnonKey: 'unused',
        rateLimitSecret: 'test-secret',
        retentionDays: 90,
        cronSecret: 'cron-secret',
      },
      // 테스트용 교사 확인: 토큰 'tA' → 교사 A, 'tB' → 교사 B
      verifyTeacher: async (t) => (t === 'tA' ? { id: TEACHER_A } : t === 'tB' ? { id: TEACHER_B } : null),
    }
  })
  afterAll(async () => {
    await sql?.end()
    await admin?.unsafe(`drop database if exists ${dbName} with (force)`)
    await admin?.end()
  })

  let classId = ''
  let code = ''
  let tokenS1 = ''
  let tokenS2 = ''
  let missionId = ''
  let target: Target

  it('교사가 학급을 만들고 학급코드를 발급한다 (혼동 문자 없음)', async () => {
    const r = await teacher({ action: 'createClass', name: '3학년 2반' }, 'tA')
    expect(r.status).toBe(200)
    classId = r.body.class.id
    const c = await teacher({ action: 'issueCode', classId }, 'tA')
    code = c.body.joinCode
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/)
    const again = await teacher({ action: 'issueCode', classId }, 'tA')
    expect(again.body.joinCode).not.toBe(code) // 재발급 → 이전 코드 무효
    code = again.body.joinCode
  })

  it('8. 다른 교사는 이 학급을 조회·수정·삭제할 수 없다', async () => {
    for (const action of ['classDetail', 'issueCode', 'closeCode', 'deleteClass', 'publishMission', 'closeMission']) {
      const r = await teacher({ action, classId, difficulty: 'easy' }, 'tB')
      expect(r.status, action).toBe(404)
    }
    const list = await teacher({ action: 'listClasses' }, 'tB')
    expect(list.body.classes).toEqual([])
    const noAuth = await teacher({ action: 'listClasses' }, 'bogus')
    expect(noAuth.status).toBe(401)
  })

  it('학생 입장: 코드 정규화(소문자·공백·하이픈), 자동 별칭, 토큰 발급', async () => {
    const messy = `${code.slice(0, 3).toLowerCase()}-${code.slice(3)} `
    const r = await student({ action: 'join', code: messy })
    expect(r.status).toBe(200)
    expect(r.body.alias).toMatch(/^.+ .+ \d{2}$/)
    expect(r.body.className).toBe('3학년 2반')
    tokenS1 = r.body.token
    const r2 = await student({ action: 'join', code })
    tokenS2 = r2.body.token
    // DB 에는 토큰 원문이 없다
    const rows = await sql`select session_token_hash from public.students`
    expect(rows.every((x) => x.session_token_hash !== tokenS1 && /^[0-9a-f]{64}$/.test(x.session_token_hash))).toBe(true)
  })

  it('미션 전: 대기실 상태', async () => {
    const r = await student({ action: 'state' }, tokenS1)
    expect(r.status).toBe(200)
    expect(r.body.mission).toBeNull()
  })

  it('교사가 미션을 배포하면 학생은 목표 투영만 받는다 (원본 정답·seed 없음)', async () => {
    const p = await teacher({ action: 'publishMission', classId, difficulty: 'easy', timeLimitSec: 60, showHint: false }, 'tA')
    expect(p.status).toBe(200)
    missionId = p.body.mission.id
    const r = await student({ action: 'state' }, tokenS1)
    expect(r.body.mission.id).toBe(missionId)
    expect(r.body.mission.showHint).toBe(false)
    expect(r.body.mission.timeLimitSec).toBe(60)
    target = r.body.mission.target
    const raw = JSON.stringify(r.body)
    expect(raw).not.toMatch(/seed|solution/i)
  })

  let attemptId = ''
  it('7. 시작은 서버 시각 기준이고, 다시 시작(새로고침)해도 같은 시도·같은 마감이다', async () => {
    const a = await student({ action: 'start', missionId }, tokenS1)
    expect(a.status).toBe(200)
    attemptId = a.body.attempt.id
    expect(a.body.attempt.deadlineAt - a.body.attempt.startedAt).toBeCloseTo(60000, -2)
    const b = await student({ action: 'start', missionId }, tokenS1)
    expect(b.body.resumed).toBe(true)
    expect(b.body.attempt.id).toBe(attemptId)
    expect(b.body.attempt.deadlineAt).toBe(a.body.attempt.deadlineAt)
    const st = await student({ action: 'state' }, tokenS1)
    expect(st.body.attempt.id).toBe(attemptId)
  })

  it('4. 서버도 공중 배치·범위 초과·겹침을 거부하고 시도는 열린 채로 둔다', async () => {
    for (const cubes of [[{ x: 0, y: 1, z: 0 }], [{ x: 9, y: 0, z: 0 }], [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }], 'x']) {
      const r = await student({ action: 'submit', attemptId, cubes }, tokenS1)
      expect(r.status).toBe(400)
      expect(r.body.error.code).toBe('invalid_structure')
    }
  })

  it('2. 클라이언트가 성공이라고 주장해도 서버가 다시 계산해 실패 처리한다', async () => {
    const r = await student({ action: 'submit', attemptId, cubes: [{ x: 0, y: 0, z: 0 }], success: true, status: 'success' }, tokenS1)
    expect(r.status).toBe(200)
    expect(r.body.status).toBe('fail')
    expect(r.body.back.missing.length + r.body.back.extra.length + r.body.left.missing.length + r.body.left.extra.length).toBeGreaterThan(0)
  })

  it('7. 중복 제출은 같은 시도로 처리되어 결과가 바뀌지 않는다', async () => {
    const sol = heightsToCubes(maximalSolution(target))
    const r = await student({ action: 'submit', attemptId, cubes: sol }, tokenS1)
    expect(r.body.duplicate).toBe(true)
    expect(r.body.status).toBe('fail')
  })

  it('8. 다른 학생의 시도에는 제출할 수 없다', async () => {
    const r = await student({ action: 'submit', attemptId, cubes: [] }, tokenS2)
    expect(r.status).toBe(404)
  })

  it('1·3. 다시 도전: 두 투영을 만족하면 (원본과 달라도) 성공', async () => {
    const a = await student({ action: 'start', missionId }, tokenS1)
    expect(a.body.resumed).toBe(false)
    const sol = heightsToCubes(maximalSolution(target))
    const r = await student({ action: 'submit', attemptId: a.body.attempt.id, cubes: sol }, tokenS1)
    expect(r.body.status).toBe('success')
    expect(r.body.backOk && r.body.leftOk).toBe(true)
    expect(r.body.solveMs).toBeGreaterThanOrEqual(0)
    expect(r.body.solveMs).toBeLessThanOrEqual(60000)
    // 큐브 배열은 저장하지 않는다
    const cols = await sql`select column_name from information_schema.columns where table_name = 'attempts'`
    expect(cols.map((c) => c.column_name)).not.toContain('cubes')
  })

  it('7. 마감 + 유예 후 도착한 제출은 판정하지 않고 시간 초과로 기록한다', async () => {
    const a = await student({ action: 'start', missionId }, tokenS2)
    await sql`update public.attempts set started_at = now() - interval '70 seconds', deadline_at = now() - interval '10 seconds' where id = ${a.body.attempt.id}`
    const sol = heightsToCubes(maximalSolution(target))
    const r = await student({ action: 'submit', attemptId: a.body.attempt.id, cubes: sol }, tokenS2)
    expect(r.body.status).toBe('timeout')
    // 마감 직후(유예 안) 도착은 정상 판정
    const b = await student({ action: 'start', missionId }, tokenS2)
    await sql`update public.attempts set started_at = now() - interval '61 seconds', deadline_at = now() - interval '1 second' where id = ${b.body.attempt.id}`
    const r2 = await student({ action: 'submit', attemptId: b.body.attempt.id, cubes: sol }, tokenS2)
    expect(r2.body.status).toBe('success')
    expect(r2.body.solveMs).toBe(60000) // 제한 시간으로 상한
  })

  it('7. 마감이 지난 열린 시도는 새로 시작할 때 시간 초과로 확정된다', async () => {
    const a = await student({ action: 'start', missionId }, tokenS2)
    await sql`update public.attempts set deadline_at = now() - interval '30 seconds' where id = ${a.body.attempt.id}`
    const b = await student({ action: 'start', missionId }, tokenS2)
    expect(b.body.attempt.id).not.toBe(a.body.attempt.id)
    const [row] = await sql`select status from public.attempts where id = ${a.body.attempt.id}`
    expect(row.status).toBe('timeout')
  })

  it('교사 결과: 학생별 도전 횟수·성공·풀이 시간', async () => {
    const r = await teacher({ action: 'classDetail', classId }, 'tA')
    expect(r.status).toBe(200)
    expect(r.body.students).toHaveLength(2)
    expect(r.body.students[0].recent).toBe(true)
    const s1 = r.body.students[0].id
    const row = r.body.results.find((x: any) => x.studentId === s1 && x.missionId === missionId)
    expect(row).toMatchObject({ attempts: 2, successes: 1 })
    expect(JSON.stringify(r.body)).not.toMatch(/session_token|token_hash/)
  })

  it('8. 다른 학급 학생은 이 학급 미션을 시작할 수 없다', async () => {
    const c2 = await teacher({ action: 'createClass', name: '다른 반' }, 'tB')
    const code2 = (await teacher({ action: 'issueCode', classId: c2.body.class.id }, 'tB')).body.joinCode
    const other = await student({ action: 'join', code: code2 })
    const r = await student({ action: 'start', missionId }, other.body.token)
    expect(r.status).toBe(404)
    const st = await student({ action: 'state' }, other.body.token)
    expect(st.body.mission).toBeNull()
    // 학생 토큰으로 교사 API 호출 불가
    const t = await teacher({ action: 'listClasses' }, other.body.token)
    expect(t.status).toBe(401)
  })

  it('미션 종료 후 제출은 시간 초과, 새 시작은 거부', async () => {
    const a = await student({ action: 'start', missionId }, tokenS1)
    await teacher({ action: 'closeMission', classId }, 'tA')
    const [row] = await sql`select status from public.attempts where id = ${a.body.attempt.id}`
    expect(row.status).toBe('timeout')
    const r = await student({ action: 'start', missionId }, tokenS1)
    expect(r.status).toBe(409)
  })

  it('접속 종료: 코드가 없어지고 학생 세션이 끝난다', async () => {
    await teacher({ action: 'closeCode', classId }, 'tA')
    const r = await student({ action: 'state' }, tokenS1)
    expect(r.status).toBe(401)
    const j = await student({ action: 'join', code }, undefined, '10.9.9.9')
    expect(j.status).toBe(404)
  })

  it('학급코드 무차별 대입: IP 별 실패 횟수 제한', async () => {
    const ip = '203.0.113.7'
    const c3 = await teacher({ action: 'createClass', name: '제한 테스트' }, 'tA')
    const good = (await teacher({ action: 'issueCode', classId: c3.body.class.id }, 'tA')).body.joinCode
    for (let i = 0; i < JOIN_FAILURE_LIMIT; i++) {
      const r = await student({ action: 'join', code: i % 2 ? 'ZZZZZZ' : '!!' }, undefined, ip)
      expect([400, 404]).toContain(r.status)
    }
    const blocked = await student({ action: 'join', code: good }, undefined, ip)
    expect(blocked.status).toBe(429)
    const otherIp = await student({ action: 'join', code: good }, undefined, '198.51.100.1')
    expect(otherIp.status).toBe(200)
    const keys = await sql`select key_hash from public.join_rate_limits`
    expect(keys.every((k) => k.key_hash !== ip && /^[0-9a-f]{64}$/.test(k.key_hash))).toBe(true)
  })

  it('8. RLS: 교사는 자기 학급만, 토큰 해시 열은 읽을 수 없고, anon 은 아무것도 못 본다', async () => {
    const asRole = async <T>(role: string, sub: string | null, q: (tx: postgres.TransactionSql) => Promise<T>) =>
      sql.begin(async (tx) => {
        await tx.unsafe(`set local role ${role}`)
        if (sub) await tx`select set_config('request.jwt.claim.sub', ${sub}, true)`
        return q(tx)
      })
    const mine = await asRole('authenticated', TEACHER_B, (tx) => tx`select id from public.classes`)
    expect(mine.length).toBe(1)
    const students = await asRole('authenticated', TEACHER_B, (tx) => tx`select id, alias from public.students`)
    expect(students.length).toBe(1) // B 학급 학생 1명만
    const attempts = await asRole('authenticated', TEACHER_B, (tx) => tx`select id from public.attempts`)
    expect(attempts.length).toBe(0)
    await expect(asRole('authenticated', TEACHER_B, (tx) => tx`select session_token_hash from public.students`)).rejects.toThrow(/permission denied/)
    await expect(
      asRole('authenticated', TEACHER_B, (tx) => tx`insert into public.classes (teacher_id, name, join_code) values (${TEACHER_B}, 'x', 'AAAAAA')`),
    ).rejects.toThrow(/permission denied/)
    await expect(asRole('authenticated', TEACHER_B, (tx) => tx`update public.attempts set status = 'success'`)).rejects.toThrow(/permission denied/)
    await expect(asRole('authenticated', TEACHER_B, (tx) => tx`update public.classes set join_code = 'AAAAAA'`)).rejects.toThrow(/permission denied/)
    // 다른 교사 학급 삭제 시도 → 0행
    const del = await asRole('authenticated', TEACHER_B, (tx) => tx`delete from public.classes where id = ${classId} returning id`)
    expect(del.length).toBe(0)
    await expect(asRole('anon', null, (tx) => tx`select * from public.classes`)).rejects.toThrow(/permission denied/)
    await expect(asRole('anon', null, (tx) => tx`select * from public.students`)).rejects.toThrow(/permission denied/)
    await expect(asRole('authenticated', TEACHER_B, (tx) => tx`select public.cleanup_expired_data(1)`)).rejects.toThrow(/permission denied/)
  })

  it('보관 기간 정리: CRON_SECRET 필요, 마지막 활동 후 기간이 지난 학생 기록 삭제', async () => {
    const mk = (auth?: string) =>
      handleCleanup(new Request('http://local/api/cron/cleanup', { headers: auth ? { authorization: auth } : {} }), deps).catch((e) => e)
    expect((await mk()).status).toBe(401)
    expect((await mk('Bearer wrong')).status).toBe(401)
    const before = (await sql`select count(*)::int as n from public.students`)[0].n
    await sql`update public.students set last_seen_at = now() - interval '91 days' where class_id = ${classId}`
    const r = await mk('Bearer cron-secret')
    expect(r.status).toBe(200)
    const body = await r.json()
    expect(body.deleted.students).toBe(2)
    const after = (await sql`select count(*)::int as n from public.students`)[0].n
    expect(after).toBe(before - 2)
    const left = await sql`select count(*)::int as n from public.attempts a join public.missions m on m.id = a.mission_id where m.class_id = ${classId}`
    expect(left[0].n).toBe(0)
  })

  it('학급 삭제 시 관련 미션·학생·기록이 함께 삭제된다', async () => {
    const c = await teacher({ action: 'createClass', name: '삭제 테스트' }, 'tA')
    const id = c.body.class.id
    const jc = (await teacher({ action: 'issueCode', classId: id }, 'tA')).body.joinCode
    await teacher({ action: 'publishMission', classId: id, difficulty: 'tutorial' }, 'tA')
    const s = await student({ action: 'join', code: jc }, undefined, '10.1.1.1')
    const st = await student({ action: 'state' }, s.body.token)
    await student({ action: 'start', missionId: st.body.mission.id }, s.body.token)
    const d = await teacher({ action: 'deleteClass', classId: id }, 'tA')
    expect(d.status).toBe(200)
    for (const t of ['missions', 'students']) {
      const [{ n }] = await sql.unsafe(`select count(*)::int as n from public.${t} where class_id = $1`, [id])
      expect(n, t).toBe(0)
    }
    const gone = await student({ action: 'state' }, s.body.token)
    expect(gone.status).toBe(401)
  })
})
