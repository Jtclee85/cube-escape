-- Cube Escape 초기 스키마
-- 교사 소유 학급(classes) / 미션(missions) / 학생 세션(students) / 시도 기록(attempts) 를 분리한다.
-- 학생은 Supabase 계정을 쓰지 않는다. 서버 함수(Vercel)가 무작위 세션 토큰의 해시로 학생을 식별하며,
-- 서버 함수는 서버 전용 DB 연결(DATABASE_URL)로만 학생 데이터에 접근한다.
-- 브라우저(anon / authenticated 역할)에는 교사 본인 학급의 읽기만 RLS 로 허용한다.

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  -- 활성 학급코드. 접속 종료 시 null. 혼동 문자(0 O 1 I L)를 뺀 대문자·숫자 6자리.
  join_code text check (join_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$'),
  join_code_issued_at timestamptz,
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);
-- 활성 코드 중복 방지
create unique index classes_active_join_code_key on public.classes (join_code) where join_code is not null;
create index classes_teacher_id_idx on public.classes (teacher_id);

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  difficulty text not null check (difficulty in ('tutorial', 'easy', 'medium')),
  board_w smallint not null check (board_w between 1 and 6),
  board_h smallint not null check (board_h between 1 and 6),
  board_d smallint not null check (board_d between 1 and 6),
  -- 목표 투영 마스크 (B[y][x], L[y][z]). 원본 정답 구조물은 저장하지 않는다(seed 로 재현 가능).
  target_back jsonb not null,
  target_left jsonb not null,
  puzzle_seed bigint not null,
  -- null = 시간 제한 없음(연습)
  time_limit_sec integer check (time_limit_sec is null or time_limit_sec between 20 and 600),
  show_projection_hint boolean not null default true,
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index missions_one_active_per_class on public.missions (class_id) where status = 'active';
create index missions_class_id_idx on public.missions (class_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  -- 자동 생성 비식별 별칭 (실명·이메일·전화번호·생년월일은 받지 않는다)
  alias text not null check (char_length(alias) between 1 and 30),
  -- 세션 토큰의 SHA-256 (원문 토큰은 저장하지 않는다)
  session_token_hash text not null unique check (session_token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (class_id, alias)
);
create index students_class_id_idx on public.students (class_id);
create index students_last_seen_idx on public.students (last_seen_at);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  started_at timestamptz not null default now(),
  -- 서버가 정한 마감 시각 (null = 시간 제한 없음)
  deadline_at timestamptz,
  submitted_at timestamptz,
  status text not null default 'open' check (status in ('open', 'success', 'fail', 'timeout')),
  back_ok boolean,
  left_ok boolean,
  cube_count integer check (cube_count is null or cube_count >= 0),
  solve_ms integer check (solve_ms is null or solve_ms >= 0)
  -- 최종 큐브 배열은 서버 검증에만 쓰고 저장하지 않는다.
);
-- 학생·미션마다 진행 중인 시도는 하나뿐 (새로고침해도 같은 시도를 이어서 사용)
create unique index attempts_one_open on public.attempts (student_id, mission_id) where status = 'open';
create index attempts_mission_id_idx on public.attempts (mission_id);
create index attempts_student_id_idx on public.attempts (student_id);

-- 학급코드 무차별 대입 방지: IP 의 HMAC(원문 IP 저장 안 함) 별 실패 횟수
create table public.join_rate_limits (
  key_hash text not null,
  window_start timestamptz not null,
  failures integer not null default 0,
  primary key (key_hash, window_start)
);

-- ---------------------------------------------------------------------------
-- 권한: 기본 권한 회수 후 필요한 것만 부여
-- ---------------------------------------------------------------------------
alter table public.classes enable row level security;
alter table public.missions enable row level security;
alter table public.students enable row level security;
alter table public.attempts enable row level security;
alter table public.join_rate_limits enable row level security;

revoke all on public.classes, public.missions, public.students, public.attempts, public.join_rate_limits
  from anon, authenticated;

-- 교사(authenticated): 본인 학급 읽기·이름 변경·삭제. 생성과 코드 발급은 서버 함수만(안전한 코드 생성 보장).
grant select, delete on public.classes to authenticated;
grant update (name) on public.classes to authenticated;
grant select on public.missions to authenticated;
-- 세션 토큰 해시 열은 교사에게도 보이지 않는다.
grant select (id, class_id, alias, created_at, last_seen_at, revoked_at) on public.students to authenticated;
grant select on public.attempts to authenticated;

create policy classes_teacher_select on public.classes
  for select to authenticated using (teacher_id = (select auth.uid()));
create policy classes_teacher_update on public.classes
  for update to authenticated using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()));
create policy classes_teacher_delete on public.classes
  for delete to authenticated using (teacher_id = (select auth.uid()));

create policy missions_teacher_select on public.missions
  for select to authenticated using (
    exists (select 1 from public.classes c where c.id = class_id and c.teacher_id = (select auth.uid()))
  );

create policy students_teacher_select on public.students
  for select to authenticated using (
    exists (select 1 from public.classes c where c.id = class_id and c.teacher_id = (select auth.uid()))
  );

create policy attempts_teacher_select on public.attempts
  for select to authenticated using (
    exists (
      select 1 from public.missions m join public.classes c on c.id = m.class_id
      where m.id = mission_id and c.teacher_id = (select auth.uid())
    )
  );
-- anon 역할과 join_rate_limits 에는 정책이 없다 → 브라우저에서 접근 불가.

-- ---------------------------------------------------------------------------
-- 보관 기간 정리 (기본 90일, 예약 작업에서 호출)
-- ---------------------------------------------------------------------------
create or replace function public.cleanup_expired_data(retention_days integer default 90)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n_students integer;
  n_missions integer;
  n_limits integer;
begin
  if retention_days is null or retention_days < 1 then
    raise exception 'retention_days must be >= 1';
  end if;
  -- 마지막 활동 후 보관 기간이 지난 학생 세션과 그 시도 기록(ON DELETE CASCADE)
  delete from public.students where last_seen_at < now() - make_interval(days => retention_days);
  get diagnostics n_students = row_count;
  -- 종료 후 보관 기간이 지났고 남은 기록이 없는 미션
  delete from public.missions m
   where m.status = 'closed'
     and coalesce(m.closed_at, m.created_at) < now() - make_interval(days => retention_days)
     and not exists (select 1 from public.attempts a where a.mission_id = m.id);
  get diagnostics n_missions = row_count;
  delete from public.join_rate_limits where window_start < now() - interval '1 day';
  get diagnostics n_limits = row_count;
  return jsonb_build_object('students', n_students, 'missions', n_missions, 'rate_limits', n_limits);
end;
$$;
revoke all on function public.cleanup_expired_data(integer) from public, anon, authenticated;
