# Alter 스킬 전수 조사 (0단계)

- 기준: `cursor/alter-n4-followup-1f65` 위 코드
- 상태: 1~3단계 게이트와 디스패치가 읽는 분류. 예약·이벤트 러너도 같은 게이트를 타고, 감사 로그는 학년도 보존과 열람 API가 있다.
- 기계가 읽는 목록: `backend/src/alter/skills/catalog.js`와 각 `defineTool` / `defineSkill`의 `meta`
- 문서를 따로 둔 이유: 원인 메모(P-1~P-4), 역할 매핑, 학생 권한, 감사 로그처럼 실행 메타데이터가 아닌 조사 결과가 있다. 허용 판단에 쓰는 필드(kind, channel, 역할, 플래그, 확인, 학생 허용)는 코드가 기준이다.

## 분류 규칙

| 필드 | 값 |
|---|---|
| kind | `read` 읽기, `draft` 초안(저장 안 함), `write` 실제 저장 |
| channel | `tool` 도구 통로, `dispatch` 스킬 호출 통로. 읽기는 `tool`, 초안·저장은 `dispatch` |
| confirmation | `read` → `none`. 초안·비용 낮음 → `before_apply`. 초안·비용 높음과 `write` → `both`. `write`를 더 약하게 두면 로드 시 실패 |
| studentAllowed | 이번 범위의 새 스킬은 `false`. 화면 요약만 기존처럼 학생 역할이 있다 |
| 플래그 | 역할보다 먼저. owner 포함 전원 거부 |

`generate_image`의 실행 통로는 `dispatch`다. 에이전트 목록에는 없고, 확인 뒤에 `use_skill`로 실행한다. 챗봇의 웹 검색은 같은 읽기 게이트를 탄 뒤 답변 맥락에 붙는다.

## 도구 (채널 tool)

| id | kind | 역할 | 플래그 | 확인 | 학생 | 비용 | 데이터 범위 |
|---|---|---|---|---|---|---|---|
| get_my_todos | read | owner, admin, manager, teacher | | none | 아니오 | low | 자기 보드·수업 할 일 |
| search_product_guide | read | 위와 같음 | | none | 아니오 | low | 제품 안내 |
| manage_schedule | read | 위와 같음 | | none | 아니오 | low | 자기 예약 제안. 채팅만 (`includeScheduleTool`) |
| get_trigger_events | read | 위와 같음 | | none | 아니오 | low | 이벤트 러너 대기 항목 |
| search_school_data | read | 위와 같음 | | none | 아니오 | low | 채팅 전용 학사 검색. 제출 표는 제외 |
| lookup_credit_rules | read | 위와 같음 | | none | 아니오 | low | 학교 라이브러리 학점 규정. 채팅만 |
| get_current_screen | read | 위 + student | | none | 예 | low | 이번 턴의 화면 유형·라벨 |
| get_pending_approvals | read | staff·teacher | | none | 아니오 | low | 자기 결재 대기 |
| get_form_submission_status | read | staff·teacher | | none | 아니오 | low | 맡거나 관리하는 수업·볼 수 있는 보드 |
| get_calendar | read | staff·teacher | | none | 아니오 | low | 그 학교의 학교 일정 |
| get_my_courses | read | staff·teacher | | none | 아니오 | low | 시간·강의실·수강 인원 |
| web_search | read | staff·teacher | webSearchEnabled | none | 아니오 | low | 공개 웹. 연락처 마스킹. 하루 20회 |
| generate_image | draft | staff·teacher | imageGenEnabled | both | 아니오 | high | 채팅만. 첨부 1장. 하루 10회. 통로는 dispatch |

staff·teacher = owner, admin, manager, 학기 교사.

## 절차 스킬 (defineSkill, 채널 tool)

메시지에 id가 있거나 러너가 id를 받으면 그 `allowedTools`만 남긴다.

| id | 허용 도구 | 역할 | 학생 |
|---|---|---|---|
| fixture-brief | get_my_todos | staff·teacher | 아니오 |
| school-search | search_school_data | staff·teacher | 아니오 |
| credit-rules | lookup_credit_rules | staff·teacher | 아니오 |
| screen-summary | get_current_screen | staff·teacher, student | 예 |

