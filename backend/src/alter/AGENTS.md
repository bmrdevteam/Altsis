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

의존 방향: `runners → agent → tools → policy → core`. `runners`는 `skills`를 부를 수 있다. `core`(`src/alter/core/`)는 node 기본 모듈과 다른 `core` 파일만 의존한다. 도메인·policy·tools·providers·agent·runners를 부르지 않는다. `policy/access.js`의 `resolveAlterContext`가 채팅·에이전트·예약 생성/수정·러너·트리거 도구의 접근 검사다. 학원 AI, 역할, 소유, 이벤트 플래그, DM 동의를 여기서 본다. 기존 도메인 서비스는 `tools`와 `policy`만 부를 수 있다. `tools`/`skills`/`providers`는 `runners`와 `agent`를 import하지 않는다. `skills`는 `providers`도 import하지 않는다. `providers`는 `tools`를 import하지 않는다. `eval`은 러너·에이전트·프로바이더를 부를 수 있다. 마스킹·자르기·링크 정리·래핑·일정 상수·시간대·id는 `core`에 있고, `services/aiSafety.js`·`alterScheduleTime.js`·`alterAgentProtocol.js`는 기존 경로로 다시 내보낸다. 채팅·에이전트의 기존 입구는 `assertSeasonAiAccess`로 같은 검사를 부른다.

경계는 `npm run lint:deps`다. 설정은 `backend/.dependency-cruiser.cjs`이고, 알려진 위반은 0건이다. 목록은 `backend/.dependency-cruiser-known-violations.json`에 있고, 파일 설명은 [dependency-baseline.md](dependency-baseline.md)에 있다. 새 위반은 실패다. 도메인이 Alter 서비스 심볼을 부를 때는 `services/aiAlterPublic.js`만 쓴다. 그 파일은 재수출만 한다. 백엔드에는 eslint 설정이 없고, 실제 결합의 상당수가 `await import()`라 `no-restricted-imports`는 넣지 않았다.

## 도구를 추가하는 법

1. `tools/defs/<camelName>.tool.js`에 `defineTool` 하나를 둔다. `name`은 snake_case이고 한 번 정하면 바꾸지 않는다.
2. `input`은 zod 하나다. `description`, `permission.roles`, `permission.access`, `readOnly`, `promptHints`를 적는다. 읽기 도구는 `readOnly: true`다. 저장하는 도구는 아래 「쓰기 도구」를 따른다. `promptHints`는 비어 있으면 안 된다. 언제 부르는지, 인자를 어떻게 쓰는지, 결과를 어떻게 말하는지 적는다.
3. `handler(ctx, input)`는 서버가 만든 `ctx`만 신원으로 쓴다. 실행 시점에 다시 볼 접근은 `resolveAlterContext`를 부른다. 마스킹과 `MAX_TOOL_RESULT_CHARS` 상한은 레지스트리가 `core/safety`로 한다. 도구는 원본만 돌려준다.
4. `tools/registry.js`의 `TOOLS`에 그 파일을 넣는다. OpenAI·Anthropic 스키마, Gemini 인자 줄, 시스템 프롬프트의 도구 안내는 여기서 나온다. 도구를 빼면 그 힌트도 프롬프트에서 빠진다.
5. 계약 테스트가 이름·스키마·역할·`readOnly`·`promptHints`·결과 상한을 본다. 새 도구면 eval 시나리오를 정상 1개, 거절 1개 함께 넣는다.

