# Alter — AI 코딩 규칙

새 도구·스킬·러너는 이 폴더의 경계 안에서만 추가한다. 설계는 [`documentation/alter/architecture.md`](../../../documentation/alter/architecture.md), 근거는 [`documentation/alter/audit.md`](../../../documentation/alter/audit.md).

1. 새 기능은 먼저 「도구인가, 스킬인가, 러너인가」를 정한다.
   - 데이터를 읽거나 한 가지 행동 → `tools/defs/<name>.tool.js`.
   - 여러 도구와 프롬프트 절차 → `skills/defs/<id>.skill.js`. `defineSkill`로만 추가한다.
   - 새 실행 계기(시간, 이벤트, 채널) → `runners/<name>/`. 채팅·예약·이벤트 러너는 `runAlterAgent`만 부른다. 이벤트 실행 문구는 `runners/event/prompt.js`에 있다.
   - 시나리오 평가는 `eval/scenarios/`에만 둔다. 제품 동작은 바꾸지 않는다.
2. 도구는 `defineTool`로만 만든다. 스키마는 zod 하나다. 손으로 쓴 JSON Schema와 인자 문자열은 금지다. 레지스트리가 OpenAI·Anthropic 스키마와 Gemini 인자 줄을 만든다.
3. 도구 이름을 `agent/`, `runners/`, `providers/` 코드에 문자열로 쓰지 않는다. 도구 전용 프롬프트 규칙은 `promptHints`에 둔다.
4. 권한 검사는 `policy/`만 한다. 컨트롤러와 도구 안에서 `registration.role`을 직접 비교하지 않는다. 컨트롤러에 업무 로직을 넣지 않는다. 스킬·도구 허용은 `policy/skillGate.js`의 `evaluateSkillAccess` 한 곳이다. 라이브 채팅(`runners/chat`)과 eval이 같은 함수를 쓰고, 도구 목록을 만들 때와 실행 직전에 다시 본다. 학원 플래그가 꺼지면 owner도 거부한다.
5. 사용자 글이나 외부 글이 섞인 결과는 `untrustedOutput: true`다. 마스킹과 `<tool_result untrusted="true">` 래핑은 레지스트리가 한다. 도구는 원본만 돌려주고, 마스킹을 도구 안에서 중복하지 않는다.
6. 쓰기는 `effect: "write"` + `needsConfirm: true` + `commit()`이다. `execute`는 제안만 만든다. 예약·이벤트 같은 무인 러너에서는 `runAlterAgent`가 모드로 쓰기 도구를 빼므로, 러너 코드에서 빼는 관례에 기대지 않는다.
7. 오류는 `AlterError(code, status, userMessage)` 하나다. HTTP와 SSE는 `{ code, message }`다. `message`는 한국어다. 내부 메시지는 로그에만 남기고 사용자에게 보내지 않는다. 안정 코드는 `AI_NOT_ENABLED`, `FORBIDDEN`, `NOT_FOUND`, `LIMIT_REACHED`, `PROVIDER_ERROR`, `TOOL_ERROR`, `INVALID_INPUT`을 포함한다.
8. 프로바이더는 `llm` 포트로만 호출한다. `aiProvider.js`와 `fetch`를 도구·스킬에서 직접 호출하지 않는다.
9. 새 도구·스킬 PR에는 eval 시나리오를 정상 1개, 권한 또는 거절 1개 함께 넣는다.
10. 파일은 300줄 안팎을 목표로 하고, 400줄을 넘으면 나눈다. 목표는 줄 수가 아니라 책임 분리다. PR 검사(`.github/scripts/check-file-size.mjs`, #864)가 기준선(`.github/file-size-baseline.json`)보다 늘어난 파일과 400줄 넘는 새 파일을 막는다. 나누면 책임이 흐려지는 새 파일은 `.github/file-size-exceptions.json`에 근거를 적고 사람 리뷰를 받는다. `routing/rules/intent.js`·`skills/work/skills.js`는 규칙 동결이라 규칙 대신 라우팅 골든 케이스(#862)를 더한다. 줄 수만 줄이려고 나누지 않는다. 나눌 때는 PR 본문에 어떤 책임을 어디로 옮겼는지 적고, `lint:deps`와 시험이 나아졌는지 확인한다. 도메인 코드(`src/controllers`, Alter 밖 `src/services`)에서 `alter/*`를 import하지 않는다. 도메인 이벤트는 `src/events/domainEvents.js`로만 발행한다. `runners/event`가 구독한다.
11. 완료 조건은 `npm test`, `npm run lint:deps`, `npm run eval:scripted`다. `npm test`가 `lint:deps`를 먼저 돌린다.
12. 실패 고치기: [fixing-failures.md](../../../documentation/alter/fixing-failures.md)(#2179).

## 이름 넷

| 이름 | 뜻 | 화면에서 |
|---|---|---|
| 스킬 | 사용자가 골라 맡기는 일(`skills/defs`, 초안 스킬) | 「스킬」 |
| 내 스킬 | 사용자가 만든 스킬(`services/alterCustomSkills.js`) | 「내 스킬」 |
| 업무 절차 | Alter가 말을 듣고 스스로 여는 갈래(`skills/work`, 코드 이름은 `WorkSkill` 그대로) | 연 업무의 이름만 |
| 도구 | Alter가 한 번에 하는 동작 하나(`tools/defs`) | 하는 일의 이름만. 「도구」라는 말은 쓰지 않는다 |

도구의 `label`은 하는 일로 짓고(「학생 기록 읽기」), 스킬·업무 절차의 이름과 같게 짓지 않는다(`skills/__tests__/workSkills.test.js`가 본다). 화면에서 「도구」는 바깥 서비스의 도구(외부 MCP 서버)와 편집기의 도구에만 쓴다.

의존 방향: `runners → agent → tools → policy → core`. `runners`는 `skills`를 부를 수 있다. `core`(`src/alter/core/`)는 node 기본 모듈과 다른 `core` 파일만 의존한다. 도메인·policy·tools·providers·agent·runners를 부르지 않는다. `policy/access.js`의 `resolveAlterContext`가 채팅·에이전트·예약 생성/수정·러너·트리거 도구의 접근 검사다. 학원 AI, 역할, 소유, 이벤트 플래그, DM 동의를 여기서 본다. 기존 도메인 서비스는 `tools`와 `policy`만 부를 수 있다. `tools`/`skills`/`providers`는 `runners`와 `agent`를 import하지 않는다. `skills`는 `providers`도 import하지 않는다. `providers`는 `tools`를 import하지 않는다. `eval`은 러너·에이전트·프로바이더를 부를 수 있다. 마스킹·자르기·링크 정리·래핑·일정 상수·시간대·id는 `core`에 있고, `services/aiSafety.js`·`alterScheduleTime.js`·`alterAgentProtocol.js`는 기존 경로로 다시 내보낸다. 채팅·에이전트의 기존 입구는 `assertSeasonAiAccess`로 같은 검사를 부른다.

경계는 `npm run lint:deps`다. 설정은 `backend/.dependency-cruiser.cjs`이고, 알려진 위반은 0건이다. 목록은 `backend/.dependency-cruiser-known-violations.json`에 있고, 파일 설명은 [dependency-baseline.md](dependency-baseline.md)에 있다. 새 위반은 실패다. 도메인이 Alter 서비스 심볼을 부를 때는 `services/aiAlterPublic.js`만 쓴다. 그 파일은 재수출만 한다. 백엔드에는 eslint 설정이 없고, 실제 결합의 상당수가 `await import()`라 `no-restricted-imports`는 넣지 않았다.

## 도구를 추가하는 법

1. `tools/defs/<camelName>.tool.js`에 `defineTool` 하나를 둔다. `name`은 snake_case이고 한 번 정하면 바꾸지 않는다.
2. `input`은 zod 하나다. `description`, `permission.roles`, `permission.access`, `readOnly`, `promptHints`를 적는다. 읽기 도구는 `readOnly: true`다. 저장하는 도구는 아래 「쓰기 도구」를 따른다. `promptHints`는 비어 있으면 안 된다. 언제 부르는지, 인자를 어떻게 쓰는지, 결과를 어떻게 말하는지 적는다.
3. `handler(ctx, input)`는 서버가 만든 `ctx`만 신원으로 쓴다. 실행 시점에 다시 볼 접근은 `resolveAlterContext`를 부른다. 마스킹과 `MAX_TOOL_RESULT_CHARS` 상한은 레지스트리가 `core/safety`로 한다. 도구는 원본만 돌려준다.
4. `mcp`에 `"read"`(MCP로 내보냄), `"confirm"`(쓰기 카드 제안만)이나 `"off"`를 적는다. 학생 정보·열린 화면·학교 밖 글을 돌려주면 `studentData`·`needsScreen`·`external`을 적는다. 규칙은 `tools/mcpExposure.js` 머리 주석에 있다. 다음 도구를 가리키는 말은 `followUp`, 답 쓰는 법은 `answerGuide`에 둔다(MCP는 둘 다 지운다).
5. `tools/registry.js`의 `TOOLS`에 그 파일을 넣는다. OpenAI·Anthropic 스키마, Gemini 인자 줄, 시스템 프롬프트의 도구 안내는 여기서 나온다. 도구를 빼면 그 힌트도 프롬프트에서 빠진다. 학기 없이도 되면 `core/withoutSeason.js`에도 적는다.
6. 계약 테스트가 이름·스키마·역할·`readOnly`·`promptHints`·결과 상한을 본다.

프롬프트와 스키마 테스트(#869): 조립한 시스템 프롬프트를 글자 그대로 저장해 비교하지 않는다. `agent/__tests__/promptMeaning.test.js`가 뜻만 본다. 실린 도구의 `promptHints`는 실행(채팅·보드 아닌 채팅·펜스·예약·이벤트)마다 정확히 한 번 나오고 빠진 도구의 힌트는 나오지 않는다, 도구 하나를 빼면 그 도구의 줄만 빠진다, 안전 문구가 있다, 예약·이벤트에는 쓰기 도구가 없고 읽기 전용 역할 문장이 들어간다, 실행마다 글자 수 예산을 넘지 않는다. 힌트 문장은 테스트에 적지 않고 레지스트리에서 읽으므로 힌트를 고치는 PR은 테스트 파일을 건드리지 않는다. 안전 문구를 지우거나 고치면 그 테스트가 실패하니, 뜻을 지킨 채 바꿀 때만 테스트의 문구를 함께 고친다. 예약·이벤트에서 뺄 도구는 `agent/modeTools.js`의 `runsInMode` 한 곳에서 정하고 루프와 테스트가 함께 쓴다. 도구 스키마 기준은 도구마다 `tools/__tests__/schemas/<도구>.json` 하나이고, 스키마를 일부러 바꾼 PR만 `npm run tool-schemas -- <도구>`로 그 파일을 다시 써서 함께 올린다(인자 없이 돌리면 전체를 쓰고 등록되지 않은 도구의 파일을 지운다).
7. 읽기 범위는 화면과 같은 조회 조건을 쓴다. 화면이 그 사람에게 보여 주지 않는 행·칸(다른 교사 수업, 숨긴 양식 항목, 연락처·아이디·비밀번호)은 조회에서부터 고르지 않는다. 범위와 고른 기준은 도구 파일 머리 주석과 `promptHints`에 적고, 실행할 때 `resolveAlterContext`나 `policy/`의 같은 함수로 다시 본다.
8. 학생 이름·평가 글·사용자 글이 든 결과는 `chatOnly`, `untrustedOutput`이다. 결과 상한(`MAX_TOOL_RESULT_CHARS`)을 넘지 않게 도구 안에서 줄인다(넘으면 JSON이 잘려 명단이 사라진다). 줄였으면 줄였다고 결과에 적는다.
9. 학원 플래그로 켜는 도구(웹 검색·이미지 등)는 `include`로 뺀다. 꺼졌을 때 무엇을 말할지, 하루 한도(있으면), 외부로 보내기 전에 `core/safety`로 뺄 것은 그 도구 파일에 둔다.
도구별 범위 규칙(제출 현황·일정·학생 명단·평가 현황·학생 기록·학교 사용자·웹 검색·이미지)은 [`documentation/alter/tool-scopes.md`](../../../documentation/alter/tool-scopes.md)에 모아 두었다. 도구를 고치면 그 문서의 해당 절도 고친다.

## 쓰기 도구

1. `meta.kind: "write"`인 도구는 `readOnly: false`, `effect: "write"`, `chatOnly: true`, `needsConfirm: true`, `propose`, `commit`을 둔다. `handler`는 두지 않는다. 하나라도 어기면 `defineTool`이 로드 때 실패한다.
2. 모델이 부르면 `propose`가 카드 문구만 만들고, `tools/writeConfirm.js`가 검증한 입력을 확인 카드(`before_execute`)에 담는다. 아무것도 저장하지 않는다.
3. 사용자가 카드의 진행을 누르면 `POST /api/ai/alter/confirmations/:id`가 카드를 한 번만 쓴 것으로 바꾸고(`confirmationStore.spendRecord`), `resolveAlterContext`로 접근을 다시 본 뒤 입력을 다시 검증하고 `commit`을 부른다. 두 번 눌러도 한 번만 저장된다.
4. 감사 로그에 `propose`, `execute`(또는 거부), `cancel`이 `kind: "write"`로 남는다.
5. 예약·이벤트 러너는 쓰기 도구를 받지 않는다. 받더라도 `proposeWrite`가 채팅 밖에서는 카드를 만들지 않는다.
6. 저장은 화면과 같은 컨트롤러·서비스를 부른다(`tools/lib/controllerCall.js`, 무거운 모듈은 `commit` 안에서 `await import`). 새 저장 경로를 만들지 않는다. 권한은 카드 전(`propose`)과 저장 전(`commit`)에 같은 `policy/` 함수로 본다.
   - 카드와 저장이 같은 대상인지 `pin`(id·updatedAt 또는 대상 목록 해시)으로 보고, 달라졌으면 저장하지 않는다.
   - 카드에는 사용자가 누르기 전에 알아야 할 결과를 적는다: 영향받는 사람·응답·기록 수, 가는 알림, 공개 여부, 넓어지는 권한.
   - 새로 만드는 것은 비공개·초안이 기본이고, 공개는 사용자가 이번 요청에서 말한 때만 한다. 되돌릴 수 없는 일(완전 삭제, 남의 몫 대신 승인)은 도구가 하지 않는다.
   - 권한을 넓히는 일은 이름·아이디가 정확히 같을 때만 받는다. 바꾸지 않은 항목의 id를 지켜 이어지는 데이터(응답 등)를 끊지 않는다.
   - 스키마가 큰 쓰기 도구는 갈래(`routing/rules/intent.js boardWorkFamilies`)로 그 턴에만 싣고, 크기는 갈래 턴 예산 시험으로 잰다. 바뀌는 값 뒤 조사는 `core/particle.js`로 고른다(소스 검사 시험이 막는다). 반대 일도 하는 도구는 `propose`가 `title`로 이번 일의 이름을 준다.
   도구별 저장 규칙(일정·보드·활동·결재·글·학교 사용자·기록 양식·수업 승인·기억)은 [`documentation/alter/tool-scopes.md`](../../../documentation/alter/tool-scopes.md)에 있다.
7. eval은 `savedWrites: 0`으로 카드를 누르기 전 저장이 없는지 본다.
8. `remember`는 사용자가 분명히 기억해 달라고 할 때만 쓴다. 저장 규칙은 `services/alterMemories.js` 한 곳이고 설정 화면 API도 같은 함수를 쓴다.

## 스킬을 추가하는 법

1. `skills/defs/<id>.skill.js`에 `defineSkill` 하나를 둔다. `id`는 kebab-case이고 한 번 정하면 바꾸지 않는다.
2. `name`, `description`, `when`(언제 쓰는지), `tools`(레지스트리 도구 이름), `input`(zod), `prompt`(절차), `readOnly`, `permission.roles`를 적는다. `tools` 밖 도구는 실행 목록에 들어가지 않는다.
3. `skills/registry.js`의 `SKILLS`에 그 파일을 넣는다. 채팅은 메시지에 스킬 `id`가 있고 역할이 맞을 때만 그 스킬을 고른다. 고르지 않으면 기존 도구 집합 그대로다.
4. `runners/skill/run.js`가 고른 스킬의 도구만 `runAlterAgent`에 넘긴다. 단계 한도는 기본 3이고, 여러 도구를 차례로 읽는 스킬만 `maxToolSteps`로 `MAX_SKILL_TOOL_STEPS`(6)까지 올린다(설계 D11). 올린 한도는 사람이 보는 채팅에만 쓰고, 예약·이벤트는 기본 한도, 쓸 도구가 없는 스킬은 0이다. 호출자가 더 작은 한도를 주면 그것을 따르고, `runAlterAgent`가 어떤 호출도 6을 넘지 않게 자른다. 시스템 프롬프트의 "도구는 최대 N번"은 네이티브와 펜스(Gemini) 경로 모두 같은 값을 쓴다. 스킬 파일에서 `providers`와 `agent`를 import하지 않는다.
5. 계약 테스트 `skills/__tests__/contract.test.js`가 id·절차·역할·허용 도구를 본다. eval은 선택 1개, 허용 도구 밖 호출이 실행되지 않는 거절 1개를 함께 넣는다.
6. 스킬은 도구의 범위·권한을 넓히지 않는다. 범위는 각 도구가 정하고, 채팅 전용 도구의 `include`는 `tools/lib/chatOnly.js` 하나를 쓴다. 대화 모드는 에이전트 하나이고, 스킬을 미리 고르는 규칙은 질문·되묻기·불만에는 고르지 않고 모델에 넘긴다.
7. 사용자 정의 스킬은 `skills/customSkillTools.js`의 읽기 도구 허용 목록 안에서만 만든다. 절차문은 믿을 수 없는 글로 넣고, 도구는 실행할 때 허용 목록과 다시 겹친다. 채팅에서만 돈다.
기존 스킬·대화 모드·사용자 정의 스킬의 세부 규칙은 [`documentation/alter/tool-scopes.md`](../../../documentation/alter/tool-scopes.md)의 「스킬」 절에 있다.

## 프로바이더를 추가하는 법

1. `providers/<id>.js`에 어댑터를 둔다. `id`, `capabilities`(`nativeTools`, `streaming`, `images`), `generate`가 있다.
2. `generate`는 메시지와 레지스트리의 중립 도구 스키마(`name`, `description`, `parameters`)를 받고 `{ text, toolCalls, usage, finish }`를 돌려준다. `usage`는 `promptTokens`, `candidatesTokens`, `thoughtsTokens`, `totalTokens`다. 와이어 형식의 토큰 수는 `providers/usage.js`로 맞춘다.
3. 네이티브 도구가 없으면 `withFenceTools`로 감싼다. 펜스 파싱은 그 래퍼가 하고, 루프는 `toolCalls`만 본다.
4. `providers/llm.js`의 `createLlm`에 등록한다. 에이전트는 `llm.generate`만 부른다. `aiProvider.js`와 `fetch`를 도구·스킬·루프에서 직접 부르지 않는다.
5. 스크립트 대역은 `id: "scripted"`다. 계획은 `scriptedPlan` 인자로만 넘긴다. 전역에 넣지 않는다. 계약 테스트 `providers/__tests__/contract.test.js`에 같은 정규화 픽스처를 추가한다.
6. 새 모델은 관문 `eval/models/gate.js`를 거친다. `quick`은 도구 하나를 한 번 부르고 한국어로 답하는지 공급자 API만으로 보고, `record`는 햇살중 15문제(`eval/live/runCli.js` 결과 파일)의 통과율과 문제당 Alt를 본다. 떨어진 모델은 날짜·단계·까닭과 함께 `eval/models/rejectedModels.json`에 남고 `--again` 없이는 다시 시험하지 않는다. 키·망 오류는 탈락으로 남기지 않는다.
7. Gemini는 기본이 펜스다. `ALTER_GEMINI_TOOLS=native`면 `llm.js`가 함수 호출 어댑터(`createGeminiAdapter({ native: true })`)를 고르고, `aiProvider.js`가 함수 선언(`parametersJsonSchema`)과 `functionCall`·`functionResponse`로 바꾼다. Gemini 3은 함수 호출의 `thoughtSignature`를 다음 요청에 돌려받아야 하므로 도구 호출의 `signature`로 루프 기록까지 지킨다. 회차 Alt로 견준다(12번).

## 러너를 추가하는 법

1. `runners/<name>/run.js`에서 입력(메시지, 기록, 화면 메모)을 만들고 `runAlterAgent({ ctx, input, mode, provider, limits })`를 부른다. 모드 문자열은 `chat`, `schedule`, `event` 중 하나다.
2. 모델 호출, 도구 선택, 단계 한도, 트레이스, 사용량은 `agent/runAlterAgent.js`가 맡는다. 러너에 루프를 복사하지 않는다.
3. `schedule`과 `event`는 무인 모드다. 쓰기 도구(`readOnly === false` 또는 `effect === "write"`)는 `runAlterAgent`가 뺀다. 러너에서 한 번 더 거르지 않는다.
4. SSE, 예약 claim, 일일 한도, 디바운스, 알림, 루프 방지는 러너 바깥의 기존 전달 경로에 둔다. 러너는 그 경로가 넘긴 인자로 에이전트만 호출한다.
5. 채팅 스킬 `SKILL_IDS.AGENT`는 `registerAlterAgentRunner`로 채팅 러너를 연결한다. `aiSkills.js`가 `alter/agent`를 직접 import하지 않는다.

## 도메인 이벤트를 발행하는 법

1. 도메인 코드는 `emitDomainEvent(name, payload)`만 부른다. 이름은 `approval_requested`, `form_submitted`, `form_posted`, `calendar_created`, `dm_received`다. `alter/*`를 import하지 않는다.
2. 양식 이벤트 payload에는 `formName`, `boardName`, `kind`(`approval` | `submission` | `post`)를 넣는다. 구독자가 이 값으로 모델이 읽는 제목을 만든다.
3. `runners/event/subscribe.js`가 버스를 구독해 기존 큐로 넘긴다. 루프 방지, 디바운스, 일일 한도, 옵트인은 큐에 그대로 있다.
