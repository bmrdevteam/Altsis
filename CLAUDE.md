# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Code quality

Always follow [`.agents/rules/code-quality-standards.md`](.agents/rules/code-quality-standards.md) (6 pillars) while implementing, not only at review time. See also `AGENTS.md`.

## Project Overview

Altsis (Alternative School Information System) — a Korean-language educational management system for alternative schools. Supports multi-academy, multi-school operations. MIT licensed, open-source.

## Commands

### Backend (`cd backend`)
```bash
yarn dev          # Development server (nodemon, NODE_ENV=development)
yarn local        # Local dev with .env.local (ignores test files)
yarn prod         # Production mode
yarn test         # Run all Jest tests (currently: tests/APIs/userAPI/**)
yarn test -- --watch TestName  # Watch mode for specific test
yarn jsdoc        # Generate JSDoc documentation
```

### Frontend (`cd frontend`)
```bash
yarn start        # Development server (CRA)
yarn build        # Production build
yarn test         # Jest test runner
```

### Environment
- Backend reads `.env` by default, `.env.local` for `yarn local`, `.env.test` for tests
- Frontend uses `REACT_APP_SERVER_URL` in `.env` (not `REACT_APP_BACKEND_URL`)
- Requires: Node.js 20 LTS, Yarn 3.2.3

## Architecture

### Multi-Database Design
Each academy gets its own MongoDB database. A root database stores academy metadata. Connections are dynamically created per academy in `backend/src/_database/mongodb/index.js`. This means most model operations require the correct academy connection — accessed via `conn[academyId]`.

### Route Structure
All authenticated frontend routes are prefixed with `/:academyId/:schoolId`. The `UrlContextSync` component keeps URL params in sync with AuthContext. Backend API endpoints are at `/api/{resource}`.

### Frontend Key Patterns
- **API layer**: `frontend/src/hooks/useAPIv2.ts` — single file containing all API methods organized by domain (UserAPI, SchoolAPI, SeasonAPI, etc.). Use `const { DomainAPI } = useAPIv2()` in components.
- **Auth state**: `useAuth()` from `contexts/authContext.tsx` — provides `currentUser`, `currentSchool`, `currentRegistration`, `currentSeason`, plus `changeSchool()` and `changeRegistration()`.
- **Theme system**: `useTheme()` from `contexts/themeContext.tsx` — 6 modes (light/dark/high-contrast/sepia/system/custom). Users can keep several custom themes (max 12, `utils/themeLibrary.ts`); each uses 7 base colors auto-generated into 50+ CSS variables via `utils/themeGenerator.ts`. The editor offers a simple mode (primary + light/dark + tint → `generateThemeColors`) and a detail mode, with a WCAG readability check (`checkReadability`/`makeReadable`).
- **Styling**: SCSS modules (`.module.scss`) with CSS custom properties from `style/variables.scss`. Never hardcode colors — always use CSS variables.
- **State**: Zustand for editor state only; React Context for auth/theme; component-local state everywhere else.
- **Imports**: `tsconfig.json` sets `baseUrl: "src/"`, so imports like `import X from "pages/foo/Bar"` resolve from `src/`.

### Backend Key Patterns
- **ES Modules**: Backend uses `"type": "module"` — all imports/exports use ESM syntax.
- **Controller pattern**: Async functions with try/catch, returning JSON with HTTP status codes. Error messages use string keys that map to Korean UI messages on the frontend.
- **Services**: Complex business logic lives in `backend/src/services/` and is reused across controllers.
- **Middleware**: `auth.js` (session auth), `board.js` (board membership), `chat.js` (chat access), `requestTracker.js` (analytics).
- **Sessions**: Redis-backed via connect-redis (24h TTL). Auth uses Passport.js with custom + Google OAuth strategies.
- **Alter 화면 글(한 곳)**: 확인 카드·저장 결과·조회 줄의 문장은 `backend/src/alter/core/saying*.js` 표의 한 줄(`"열쇠": { ko, en }`, 영어가 수로 갈리면 `enOne`도)로 더하고 도구에서 `say("열쇠", 값)`으로 쓴다. 서버가 글자 그대로 보내는 고정 이름(카드 이름표·제목·단계 글)은 `core/panelWords.js`에(스킬 설정 카드의 이름은 `core/setupWords.js`에) 한 줄 더한다. 그다음 `cd backend && npm run sync-sayings`로 화면 파일(`alter.json`의 `say`·`read`·`think`·`confirm.label`·`confirm.title`·`stepLine.summary`·`stepLine.message`·`setup.name`·`askWord`, `alterUi/serverWords.json`)을 다시 만들어 함께 커밋한다 — 이 갈래들은 손으로 고치지 않는다(어긋나면 `tools/__tests__/sayingDictionary.test.js`가 떨어진다). 표의 ko는 Alter가 읽는 글이기도 하므로 이미 있는 ko를 고치면 골든·평가가 본다.

