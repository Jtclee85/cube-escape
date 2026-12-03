import { generateClassCode } from '../src/core/classCode.js'
import {
  DEFAULT_TIME_LIMIT_SEC,
  DIFFICULTIES,
  MAX_TIME_LIMIT_SEC,
  MIN_TIME_LIMIT_SEC,
  isDifficultyId,
} from '../src/core/difficulty.js'
import { generatePuzzle, maskSignature, targetSignature } from '../src/core/generator.js'
import { MAX_CLASSES_PER_TEACHER, PRESENCE_WINDOW_SEC, SUBMIT_GRACE_MS } from '../src/core/policy.js'
import type { Teacher } from './auth.js'
import type { Deps } from './deps.js'
import type { Sql, Tx } from './db.js'
import { HttpError, bearer, json, readJson, str, uuid } from './http.js'
import { randomInt } from 'node:crypto'

async function requireTeacher(req: Request, deps: Deps): Promise<Teacher> {
  const token = bearer(req)
  if (!token) throw new HttpError(401, 'no_auth', '교사 로그인이 필요합니다.')
  const t = await deps.verifyTeacher(token)
  if (!t) throw new HttpError(401, 'bad_auth', '로그인이 만료되었습니다. 다시 로그인하세요.')
  return t
}

/** 교사 본인 학급인지 확인. 다른 교사의 학급이면 존재 여부도 드러내지 않고 404. */
async function ownClass(sql: Sql | Tx, teacher: Teacher, classId: string) {
  const rows = await sql<{ id: string; name: string; join_code: string | null }[]>`
    select id, name, join_code from public.classes where id = ${classId} and teacher_id = ${teacher.id}`
  if (!rows.length) throw new HttpError(404, 'class_not_found', '학급을 찾을 수 없습니다.')
  return rows[0]
}

/** 마감 + 유예가 지난 열린 시도를 '시간 초과'로 확정 */
async function finalizeExpired(sql: Sql | Tx, classId: string) {
  await sql`
    update public.attempts a set status = 'timeout'
      from public.missions m
     where a.mission_id = m.id and m.class_id = ${classId} and a.status = 'open'
       and a.deadline_at is not null
       and clock_timestamp() > a.deadline_at + make_interval(secs => ${SUBMIT_GRACE_MS / 1000}::float8)`
}

async function listClasses(teacher: Teacher, deps: Deps) {
  const rows = await deps.sql`
    select c.id, c.name, c.join_code as "joinCode", c.created_at as "createdAt",
           (select count(*)::int from public.students s where s.class_id = c.id and s.revoked_at is null) as "studentCount",
           exists (select 1 from public.missions m where m.class_id = c.id and m.status = 'active') as "missionActive"
      from public.classes c where c.teacher_id = ${teacher.id} order by c.created_at desc`
  return json({ classes: rows })
}

async function createClass(teacher: Teacher, body: Record<string, unknown>, deps: Deps) {
  const name = str(body.name, 40)?.trim()
  if (!name) throw new HttpError(400, 'bad_name', '학급 이름을 1~40자로 입력하세요.')
  const [{ n }] = await deps.sql<{ n: number }[]>`
    select count(*)::int as n from public.classes where teacher_id = ${teacher.id}`
  if (n >= MAX_CLASSES_PER_TEACHER) throw new HttpError(409, 'too_many_classes', `학급은 최대 ${MAX_CLASSES_PER_TEACHER}개까지 만들 수 있습니다.`)
  const [row] = await deps.sql`
    insert into public.classes (teacher_id, name) values (${teacher.id}, ${name}) returning id, name`
  return json({ class: row })
}

async function deleteClass(teacher: Teacher, classId: string, deps: Deps) {
  await ownClass(deps.sql, teacher, classId)
  // 미션·학생 세션·시도 기록이 ON DELETE CASCADE 로 함께 삭제된다.
  // 학생은 Supabase 계정을 쓰지 않으므로 정리할 익명 계정이 없다.
  await deps.sql`delete from public.classes where id = ${classId} and teacher_id = ${teacher.id}`
  return json({ ok: true })
}