## 화면 칩의 작성형 스킬 (채널 dispatch, 이번 단계에서는 실행하지 않음)

| id | kind | 역할 | 확인 | 학생 | 화면 |
|---|---|---|---|---|---|
| syllabus-draft | draft | staff·teacher | before_apply | 아니오 | syllabus-edit |
| evaluation-draft | draft | staff·teacher | before_apply | 아니오 | evaluation |
| archive-draft | draft | staff·teacher | before_apply | 아니오 | archive |
| document-draft | draft | staff·teacher | before_apply | 아니오 | document |
| document-review | draft | staff·teacher | before_apply | 아니오 | docs |
| form-response-draft | draft | staff·teacher | before_apply | 아니오 | form-response |
| activity-draft | draft | staff·teacher | before_apply | 아니오 | activity |
| form-draft | draft | owner, admin, manager | before_apply | 아니오 | form-editor |
| deck-draft | draft | staff·teacher | before_apply | 아니오 | deck |
| sheet-draft | draft | staff·teacher | before_apply | 아니오 | spreadsheet |
| site-draft | draft | staff·teacher | before_apply | 아니오 | site |
| assessment-grade | draft | staff·teacher | before_apply | 아니오 | assessment-grade |

`executeFormDraftSkill`은 owner, admin, manager가 실행한다. 교사와 학생은 거부된다.

칩 `chat`과 `agent`는 스킬 제한이 아니다. `search` 칩은 `search_school_data`를 쓰는 기존 검색 러너다.

## 역할 매핑

별도 auth 값 「교사」는 없다.

| 기획 역할 | 코드 |
|---|---|
| owner | `user.auth === "owner"` |
| admin | `user.auth === "admin"` (모든 학교의 학교 관리자) |
| manager | `user.auth === "manager"` 또는 그 학교 `schoolAuth === "manager"` |
| teacher | `registration.role === "teacher"` 이고 위 관리자가 아님 |
| member | 그 외 계정 |
| student | `registration.role === "student"` 또는 `user.auth === "student"` |

도구에 적힌 `teacher`는 학기 교사만이 아니라 owner·admin·manager·교사로 펼친다. 기존 채팅 입구와 같다.

## 학생 권한 (Q2)

라이브 Alter 입구 `resolveChatContext`는 역할이 student이면 403을 던진다. 예외는 학생 모드 하나다. 학원 플래그 `alterStudentModeEnabled`가 켜져 있고, 호출하는 곳이 `allowStudent`를 넘기고(Alter 에이전트 대화, 첨부, 확인 카드 실행만), 학교 AI 권한이 학생을 허용할 때만 통과한다. 개인 예외가 역할 설정보다 먼저다. 라이브러리, 양식 AI, MCP 같은 다른 AI 입구는 `allowStudent`를 넘기지 않으므로 학생을 계속 막는다.

게이트는 `studentAllowed !== true`인 스킬·도구를 학생에게 목록과 실행 모두에서 거절한다. 학생에게 열린 것은 `get_current_screen` / `screen-summary`, `search_product_guide`, `get_my_calendar`, 본인 일정·리마인더 쓰기(`create_calendar_event`, `create_reminder`, `update_my_calendar_event`, `delete_my_calendar_event`)다. 학생의 쓰기는 게이트가 학생 모드 플래그를 한 번 더 본다. 학생 대화에는 다른 사람 정보와 성적·기록을 볼 수 없고 과제 답을 대신 써 주지 않는다는 안내가 붙는다. 디스패치 스킬, 기억, 예약은 학생에게 열지 않는다.

## 학원 플래그

