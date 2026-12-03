import { generateAlias } from '../src/core/alias.js'
import { normalizeClassCode } from '../src/core/classCode.js'
import { judge } from '../src/core/judge.js'
import {
  HEARTBEAT_INTERVAL_MS,
  JOIN_FAILURE_LIMIT,
  JOIN_WINDOW_MINUTES,
  MAX_STUDENTS_PER_CLASS,
  SUBMIT_GRACE_MS,
} from '../src/core/policy.js'
import { validateCubes, structureErrorMessage } from '../src/core/structure.js'
import type { Target } from '../src/core/types.js'
import { clientIp, hmacKey, newSessionToken, secureRandomInt, sha256hex } from './crypto.js'
import type { Deps } from './deps.js'
import { HttpError, bearer, json, readJson, uuid } from './http.js'
import type { Sql, Tx } from './db.js'

interface StudentRow {
  id: string
  class_id: string
  alias: string
  class_name: string
  last_seen_ms: number
  now_ms: number
}

/** 학생 세션 확인: Authorization: Bearer <세션 토큰>. DB 에는 해시만 있다. */
async function requireStudent(req: Request, sql: Sql): Promise<StudentRow> {
  const token = bearer(req)
  if (!token) throw new HttpError(401, 'no_session', '입장 정보가 없습니다. 학급코드로 다시 입장하세요.')
  const rows = await sql<StudentRow[]>`
    select s.id, s.class_id, s.alias, c.name as class_name,
           extract(epoch from s.last_seen_at) * 1000 as last_seen_ms,
           extract(epoch from clock_timestamp()) * 1000 as now_ms
      from public.students s join public.classes c on c.id = s.class_id
     where s.session_token_hash = ${sha256hex(token)} and s.revoked_at is null`
  if (!rows.length) throw new HttpError(401, 'session_ended', '접속이 종료되었습니다. 학급코드로 다시 입장하세요.')
  const s = rows[0]
  return { ...s, last_seen_ms: Number(s.last_seen_ms), now_ms: Number(s.now_ms) }
}

/** 최소한의 heartbeat: 마지막 접속 시각을 일정 간격으로만 갱신 */
async function touch(sql: Sql, s: StudentRow) {
  if (s.now_ms - s.last_seen_ms < HEARTBEAT_INTERVAL_MS / 2) return
  await sql`update public.students set last_seen_at = now() where id = ${s.id}`
  await sql`update public.classes set last_activity_at = now() where id = ${s.class_id}`
}

interface MissionRow {
  id: string
  class_id: string
  difficulty: string
  board_w: number
  board_h: number
  board_d: number
  target_back: number[][]
  target_left: number[][]
  time_limit_sec: number | null
  show_projection_hint: boolean
  status: string
}

/** 학생에게 보내는 미션 정보. 원본 정답 구조물과 seed 는 보내지 않는다. */
export function publicMission(m: MissionRow) {
  return {
    id: m.id,
    difficulty: m.difficulty,
    target: { size: { w: m.board_w, h: m.board_h, d: m.board_d }, back: m.target_back, left: m.target_left } as Target,
    timeLimitSec: m.time_limit_sec,
    showHint: m.show_projection_hint,
  }
}

interface AttemptRow {
  id: string
  status: string
  started_ms: number
  deadline_ms: number | null
  back_ok: boolean | null
  left_ok: boolean | null
  solve_ms: number | null
  cube_count: number | null
}

const ATTEMPT_COLS = (sql: Sql | Tx) => sql`
  id, status, back_ok, left_ok, solve_ms, cube_count,
  extract(epoch from started_at) * 1000 as started_ms,
  extract(epoch from deadline_at) * 1000 as deadline_ms`

function publicAttempt(a: AttemptRow) {
  return {
    id: a.id,
    status: a.status,
    startedAt: Number(a.started_ms),
    deadlineAt: a.deadline_ms === null ? null : Number(a.deadline_ms),
    backOk: a.back_ok,
    leftOk: a.left_ok,
    solveMs: a.solve_ms,
  }
}

async function recordJoinFailure(sql: Sql, key: string) {
  await sql`
    insert into public.join_rate_limits (key_hash, window_start, failures)
    values (${key}, date_bin(${`${JOIN_WINDOW_MINUTES} minutes`}::interval, now(), timestamptz '2000-01-01'), 1)
    on conflict (key_hash, window_start) do update set failures = public.join_rate_limits.failures + 1`
}