/** 학급코드 발급·재발급. 활성 코드 유일성은 DB 의 부분 유니크 인덱스가 보장한다. */
async function issueCode(teacher: Teacher, classId: string, deps: Deps) {
  await ownClass(deps.sql, teacher, classId)
  for (let i = 0; i < 10; i++) {
    const code = generateClassCode()
    try {
      await deps.sql`
        update public.classes set join_code = ${code}, join_code_issued_at = now(), last_activity_at = now()
         where id = ${classId} and teacher_id = ${teacher.id}`
      return json({ joinCode: code })
    } catch (e) {
      if ((e as { code?: string }).code !== '23505') throw e
    }
  }
  throw new HttpError(503, 'code_exhausted', '코드를 만들지 못했습니다. 다시 시도하세요.')
}

/** 접속 종료: 코드를 없애고 이 학급의 모든 학생 세션을 끝낸다 (기록은 유지). */
async function closeCode(teacher: Teacher, classId: string, deps: Deps) {
  await ownClass(deps.sql, teacher, classId)
  await deps.sql.begin(async (tx) => {
    await tx`update public.classes set join_code = null where id = ${classId} and teacher_id = ${teacher.id}`
    await tx`update public.students set revoked_at = now() where class_id = ${classId} and revoked_at is null`
  })
  return json({ ok: true })
}

async function closeActiveMission(tx: Tx, classId: string) {
  // 진행 중이던 시도는 '시간 초과(미제출 종료)'로 확정
  await tx`
    update public.attempts a set status = 'timeout' from public.missions m
     where a.mission_id = m.id and m.class_id = ${classId} and m.status = 'active' and a.status = 'open'`
  await tx`update public.missions set status = 'closed', closed_at = now() where class_id = ${classId} and status = 'active'`
}

/** 학급 전체에 같은 문제를 배포하고 시작 */
async function publishMission(teacher: Teacher, classId: string, body: Record<string, unknown>, deps: Deps) {
  await ownClass(deps.sql, teacher, classId)
  const difficulty = body.difficulty
  if (!isDifficultyId(difficulty)) throw new HttpError(400, 'bad_difficulty', '난이도를 선택하세요.')
  let timeLimit: number | null = DEFAULT_TIME_LIMIT_SEC
  if (body.timeLimitSec === null) timeLimit = null
  else if (body.timeLimitSec !== undefined) {
    const t = Number(body.timeLimitSec)
    if (!Number.isInteger(t) || t < MIN_TIME_LIMIT_SEC || t > MAX_TIME_LIMIT_SEC) {
      throw new HttpError(400, 'bad_time', `제한 시간은 ${MIN_TIME_LIMIT_SEC}~${MAX_TIME_LIMIT_SEC}초입니다.`)
    }
    timeLimit = t
  }
  const showHint = typeof body.showHint === 'boolean' ? body.showHint : DIFFICULTIES[difficulty].defaultHint
  const mission = await deps.sql.begin(async (tx) => {
    const recent = await tx<{ difficulty: string; target_back: number[][]; target_left: number[][]; board_w: number; board_h: number; board_d: number }[]>`
      select difficulty, target_back, target_left, board_w, board_h, board_d from public.missions
       where class_id = ${classId} order by created_at desc limit 20`
    const avoid = recent.map(
      (m) => `${m.board_w}x${m.board_h}x${m.board_d}|${maskSignature(m.target_back)}|${maskSignature(m.target_left)}`,
    )
    const seed = randomInt(1, 2 ** 31)
    const p = generatePuzzle(difficulty, seed, { avoid })
    await closeActiveMission(tx, classId)
    const s = p.target.size
    const [m] = await tx`
      insert into public.missions
        (class_id, difficulty, board_w, board_h, board_d, target_back, target_left, puzzle_seed, time_limit_sec, show_projection_hint)
      values (${classId}, ${difficulty}, ${s.w}, ${s.h}, ${s.d}, ${tx.json(p.target.back)}, ${tx.json(p.target.left)},
              ${seed}, ${timeLimit}, ${showHint})
      returning id, difficulty, time_limit_sec as "timeLimitSec", show_projection_hint as "showHint", created_at as "createdAt"`
    await tx`update public.classes set last_activity_at = now() where id = ${classId}`
    return { ...m, target: p.target, signature: targetSignature(p.target) }
  })
  return json({ mission })
}

