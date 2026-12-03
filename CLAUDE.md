# Cube Escape – 작업 지침

## UI 작업 규칙 (필수)

화면·스타일·3D 표현·애니메이션·문구 등 **UI 를 만들거나 고칠 때는 항상**:

1. Impeccable 스킬(`/impeccable`)을 사용합니다. 새 화면·대규모 변경은 `impeccable context` 로 맥락을 읽고 해당 명령(critique, audit, polish, distill, animate 등)의 절차를 따릅니다.
2. 먼저 `DESIGN.md`(디자인 원칙·토큰)와 `PRODUCT.md`(사용자·제품 원칙)를 읽고, 거기 정한 색·글꼴·부품·금지 사항을 지킵니다. 새 토큰이 필요하면 `src/styles.css` 의 `:root` 와 DESIGN.md 를 함께 고칩니다.
3. 변경 후 실제 브라우저에서 데스크톱(1440)·태블릿(1024)·휴대폰(390) 화면을 확인하고, `impeccable detect --json src` 결과를 0 으로 유지합니다.

## 바꾸면 안 되는 것

- 판정·좌표·쌓기 규칙은 `src/core/` 의 순수 TS 가 유일한 기준입니다. 3D 장면이나 화면 코드에서 판정하지 않습니다.
- `data-testid` 는 E2E 테스트가 씁니다. 화면을 바꿔도 유지합니다.
- 서버 비밀값(`DATABASE_URL`, `RATE_LIMIT_SECRET`, `CRON_SECRET`)을 `VITE_` 변수나 클라이언트 코드에 넣지 않습니다.

## 검증 명령

`npm run typecheck`, `npm run lint`, `npm test` (DB 통합: `TEST_DATABASE_ADMIN_URL` 필요), `npm run test:e2e`.