async function join(req: Request, body: Record<string, unknown>, deps: Deps) {
  const { sql, cfg } = deps
  const key = hmacKey(cfg.rateLimitSecret, clientIp(req))
  const [{ failures }] = await sql<{ failures: number }[]>`
    select coalesce(sum(failures), 0)::int as failures from public.join_rate_limits
     where key_hash = ${key} and window_start > now() - ${`${JOIN_WINDOW_MINUTES * 2} minutes`}::interval`
  if (failures >= JOIN_FAILURE_LIMIT) {
    throw new HttpError(429, 'rate_limited', `잘못된 코드 입력이 너무 많습니다. ${JOIN_WINDOW_MINUTES}분 뒤에 다시 시도하세요.`)
  }
  const code = normalizeClassCode(body.code)
  if (!code) {
    await recordJoinFailure(sql, key)
    throw new HttpError(400, 'bad_code', '학급코드는 영문과 숫자 6자리예요. 다시 확인해 주세요.')
  }
  const classes = await sql<{ id: string; name: string }[]>`
    select id, name from public.classes where join_code = ${code}`
  if (!classes.length) {
    await recordJoinFailure(sql, key)
    throw new HttpError(404, 'code_not_found', '학급코드를 찾을 수 없어요. 선생님께 코드를 확인해 주세요.')
  }
  const cls = classes[0]
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.students where class_id = ${cls.id} and revoked_at is null`
  if (n >= MAX_STUDENTS_PER_CLASS) throw new HttpError(409, 'class_full', '이 학급의 입장 인원이 가득 찼어요.')

  const token = newSessionToken()
  for (let i = 0; i < 8; i++) {
    const alias = generateAlias(secureRandomInt)
    try {
      await sql`
        insert into public.students (class_id, alias, session_token_hash)
        values (${cls.id}, ${alias}, ${sha256hex(token)})`
      await sql`update public.classes set last_activity_at = now() where id = ${cls.id}`
      return json({ token, alias, className: cls.name })
    } catch (e) {
      if ((e as { code?: string }).code !== '23505') throw e
    }
  }
  throw new HttpError(503, 'alias_exhausted', '별칭을 만들지 못했어요. 다시 시도하세요.')
}

async function activeMission(sql: Sql | Tx, classId: string): Promise<MissionRow | null> {
  const rows = await sql<MissionRow[]>`
    select * from public.missions where class_id = ${classId} and status = 'active'`
  return rows[0] ?? null
}

async function state(req: Request, deps: Deps) {
  const { sql } = deps
  const s = await requireStudent(req, sql)
  await touch(sql, s)
  const m = await activeMission(sql, s.class_id)
  let attempt = null
  let summary = { attempts: 0, successes: 0 }
  if (m) {
    const open = await sql<AttemptRow[]>`
      select ${ATTEMPT_COLS(sql)} from public.attempts
       where student_id = ${s.id} and mission_id = ${m.id} and status = 'open'`
    // 마감이 지난 열린 시도는 결과 조회 시 '시간 초과'로 본다 (submit/start 에서 확정)
    if (open[0]) attempt = publicAttempt(open[0])
    const [sm] = await sql<{ attempts: number; successes: number }[]>`
      select count(*) filter (where status <> 'open')::int as attempts,
             count(*) filter (where status = 'success')::int as successes
        from public.attempts where student_id = ${s.id} and mission_id = ${m.id}`
    summary = sm
  }
  return json({
    alias: s.alias,
    className: s.class_name,
    serverNow: s.now_ms,
    mission: m ? publicMission(m) : null,
    attempt,
    summary,
    graceMs: SUBMIT_GRACE_MS,
  })
}

async function nowMs(sql: Sql | Tx): Promise<number> {
  const [{ t }] = await sql<{ t: number }[]>`select extract(epoch from clock_timestamp()) * 1000 as t`
  return Number(t)
}

/**
 * 시도 시작. 서버 시각으로 시작·마감을 정한다.
 * 진행 중인 시도가 있으면 그대로 돌려준다 → 새로고침·탭 전환으로 시간이 늘어나지 않는다.
 */
async function start(req: Request, body: Record<string, unknown>, deps: Deps) {
  const s = await requireStudent(req, deps.sql)
  const missionId = uuid(body.missionId)
  const result = await deps.sql.begin(async (tx) => {
    await tx`select id from public.students where id = ${s.id} for update`
    const ms = await tx<MissionRow[]>`
      select * from public.missions where id = ${missionId} and class_id = ${s.class_id}`
    const m = ms[0]
    if (!m) throw new HttpError(404, 'mission_not_found', '미션을 찾을 수 없어요.')
    if (m.status !== 'active') throw new HttpError(409, 'mission_closed', '선생님이 미션을 종료했어요.')
    const open = await tx<AttemptRow[]>`
      select ${ATTEMPT_COLS(tx)} from public.attempts
       where student_id = ${s.id} and mission_id = ${m.id} and status = 'open'`
    const now = await nowMs(tx)
    if (open[0]) {
      const a = open[0]
      if (a.deadline_ms === null || now <= Number(a.deadline_ms) + SUBMIT_GRACE_MS) return { attempt: a, now, resumed: true }
      await tx`update public.attempts set status = 'timeout' where id = ${a.id}`
    }
    const [a] = await tx<AttemptRow[]>`
      insert into public.attempts (mission_id, student_id, started_at, deadline_at)
      values (${m.id}, ${s.id}, clock_timestamp(),
              case when ${m.time_limit_sec}::int is null then null
                   else clock_timestamp() + make_interval(secs => ${m.time_limit_sec}::int) end)
      returning ${ATTEMPT_COLS(tx)}`
    return { attempt: a, now: await nowMs(tx), resumed: false }
  })
  await deps.sql`update public.students set last_seen_at = now() where id = ${s.id}`
  return json({ attempt: publicAttempt(result.attempt), serverNow: result.now, resumed: result.resumed })
}

/**
 * 제출. 서버가 좌표·쌓기 규칙·두 투영을 다시 계산해 판정한다 (클라이언트의 성공 여부는 받지 않음).
 * - 이미 판정된 시도에 다시 제출하면 저장된 결과를 그대로 돌려준다 (중복 제출 = 같은 시도).
 * - 마감 + 유예(3초) 뒤에 도착하면 구조물을 판정하지 않고 '시간 초과'로 기록한다.
 * - 최종 큐브 배열은 판정에만 쓰고 저장하지 않는다.
 */
async function submitAttempt(req: Request, body: Record<string, unknown>, deps: Deps) {
  const s = await requireStudent(req, deps.sql)
  const attemptId = uuid(body.attemptId)
  const out = await deps.sql.begin(async (tx) => {
    const rows = await tx<(AttemptRow & MissionRow & { mission_status: string; now_ms: number })[]>`
      select a.id, a.status, a.back_ok, a.left_ok, a.solve_ms, a.cube_count,
             extract(epoch from a.started_at) * 1000 as started_ms,
             extract(epoch from a.deadline_at) * 1000 as deadline_ms,
             m.board_w, m.board_h, m.board_d, m.target_back, m.target_left, m.time_limit_sec,
             m.status as mission_status,
             extract(epoch from clock_timestamp()) * 1000 as now_ms
        from public.attempts a join public.missions m on m.id = a.mission_id
       where a.id = ${attemptId} and a.student_id = ${s.id}
       for update of a`
    const a = rows[0]
    if (!a) throw new HttpError(404, 'attempt_not_found', '도전 기록을 찾을 수 없어요.')
    if (a.status !== 'open') return { ...publicAttempt(a), duplicate: true }
    const now = Number(a.now_ms)
    const late = a.deadline_ms !== null && now > Number(a.deadline_ms) + SUBMIT_GRACE_MS
    if (late || a.mission_status !== 'active') {
      await tx`update public.attempts set status = 'timeout' where id = ${a.id}`
      return { ...publicAttempt({ ...a, status: 'timeout' }), duplicate: false }
    }
    const size = { w: a.board_w, h: a.board_h, d: a.board_d }
    const v = validateCubes(body.cubes, size)
    if (!v.ok) throw new HttpError(400, 'invalid_structure', structureErrorMessage(v.error))
    const target: Target = { size, back: a.target_back, left: a.target_left }
    const r = judge(v.cubes, target)
    const limitMs = a.time_limit_sec === null ? Number.MAX_SAFE_INTEGER : a.time_limit_sec * 1000
    const solveMs = Math.max(0, Math.min(Math.round(now - Number(a.started_ms)), limitMs, 2_000_000_000))
    const status = r.success ? 'success' : 'fail'
    await tx`
      update public.attempts
         set status = ${status}, submitted_at = clock_timestamp(), back_ok = ${r.back.ok}, left_ok = ${r.left.ok},
             cube_count = ${v.cubes.length}, solve_ms = ${solveMs}
       where id = ${a.id}`
    return {
      ...publicAttempt({ ...a, status, back_ok: r.back.ok, left_ok: r.left.ok, solve_ms: solveMs }),
      duplicate: false,
      back: { extra: r.back.extra, missing: r.back.missing },
      left: { extra: r.left.extra, missing: r.left.missing },
    }
  })
  await deps.sql`update public.students set last_seen_at = now() where id = ${s.id}`
  return json(out)
}

async function leave(req: Request, deps: Deps) {
  const s = await requireStudent(req, deps.sql)
  await deps.sql`update public.students set revoked_at = now() where id = ${s.id}`
  return json({ ok: true })
}

export async function handleStudent(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') throw new HttpError(405, 'method', 'POST 만 허용됩니다.')
  const body = await readJson(req)
  switch (body.action) {
    case 'join':
      return join(req, body, deps)
    case 'state':
      return state(req, deps)
    case 'start':
      return start(req, body, deps)
    case 'submit':
      return submitAttempt(req, body, deps)
    case 'leave':
      return leave(req, deps)
    default:
      throw new HttpError(400, 'bad_action', '알 수 없는 요청입니다.')
  }
}