async function updateMissionHint(teacher: Teacher, classId: string, body: Record<string, unknown>, deps: Deps) {
  await ownClass(deps.sql, teacher, classId)
  if (typeof body.showHint !== 'boolean') throw new HttpError(400, 'bad_hint', '힌트 설정이 올바르지 않습니다.')
  await deps.sql`update public.missions set show_projection_hint = ${body.showHint} where class_id = ${classId} and status = 'active'`
  return json({ ok: true })
}

async function closeMission(teacher: Teacher, classId: string, deps: Deps) {
  await ownClass(deps.sql, teacher, classId)
  await deps.sql.begin((tx) => closeActiveMission(tx, classId))
  return json({ ok: true })
}

async function classDetail(teacher: Teacher, classId: string, deps: Deps) {
  const cls = await ownClass(deps.sql, teacher, classId)
  await finalizeExpired(deps.sql, classId)
  const students = await deps.sql`
    select id, alias, created_at as "joinedAt", last_seen_at as "lastSeenAt", revoked_at is not null as revoked,
           (revoked_at is null and last_seen_at > now() - make_interval(secs => ${PRESENCE_WINDOW_SEC})) as "recent"
      from public.students where class_id = ${classId} order by created_at`
  const missions = await deps.sql<{ id: string; target_back: number[][]; target_left: number[][]; board_w: number; board_h: number; board_d: number }[]>`
    select id, difficulty, status, time_limit_sec as "timeLimitSec", show_projection_hint as "showHint",
           created_at as "createdAt", closed_at as "closedAt", target_back, target_left, board_w, board_h, board_d
      from public.missions where class_id = ${classId} order by created_at desc`
  const results = await deps.sql`
    select a.student_id as "studentId", a.mission_id as "missionId",
           count(*) filter (where a.status <> 'open')::int as attempts,
           count(*) filter (where a.status = 'success')::int as successes,
           count(*) filter (where a.status = 'timeout')::int as timeouts,
           min(a.solve_ms) filter (where a.status = 'success') as "bestMs",
           (array_agg(a.solve_ms order by a.started_at) filter (where a.status = 'success'))[1] as "firstSuccessMs",
           bool_or(a.status = 'open') as "inProgress"
      from public.attempts a join public.missions m on m.id = a.mission_id
     where m.class_id = ${classId}
     group by a.student_id, a.mission_id`
  const [{ now }] = await deps.sql<{ now: Date }[]>`select now()`
  return json({
    class: { id: cls.id, name: cls.name, joinCode: cls.join_code },
    serverNow: now,
    presenceWindowSec: PRESENCE_WINDOW_SEC,
    students,
    missions: missions.map((m) => {
      const { target_back, target_left, board_w, board_h, board_d, ...rest } = m
      return { ...rest, target: { size: { w: board_w, h: board_h, d: board_d }, back: target_back, left: target_left } }
    }),
    results,
  })
}

export async function handleTeacher(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') throw new HttpError(405, 'method', 'POST 만 허용됩니다.')
  const teacher = await requireTeacher(req, deps)
  const body = await readJson(req)
  const classId = () => uuid(body.classId)
  switch (body.action) {
    case 'listClasses':
      return listClasses(teacher, deps)
    case 'createClass':
      return createClass(teacher, body, deps)
    case 'deleteClass':
      return deleteClass(teacher, classId(), deps)
    case 'issueCode':
      return issueCode(teacher, classId(), deps)
    case 'closeCode':
      return closeCode(teacher, classId(), deps)
    case 'publishMission':
      return publishMission(teacher, classId(), body, deps)
    case 'setHint':
      return updateMissionHint(teacher, classId(), body, deps)
    case 'closeMission':
      return closeMission(teacher, classId(), deps)
    case 'classDetail':
      return classDetail(teacher, classId(), deps)
    default:
      throw new HttpError(400, 'bad_action', '알 수 없는 요청입니다.')
  }
}