`academyAiFlags.js`의 키는 `alterAgentEnabled`(기본 켜짐, 끄면 대화의 에이전트 턴이 챗봇으로 돈다: `routes/alterTurnAgentSwitch.js`), `alterEventTriggersEnabled`, `webSearchEnabled`, `imageGenEnabled`, `alterSchedulesEnabled`, `alterMcpEnabled`, `alterStudentModeEnabled`, `alterDmEnabled`, `alterGoogleCalendarEnabled`, `alterExternalMcpEnabled`, `alterGoogleDriveEnabled`다. `alterDmEnabled`는 1:1 메시지 도구(`send_direct_message`)를, `alterGoogleCalendarEnabled`는 구글 캘린더 도구(`get_google_calendar`, `create_google_calendar_event`)를, `alterExternalMcpEnabled`는 소유자가 허용한 외부 MCP 도구(`call_external_tool`)를, `alterGoogleDriveEnabled`는 사용자가 고른 드라이브 파일 읽기(`get_google_drive_file`)를 연다. 지난 학기(`season.isActivated` 꺼짐)에서는 모든 쓰기 도구를 게이트가 막는다(`SEASON_READ_ONLY`). 나머지의 기본은 꺼짐. owner와 admin이 켜고 끄며, `OWNER_ONLY`(외부 MCP 서버)는 owner만 바꾼다. 읽기 게이트는 플래그를 역할보다 먼저 보고, 꺼져 있으면 owner도 거부한다.

학년도 시작일을 학원 설정으로 둔 필드는 없다. `Season.year`는 표시용이다. 감사 로그 만료는 학년도가 없으면 3월 1일을 경계로 계산한다 (`core/auditRetention.js`). 플래그가 꺼진 안내에는 「아카데미 관리자가 「플랜」에서 켤 수 있습니다」가 들어간다.

## 감사 로그 (Q7)

학원별 `AlterAuditLog`에 제안, 허용, 거부, 실행, 반영, 취소, 열람을 남긴다. 질문·검색어·외부 AI가 넘긴 값 같은 사람이 쓴 글과 모델 응답은 앞부분도 저장하지 않는다(가려도 이름이 남는다). `expiresAt`은 기록이 생긴 학년도의 다음 학년도가 끝나는 시각이고, Mongo TTL(`expireAfterSeconds: 0`)과 매일 03:15 UTC 삭제가 그 시각이 지난 문서를 지운다.

`GET /api/ai/alter/audits`가 열람이다. owner는 전체 학원과 비용 추정을 보고, admin은 자기 학원의 요약 필드만 본다. manager 이하는 403이다. 다운로드 경로는 없다. 열람 자체는 `decision=view`로 남고, 그 조회의 응답에는 방금 쓴 열람 기록이 들어가지 않는다. 응답의 `metrics`는 스킬별 호출 수, 거부 수, 거부율이고, owner에게만 비용 합계가 있다. 마지막 삭제 건수는 `metrics.purged`다.

## P-1 ~ P-4

| # | 원인 | 이번 처리 |
|---|---|---|
| P-1 | 에이전트 모드에는 작성형 디스패치가 없다. 양식 칩은 `executeFormDraftSkill`로 따로 간다. | 칩이 없으면 제안 카드, 칩이 있으면 바로 미리보기. 확인 없이 반영하지 않는다 |
| P-2 | 스킬 id로 도구를 좁히는 코드가 eval의 `executeTurn`에만 있었다. 라이브 `runChatAgent`는 도구 전체를 넘겼다. | 라이브와 eval 채팅이 `runners/chat` → `prepareGatedTurn` → `evaluateSkillAccess`를 같이 쓴다 |
| P-3 | 대화 목록은 저장되지만 열린 id는 React state뿐이었다. | 브라우저 저장 + `PUT/GET /ai/alter/conversations/active` |
| P-4 | 챗봇 칩은 도구가 없는 LLM 턴이다. 웹 검색 도구는 에이전트 목록에만 있고, 플래그가 꺼지면 그 목록에서도 빠진다. 플래그 미적용이 아니다. | 챗봇의 웹·날씨·뉴스 질문은 같은 읽기 게이트를 탄 뒤 검색 결과를 답변 맥락에 붙인다. 플래그가 꺼지면 검색하지 않고 꺼짐 안내를 반환한다 |

## 확인 카드

칩 없이 초안을 제안하는 카드, 실행 전 확인, 반영 전 확인은 2단계다. 게이트는 디스패치 스킬의 실행 단계에서 `needs_confirmation`을 돌려 그 흐름이 붙을 자리를 남겨 둔다. 1단계에서는 디스패치 스킬을 에이전트 도구로 열지 않는다.
