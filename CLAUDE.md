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

### 핵심 화면 시험 (`cd e2e`)
```bash
yarn test         # 빌드한 화면과 서버를 브라우저로 누른다 (준비와 범위: e2e/README.md)
```

### Environment
- Backend reads `.env` by default, `.env.local` for `yarn local`, `.env.test` for tests
- Frontend uses `REACT_APP_SERVER_URL` in `.env` (not `REACT_APP_BACKEND_URL`)
- Requires: Node.js 24 LTS, Yarn 3.2.3

## Architecture

### Multi-Database Design
Each academy gets its own MongoDB database. A root database stores academy metadata. Connections are dynamically created per academy in `backend/src/_database/mongodb/index.js`. This means most model operations require the correct academy connection — accessed via `conn[academyId]`.

### Route Structure
All authenticated frontend routes are prefixed with `/:academyId/:schoolId`. The `UrlContextSync` component keeps URL params in sync with AuthContext. Backend API endpoints are at `/api/{resource}`.

### Frontend Key Patterns
- **API layer**: `frontend/src/hooks/useAPIv2.ts` — single file containing all API methods organized by domain (UserAPI, SchoolAPI, SeasonAPI, etc.). Use `const { DomainAPI } = useAPIv2()` in components.
- **Auth state**: `useAuth()` from `contexts/authContext.tsx` — provides `currentUser`, `currentSchool`, `currentRegistration`, `currentSeason`, plus `changeSchool()` and `changeRegistration()`.
- **Theme system**: `useTheme()` from `contexts/themeContext.tsx` — 6 modes (light/dark/high-contrast/sepia/system/custom). Users can keep several custom themes (max 12, `utils/themeLibrary.ts`); each uses 7 base colors auto-generated into 50+ CSS variables via `utils/themeGenerator.ts`. The editor offers a simple mode (primary + light/dark + tint → `generateThemeColors`) and a detail mode, with a WCAG readability check (`checkReadability`/`makeReadable`).
- **Styling**: SCSS modules (`.module.scss`) with CSS custom properties from `style/variables.scss`. Never hardcode colors — always use CSS variables. 호버는 바탕 회색(`--component-color`·`--background-hover-color`)으로 칠하지 않고 `background-image: var(--hover-layer)`(단추·메뉴)나 `var(--row-hover-layer)`(줄·카드)로 덮는다(`style/_hoverLayers.scss`, `style/hoverLayers.test.ts`가 지킨다).
- **State**: Zustand for editor state only; React Context for auth/theme; component-local state everywhere else.
- **브라우저에 남기는 것**: 사람에게 딸린 것(찾은 사람·고른 학생·쓰던 글)은 `localStorage`·`sessionStorage`에 바로 쓰지 않고 `utils/accountStorage.ts`의 `accountLocal`·`accountSession`에 둔다. 공용 PC에서 다음에 로그인한 사람에게 보이지 않게 계정마다 열쇠가 갈린다. 화면 모양 같은 기기 설정은 바로 써도 된다.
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
- **Board**: Discussion boards with permission-based access (UI name: 보드; tabs: 활동, 문서, 채팅, 드라이브). 보드 화면의 탭은 주소·비교에 키(`activities`·`docs`·`chat`·`materials`, `frontend/src/utils/boardTabs.ts`)를 쓰고 이름은 사전에서 찾는다. 옛 주소의 한글 해시(`#활동`)도 계속 열리므로, 해시를 읽을 때는 `boardTabOf`/`boardTabOfHash`로 둘 다 받는다. 수업 화면(`/courses`)과 거기에 끼운 보드 탭도 키를 쓴다(`pages/courses/courseTabKeys.ts`, `pages/courses/tab/courseBoardTabs.tsx`). 새 링크는 키로 만들고(`courseListPath`·`courseBoardTabName`), 옛 한글 해시는 탭의 `legacy`로 계속 열린다.
- **드라이브**(예전 이름 「자료」, 코드·주소의 키는 `materials`): 학원 스위치 `driveEnabled`(처음 꺼짐)를 켜면 「드라이브」 탭(폴더가 있는 파일 보관함: 내 드라이브·보드 드라이브·받은 파일·휴지통)이 보인다. 끄면 탭도 그리로 가는 메뉴도 없다. 구글 것은 늘 「구글 드라이브」라고 쓴다. 서버는 `backend/src/services/drive/`(권한은 `access.js` 한 곳), 화면은 `frontend/src/components/drive/`, 설계는 `docs/plans/2026-12-26-material-drive.md`. `/api/drive`에 경로를 더하면 `tests/services/drivePermissionDb.test.js`의 역할 표에도 더한다. S3 키 하나는 버전 하나의 것이다(사본은 새 키로 복사).
- **Goals**: Sidebar progress summary (학교 목표 설정)
- **CalendarEvent**: Events synced from multiple sources (manual, enrollment, syllabus, memo). Multi-day events use `duration` (total days) and `sequence` (1-based day index). `sourceType` distinguishes origin.

