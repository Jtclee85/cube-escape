# 설정 가이드

아래 절차는 이 저장소의 코드 기준으로 작성했습니다. Supabase·Vercel 대시보드의 메뉴 이름은 바뀔 수 있으니 각 서비스의 최신 문서를 함께 확인하세요. **이 문서의 Vercel·Supabase 절차는 실제 계정에서 실행해 검증하지 않았습니다.**

## 1. 로컬 실행

1. Node.js 22 이상.
2. 의존성 설치: `npm ci`
3. `.env.example` 을 `.env` 로 복사합니다. 비워 두면 연습장만 동작합니다.
4. `npm run dev` → http://localhost:5173

개발 서버는 Vite 미들웨어로 `server/routes.ts` 를 불러 `/api/*` 를 Vercel 함수와 같은 핸들러로 처리합니다. 서버 전용 변수(`DATABASE_URL` 등)는 브라우저 번들에 들어가지 않습니다.

## 2. Supabase 데이터베이스

1. Supabase 프로젝트를 만듭니다.
2. `supabase/migrations/20261203000000_init.sql` 을 적용합니다 (Supabase CLI `supabase db push`, 또는 SQL Editor 에 붙여 넣어 실행).
   - 테이블: classes, missions, students, attempts, join_rate_limits
   - 모든 테이블 RLS 사용. anon 역할에는 권한이 없고, 교사(authenticated)는 자기 학급 데이터만 **읽기** 가능하며 토큰 해시 열은 볼 수 없습니다.
   - 모든 쓰기는 서버 함수가 `DATABASE_URL` 연결로 수행합니다.
   - `cleanup_expired_data(retention_days)` 정리 함수 (anon·authenticated 실행 권한 없음)
3. `DATABASE_URL`: 프로젝트의 Postgres 연결 문자열. 서버리스(Vercel)에서는 **Transaction pooler**(포트 6543) 주소를 권장합니다. 코드는 pooler 호환을 위해 prepared statement 를 끕니다(`prepare: false`).
4. 이 연결 문자열은 DB 관리자 권한이므로 Vercel 서버 환경 변수에만 넣고, 절대 `VITE_` 변수로 만들지 않습니다.

## 3. 교사 로그인 (Supabase Auth 매직 링크)

1. Authentication → Providers 에서 Email 을 켭니다 (비밀번호 없이 링크 로그인).
2. Authentication → URL Configuration:
   - **Site URL**: 배포 주소 (예: `https://<your-domain>`)
   - **Redirect URLs**: `https://<your-domain>/teacher`, 로컬 개발용 `http://localhost:5173/teacher`. Vercel 미리보기 배포를 쓰면 그 주소도 추가합니다.
   - 앱은 `emailRedirectTo: ${location.origin}/teacher` 로 요청하므로, 이 주소가 목록에 없으면 링크가 Site URL 로 돌아갑니다.
3. 운영 환경에서는 Supabase 기본 메일 발송 한도가 낮으므로 SMTP 설정을 권장합니다.
4. 브라우저에는 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`(공개 anon/publishable 키)만 넣습니다. 서버는 교사 요청의 Bearer 토큰을 `GET {SUPABASE_URL}/auth/v1/user` 로 확인합니다. **service_role 키는 이 앱에 필요 없으며 어디에도 넣지 않습니다.**

## 4. Vercel 배포

1. 저장소를 Vercel 프로젝트로 가져옵니다. `vercel.json` 이 빌드 명령(`npm run build`), 출력(`dist`), SPA 리라이트(`/api/*` 제외), Cron 을 정의합니다.
2. 환경 변수 (Production / Preview 각각):

| 이름 | 공개 여부 | 설명 |
|---|---|---|
| `VITE_SUPABASE_URL` | 브라우저 | Supabase 프로젝트 URL |
| `VITE_SUPABASE_ANON_KEY` | 브라우저 | 공개 anon/publishable 키 |
| `DATABASE_URL` | 서버 | Postgres 연결 문자열 (pooler) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | 서버 | 비우면 VITE_ 값 사용 |
| `RATE_LIMIT_SECRET` | 서버 | 임의의 긴 비밀값 (`openssl rand -hex 32`) |
| `CRON_SECRET` | 서버 | 임의의 긴 비밀값. Vercel Cron 이 `Authorization: Bearer` 로 보냄 |
| `RETENTION_DAYS` | 서버 | 보관 일수, 기본 90 |

3. 함수: `api/student.ts`, `api/teacher.ts`(POST), `api/health.ts`, `api/cron/cleanup.ts`(GET). 각 파일은 Web 표준 `Request → Response` 핸들러를 `POST`/`GET` 이름으로 내보냅니다.
4. Cron: `vercel.json` 의 `crons` 가 매일 03:17(UTC) `/api/cron/cleanup` 을 호출합니다. `CRON_SECRET` 이 없으면 정리 엔드포인트는 거부합니다.
5. 배포 후 확인: `/api/health`, 교사 로그인 메일 수신, 학생 입장·제출, 교사 결과·CSV, Cron 실행 로그.

## 5. 배포 전 점검표

- [ ] Vercel·Supabase 로그에 남는 항목(IP, 요청 경로 등)과 보관 기간을 확인하고 개인정보 안내에 반영
- [ ] 개인정보 처리 안내 초안 법률 검토, 운영 기관·연락처 기재 (`src/ui/PrivacyPage.tsx`)
- [ ] 최종 서비스 이름과 공개 라이선스 결정
- [ ] 매직 링크 Redirect URL 에 실제 도메인 등록
- [ ] 개발·데모 데이터와 운영 DB 분리 (E2E·개발에 운영 `DATABASE_URL` 을 쓰지 않기)