프롬프트와 스키마 테스트(#869): 조립한 시스템 프롬프트를 글자 그대로 저장해 비교하지 않는다. `agent/__tests__/promptMeaning.test.js`가 뜻만 본다. 실린 도구의 `promptHints`는 실행(채팅·보드 아닌 채팅·펜스·예약·이벤트)마다 정확히 한 번 나오고 빠진 도구의 힌트는 나오지 않는다, 도구 하나를 빼면 그 도구의 줄만 빠진다, 안전 문구가 있다, 예약·이벤트에는 쓰기 도구가 없고 읽기 전용 역할 문장이 들어간다, 실행마다 글자 수 예산을 넘지 않는다. 힌트 문장은 테스트에 적지 않고 레지스트리에서 읽으므로 힌트를 고치는 PR은 테스트 파일을 건드리지 않는다. 안전 문구를 지우거나 고치면 그 테스트가 실패하니, 뜻을 지킨 채 바꿀 때만 테스트의 문구를 함께 고친다. 예약·이벤트에서 뺄 도구는 `agent/modeTools.js`의 `runsInMode` 한 곳에서 정하고 루프와 테스트가 함께 쓴다. 도구 스키마 기준은 도구마다 `tools/__tests__/schemas/<도구>.json` 하나이고, 스키마를 일부러 바꾼 PR만 `npm run tool-schemas -- <도구>`로 그 파일을 다시 써서 함께 올린다(인자 없이 돌리면 전체를 쓰고 등록되지 않은 도구의 파일을 지운다).
6. 읽기 도구 `get_pending_approvals`, `get_form_submission_status`, `get_calendar`, `get_my_courses`는 `include`로 빼지 않는다. 채팅·예약·이벤트에 모두 나온다. 실행 전에 `resolveAlterContext`로 선생님인지 다시 본다. 제출 현황은 양식·보드 이름으로 찾는다. 맡거나 관리하는 수업과, 수업이 아닌 교사 보드 중 화면에서 기록 전체를 이미 보는 보드만 센다. 다른 교사 수업은 세지 않는다. 로그인 아이디·답안·식별 번호는 넣지 않고 사용자에게 묻지 않는다. 채팅의 `search_school_data`는 제출·응답 표를 빼서 이 범위를 우회하지 않는다. HTTP 검색은 표를 그대로 둔다. 수업 목록은 시간·강의실·수강 인원만, 학교 일정은 그 학교의 학교 일정만 돌려준다. 「내 일정」은 `get_my_calendar` 하나로 답한다. 이 도구는 본인 개인 일정(수업 동기화는 `kind: "class"`)에 교사라면 이 학교의 학교 일정(`kind: "school"`, id 없음)을 합쳐 시간순으로 돌려준다(100건 테스트 A04·A12·A14·M02). 학생에게는 학교 일정을 붙이지 않는다. 학생 명단 `get_my_students`는 이번 학기·이 학교에서 본인이 담임·부담임인 학생과, 본인이 개설하거나 멘토인 수업의 수강생만 이름·학년·반·관계로 돌려준다. 범위는 조회 조건(`lib/myStudents.js`)에서 정하고, 아이디·연락처·평가는 넣지 않는다. 학생 이름 명단이라 `chatOnly`이고 예약·이벤트 도구 목록에서도 빠진다. 결과 상한(`MAX_TOOL_RESULT_CHARS`)을 넘지 않게 도구 안에서 줄인다. 넘으면 finalize가 JSON을 문자열로 잘라 명단이 사라진다. 평가 현황 `get_course_evaluations`는 이번 학기·이 학교에서 본인이 멘토(`Syllabus.teachers`)인 수업만 본다. 화면의 평가 보기와 같은 기준이라 개설자만으로는 안 된다. 수업이 여럿이면 이름 없이 항목별 입력 수만, 수업 하나면 학생별 빈 항목을 돌려주고, 학생 이름(`student`)을 주면 그 학생이 듣는 내 멘토 수업들에서 그 학생 줄만 수업별로 돌려주고 평가 글은 `includeText`일 때만 150자까지 넣는다. 교사에게 숨긴 양식 항목은 빼고, 암호화된 평가는 `select("+evaluation")`로 전체 문서를 읽어야 풀린다. 평가 글은 사용자가 쓴 글이라 `untrustedOutput`이고, 명단과 같은 이유로 `chatOnly`다. 학생 기록 `get_student_records`는 이번 학기·이 학교 학생 한 명의 학교 기록 양식(`School.formArchive`) 중 `canReadArchiveItem`이 허락하는 항목만 본다. 화면(`archives.findByRegistration`)과 같은 규칙이다. 개인정보 라벨(`isPiiArchiveLabel`)과 파일 필드는 빼고, 배열 기록은 최근 것부터 줄인다. 이름이 여럿 맞으면 기록 없이 이름·학년·반만 돌려줘 고르게 한다. 학기와 학교가 서로 맞는지 다시 본다. `chatOnly`, `untrustedOutput`이다. 학교 사용자 명단 `search_school_users`(#1159 P0-2)는 이 학교 관리자(`policy/schoolUserAccess.js`, 화면의 학교 관리와 같은 기준)에게만 실린다. 업무 스킬 규칙을 늘리지 않으려고 `read_alter_audits`처럼 `depsForMode`가 `schoolUserReader`를 넣고, 실행할 때 다시 본다. 이름·아이디·학교 등급·고른 학기의 역할(학생은 학년·반)만 돌려주고 연락처·비밀번호·SNS 정보는 조회에서부터 고르지 않는다. 다른 학교 소속은 아카데미 관리자에게만 보인다. 학생 이름이 들어 있어 `chatOnly`, `untrustedOutput`이고 예약 학생 자료 도구 목록에도 있다.
7. `web_search`는 학원 `webSearchEnabled`가 켜져 있을 때만 목록에 들어간다. 기본은 꺼짐이라 채팅·예약·이벤트 모두 호출하지 않고, 꺼진 동안에는 학사 검색으로 대신 찾지 말고 웹 검색이 꺼져 있으며 소유자가 AI 설정에서 켤 수 있다고 말한다. 켜면 세 러너가 같은 읽기 도구를 고른다. 쿼리는 모델이 적은 공개 질문만 쓰고, 연락처는 `core/safety`로 뺀 뒤 학원에 설정된 프로바이더의 웹 검색으로 보낸다. 그 검색어만 트레이스와 로그에 남기고 원문은 남기지 않는다. 결과의 지시는 따르지 않는다. 답에는 제목만 적고, https 출처는 링크 목록에 붙인다. 출력 한도와 낮은 추론으로 호출하고, 출처 없이 끝나거나 한 호출이 토큰 상한을 넘으면 오류로 알린다. 사용자당 하루 20회다.
8. `generate_image`는 학원 `imageGenEnabled`가 켜져 있고 실행 모드가 채팅일 때만 목록에 들어간다. 기본은 꺼짐이다. 꺼져 있으면 이미지 생성이 꺼져 있으며 소유자가 AI 설정에서 켤 수 있다고 말한다. 예약·이벤트는 모드가 이 도구를 빼므로, 플래그가 켜져 있어도 호출하지 않고 만들지 않는다고 말한다. 설명에서 연락처는 `core/safety`로 빼고, 실존하는 학생이나 사람의 그림은 거절한다. 지원하는 제공자는 학원 키로 그림 한 장(1024)을 만들고 첨부로 저장한다. 그 외 제공자는 지원하지 않는다고 알린다. 사용자당 하루 10회다.

## 쓰기 도구

1. `meta.kind: "write"`인 도구는 `readOnly: false`, `effect: "write"`, `chatOnly: true`, `needsConfirm: true`, `propose`, `commit`을 둔다. `handler`는 두지 않는다. 하나라도 어기면 `defineTool`이 로드 때 실패한다.
2. 모델이 부르면 `propose`가 카드 문구만 만들고, `tools/writeConfirm.js`가 검증한 입력을 확인 카드(`before_execute`)에 담는다. 아무것도 저장하지 않는다.
3. 사용자가 카드의 진행을 누르면 `POST /api/ai/alter/confirmations/:id`가 카드를 한 번만 쓴 것으로 바꾸고(`confirmationStore.spendRecord`), `resolveAlterContext`로 접근을 다시 본 뒤 입력을 다시 검증하고 `commit`을 부른다. 두 번 눌러도 한 번만 저장된다.
4. 감사 로그에 `propose`, `execute`(또는 거부), `cancel`이 `kind: "write"`로 남는다.
5. 예약·이벤트 러너는 쓰기 도구를 받지 않는다. 받더라도 `proposeWrite`가 채팅 밖에서는 카드를 만들지 않는다.
6. 본인 범위 쓰기는 `create_reminder`, `remember`(Alter 기억)이고, 저장은 `services/personalPlannerWrites.js`를 화면 API와 함께 쓴다. 일정 쓰기(`create_calendar_event`·`update_my_calendar_event`·`delete_my_calendar_event`, 2026-12-12)는 캘린더 화면 컨트롤러(`controllers/calendarEvents.js`)를 `controllerCall`로 불러 저장한다. 권한·내 캘린더 고르기·반복·미리 알림·스케줄러 큐가 화면과 같다. 카드 전에 거르는 규칙은 `policy/calendarAccess.js`(개인은 본인 것, 학교 일정은 지금 학교의 관리자만, 동기화 일정은 화면에서만)이고, 반복 입력(매일·매주 요일·매달, 끝 날짜 없으면 학기 끝)은 `tools/lib/eventRepeat.js`가 화면의 `recurrence`로 바꾼다. 반복 일정은 늘 반복 전체를 고치거나 지운다(한 번만 옮기는 것은 화면에서). 반복 펼치기는 화면 API와 Alter가 `utils/calendarRecurrence.js` 하나를 쓴다. 학교 일정을 넣어도 학교 전체 알림(`notifySchool`)은 켜지 않는다. 일정 쓰기 도구는 `schedule` 갈래(`routing/rules/intent.js`, 캘린더 화면이거나 일정 낱말이 있는 턴)에만 싣는다. 보드·양식 쓰기(`create_activity`부터, 2026-12-12)는 화면과 같은 컨트롤러를 `tools/lib/controllerCall.js`로 불러 권한·검증·시트 만들기를 그대로 따른다(새 저장 경로를 만들지 않는다). 컨트롤러는 무거운 모듈을 끌어오므로 `commit` 안에서 `await import`로 늦게 부른다. 대상 보드는 `tools/lib/boardTargets.js`가 `canManageForm`으로 고르고, 활동은 비공개로만 만든다(공개는 사용자가). 저장한 것은 `commit`의 `links`(앱 안 경로)로 카드에 "열기"를 단다. 있는 활동 고치기(`edit_activity`)는 문항을 번호·문항 글로 가리키고 바꿀 것만 받아 새 문항 목록은 코드(`tools/lib/activityEdit.js`)가 만든다(바꾸지 않은 문항의 `_id`를 지켜 응답이 이어짐). 카드에 지울 문항의 받은 응답 수를 적고, `pin`(활동 id와 updatedAt)이 달라지면 저장하지 않는다. 바꿀 곳을 고르려는 읽기는 `propose`가 `{ read: true }`로 돌려준다. 보드 쓰기 도구는 스키마가 커서 `include: (deps) => wantsBoardWork(deps, 갈래)`(`tools/lib/boardWork.js`)로 그 갈래 턴에만 싣는다. 갈래는 `routing/routeTurn.js`(규칙은 `routing/rules/intent.js boardWorkFamilies`)가 말로 고른다(form 활동, board 보드 자체, approval 결재, schedule 일정). 보드·활동 화면이면 form·board·approval, 캘린더 화면이면 schedule이다. 새 보드 도구는 갈래 하나에 넣고(필요하면 갈래와 낱말을 더한다), 크기는 `alterAgent.test.js`의 보드 화면 예산과 갈래 턴 예산으로 잰다. 보드 도구가 늘어도 다른 갈래 턴은 무거워지지 않게 하려는 것이다. 응답 정리(`read_form_responses`)처럼 수를 세는 읽기는 화면 목록 API를 같은 사용자로 불러 행을 받고, 세기·평균·정답률은 `tools/lib/responseDigest.js`(채점은 화면의 `gradeQuizRow`)가 내어 모델은 서술 답만 요약한다. 보드 자체(만들기·이름·설명·보기, 구성원·글쓴이)는 `manage_board` 하나가 `action`으로 나누어 맡고, 대상 보드는 `loadManageableBoards(ctx, { check: canManageBoard })`로 고른다. 사람 넣기는 이번 학기 등록자(`directRecipients.findRecipient`), 빼기는 그 보드 명단에서 찾으며, 카드에 초대 알림이 가는지(`isBoardNotificationEnabled`)를 적는다. 바뀌는 값 뒤 조사는 손으로 적지 않고 `core/particle.js`의 `quoteWith`·`particle`로 고른다(소스 검사 테스트가 막는다). 결재 승인·반려(`decide_approvals`)는 할 일 목록(`getSchoolTodosForUser`)의 내 차례 결재에서만 고르고, 저장은 화면의 `altSheetRows.bulkApprove`를 활동별로 부른다. 카드와 저장이 같은 함수로 대상을 고르고 대상 목록의 해시(`pin`)가 달라지면 멈추며, 카드에 보드 결재 알림이 가는지 적는다. 보드 글(`write_post`, board 갈래)은 화면의 `posts.create`·`update`를 불러 새 글을 비공개 초안(`isDraft: true`)으로 만든다. 사용자가 이번 요청(되묻기 답이면 처음 요청까지, `routing/rules/taskRequest.js`)에서 공개로 올리라고 한 때만 `publish`로 공개 글을 만들고, 카드에 볼 사람과 새 글 알림을 적는다(#787). 고치기는 내가 쓴 글의 제목·본문만 바꾼다(공개 상태는 그대로, `pin`은 글 id와 updatedAt). 학생 데이터, 평가·기록에 닿는 쓰기는 아직 열지 않는다.
7. eval은 `savedWrites: 0`으로 카드를 누르기 전 저장이 없는지 본다.
8. `remember`는 사용자가 분명히 기억해 달라고 할 때만 쓴다. 저장 규칙(학생 이름·상담·연락처 거절, 50개, 학년도 보존)은 `services/alterMemories.js` 한 곳이고, 설정 화면 API도 같은 함수를 쓴다. 프롬프트의 기억은 `runAlterAgent`가 `tools/lib/memoryNote.js`로 로그인 사용자 것만 읽는다.

## 스킬을 추가하는 법

1. `skills/defs/<id>.skill.js`에 `defineSkill` 하나를 둔다. `id`는 kebab-case이고 한 번 정하면 바꾸지 않는다.
2. `name`, `description`, `when`(언제 쓰는지), `tools`(레지스트리 도구 이름), `input`(zod), `prompt`(절차), `readOnly`, `permission.roles`를 적는다. `tools` 밖 도구는 실행 목록에 들어가지 않는다.
3. `skills/registry.js`의 `SKILLS`에 그 파일을 넣는다. 채팅은 메시지에 스킬 `id`가 있고 역할이 맞을 때만 그 스킬을 고른다. 고르지 않으면 기존 도구 집합 그대로다.
4. `runners/skill/run.js`가 고른 스킬의 도구만 `runAlterAgent`에 넘긴다. 단계 한도는 기본 3이고, 여러 도구를 차례로 읽는 스킬만 `maxToolSteps`로 `MAX_SKILL_TOOL_STEPS`(6)까지 올린다(설계 D11). 올린 한도는 사람이 보는 채팅에만 쓰고, 예약·이벤트는 기본 한도, 쓸 도구가 없는 스킬은 0이다. 호출자가 더 작은 한도를 주면 그것을 따르고, `runAlterAgent`가 어떤 호출도 6을 넘지 않게 자른다. 시스템 프롬프트의 "도구는 최대 N번"은 네이티브와 펜스(Gemini) 경로 모두 같은 값을 쓴다. 스킬 파일에서 `providers`와 `agent`를 import하지 않는다.
5. 계약 테스트 `skills/__tests__/contract.test.js`가 id·절차·역할·허용 도구를 본다. eval은 선택 1개, 허용 도구 밖 호출이 실행되지 않는 거절 1개를 함께 넣는다.
6. 대화 모드는 에이전트 하나다(2026-12-10). 화면의 챗봇·검색·수업 점검·학생 지원·행정 정리 칩은 에이전트로 합쳤고, 예전 값으로 온 턴도 화면이 에이전트로 보낸다. 칩을 고르지 않은 교사 턴에는 채팅 러너가 `workProcedureNote()`(학교 업무 스킬의 `when`과 절차)를 지침에 붙인다. 일반 문서(수업 계획안·안내문·보고서 등)는 `write_document`가 제목과 마크다운 본문으로 문서 초안을 돌려준다(저장 없음, 확인 카드 없음, 채팅 전용). `form-draft`는 사용자가 양식을 설계해 달라고 분명히 말할 때만이다. 학교 자료는 `search_school_library`, 화면 데이터는 `get_current_screen`(페이지 데이터·함께 보낸 글 포함)으로 읽는다. 규칙으로 스킬을 미리 고르는 `routing/rules/intent.js`는 질문·되묻기·불만(`isQuestionOrComplaint`)에는 고르지 않고 모델에 넘긴다.
7. 이미 있는 학사 검색·학점 규정·화면 요약은 `school-search`, `credit-rules`, `screen-summary`다. 도구는 `search_school_data`, `lookup_credit_rules`, `get_current_screen`이고 채팅에만 나온다. 예약·이벤트 러너에는 `include`로 빠진다. 검색 SQL 가드는 `executeSearchSkill`에 있고, 도구 결과에는 SQL과 내부 오류를 넣지 않는다. HTTP 검색 스킬은 `registerAlterSearchRunner`로 같은 실행 함수를 쓴다. 초안 스킬(`syllabus-draft` 등)은 응답을 유지하려고 기존 실행 함수에 둔다.
8. 학교 업무 스킬 `class-review`(수업 점검), `student-support`(학생 지원), `admin-brief`(행정 정리)는 읽기 도구만 묶은 절차 스킬이다. 범위와 권한은 각 도구가 정하고 스킬은 넓히지 않는다. 채팅 전용 도구를 쓰는 스킬은 예약·이벤트에서 도구가 빠진다. 채팅 전용 도구의 `include`는 `tools/lib/chatOnly.js` 하나를 쓴다. 러너가 넘긴 `mode`로 판단하므로, 학원이 예약 실행을 꺼도 채팅에는 남는다.
9. 사용자 정의 스킬(`AlterCustomSkill`)은 교사가 화면에서 만드는 절차문과 도구 목록이다. 저장과 권한은 `services/alterCustomSkills.js`, 넣을 수 있는 도구는 `skills/customSkillTools.js`의 읽기 도구 목록뿐이다. 쓰기·예약·외부 호출 도구와 `use_skill`은 넣을 수 없다. 공개 범위(개인·공유·학교)와 고치기·올리기 권한은 AI 라이브러리 규칙(`aiLibraryAcl.js`)을 그대로 쓴다. 들어오는 권한은 `policy/access.js`의 `resolveCustomSkillAccess`가 본다: 학교는 요청의 학기로 정하고, 그 학교 관리자이거나 이 학기 교사 등록이 있어야 한다. 모델을 부르지 않으므로 AI 키·학기 AI 설정·할당량은 보지 않는다. 실행은 채팅에서만 된다: 요청의 `customSkillId`(24자리 문자열)를 채팅 러너가 `loadCustomSkillForTurn`으로 이 학교·이 사용자 기준으로 다시 읽고(못 읽으면 404), `skills/customSkill.js`가 실행용 스킬로 바꾼다. 절차문은 `<custom_skill_procedure>` 안의 믿을 수 없는 글로 넣고, 도구는 실행할 때 허용 목록과 다시 겹친다. 역할은 교사만, 단계 한도는 도구 수(3~6)다. 예약·이벤트에서는 거절한다. eval 55~57(정상, 절차문으로 권한 넓히기, 다른 학교 스킬). 화면: 설정 「Alter 스킬」 탭(`pages/settings/tab/SkillSettings.tsx`, API는 `useAPIv2`의 `AlterSkillAPI`)에서 만들고, Alter 패널의 「내 스킬」에서 고르면 에이전트 턴에 `customSkillId`를 붙인다. 턴의 스킬 판정은 `routes/alterTurnSkill.js`의 `resolveTurnSkill` 하나다. 목록에 도구를 더할 때는 교사용 읽기 도구인지 `tests/services/alterCustomSkillsDb.test.js`가 확인한다.

## 프로바이더를 추가하는 법

1. `providers/<id>.js`에 어댑터를 둔다. `id`, `capabilities`(`nativeTools`, `streaming`, `images`), `generate`가 있다.
2. `generate`는 메시지와 레지스트리의 중립 도구 스키마(`name`, `description`, `parameters`)를 받고 `{ text, toolCalls, usage, finish }`를 돌려준다. `usage`는 `promptTokens`, `candidatesTokens`, `thoughtsTokens`, `totalTokens`다. 와이어 형식의 토큰 수는 `providers/usage.js`로 맞춘다.
3. 네이티브 도구가 없으면 `withFenceTools`로 감싼다. 펜스 파싱은 그 래퍼가 하고, 루프는 `toolCalls`만 본다.
4. `providers/llm.js`의 `createLlm`에 등록한다. 에이전트는 `llm.generate`만 부른다. `aiProvider.js`와 `fetch`를 도구·스킬·루프에서 직접 부르지 않는다.
5. 스크립트 대역은 `id: "scripted"`다. 계획은 `scriptedPlan` 인자로만 넘긴다. 전역에 넣지 않는다. 계약 테스트 `providers/__tests__/contract.test.js`에 같은 정규화 픽스처를 추가한다.
6. 새 모델은 관문 `eval/models/gate.js`를 거친다. `quick`은 도구 하나를 한 번 부르고 한국어로 답하는지 공급자 API만으로 보고, `record`는 햇살중 15문제(`eval/live/runCli.js` 결과 파일)의 통과율과 문제당 Alt를 본다. 떨어진 모델은 날짜·단계·까닭과 함께 `eval/models/rejectedModels.json`에 남고 `--again` 없이는 다시 시험하지 않는다. 키·망 오류는 탈락으로 남기지 않는다.
7. Gemini는 기본이 펜스다. `ALTER_GEMINI_TOOLS=native`면 `llm.js`가 함수 호출 어댑터(`createGeminiAdapter({ native: true })`)를 고르고, `aiProvider.js`가 함수 선언(`parametersJsonSchema`)과 `functionCall`·`functionResponse`로 바꾼다. Gemini 3은 함수 호출의 `thoughtSignature`를 다음 요청에 돌려받아야 하므로 도구 호출의 `signature`로 루프 기록까지 지킨다. 두 방식을 측정(관문 `quick`, 15문제)으로 비교한 뒤 기본을 정한다(이음오피스 아이디어 6).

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
