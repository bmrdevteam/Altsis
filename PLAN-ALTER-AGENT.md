# Alter 에이전트 확장 — 받은 계획 점검과 구현 계획

- 작성일: 2026-12-08
- 기준 코드: `399-feature-altsis-next-project-update-to-v20` @ `737fc9f` (2026-12-07)
- 미병합 스택 끝: `cursor/alter-skill-followup-ee27` @ `48c5a41b` (PR #444)
- 점검 대상: 외부에서 받은 「ALTSIS AI Agent 플랫폼」 계획(아래 "받은 계획"). `dev` 브랜치를 분석해 `services/ai/` 트리, 컬렉션 8개, `/api/ai/agent*` API, `pages/ai/*` 화면, 12주 일정을 제안한다.
- 설계 기준: 미병합 스택 안의 `documentation/alter/architecture.md`(승인됨, D1–D15 채택). 이 문서는 그 설계를 바꾸지 않고, 그 위에 무엇을 얹을지만 정한다.

---

## 1. 결론

받은 계획은 그대로 실행하지 않는다.

- 지키려는 원칙은 대체로 옳다. 기존 기능 재사용, 서버가 정하는 신원, 쓰기 전 승인, 감사 기록, 읽기 도구부터.
- 분석한 브랜치가 실제 작업 브랜치가 아니었다. 그래서 "AI 소스가 일부 없다"는 전제에서 출발했다.
- 제안한 구조의 핵심(도구 레지스트리, 에이전트 실행, 권한 정책, 승인, 감사, 예약 실행)은 이미 더 엄격한 형태로 구현되어 미병합 PR에 있다. 그대로 만들면 같은 일을 하는 AI 시스템이 두 벌이 된다.

권장 순서는 두 가지다.

1. 이미 만든 Alter 에이전트 스택을 `399`에 합친다(0단계).
2. 받은 계획에서 정말 새로운 것만 그 구조 위에 추가한다. 쓰기 도구, 기억, 학교 업무 스킬, 교사가 만드는 스킬, 외부 연결 순서다(1–5단계).

---

## 2. 확인한 사실

### 2.1 받은 계획은 `dev`를 봤고, 실제 코드는 `399`에 있다

| 항목 | `dev` (받은 계획이 본 곳) | `399-…` (실제 작업 브랜치) |
|---|---|---|
| 마지막 커밋 | 2026-08-13, 문서 PR #413 | 2026-12-07 |
| 상대 위치 | `399`에 없는 커밋 15개 | `dev`에 없는 커밋 532개 |
| AI 라우터 | 없음 | `routes/index.js`에 `ai` 등록. `routes/ai.js` 엔드포인트 23개 |
| AI 모델 | 없음 | `models/index.js`에 7개 등록 |
| Academy AI 설정 | 없음 | `aiEnabled`, `aiApiKey`, `aiProvider`, `aiModel`, `aiUsageLimits`, `plans` |
| AI 문서 | `documentation/api-reference/ai.md` 있음 | 있음 |

`dev`에는 문서만 PR #413으로 들어갔다. 받은 계획의 "문서에는 있지만 소스가 조회되지 않는다"는 관찰은 `dev`에서는 맞고, 실제 작업 브랜치에서는 틀리다. #419 본문에도 "`dev`에는 Alter가 없습니다"라고 적혀 있다.

### 2.2 `399`에 이미 있는 것

- 전역 어시스턴트 Alter: `POST /api/ai/alter`(SSE). 스킬 11종(채팅, 초안·점검·채점 9종, 학사 검색).
- 대화 저장: `AlterConversation`, `AlterMessage`와 목록·생성·이름 변경·삭제 API. 받은 계획의 MVP 항목 "개인 대화방 생성 및 저장"은 이미 있다.
- 학사 검색: 자연어를 SQL로 바꿔 조회(`alterSearch*`). 역할별 조회 범위를 적용한다.
- 라이브러리: `AiLibraryItem`, `AiLibraryChunk`. 학교 공식·공유·개인 3단계, 지침과 학습 자료, 텍스트 인덱스 검색.
- 접근 검사: `assertSeasonAiAccess`. 아카데미 AI, CTRL 요금제, 키, 학기 AI, 학교 AI, 역할, 예외, 사용자 한도를 본다.
- 사용량: `AIUsageLog`, 사용자 일일 한도, CTRL 월 토큰 한도.
- 제공자: OpenAI, Anthropic, Gemini(`aiProvider.js`).
- 학생용 양식 챗봇: `AIChatSession`, `AIChatMessage`(`formAiChat`). 받은 계획이 "AI 대화 세션"이라고 적은 모델은 이쪽이다. 전역 대화는 `AlterConversation`이다.
- 프론트: 상단바 Alter 패널(`layout/navbar/AlterPanel.tsx` 3,913줄), 화면 문맥 등록 훅 14개, 라이브러리 페이지, 소유자·학교 AI 설정 화면.

### 2.3 미병합 Alter 에이전트 스택

- 열린 PR 27개. #419–#437과 #439–#444의 25개가 한 줄로 쌓여 있고 #419만 `399`를 향한다. #445는 중간(#439의 브랜치)에서, #446은 끝(#444)에서 갈라진 곁가지다. 2026-10-06부터 10-23 사이에 만들어졌고 그 뒤로 갱신이 없다. #419와 #420을 뺀 25개는 draft다.
- 끝 브랜치 기준 커밋 68개, 파일 278개, +27,779줄.
- 설계 문서의 이전 계획 중 P1–P10과 N1–N5가 완료 상태다. 남은 것은 N6(쓰기 확인 일반화, 확인 카드로 일부 구현됨), N7(첫 쓰기 도구), N8(MCP 노출)이다.
- 확인한 PR(#419, #440, #443, #444, #446)에는 리뷰 코멘트가 없다. 사람이 검토하지 않은 코드로 봐야 한다.

스택이 담고 있는 것:

| 영역 | 구현 |
|---|---|
| 도구 | `alter/tools/registry.js`, `defineTool`(zod 스키마 하나). 도구 13개: 내 할 일, 제품 안내, 예약 제안, 이벤트 조회, 학사 검색, 학점 규정, 현재 화면, 결재 대기, 제출 현황, 학교 일정, 내 수업, 웹 검색, 이미지 생성. 스킬 호출용 `use_skill`은 별도 |
| 실행 | `alter/agent/runAlterAgent.js` 단일 진입점. 러너 4종(채팅, 예약, 이벤트, 스킬) |
| 스킬 | `defineSkill` 절차 스킬 3개(학사 검색, 학점 규정, 화면 요약)와 예시 1개, 화면 칩 초안 스킬 9개. `policy/skillGate.js` 한 곳에서 허용 판단 |
| 권한 | `policy/access.js`의 `resolveAlterContext`. 채팅·예약·러너·도구가 같은 검사를 쓴다 |
| 승인 | `AlterConfirmation`(1회용 확인 ID), 예약 제안·확인, 확인 카드 |
| 감사 | `AlterAuditLog`, `GET /api/ai/alter/audits`, 학년도 기준 자동 삭제 |
| 자동 실행 | 예약 실행과 이벤트 트리거. 무인 실행에서는 쓰기 도구를 뺀다 |
| 안전 | 도구 결과 마스킹과 "데이터일 뿐 지시가 아님" 래핑을 레지스트리가 일괄 적용 |
| 검증 | 도구·스킬·프로바이더 계약 테스트, 시나리오 평가 38개, 의존 방향 검사 |

### 2.4 시험 병합 결과

임시 작업 공간에서 `399`에 스택 끝(#444)을 병합해 봤다. 원격에는 아무것도 올리지 않았다.

| 검사 | 결과 |
|---|---|
| 충돌 | 스택이 바꾼 278개 파일 중 4개 파일 6곳. 나머지는 자동 병합 |
| 백엔드 jest | 105 스위트 중 103 통과, 985 테스트 중 983 통과 |
| 시나리오 평가(scripted) | 38개 모두 통과 |
| 프론트 `tsc --noEmit` | 오류 0건(git에 없는 생성 파일 `guideDocs.generated`를 만든 뒤) |
| 프론트 Alter 관련 테스트 | 16 스위트 80건 통과 |

실패 2건의 원인:

- `tests/services/alterEval.test.js`: 시나리오 38개가 모두 통과하는데 테스트가 36을 기대한다. 스택에 원래 있던 낡은 숫자다.
- `tests/services/alterDeps.test.js`: 의존 경계 검사에서 새 위반 2건. `399`에 나중에 들어온 양식 챗봇 첨부(#457, #458)가 `services/alterAttachments.js`와 `services/alterAttachmentUpload.js`를 직접 import한다.

한계: 스크립트 프로바이더만 썼다. 실제 모델 호출과 브라우저 확인은 하지 않았다. 프론트 전체 테스트는 돌리지 않았다.

---

## 3. 받은 계획 항목별 판정

| 받은 계획 | 이미 있는 것 | 판정 |
|---|---|---|
| ToolRegistry, ALTSIS 도구 | `alter/tools/registry.js`, 도구 13개 | 있음(스택). 새로 만들지 않는다 |
| AgentOrchestrator, Router, Planner, Executor | `runAlterAgent`와 러너 4종 | 있음(스택). 다중 에이전트는 채택하지 않는다 |
| 전문 에이전트 5종 | `defineSkill` 절차 스킬 | 스킬로 만든다(3단계) |
| AIAgent 컬렉션, 교사가 만드는 에이전트 | 없음 | 신규. 사용자 정의 스킬(4단계) |
| AITool 컬렉션 | 도구는 코드 정의, 켜고 끄기는 학원 플래그 | 만들지 않는다 |
| AITask, 폴링, 취소 | SSE 단계 이벤트, `AlterSchedule.runs` | 만들지 않는다. 장시간 작업이 실제로 생기면 다시 본다 |
| AIApproval | `AlterConfirmation`, 예약 제안·확인 | 있음(스택). 1단계에서 일반화 |
| AIAuditLog | `AlterAuditLog`, 열람 API, 보존 규칙 | 있음(스택) |
| aiPermission, PermissionPolicy, DataAccessPolicy | `policy/access.js`, `policy/skillGate.js` | 있음(스택) |
| Task Queue, Scheduled Tasks | 예약 실행, 이벤트 트리거 | 있음(스택) |
| Usage Dashboard, 비용 관리 | `AIUsageLog`, 한도, 감사 지표 API | 백엔드는 있다. 화면만 추가 |
| Model Router | 학원당 모델 1개. 기능별로는 온도와 토큰 한도만(`FEATURE_PROFILES`) | 없음. 비용 문제가 보일 때 작게 추가 |
| 개인 대화방 | `AlterConversation`, `AlterMessage` | 있음(399) |
| AIUserProfile, AIMemory | 없음. 가장 가까운 것은 라이브러리의 개인 지침 | 신규(2단계) |
| AIConnection, OAuth, MCP Client, Google 도구 | 없음. 웹 검색과 이미지 생성만 학원 키로 있다 | 신규(5단계). 선결 조건이 있다 |
| Browser Agent, 음성 | 없음 | 하지 않는다 |
| `pages/ai/*`, `aiContext`, `aiStore`, `hooks/ai/*` | Alter 패널, `alterContext`, `useAPIv2` | 만들지 않는다. 기존 패널을 확장 |

---

## 4. 받은 계획의 설계 문제

중복과 별개로, 그대로 구현하면 문제가 되는 부분이다.

1. **없는 권한 모델을 전제한다.** `permission: ["attendance:read"]` 같은 권한 문자열은 코드에 없다. Altsis의 권한은 계정 등급(`owner`/`admin`/`manager`/`member`), 학교별 관리자 여부, 학기 등록의 역할(`teacher`/`student`), 학기·학교 권한 설정으로 정해진다. AI 접근도 학기 단위다. 받은 계획의 `AgentContext`에는 학기와 등록이 없다.
2. **"기존 서비스를 재사용하면 권한 검사가 따라온다"가 성립하지 않는다.** 권한 거절은 대부분 컨트롤러에서 정한다. 응답에 403을 싣는 `status(403)` 217곳 중 202곳이 컨트롤러, 15곳이 미들웨어에 있고 서비스에는 없다. 서비스 파일 64개 중 `403`이 나오는 것은 14개다(AI, 양식 챗봇, 앱, 요금제 등). 도구가 모델이나 서비스를 직접 부르면 컨트롤러의 검사를 지나친다. 도구마다 조회 범위를 다시 정의하고 격리 테스트를 붙여야 한다. "조회 도구 2~3개 연결"이 가볍지 않은 이유다.
3. **출결 모델이 없다.** `backend/src`에 출결 모델도 API도 없다. 받은 계획의 `Attendance(...)` 예시는 붙일 곳이 없다.
4. **다중 에이전트는 비용만 늘린다.** 에이전트 5종, 라우터, 플래너, 실행기를 두면 모델 호출이 몇 배가 된다. 스택의 에이전트 루프는 도구 3단계가 기본 한도다. "전문 에이전트"가 하려는 일은 허용 도구와 절차를 묶은 스킬로 충분하다.
5. **도구를 DB에 등록하면 검증을 지나친다.** 도구는 코드로 정의하고 계약 테스트를 통과해야 한다. DB에는 켜고 끄는 설정만 둔다.
6. **진행 상태를 보낼 실시간 경로를 새로 만들 이유가 없다.** 지금 Alter는 로그인 세션을 확인하는 HTTP 위의 SSE로 단계 이벤트를 보낸다. 같은 경로를 쓰면 된다.
7. **자동 기억은 학생 개인정보를 쌓는다.** "대화 내용에 따른 기억 생성"을 자동으로 하면 학생 이름과 상담 내용이 기억에 남는다. 지금 마스킹은 주민번호, 휴대폰, 이메일 세 가지뿐이고 이름은 가리지 않는다(`services/aiSafety.js`). 받은 계획은 일반 검색으로 시작하자면서도 스키마에 `embedding` 필드를 미리 둔다. 벡터 검색 인프라는 지금 없고 라이브러리 검색은 Mongo 텍스트 인덱스다.
8. **외부 연결의 전제가 빠져 있다.** `Academy.aiApiKey`와 SMTP 비밀번호는 `select: false`일 뿐 애플리케이션 암호화 없이 저장된다. 암호화는 기록(`Archive.data`)과 평가(`Enrollment.evaluation`)에만 쓰고 있다. 사용자 OAuth 토큰을 받기 전에 이것부터 해야 한다.
9. **프론트 구조가 프로젝트 규칙과 다르다.** `stores/aiStore.ts`, `hooks/ai/*`, `contexts/aiContext.tsx`는 `CLAUDE.md`의 규칙(API는 `useAPIv2`, Zustand는 에디터 전용)과 어긋나고 기존 Alter 패널과 겹친다.
10. **일정이 맞지 않는다.** M1의 완료 조건(대화, 도구 호출, 실행 결과 저장)은 `399`와 스택으로 이미 충족된다. M3의 읽기 도구 일부와 M5의 승인·예약·감사·사용량도 구현되어 있다. 반대로 M4는 MCP와 구글 연동을 2주에 넣었는데, 심사와 보안 준비를 빼고 잡은 숫자다.

별도로 확인된 공백:

- 점검 중 확인한 보안 항목 1건은 공개 저장소에 적지 않고 저장소 관리자에게 따로 전달했다. 0단계에서 처리한다(0-10).
- PR에서 테스트가 돌지 않는다. `.github/workflows`의 4개는 모두 배포용이다. 스택의 경계 검사, 계약 테스트, 시나리오 평가는 사람이 직접 돌릴 때만 작동한다.
- 닫힌 PR #438이 지적한 문제가 `399`에 남아 있다. 아카데미에서 Alter를 꺼도 대화 목록·생성, 스킬 목록, 사용량 조회는 아카데미 설정을 보지 않는다(`controllers/ai.js:88`, `:134`, `:187`).

---

## 5. 구현 계획

공통 규칙:

- 이름과 경로는 Alter를 유지한다. API는 `/api/ai/alter/*`를 확장하고 `/api/ai/agent*`는 만들지 않는다.
- 새 기능은 `backend/src/alter/AGENTS.md`의 규칙을 따른다. 도구는 `defineTool`, 스킬은 `defineSkill`, 권한은 `policy/`만.
- 새 도구와 스킬 PR에는 eval 시나리오를 정상 1개, 거절 1개 이상 넣는다.
- 각 단계의 완료 조건에는 `npm test`, `npm run lint:deps`, `npm run eval:scripted`, 프론트 `tsc --noEmit` 통과가 기본으로 들어간다.
- 기간은 개발자 1~2명과 코딩 에이전트를 함께 쓰는 경우의 추정이다.

### 0단계 — 이미 만든 스택을 `399`에 합친다 (1~2주)

| # | 작업 | 내용 |
|---|---|---|
| 0-1 | 통합 브랜치 | `399`에서 브랜치를 만들고 #444 끝을 병합한다 |
| 0-2 | 충돌 해결 | `backend/jest.config.json`: testMatch 두 줄 모두 유지. `backend/src/index.js`: `initializeWebSocket(server, sessionMiddleware)`를 유지하고 `setAlterScheduleTick(...)`을 추가. `backend/src/controllers/ai.js`: 스택 쪽을 채택(핸들러가 `routes/alterChatHandlers.js`로 옮겨졌다). `backend/src/data/guideDocs.generated.js`: `node scripts/syncGuideDocs.js`로 다시 생성 |
| 0-3 | 업로드 구현 하나로 | 옮겨진 `uploadAlterAttachment`가 `399`의 `receiveAlterAttachment`를 부르게 한다. 지금은 같은 업로드 코드가 두 벌이 된다 |
| 0-4 | 경계 위반 2건 | `services/formAiChat.js`, `controllers/formAiChat.js`의 첨부 import를 `services/aiAlterPublic.js` 경유로 바꾼다. `loadAlterImageParts`, `processAlterUpload`, `receiveAlterAttachment` 재수출을 추가한다 |
| 0-5 | 낡은 기대값 | `alterEval.test.js`의 36을 시나리오 파일 수에서 계산하게 바꾼다 |
| 0-6 | 곁가지 | #445(평가 CLI 환경), #446(페이지 칩)을 병합한다 |
| 0-7 | 보안 검토 | `alter/policy/access.js`, `alter/policy/skillGate.js`, `alter/tools/lib/submissionStatus.js`, `services/alterEventAccess.js`, `alter/tools/defs/searchSchoolData.tool.js`. 다른 교사, 다른 학교, 학생의 데이터가 도구 결과에 섞이지 않는지 본다 |
| 0-8 | 실제 모델 확인 | 테스트 학원에서 `npm run eval:real -- --only 'demo-*'`. #443과 #444의 「로컬에서 볼 것」을 브라우저로 확인한다. PR 본문은 브라우저 확인을 하지 않았다고 적고 있다 |
| 0-9 | PR 검사 | GitHub Actions에 백엔드 `npm test`, 프론트 `tsc --noEmit`과 테스트를 추가한다 |
| 0-10 | 보안 보강 | 따로 전달한 보안 항목을 처리한다. 저장소가 공개라서 상세는 이 문서에 적지 않는다 |
| 0-11 | 아카데미 꺼짐 게이트 | #438의 내용을 `resolveAlterContext` 기준으로 다시 넣는다 |

배포: 뒤쪽 PR이 앞쪽 PR의 결함을 고친다(예: 학원 AI가 꺼져도 예약이 만들어지던 문제, 이벤트 도구 결과가 마스킹되지 않던 문제). 그래서 일부만 먼저 올리지 않고 통합 브랜치에서 전부 검증한 뒤 한 번에 올린다. 학원 플래그 `webSearchEnabled`, `imageGenEnabled`, `alterEventTriggersEnabled`는 기본 꺼짐을 유지한다. 문제가 생기면 병합 커밋 하나를 되돌린다.

완료 조건: 백엔드 테스트 전부 통과, 시나리오 38개 통과, 프론트 `tsc` 0건. 테스트 서버에서 교사 계정으로 에이전트 칩, 예약 1건, 확인 카드 1건을 확인하고 학생 계정이 403을 받는지 확인한다.

### 1단계 — 쓰기 확인 일반화와 첫 쓰기 도구 (1~2주)

설계 문서의 N6, N7이다. 받은 계획의 AIApproval과 "승인 대기" 상태에 해당한다.

- 예약 제안(`scheduleProposal`, proposalKey)과 `AlterConfirmation`(양식 초안, 이미지)을 하나의 확인 흐름으로 합친다.
- 도구 계약의 `effect: "write"`, `needsConfirm: true`, `commit()`을 실제로 쓰는 첫 사례를 만든다. 확인 시점에 `resolveAlterContext`를 다시 검사하고 입력을 다시 검증한다. 같은 확인을 두 번 눌러도 한 번만 실행된다.
- 첫 쓰기 도구는 `create_calendar_event`(본인 개인 캘린더)와 `create_reminder`(본인 리마인더)다. 본인 범위이고 되돌리기 쉽고 학생 데이터를 바꾸지 않는다.
- 평가, 기록, 결재처럼 학생 데이터에 닿는 쓰기는 열지 않는다. 지금처럼 초안을 만들고 사람이 화면에서 반영한다.

완료 조건: 계약 테스트가 "쓰기 도구는 확인 없이 실행할 수 없다"를 강제한다. eval 4종(정상, 권한 거절, 확인 전 미저장, 예약·이벤트 러너에서 미선택). 감사 로그에 제안, 실행, 취소가 남는다.

### 2단계 — 개인화: 명시적 기억 (2주)

받은 계획의 AIUserProfile, AIMemory에 해당한다.

- 모델 `AlterMemory`(아카데미 DB): `user`, `school`, `kind`(`preference` | `context`), `content`(500자 이내), `source`(`user` | `confirmed`), `conversationId`, `expiresAt`. 사용자당 50개 상한.
- 저장 경로는 두 가지뿐이다. 설정 화면에서 직접 입력하거나, 대화에서 `remember` 도구가 확인 카드를 띄우고 사용자가 눌러 저장한다(1단계 흐름 재사용). 대화를 자동으로 기억으로 만들지 않는다.
- 사용: 채팅, 예약, 이벤트 프롬프트에 800자 상한 안에서 넣는다. 벡터 검색 없이 시작한다.
- 보호: 저장 전 `core/safety` 마스킹. 재학생 명단과 대조해 학생 이름이 든 내용은 저장하지 않는다. 상담과 생활지도 내용은 저장하지 않는다. 본인만 열람, 수정, 삭제한다. 계정 삭제 때 함께 지운다. 보존 기한은 감사 로그와 같은 학년도 규칙을 쓴다.
- 화면: 설정의 「Alter 기억」 탭. 스택의 `RoutineSettings.tsx` 옆에 둔다. 목록, 수정, 삭제, 전체 삭제. 키보드로 조작할 수 있고 색은 CSS 변수만 쓴다.
- 응답 말투 같은 개인 설정은 `kind: preference` 기억 한 건으로 둔다. `AIUserProfile` 컬렉션은 만들지 않는다.

완료 조건: 다른 사용자의 기억이 프롬프트와 API에 나오지 않는다(eval). 학생 이름이 든 기억 요청은 거절된다(eval). 확인 없이 저장되지 않는다(계약 테스트).

### 3단계 — 학교 업무 스킬 (2~3주)

받은 계획의 "전문 에이전트"에 해당한다.

- 교육과정·수업, 학생 지원, 분석, 행정을 `defineSkill` 절차 스킬로 만든다. 스킬은 언제 쓰는지, 허용 도구 목록, 절차 프롬프트로 이루어진다. 라우터와 플래너는 만들지 않고 모델의 도구 선택과 화면 칩을 쓴다.
- 부족한 읽기 도구를 도구당 PR 하나로 추가한다.
  - `get_my_students`: 담임·부담임으로 맡은 학생(`Registration.teacher`, `subTeacher`)과 내가 멘토인 수업(`Syllabus.teachers`)의 수강생 명단.
  - `get_course_evaluations`: 맡은 수업의 평가 입력 현황과 내용. `alterSearchCatalog.js`의 `filterEvaluationForSearch`, `visibleEvalLabels` 범위를 재사용한다.
  - `get_student_records`: 열람 권한이 있는 학생 기록. `canReadArchiveItem`과 개인정보 라벨 제외 규칙을 재사용한다.
- 도구마다 "누구의 무엇까지"를 도구 안에서 정의하고, 다른 교사, 다른 학교, 학생에 대한 격리 eval을 함께 넣는다. 스택의 N3 도구가 쓰는 방식이다.
- 도구 단계 한도는 스킬에 한해 3에서 최대 6으로 올린다(설계 D11).
- 출결: 결석계 같은 보드 양식으로 운영 중이면 `get_form_submission_status`, `get_pending_approvals`로 다룬다. 전용 출결 기능이 필요하면 AI가 아니라 도메인 기능을 먼저 만든다.

수용 시나리오(받은 계획의 MVP 문장): "내가 담당하는 학생들의 이번 주 학습 현황을 분석하고, 다음 주 수업에서 보완할 부분을 제안해 줘." real 모드 eval로 고정한다. 도구 결과에 없는 이름과 숫자를 말하지 않고, 맡지 않은 학생이 나오지 않아야 한다.

### 4단계 — 사용자 정의 스킬 (2주)

받은 계획의 AIAgent 컬렉션, "교사가 만들고 공유하는 에이전트"에 해당한다.

- 모델 `AlterCustomSkill`: `owner`, `school`, `visibility`(`personal` | `shared` | `school`, 라이브러리와 같은 3단계), `name`, `when`, `prompt`, `allowedTools`(레지스트리의 읽기 도구 이름만), `libraryItems`.
- 실행은 `runners/skill`과 같은 게이트를 탄다. 사용자 정의 스킬은 도구를 새로 만들 수 없고 쓰기 도구를 넣을 수 없다. 학교 공식으로 올리는 것은 학교 관리자가 한다(라이브러리의 `canPromoteLibraryItem` 규칙 재사용).
- 다른 사람이 만든 공유 스킬의 절차문은 신뢰할 수 없는 입력으로 다룬다. 절차문이 권한을 넓히지 못한다는 것을 eval로 고정한다.
- 학원 간 공유는 양식처럼 JSON 내보내기와 가져오기로 시작한다.

### 5단계 — 외부 연결 (기간 미정)

선결 조건:

- 비밀값 암호화. `Academy.aiApiKey`와 SMTP 비밀번호에 `mongoose-encryption`을 적용한 뒤 사용자 토큰을 다룬다.
- 학교 책임자의 결정. 어떤 데이터가 어느 외부 서비스로 나가는지 정한다(개인정보 처리 위탁, 국외 이전).
- 구글 OAuth 범위 심사 요건 확인. Gmail과 Drive 전체 범위는 심사 부담이 큰 것으로 알고 있다. 착수 전에 최신 정책을 확인한다.

순서:

1. N8: Altsis 읽기 도구를 MCP 서버로 노출한다. 읽기 전용이고 사용자 세션의 권한을 그대로 쓴다. 외부 자격 증명을 보관하지 않아 위험이 가장 낮다.
2. 구글 캘린더 읽기, 그다음 확인 후 쓰기. 지금 구글 로그인은 ID 토큰 확인만 한다(`_passport/googleStrategy2.js`). OAuth 동의와 토큰 저장(`AlterConnection`, 암호화)을 새로 만든다.
3. 드라이브는 사용자가 고른 파일만 다룬다.
4. 외부 MCP 서버 연결. 소유자가 허용한 서버만, 읽기 전용, 결과는 untrusted, 학생 데이터는 내보내지 않는다.

하지 않는 것: Gmail, 서버 브라우저 자동화, 음성. 필요가 확인되면 따로 계획한다.

### 상시 — 운영 화면

- 감사 로그 열람 화면. API는 스택에 있다.
- 사용량 화면. `AIUsageLog`와 CTRL 토큰 한도를 보여 준다.

### 기간 요약

| 단계 | 내용 | 추정 |
|---|---|---|
| 0 | 스택 합치기, PR 검사, 보안 보강 | 1~2주 |
| 1 | 쓰기 확인 일반화, 첫 쓰기 도구 | 1~2주 |
| 2 | 명시적 기억 | 2주 |
| 3 | 학교 업무 스킬, 읽기 도구 3개 | 2~3주 |
| 4 | 사용자 정의 스킬 | 2주 |
| 5 | 외부 연결 | 선결 조건에 달림 |

0~4단계가 8~11주다.

---

## 6. 결정이 필요한 것

| # | 질문 | 권장 |
|---|---|---|
| 1 | 미병합 스택을 살릴 것인가 | 살린다. 10-23 이후 멈춘 이유는 확인하지 못했다. 품질이나 방향 문제로 보류한 것이라면 0단계부터 달라진다 |
| 2 | PR 대상 브랜치 | `399`. `CLAUDE.md`는 `dev`라고 하지만 최근 기능 PR(#447–#458, #461, #464)은 모두 `399`로 병합됐다. 테스트 서버에는 `399`를 `test-backend`, `test-frontend`로 병합해 올린다 |
| 3 | 기억 정책 | 명시적 저장만. 자동 추출은 하지 않는다 |
| 4 | 첫 쓰기 도구 | 개인 일정과 리마인더 |
| 5 | 외부 연결의 첫 대상 | MCP 읽기 노출 |
| 6 | 출결을 어디서 다루는가 | 보드 양식으로 운영 중인지 확인이 필요하다 |

---

## 7. 확인하지 못한 것

- 실제 모델 호출, 브라우저 화면, 운영 인프라 구성.
- 프론트 전체 테스트. Alter 관련 16 스위트만 돌렸다.
- 따로 전달한 보안 항목의 실제 악용 가능성. 코드로만 확인했다.
- 구글 OAuth 심사의 최신 요건.
- 스택 PR 27개의 본문 전부. #419, #440, #443, #444, #446과 닫힌 #438, 설계·감사·스킬 조사 문서를 읽었다.
