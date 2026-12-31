# AI API

Alter(전역 AI 어시스턴트), Skill 카탈로그, 강의계획서 검토(하위 호환), 학기 지침 템플릿 생성, Owner용 API 키/모델 관리를 제공합니다.

> **라우트 파일**: `backend/src/routes/ai.js`  
> **컨트롤러 파일**: `backend/src/controllers/ai.js`  
> **관련 서비스**: `backend/src/services/aiSkills.js`, `aiLibrary.js`, `aiLibraryAcl.js`, `aiPromptPolicy.js`, `aiProvider.js` 등

기본 경로: `/api/ai`

UI에서의 Alter 사용법은 [사용자 가이드 — Alter](../user-guide/chat.md#alter-전역-ai-어시스턴트)를 참고하세요.

---

## 엔드포인트 요약

| 메서드 | 경로 | 설명 | 권한 |
|--------|------|------|------|
| `GET` | `/api/ai/skills` | Skill 카탈로그 조회 | `isLoggedIn` |
| `GET` | `/api/ai/alter/skill-settings` | Skill별 준비 설정(지침·참고자료) | `isLoggedIn` (+ 학기 AI 접근) |
| `GET` | `/api/ai/library` | Alter 라이브러리 목록 | `isLoggedIn` (관리자 또는 교사 AI) |
| `POST` | `/api/ai/library` | 라이브러리 텍스트 항목 추가 | 동일 |
| `POST` | `/api/ai/library/upload` | 라이브러리 파일 업로드(학습정보, 10MB) | 동일 |
| `POST` | `/api/ai/library/read-file` | 파일의 글자만 읽어 돌려줌(저장하지 않음, 지침 파일 올리기) | 동일 |
| `GET` | `/api/ai/library/:itemId` | 항목 상세 | 동일 |
| `PUT` | `/api/ai/library/:itemId` | 항목 수정·학교 공식 전환 | 동일 |
| `DELETE` | `/api/ai/library/:itemId` | 항목 삭제 | 동일 |
| `GET` | `/api/ai/library/:itemId/download` | 원본 파일 URL(`view=true`면 PDF를 화면에서 여는 URL) | 동일 |
| `POST` | `/api/ai/library/:itemId/file` | 항목의 파일 바꾸기(제목·범위·스킬은 유지) | 항목을 고칠 수 있는 사람 |
| `POST` | `/api/ai/library/:itemId/reread` | 보관한 파일에서 글자 다시 읽기 | 항목을 고칠 수 있는 사람 |
| `GET` | `/api/ai/alter/notice-suggestions?season=` | 확인하지 않은 알림마다 Alter가 이어서 할 수 있는 일 | `isLoggedIn` (교사·관리자) |
| `POST` | `/api/ai/alter/notice-suggestions/:id` | 그 알림의 확인 카드가 든 대화 열기 | 동일 |
| `GET` | `/api/ai/alter/conversations` | Alter 대화 목록 | `isLoggedIn` |
| `POST` | `/api/ai/alter/conversations` | Alter 대화 생성 | `isLoggedIn` |
| `POST` | `/api/ai/alter/conversations/bulk-delete` | 대화 일괄 삭제(30일 뒤 완전 삭제) | `isLoggedIn` (본인) |
| `GET` | `/api/ai/alter/conversations/:id/messages` | 대화 메시지 목록 | `isLoggedIn` (본인) |
| `PATCH` | `/api/ai/alter/conversations/:id` | 대화 제목 변경 | `isLoggedIn` (본인) |
| `DELETE` | `/api/ai/alter/conversations/:id` | 대화 삭제(30일 뒤 완전 삭제) | `isLoggedIn` (본인) |
| `POST` | `/api/ai/alter/attachment` | 첨부 업로드(텍스트 추출/이미지 키) | `isLoggedIn` (+ 학기 AI 접근) |
| `POST` | `/api/ai/alter` | Alter 통합 턴(Skill 라우팅) | `isLoggedIn` (+ 학기 AI 접근) |
| `POST` | `/api/ai/syllabus/review` | 강의계획서 초안(SSE, 하위 호환) | `isLoggedIn` (+ 학기 AI 접근) |
| `POST` | `/api/ai/syllabus/guidelines-template` | 학기 AI 지침 템플릿 생성 | `isAdManager` |
| `POST` | `/api/ai/test` | API 키 유효성 테스트 | `isOwner` |
| `POST` | `/api/ai/models` | 제공자 모델 목록 | `isOwner` |

`season`에는 학기 id를 보냅니다. 이 학교에 등록된 학기가 없는 사람은 `school-<학교 id>`를 보냅니다(`backend/src/alter/core/place.js`). 이 값은 Alter 턴, 첨부, 스킬 설정, 확인 카드만 받고, 다른 엔드포인트는 학기 id가 필요합니다. 그 턴에 열리는 도구는 `backend/src/alter/core/withoutSeason.js` 표에 있습니다. 화면은 학교 응답의 `aiRoleWithoutSeason`이 비어 있지 않을 때만 이 값을 보냅니다.

대부분 엔드포인트는 아카데미 `aiEnabled`, API 키, 학교 AI 접근 검사를 통과해야 합니다.

---

## 양식 AI 챗봇 (`aiChat` 항목)

활동 양식 안의 학생용 챗봇입니다. 상단바 Alter와 분리되어 있으며, 학생 전역 AI 권한(`permission.student`)은 필요 없고 학교의 `aiConfig.permission.formChat`을 따릅니다. 값이 없으면 켜진 것이고, 새 학교는 `false`로 시작합니다. 예외 목록(`permission.exceptions`)이 먼저입니다. 챗봇이 닫힌 사람은 필수 항목이어도 대화 없이 제출할 수 있고, 화면은 그 답을 `{ withoutAi: true }`로 적습니다. 교사가 양식에 항목을 추가할 때는 교사 AI 권한이 필요합니다. 대화 열람은 양식 응답을 볼 수 있는 교사(admin/writer)만 가능하고, `shareResponses`여도 다른 학생에게는 비공개입니다.

> **라우트 파일**: `backend/src/routes/altForms.js`  
> **컨트롤러**: `backend/src/controllers/formAiChat.js`  
> **서비스**: `backend/src/services/formAiChat.js`

| 메서드 | 경로 | 설명 | 권한 |
|--------|------|------|------|
| `POST` | `/api/alt-forms/:_id/ai-chat/messages` | 학생 메시지 전송 + AI 응답. `{ fieldId, content, rowId?, season? }` | 양식 응답자 + 학교 AI on + 활동 챗봇 열림 |
| `GET` | `/api/alt-forms/:_id/ai-chat/sessions` | 세션 목록 (`fieldId`, `row` 쿼리). 행이 삭제된 세션도 포함하며 `responseDeleted`로 표시 | 본인 또는 `canViewAllRows` |
| `GET` | `/api/alt-forms/:_id/ai-chat/sessions/:sessionId/messages` | 메시지 목록 | 본인 또는 `canViewAllRows` |
| `DELETE` | `/api/alt-forms/:_id/ai-chat/sessions/:sessionId` | 세션·메시지 삭제. 연결된 행 요약도 지움 | `canViewAllRows` |

어느 학기의 역할로 볼지는 서버가 정합니다(`backend/src/services/boardAiSeason.js`). 학기 보드는 그 보드의 학기이고, 학교 보드는 보낸 `season`이 그 학교의 학기이면서 본인이 등록된 활성 학기일 때만 그 학기, 아니면 가장 최근에 등록된 활성 학기입니다. 정해지는 학기가 없으면 학기 없이 학교를 쓸 수 있는 사람인지 봅니다(`backend/src/services/schoolRole.js`).

행 값에는 대화 전문이 아니라 `{ sessionId, messageCount, studentMessageCount, lastMessagePreview, lastMessageAt }` 요약만 저장합니다. 필수는 학생 메시지 1회 이상입니다. 제출 후 `allowResubmit`이 아니면 전송이 잠깁니다. 시트 행을 삭제해도 세션·메시지는 남고, 교사는 기록 시트의 AI 대화 보기에서 열람한 뒤 삭제할 수 있습니다.

---

## Skill 카탈로그

```
GET /api/ai/skills
```

**권한**: `isLoggedIn`

### 응답 (200)

```json
{
  "skills": [
    {
      "id": "chat",
      "name": "챗봇",
      "description": "학습·작성에 대한 범용 도우미 대화",
      "profile": "chat"
    },
    {
      "id": "syllabus-draft",
      "name": "수업",
      "description": "제공된 정보·자료로 강의계획서 항목 초안을 작성합니다",
      "profile": "syllabusDraft"
    }
  ]
}
```

주요 Skill ID:

| ID | 이름 | 응답 형태 |
|----|------|-----------|
| `chat` | 챗봇 | JSON |
| `syllabus-draft` | 수업 | SSE |
| `evaluation-draft` | 평가 | SSE |
| `archive-draft` | 기록 | SSE |
| `document-draft` | 문서 | SSE |
| `document-review` | 문서 점검 | SSE |
| `form-response-draft` | 응답 | SSE |
| `activity-draft` | 활동 | SSE |
| `form-draft` | 양식 | SSE |
| `deck-draft` | 발표 | SSE |
| `sheet-draft` | 시트 | SSE |
| `site-draft` | 홈페이지 | SSE |
| `assessment-grade` | 채점 | SSE |
| `search` | 검색 | JSON |

`form-response-draft`의 `docResponse`(기안문)는 양식 전체를 다시 쓰지 않고 칸만 채웁니다. 양식에 `(작성)` / `(본문 작성)` / `(기입)` 등 작성 칸이 있으면 해당 칸에 `<<<SLOT>>>` 채우기가 **필수**입니다. 작성 칸이 없으면 마크다운 빈 셀·HTML 표 빈 `td`(에디터 `&nbsp;`/빈 `p` 포함)·`라벨:`·밑줄 등 빈칸을 추론해 같은 SLOT 경로로 채우며, 추론이 부족하면 양식에 `(작성)`을 명시하는 것을 권장합니다. 선택 필드 누락·전체 양식 재작성은 서버에서 1회 재시도합니다.

---

## Alter 통합 턴

페이지 문맥과 Skill에 따라 초안·점검·일반 대화·검색을 수행합니다. 초안/점검/`search` Skill은 **SSE(`text/event-stream`)**, `chat`은 **JSON**을 반환합니다.

```
POST /api/ai/alter
```

**권한**: `isLoggedIn` (+ 학기 AI 접근)

### 요청 본문

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `season` | `string` | O | 학기 ObjectId |
| `message` | `string` | X | 사용자 메시지 |
| `skill` | `string` | X | Skill ID. 없으면 `autoDetectSkill`로 추정, 기본 `chat` |
| `autoDetectSkill` | `boolean` | X | 메시지에서 Skill 자동 감지 (기본 `true`) |
| `context` | `object` | X | 페이지 문맥(`pageType`, `syllabusId`, `attachments` 등). 검색 스킬은 `seasonScope`(`current` 기본, `activated`). 레거시 `school`은 `activated`로 처리. 학년·이름은 질문/SQL에서 지정. 비활성 학기는 검색하지 않음. SQL 작성 전 서버가 범위의 실제 `grade`/`student_grade`·평가 양식 라벨을 확인하고, 그 목록에 없는 등호는 Mongo 선필터에 넣지 않음. 평가 항목은 `enrollment_evaluations`의 한글 열. 보드 활동은 멤버 보드의 양식별 `form_*` 표(필드 라벨 열, 최대 80개). 검색 요약의 합·평균은 결과 행을 서버가 합산한 값을 쓰며, 모델이 표본을 다시 더하지 않음 |
| `history` | `object[]` | X | 직전 대화 이력 |
| `conversationId` | `string` | X | 기존 대화에 이어서 저장 |
| `persist` | `boolean` | X | 대화 저장 여부 (기본 `true`) |
| `setup` | `object` | X | 설정 카드로 시작한 요청의 설정 요약(표시·기록용). 아래 [설정 카드 요약](#설정-카드-요약-setup) 참고 |

### 설정 카드 요약 (`setup`)

설정 카드 Skill(`syllabus-draft`, `evaluation-draft`, `archive-draft`, `document-draft`, `document-review`, `form-response-draft`, `activity-draft`, `form-draft`, `deck-draft`, `sheet-draft`, `site-draft`, `assessment-grade`, `search`)에서만 받습니다. 이 Skill들은 SSE로 응답하는 Skill과 같습니다.

```json
{
  "skill": "evaluation-draft",
  "prepKind": "evaluation",
  "title": "평가 초안",
  "parts": ["항목 3", "학생 8", "빈 칸만"],
  "options": [
    { "key": "targetFields", "label": "작성 항목", "value": "성취도, 총평, 태도" },
    { "key": "studentCount", "label": "학생", "value": "8" }
  ],
  "guidelineIds": ["6575a1b2c3d4e5f6a7b8c9d0"]
}
```

| 필드 | 규칙 |
|------|------|
| `skill` | 요청의 `skill`과 같아야 함 |
| `prepKind` | Skill과 짝이 맞아야 함: `syllabus`, `evaluation`, `archive`, `document`, `document-review`, `form-response`, `activity`, `form`, `assessment-grade`, `search` (Skill 이름에서 `-draft`를 뺀 값, `assessment-grade`·`document-review`·`search`는 그대로) |
| `title` | 앞뒤 공백 제거, 40자까지 |
| `parts` | 문자열만, 각 40자·최대 8개 |
| `options` | 최대 12개. `key`는 `seasonScope`, `writeMode`, `docType`, `formType`, `scope`, `fillEmptyOnly`, `targetFields`, `contextFields`, `targetFieldCount`, `studentCount`, `guidelineCount`, `learningCount`만 허용(그 외 버림). `label` 30자, `value` 80자. 숫자·불리언 값은 문자열로 바뀜. `*Count` 키의 `value`는 숫자 문자열만 허용. 선택지형 키는 아래 표시값만 허용. 허용 밖 값이면 그 항목만 버림(`label`은 자유 문구) |
| `guidelineIds` | 24자리 ObjectId 문자열만, 최대 30개 (제목은 저장하지 않음) |

선택지형 option `value` 허용값 (앞뒤 공백을 지운 뒤 비교):

| `key` | 허용 `value` |
|-------|--------------|
| `seasonScope` | `현재 학기`, `활성 학기 전부` |
| `writeMode` | `새 작성`, `다듬기`, `선택 학생 동일 문구`, `학생별 차별 작성` |
| `scope` | `미작성 행만`, `전체` |
| `fillEmptyOnly` | `예`, `아니요 · 종합 재작성`, `아니요 · 덮어쓰기 가능`, `아니요 · 덮어쓰기` |
| `docType` | `매뉴얼·안내`, `매뉴얼·안내문`, `공지`, `회의록`, `체크리스트`, `표 중심 안내`, `학습 자료`, `일반 문서` |
| `formType` | `설문·조사`, `퀴즈`, `신청·접수`, `체크리스트`, `인터랙티브(학습 도구)`, `평가 활동`, `일반 활동`, `강의계획서`, `출력`, `시간표`, `기타 양식` |

`targetFields`·`contextFields`는 자유 문구(80자), `*Count` 키는 숫자 문자열입니다.

- 학생 이름·id는 받지 않습니다. 학생 선택은 `studentCount`로만 기록합니다. 허용하지 않는 필드(예: `studentNames`)는 버립니다.
- 정리한 결과가 4KB(UTF-8 JSON)를 넘으면 `options`를 비웁니다. 그래도 넘으면 `null`입니다.
- 규칙에 맞지 않으면(객체가 아님, Skill 불일치, `prepKind` 불일치 등) 서버가 `null`로 버리고 **실행은 계속**합니다. 새 에러 키는 없습니다(서버 로그만 남김).
- 정리된 값은 `persist !== false`일 때 **사용자 메시지의 `setup`** 에 저장되고, 응답에도 되돌려줍니다(`persist: false`여도 응답에는 포함).
- `setup`은 LLM 프롬프트·history에 들어가지 않습니다.

### 요청 예시 (챗봇)

```json
{
  "season": "507f1f77bcf86cd799439011",
  "skill": "chat",
  "message": "이번 학기 평가 일정은 어떻게 잡으면 좋을까요?",
  "context": { "pageType": "calendar" }
}
```

### 응답 (200, chat — JSON)

```json
{
  "skill": "chat",
  "message": "평가 일정을 잡을 때…",
  "review": null,
  "draft": null,
  "links": [],
  "conversationId": "507f1f77bcf86cd799439201",
  "setup": null
}
```

`setup`은 정리된 [설정 카드 요약](#설정-카드-요약-setup) 또는 `null`입니다.

`chat`과 에이전트 답에는 `nextAsk`(이어서 보낼 만한 부탁 한 줄, 문자열)가 붙을 수 있습니다. 프론트가 빈 입력창에 흐리게 보입니다. 대화에 저장한 답에만 있고, 없으면 필드가 빠집니다. 사용자가 이 글을 그대로 보내도 서버는 저장·전송을 시킨 말로 보지 않습니다.

### 페이지 스냅샷 · 데이터 확대

프론트는 데이터 화면에서 `registerPageContext`로 `getChatSnapshot`을 등록합니다. chat Skill 요청 시 `context.chatSnapshot`과 `context.dataExpand`가 함께 전달됩니다.

| 규칙 | 설명 |
|------|------|
| 읽기 문맥 | 페이지에 **이미 로드·표시된(권한 통과) 데이터**만 스냅샷에 넣습니다. 추가 fetch 없음 |
| `pageType: "sheet"` | 양식 응답 시트(표·시간표·문서). UI 라벨「응답 기록」 |
| Skill 쓰기 | 초안 반영·채점 등은 별도 훅(`apply*Draft`). 스냅샷만으로는 쓰지 않음 |

**데이터 확대** (`context.dataExpand: true` 또는 `chatSnapshot.dataExpand: true`): 사용자가 Alter 패널에서 켠 opt-in입니다. 프론트·백엔드 한도를 함께 올립니다.

| 한도 | 기본 | 데이터 확대 |
|------|------|-------------|
| 항목 수 | 50 | 150 |
| 스냅샷 전체 글자 | 48,000 | 120,000 |
| 필드값 글자 | 40,000 | 40,000 |

서버는 `buildAlterChatPageData`에서 동일 한도로 다시 자릅니다. 클라이언트만 키워도 서버 한도가 낮으면 잘립니다.  
목록형에서 전체보다 적게 포함되면 UI·프롬프트에 `포함 N / 전체 M`(또는 `N/M건`)으로 표시합니다. 문서/채점처럼 항목 1건 스냅샷의 `totalCount`는 문서 수(보통 1)이며 필드 수가 아닙니다.

### 응답 (SSE, draft Skill)

이벤트가 순차로 전송됩니다.

| 이벤트 | 설명 |
|--------|------|
| `step` | 진행 단계 안내 |
| `done` | 완료. `skill`, `message`, `draft`, `review`, `links`, `conversationId`, `setup`(정리된 설정 요약 또는 `null`), 에이전트는 선택적 `nextAsk` |
| `error` | 오류. `message`, 선택적 `conversationId` |

```
event: step
data: {"message":"설정 확인 중..."}

event: done
data: {"skill":"syllabus-draft","message":"…","draft":{…},"review":null,"links":[],"conversationId":"…","setup":{"skill":"syllabus-draft","prepKind":"syllabus","title":"…","parts":[…],"options":[…],"guidelineIds":[…]}}
```

---

## Alter 대화

대화는 **학교 단위**로 모이며, 학기와 무관하게 목록에 나타날 수 있습니다.  
**한 대화에서 여러 Skill을 이어서 사용할 수 있습니다.** `lastSkill`은 목록 표시용 최근 실행 Skill이며, 대화가 그 Skill 전용으로 잠기지 않습니다.  
화면 전용 Skill(응답 초안·채점 등)은 해당 `pageType` 화면에서만 실행됩니다. 페이지를 떠나면 그 Skill 실행은 거절되고, `pageType`이 바뀌면 프론트는 새 대화로 분리할 수 있습니다.

### 목록

```
GET /api/ai/alter/conversations?school=&season=&limit=&before=&beforeId=
```

`school`이 우선입니다. `season`만 있으면 해당 학기의 학교로 조회합니다.  
`before`+`beforeId`는 목록의 마지막 행을 가리키는 커서로, 그보다 오래된 대화를 이어서 불러옵니다(`이전 대화 더 보기`). `limit` 기본 30, 최대 100입니다. 응답에 `hasMore`가 있습니다.

### 생성

```
POST /api/ai/alter/conversations
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `season` | `string` | O | 학기 ObjectId |
| `title` | `string` | X | 대화 제목 |
| `pageType` | `string` | X | 시작 페이지 유형 |
| `contextLabel` | `string` | X | 표시용 문맥 라벨 |
| `syllabusId` | `string` | X | 관련 강의계획서 |

### 메시지 / 이름 변경 / 삭제

```
GET    /api/ai/alter/conversations/:id/messages?limit=
PATCH  /api/ai/alter/conversations/:id   // body: { "title": "…" }
DELETE /api/ai/alter/conversations/:id   // → { "ok": true }
POST   /api/ai/alter/conversations/bulk-delete
  // body: { "ids": ["…"] }
  // → { "deleted": ["…"], "skipped": [{ "id": "…", "reason": "working"|"not_found" }] }
```

진행 중인(`status=working`) 대화는 단건·일괄 모두 삭제되지 않습니다.

삭제한 대화는 목록에서 바로 사라지고, 30일 뒤 메시지·첨부 파일·확인 카드와 함께 완전히 지워집니다(`purgeAt`, 하루 한 번 정리). `purgeAt`이 생기기 전에 삭제한 대화는 이 정리에 들지 않습니다.

메시지 목록의 `role: "user"` 행에는 `setup`(설정 카드로 시작한 요청이면 정리된 설정 요약, 아니면 `null`)이 붙습니다. 이 필드가 생기기 전에 저장된 메시지에는 필드가 없을 수 있습니다. `assistant` 행에는 저장하지 않습니다.

---

## 알림의 Alter 제안

```
GET  /api/ai/alter/notice-suggestions?season=
  // → { "suggestions": { "<알림 id>": { "kind": "remind", "count": 4 } } }
POST /api/ai/alter/notice-suggestions/:id   // body: { "season": "…", "label": "…" }
  // → { "conversationId": "…" }
```

무엇을 권할지는 코드가 정하고 모델을 부르지 않습니다(`services/alterNoticeSuggest.js`). 볼 수 없거나 이미 끝난 일은 목록에 없습니다.

| `kind` | 알림 | 누르면 |
|---|---|---|
| `remind` | `formDeadline` | 미제출자에게 보낼 확인 카드(`POST`, 모델 없음). 이미 보냈으면 `done: true`와 보낸 수 |
| `approve` | `altFormApprovalRequest` | 결재할 응답을 담은 확인 카드(`POST`, 모델 없음) |
| `addEvent` | `newPost`(앞으로의 날짜가 적힌 글) | 화면이 `entity`를 `context.notice`에 담아 Alter 턴을 시작 |
| `prep` | 상담 일정의 시작 알림 | 위와 같음 |

그사이 처리됐으면 `POST`는 409이고, 화면은 목록을 다시 읽습니다.

확인 카드에 `edits`가 있으면 사용자가 받는 사람을 빼거나 글을 고칠 수 있습니다. 화면은 고친 값만 확인 요청의 `edits`(`{ "people": ["…"], "message": "…" }`)로 보내고, 서버(`alter/core/cardEdits.js`)는 카드에 있던 사람인지 다시 봅니다.

---

## Skill 준비 설정

학교 라이브러리·학기 설정을 반영한 지침/참고자료를 조회합니다.

```
GET /api/ai/alter/skill-settings?season=&skill=
```

**권한**: `isLoggedIn` (+ 학기 AI 접근)

`skill` 기본값은 `chat`입니다. 응답 본문은 해석된 준비 설정 객체입니다.

---

## 첨부 업로드

```
POST /api/ai/alter/attachment?season=
Content-Type: multipart/form-data
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `season` | query/body | O | 학기 ObjectId |
| `file` | file | O | 첨부 파일 |

지원: `xlsx` / `hwp` / `hwpx` / `docx` / `pptx` / `pdf` / `csv` / `txt` / `md` / `png` / `jpg` / `webp` (최대 10MB).

### 응답 (200)

```json
{
  "attachment": {
    "fileKey": "…",
    "originalName": "notes.pdf",
    "mimeType": "application/pdf",
    "extractedText": "…"
  }
}
```

---

## 강의계획서 검토 (하위 호환)

`POST /api/ai/alter`의 `skill=syllabus-draft`와 동일한 SSE Skill입니다.

```
POST /api/ai/syllabus/review
```

요청: `{ "season", "context", "message" }` — 응답은 SSE(`step` / `done` / `error`).

---

## 학기 지침 템플릿 생성

```
POST /api/ai/syllabus/guidelines-template
```

**권한**: `isAdManager` (아카데미 admin / school manager)

### 요청

```json
{ "season": "507f1f77bcf86cd799439011" }
```

### 응답 (200)

```json
{
  "guidelines": { },
  "usedFallback": false
}
```

생성 실패 시에도 검증된 기본 한국어 템플릿을 `usedFallback: true`와 함께 반환할 수 있습니다.

---

## API 키 테스트 (Owner)

```
POST /api/ai/test
```

**권한**: `isOwner`

### 요청

```json
{
  "apiKey": "sk-…",
  "provider": "openai",
  "aiModel": "gpt-6-luna"
}
```

### 응답 (200)

```json
{
  "valid": true,
  "models": ["gpt-6-luna", "gpt-4o-mini"],
  "suggestedModel": "gpt-6-luna"
}
```

키가 유효하지 않으면 `valid: false`와 `error` 메시지를 반환합니다(HTTP 200인 경우가 많음).

---

## 모델 목록 (Owner)

```
POST /api/ai/models
```

**권한**: `isOwner`

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `apiKey` | `string` | 조건부 | 직접 입력한 키 |
| `provider` | `string` | X | 제공자 |
| `academyId` | `string` | 조건부 | 저장된 아카데미 키 사용 시 |

### 응답 (200)

```json
{ "models": ["gpt-6-luna", "gpt-4o-mini"] }
```

---

## 관련 문서

- [채팅 API](./chat.md) — DM/그룹/보드 채팅 (Alter와 별개)
- [API 개요](./overview.md)
- [사용자 가이드 — Alter](../user-guide/chat.md#alter-전역-ai-어시스턴트)
- [아카데미 관리 — AI 설정](../admin-guide/academy-management.md)