### Real-time
Socket.IO for chat, notifications, and live updates. Server-side setup in `backend/src/utils/webSocket.js`.

## Domain Concepts
- **Academy**: Top-level org (has its own database)
- **School**: Sub-organization within an academy
- **Season**: Academic period containing registrations
- **Registration**: A student's enrollment in a season. `registration.year` already contains the "학년도" suffix — don't append it again.
- **Syllabus**: Course/lecture plan
- **Enrollment**: Student participation in a course (includes grades)
- **AltForm**: Customizable evaluation/record forms
- **Board**: Discussion boards with permission-based access (UI name: 보드; tabs: 활동, 문서, 채팅, 드라이브). 보드 화면의 탭은 주소·비교에 키(`activities`·`docs`·`chat`·`materials`, `frontend/src/utils/boardTabs.ts`)를 쓰고 이름은 사전에서 찾는다. 옛 주소의 한글 해시(`#활동`)도 계속 열리므로, 해시를 읽을 때는 `boardTabOf`/`boardTabOfHash`로 둘 다 받는다. 수업 화면에 끼운 보드 탭은 아직 한글 이름이 키다.
- **드라이브**(예전 이름 「자료」, 코드·주소의 키는 `materials`): 학원 스위치 `driveEnabled`(처음 꺼짐)를 켜면 「드라이브」 탭(폴더가 있는 파일 보관함: 내 드라이브·보드 드라이브·받은 파일·휴지통)이 보인다. 끄면 탭도 그리로 가는 메뉴도 없다. 구글 것은 늘 「구글 드라이브」라고 쓴다. 서버는 `backend/src/services/drive/`(권한은 `access.js` 한 곳), 화면은 `frontend/src/components/drive/`, 설계는 `docs/plans/2026-12-26-material-drive.md`. `/api/drive`에 경로를 더하면 `tests/services/drivePermissionDb.test.js`의 역할 표에도 더한다. S3 키 하나는 버전 하나의 것이다(사본은 새 키로 복사).
- **Goals**: Sidebar progress summary (학교 목표 설정)
- **CalendarEvent**: Events synced from multiple sources (manual, enrollment, syllabus, memo). Multi-day events use `duration` (total days) and `sequence` (1-based day index). `sourceType` distinguishes origin.

## Code Style
- Prettier for formatting (run before submitting PRs)
- ESLint extends `react-app` in frontend
- Airbnb style guide as reference
- Korean UI strings throughout — maintain consistency
- **화면 문구 사전(i18n)**: 문구는 `frontend/src/i18n/locales/<ko|en>/<영역>.json`에 두고 화면은 `useTranslation()`의 `t("영역:키")`로 찾는다. 전환이 끝난 경로는 `.github/i18n-converted.json`에 적혀 있고, 그 파일에는 한글 문구를 바로 쓸 수 없다(주석은 된다). 화면을 전환할 때는 한국어 문구를 글자 그대로 사전으로 옮기고, 커밋 전에 `node .github/scripts/check-i18n.mjs --base HEAD`로 한국어 화면이 바뀌지 않았는지 확인한다. 언어는 `i18n/locale.ts`의 `resolveLocale`이 정한다(학원 스위치 `i18nEnabled`가 꺼져 있으면 늘 한국어).
- PRs target the `dev` branch