## Code Style
- Prettier for formatting (run before submitting PRs)
- ESLint extends `react-app` in frontend
- Airbnb style guide as reference
- Korean UI strings throughout — maintain consistency
- **화면 문구 사전(i18n)**: 문구는 `frontend/src/i18n/locales/<ko|en>/<영역>.json`에 두고 화면은 `import i18n from "i18n"` 뒤 `i18n.t("영역:키")`로 그릴 때 찾는다(`useTranslation()`의 `t`도 된다). 화면이 언어 바뀜을 따로 듣지 않아도 되도록, 언어가 바뀌면 `i18n/I18nSync.tsx`가 라우터 안쪽 화면 전체를 새로 마운트한다 — 그러니 모듈 최상위 상수에서 `i18n.t`를 부르지 말고(파일을 읽을 때 언어가 굳는다), 언어를 바꾸는 코드를 다른 곳에 두지 않는다. 전환이 끝난 경로는 `.github/i18n-converted.json`에 적혀 있고, 그 파일에는 한글 문구를 바로 쓸 수 없다(주석은 된다). 화면을 전환할 때는 한국어 문구를 글자 그대로 사전으로 옮기고, 커밋 전에 `node .github/scripts/check-i18n.mjs --base HEAD`로 한국어 화면이 바뀌지 않았는지 확인한다. **새 문구는 한국어 사전에만 쓴다** — 커밋 전에 `node .github/scripts/i18n-fill.mjs`를 돌리면 영어가 빠진 키가 한국어 글·이웃 키의 영어·걸리는 용어와 함께 나오니, 용어집(`frontend/src/i18n/TERMS.md`)에 맞춰 `{ "영역:키": "영어 글" }` 파일을 만들어 `--apply <파일>`로 넣는다(한국어 사전과 같은 자리에 넣고, 변수·한글 섞임·`…One`/`…Many` 짝이 어긋나면 넣지 않는다. 영어 사전을 손으로 고치지 않아도 된다. `--long`은 영어가 한참 넓은 짧은 문구를 알린다). 다만 `alter.json`의 `say`·`read`·`think`·`confirm.label`·`confirm.title`·`stepLine`·`setup.name`·`askWord` 갈래는 서버 표에서 만드는 것이라 사전에 바로 쓰지 않는다(위 「Alter 화면 글」). 전환 목록 밖 프런트 파일에 남은 한글 문자열은 `.github/i18n-left-korean.json`에 까닭과 함께 적혀 있어야 검사를 통과한다(새로 넣는 화면 문구는 사전에 두고, 저장 값·파일 내용처럼 일부러 두는 것만 그 표에 적는다). 언어는 `i18n/locale.ts`의 `resolveLocale`이 정한다(학원 스위치 `i18nEnabled`가 꺼져 있으면 늘 한국어).
- **안내 문서 언어판**: 한국어 문서(`documentation/…`, 경로 그대로)가 원본이고, 영어판은 같은 상대 경로로 `documentation/en/<같은 경로>.md`에 둔다(화면이 함께 담는 `docs/…`는 `documentation/en/docs/…`). 영어판이 없는 문서는 화면(`/guide`)과 Alter가 한국어 문서를 그대로 보이므로 없는 것은 문제가 아니다. 주소·목차·문서 사이 링크는 언어와 무관하게 한국어 문서의 키 하나를 쓰니, 영어판의 상대 링크도 한국어 문서와 같게 적는다. 자리·짝·범위 규칙은 `frontend/scripts/guideDocsBundle.js` 한 곳에 있다(두 `syncGuideDocs.js`와 검사가 함께 쓴다).
- **안내 문서 뒤처짐**: 영어 문서의 첫 줄(`<!-- guide-source-ko: sha256-… -->`)은 보고 옮긴 한국어 내용의 지문이다. 한국어 문서를 고치면 `node .github/scripts/check-guide-locales.mjs`가 그 영어 문서를 「뒤처짐」으로 알린다(바뀐 곳을 볼 `git diff` 명령과 함께. 지금은 경고만, `--strict`면 실패). 영어 문서를 한국어에 맞춰 고친 뒤 `node .github/scripts/check-guide-locales.mjs --stamp documentation/en/<경로>.md`로 지문을 새로 적는다 — 머리 줄은 손으로 쓰지 않는다. 그다음 `cd backend && npm run sync-guide-docs`로 Alter 묶음(`backend/src/data/guideDocs.generated.js`)을 다시 만들어 함께 커밋한다.
- **시간대**: 값은 세 종류다 — 순간(Date·ISO 글: 그대로 저장하고 보여 줄 때만 푼다), 벽시계 글(「2026-12-30」·「10:00」: 시간대가 없고, 순간으로 바꿀 때 학교 시간대를 입힌다), Date에 담긴 날짜(종일 일정·반복 종료일처럼 UTC 0시 정각으로 저장한 것). 셈은 두 곳에서만 한다: 서버 `backend/src/utils/schoolTime.js`(본체는 `alter/core/time.js`이고 utils가 다시 내보낸다 — core는 utils를 가져올 수 없어서. Alter는 `ctx.timeZone`·`zoneOf(ctx)`를 쓴다), 화면 `frontend/src/i18n/schoolTime.ts`(같은 규칙: `zonedParts`·`dayKey`·`wallToUtc`·`startOfDayUtc`·`addDays`…, 서머타임으로 없는 시각은 다음 유효 시각·겹치는 시각은 앞쪽). Date에 담긴 날짜는 `dateOnlyKey`로 읽는다(UTC 0시 정각이면 UTC 날짜, 아니면 학교 시간대 날짜). 시간대는 학원의 `Academy.timezone` 한 칸(소유자 학원 화면)이고 `schoolTimeZone({ academy, school })`으로만 푼다. **칸을 저장하지 않은 학원은 지금과 같다**: 서버는 `Asia/Seoul`로 풀고, 화면은 `displayTimeZone()`이 `undefined`라 브라우저 시각이다(저장한 학원만 학교 시각으로 고정). 서울을 박거나(`"Asia/Seoul"`·`+09:00`·`9 * 60 * 60`) 서버·브라우저 시간대에 기대는 자리(`.setHours(`·`getHours()` 같은 현지 getter·`toISOString().slice(0, 10)`·`timeZone` 없는 `toLocaleDateString(`)는 `node .github/scripts/check-timezone.mjs`가 파일마다 세어 늘지 못하게 한다(기준선 `.github/timezone-baseline.json`, 낮추기 `--update`, 까닭 있는 예외 `.github/timezone-exceptions.json`). 「오늘」은 UTC 날짜(`toISOString().slice(0, 10)`)로 내지 않는다: 화면은 `i18n/schoolTime.ts`의 `todayKey()`·`nowParts()`, 서버는 `dayKey(now, await loadSchoolTimeZone(academyId))`(`services/academyTimeZone.js`).
- **화면 시각(시간대 — 화면 쪽)**: 화면은 현지 getter나 `new Date(년, 월, 일)`을 바로 쓰지 않고 `i18n/schoolTime.ts`의 화면 시각 함수를 부른다 — 읽기 `screenParts`·`screenDayKey`·`screenClock`·`screenDateOnlyKey`(Date에 담긴 날짜), 만들기 `screenInstant`·`screenDayStart`·`screenTextToInstant`, 입력 칸 `screenDatetimeLocal`. 저장한 학원은 학교 시각, 저장하지 않은 학원은 브라우저 시각(전과 같은 셈)이라 화면에 시간대 조건문을 두지 않는다. 표시와 입력은 화면 단위로 함께 옮긴다. `i18n/format.ts`의 순간 함수(`formatDate`·`formatDateTime`·`formatLongDate`…)는 저장한 학원에서 학교 시간대로 적고, 달력 날짜는 `formatLongDay`·`weekdayLabel`(시간대 없음)로 적는다. 마감·일정 시각 뒤의 약어는 `withSchoolZone`만 쓴다(브라우저 시각이 학교와 다를 때만 붙는다). 캘린더는 `components/calendarV2/calendarTime.ts`를 거친다. 시험에서 브라우저 시간대를 바꿀 때는 `i18n/testing/fixtures/browserZone.ts`의 `useBrowserZone`을 쓴다(jest 안에서 `process.env.TZ`를 바로 바꾸면 듣지 않는다).
- **Altsis 페이지(첫 페이지·따라 하기·기능·템플릿·새 소식·도입)**: 로그인 전 `/`와 `/guide`에 뜬다(`frontend/src/pages/altsis/`). 첫 페이지와 도입은 홈페이지 문서(`frontend/altsis-site/*.html`)이고, 소유자가 플랫폼 설정에서 보드의 홈페이지로 바꿀 수 있다. 강의는 `documentation/learn/`(장마다 파일 하나, 강의마다 「묶음」을 적고 한 묶음은 여섯 강까지. 「빠르게 시작하기」의 강의는 `lessonDoc.ts`의 `QUICK`), 기능은 `documentation/features/`에 쓴다 — 기능을 고치면 그 문서도 함께 고친다. 문서의 모양과 가리키는 화면·링크는 `guideContent.test.ts`가 본다. 시연 화면의 자료는 `altsis-site/screens.json`이다. 템플릿(카탈로그, `pages/altsis/templates/`)은 저장소의 기본 템플릿을 앱의 미리 보기로 그린다 — 기본 템플릿을 더하면 `backend/src/constants/templateCatalog.js`의 갈래에도 넣는다(보드에 든 활동은 저절로 들어간다). 로그인하지 않은 사람이 위쪽 단추로 고른 언어는 `i18n/visitorLocale.ts`에 있다. 영어 화면은 `altsis-site/en/`(문서·그림·시연 자료)과 `documentation/en/{learn,features}/`를 보이니, 한국어를 고치면 영어도 함께 고친다(주석·링크·누를 곳은 한국어와 같아야 하고 `siteDocs`·`guideContent` 시험이 견준다).
- **서류 디자인과 활동지**: 기본 활동의 「출력」에 입히는 색·그림은 `backend/scripts/lib/templateSeeds/outputLooks.js`, 활동지는 `templateSeeds/worksheets/`에 쓰고 `cd backend && node scripts/buildTemplateSeeds.js`로 다시 만든다. 문서의 색은 이름 칸의 색을 `frontend/src/utils/activityOutput/tone.ts`가 읽어 정한다. 그림(`frontend/public/paper-art/`)은 학교가 적용한 서류가 주소로 가리키므로 이름을 바꾸거나 지우지 않는다. 설계는 `docs/plans/2027-01-02-designed-papers.md`.
- **새 소식**: 쓰는 사람이 알 새 기능이면 PR 설명에 `새 소식: 키 | 제목 | 설명 | 갈 곳` 한 줄과 영어 화면에 나올 `News: Title | Text` 한 줄을 적는다(`.github/pull_request_template.md`). 배포 빌드가 그 서버에 올라간 PR만 모아 보인다(`frontend/scripts/news/`). 지난 소식은 `documentation/news/YYYY-MM.md`에 있다(영어판은 `documentation/en/news/`). 영어 화면은 영어 줄이 없는 소식과 작은 고침을 PR 번호로만 보인다.
- PRs target the `dev` branch
