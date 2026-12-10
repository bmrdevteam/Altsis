# Alter — 에이전트 스타일(피클·그록봇 참고)과 대화 속 설정 카드 계획

- 작성일: 2026-12-10
- 브랜치: `399-alter-modern-style`. 직전 단계 [2026-12-10-alter-modern-style.md](2026-12-10-alter-modern-style.md)의 아직 커밋하지 않은 작업 위에 쌓는다.
- 요구사항(원문): "난 스타일을 피클이나 그록봇 에이전트를 참고하면 좋겠고 설정 기능은 채팅화면에 카드 형태로 들어가면 좋겠어"
- 상태: **승인됨 (2026-12-10)**. 결정은 §9에 기록했다.

---

## 0. 요약

1. **설정을 대화 안으로 옮긴다. 기존 스타일과 새 디자인 모두 해당한다.**
   - 지금은 스킬을 고르면 입력창 위 독에서 설정을 펼치거나 접는다(`.skillDock` 안의 `.prepScroll`, 「설정 펼치기/접기」, 요약 칩).
   - 바뀐 뒤에는 Alter가 대화 맨 아래에 **설정 카드**를 띄운다. 카드는 "이렇게 준비했어요. 이대로 할까요?" 하고 묻는다.
   - 펼친 카드에는 기존 설정 화면(`SkillPrepDock`)이 그대로 들어간다. 접은 카드에는 요약 한 줄과 「바꾸기」가 보인다.
   - 주 버튼(「초안 작성」, 「검색」 등)을 누르면 작업이 시작된다.
   - 시작한 설정은 **서버에 저장**된다. 그 자리에는 **읽기 전용 요약 카드**가 남고, 대화를 다시 열어도 보인다.
2. **에이전트 모양**
   - 캐릭터는 **기존 별 로고만** 쓴다. 상태(대기, 작업 중, 답변)는 별 애니메이션으로 보여 준다(`iconStarWorking` 등을 다듬는다).
   - 진행 단계는 **타임라인 카드**로 보여 준다.
   - 공용 카드 틀 **AlterCard**를 지금 만든다. 쓰기 확인 카드는 후속 작업에서 이 틀로 옮긴다.
   - 결과는 **브리핑 카드**처럼 보이게 한다.
   - 사용량은 **"남은 N%"를 크게, "N / M Alt"를 작게** 보여 준다.
3. **백엔드 변경이 있다.** `AlterMessage`의 사용자 메시지에 선택 필드 `setup`을 추가한다. 저장은 기존 실행 요청(`POST /api/ai/alter`) 안에서 서버가 한다. 새 엔드포인트와 마이그레이션은 없다.

---

## 1. 목표와 범위

### 목표

피클의 흐름 **부탁하기 → 확인받기 → 지켜보기 → 결과 받기**를 Alter 화면 하나에서 그대로 따라가게 한다.

| 피클 단계 | Alter 대응 | 지금 | 바뀐 뒤 |
|-----------|-----------|------|---------|
| 부탁하기 | 스킬 칩, 입력창 | 독 안의 칩 줄, 입력창 | 칩 줄은 독에 남긴다("빠른 부탁" 줄). 입력창은 그대로 둔다. |
| 확인받기 | 설정(prep) | 입력창 위 독에서 펼치거나 접는다 | **대화 속 설정 카드**(승인 카드 모양). 시작하면 서버에 저장된 요약 카드로 남는다. |
| 지켜보기 | 진행 단계 `steps` | 말풍선 안 `ol` | **타임라인 카드**. 별 아이콘이 작업 중 상태를 보여 준다. |
| 결과 받기 | 답변과 초안·점검 결과 | 넓은 말풍선 | **브리핑 카드** 모양(새 디자인에서는 더 다듬는다) |
| (쓰기 승인) | 쓰기 확인 카드, 예약 제안 카드 | 미병합 브랜치에만 있다 | 후속 작업(F7)에서 AlterCard로 옮긴다 |

그록봇에서는 **결정과 승인이 필요할 때만 되묻는 태도**를 가져온다. 그래서 카드는 결정이 필요한 곳(설정 확인, 이후 쓰기 확인)에만 띄운다.

### 범위

- **구조 변경은 두 스타일에 모두 적용한다**(결정 1).
  - `designStyle` 분기는 두지 않는다.
  - 독의 설정 영역(`prepCollapseBtn`, `prepSummaryRow`, `prepScroll`)은 기존 스타일과 새 디자인 모두에서 없어지고, 대화 속 카드로 바뀐다.
  - 기존 스타일에서도 카드가 어색하지 않게 기본(classic) 스타일을 정의한다(§3.5.1).
- **다듬은 모양은 새 디자인 전용 SCSS로 둔다.** 대상은 타임라인 세로선, 브리핑 톤 막대, 남은 % 줄, 별 상태 효과의 세부다(§3.5.2).
- **백엔드**: `AlterMessage.setup` 필드 추가, 입력 정리(sanitize) 함수, `runAlter`에서 저장, 테스트(§2).
- **프론트**: 새 파일은 `layout/navbar/alterUi/`에 둔다. `AlterPanel.tsx`에서는 연결만 한다.

### 하지 않는 것

- 새 캐릭터, 눈 모양 얼굴, 일러스트는 만들지 않는다. 별 로고만 쓴다(결정 3).
- 「데이터 확대」는 옮기지 않는다. 컨텍스트 바에 그대로 둔다(결정 4).
- 쓰기 확인 카드와 예약 제안 카드를 이번에 옮기지 않는다. 공용 틀만 만든다(결정 5, 후속 F7).
- 서버 답변 말투(프롬프트)는 바꾸지 않는다. 카드에 새로 들어가는 문구만 해요체로 쓴다.
- 피클의 "선제 추천(이유 포함)"은 별도 아이디어로 남긴다.
- `AlterPanel.tsx` 전체 분할은 하지 않는다. 다만 테스트를 위해 `buildHistoryForSkill`만 순수 파일로 옮긴다(§3.3).

---

## 2. 백엔드 변경 (backend-dev)

### 2.1 현재 구조 (조사 결과)

- **모델**: `backend/src/models/AlterMessage.js`
  - 필드: `conversation`, `role`(`user`|`assistant`), `content`, `skill`, `attachments`, `review`, `draft`, `links`, `tokenUsage`, `isDeleted`, timestamps.
  - 아카데미별 연결은 `AlterMessage(academyId)` → `conn[dbName].model(...)`로 한다.
- **저장**: `backend/src/services/alterConversations.js`의 `appendAlterTurn()`(445행).
  - 사용자 메시지는 `Message.create({ role: "user", content, skill, attachments })`(506행)로 만든다.
  - 첨부는 `normalizeStoredAttachments()`(15행)로 정리한다. 개수 10개 제한과 문자열 길이 자르기를 한다.
- **실행**: `backend/src/controllers/ai.js`의 `runAlter`(315행). 경로는 `POST /api/ai/alter`이고, `routes/ai.js` 61행에서 `isLoggedIn` 미들웨어를 거친다.
  - 시작할 때 `appendAlterTurn({ userMessage: message, assistantMessage: null, markWorking: true })`로 사용자 메시지를 먼저 저장한다(377행).
  - 시작 저장이 실패한 경우에만, 끝날 때 사용자 메시지를 다시 저장한다(413행, `req._alterUserMessageSaved`).
  - `persist === false`이면 저장하지 않는다.
- **조회**: `GET /api/ai/alter/conversations/:id/messages` → `listAlterMessages()`(288행).
  - `getOwnedConversation()`으로 본인 대화인지 검사한 뒤 `.lean()` 행을 그대로 돌려준다. 새 필드도 자동으로 응답에 들어간다.
- **LLM history**: HEAD에서는 **클라이언트가 만들어 보낸다.**
  - 클라이언트의 `buildHistoryForSkill`(AlterPanel 200행)이 `{ role, content }`만 만들어 `history`로 보낸다.
  - 서버가 DB 메시지로 history를 만드는 코드는 HEAD에 없다. `AlterMessage`를 쓰는 곳은 `alterConversations.js`뿐이다.
- 미병합 alter 스택(`origin/alter-feature-sweep`)에는 `appendAlterTurn`의 시그니처 변경, `scheduleProposal`·`confirmation` 필드, 메시지 조회·수정 함수가 추가돼 있다. 병합 때 서버 측 history 생성 코드가 생기는지 **확인 필요**하다(§8).

### 2.2 설계 결정: `setup`은 사용자 메시지의 하위 필드로 저장한다

| 안 | 내용 | 판단 |
|----|------|------|
| A (채택) | 사용자 메시지 문서에 `setup` 하위 필드를 둔다. "이 요청은 이 설정으로 시작했다"는 뜻이다. | 새 문서와 새 role이 필요 없다. 시작 저장(377행)에 인자 하나만 추가하면 된다. `messageCount`, 목록 미리보기, 정렬이 그대로다. history는 `content`만 쓰므로 **자동으로 제외**된다. |
| B | `kind: "setup"`인 별도 assistant 메시지 | `role` 의미가 섞이고 `messageCount`·미리보기·history 필터를 모두 고쳐야 한다. 서버 history가 생기면 새는 경로가 늘어난다. |

화면에서는 `msg.setup`이 있는 사용자 메시지를 그릴 때, **그 말풍선 바로 앞에** 읽기 전용 설정 카드(Alter 쪽 정렬)를 먼저 그린다. 저장 위치와 화면 위치가 다른 점은 프론트 렌더링에서 처리한다.

### 2.3 모델 (`backend/src/models/AlterMessage.js`)

```js
const alterSetupOptionSchema = mongoose.Schema(
  {
    key: { type: String, default: "" },   // 허용 목록(§2.4)에 있는 키만
    label: { type: String, default: "" }, // 화면 표시용 짧은 이름 (예: "학기 범위")
    value: { type: String, default: "" }, // 표시값 (예: "활성 학기 전부")
  },
  { _id: false }
);

const alterSetupSchema = mongoose.Schema(
  {
    skill: { type: String, default: "" },      // 실행 skill과 같아야 함
    prepKind: { type: String, default: "" },   // PrepKind 10종 중 하나
    title: { type: String, default: "" },      // 예: "평가 초안"
    parts: { type: [String], default: [] },    // 요약 칩 (buildPrepSummaryParts 결과)
    options: { type: [alterSetupOptionSchema], default: [] },
    guidelineIds: { type: [String], default: [] }, // 선택한 지침·학습정보 id (제목은 저장하지 않음)
  },
  { _id: false }
);

// alterMessageSchema 안:
/** 설정 카드로 시작한 요청이면 그 설정 요약 (user 메시지에만) */
setup: { type: alterSetupSchema, default: null },
```

- **마이그레이션은 없다.** 선택 필드이고 기본값이 null이다. 기존 문서는 `setup` 없이 읽힌다.

### 2.4 입력 정리 (`backend/src/services/alterSetup.js`, 새 파일)

`export const normalizeAlterSetup = (raw, { skill }) => setup | null`

- `raw`가 객체가 아니면 null.
- `skill`이 설정 카드를 쓰는 스킬이 아니면 null. 대상은 `SKILL_IDS`(`services/aiSkills.js` 163행)의 SYLLABUS_DRAFT, EVALUATION_DRAFT, ARCHIVE_DRAFT, DOCUMENT_DRAFT, DOCUMENT_REVIEW, FORM_RESPONSE_DRAFT, ACTIVITY_DRAFT, FORM_DRAFT, ASSESSMENT_GRADE, SEARCH다. 이 목록은 `runAlter`의 `wantsSse` 목록과 같으므로 상수로 빼서 함께 쓴다(DRY).
- `raw.skill !== skill`이면 null. 클라이언트가 다른 스킬의 설정을 붙이는 것을 막는다.
- `prepKind`: 허용 목록(`syllabus`, `evaluation`, `archive`, `document`, `document-review`, `form-response`, `activity`, `form`, `assessment-grade`, `search`)에 없으면 null. 스킬과 짝이 맞는지도 검사한다(예: `search` ↔ `search`).
- `title`: 문자열로 바꾸고 trim, 40자까지 자른다.
- `parts`: 문자열만 남기고 각 40자, 최대 8개.
- `options`: 최대 12개. 각 `key`는 **허용 목록**에 있어야 한다. 목록은 `seasonScope`, `writeMode`, `docType`, `formType`, `scope`, `fillEmptyOnly`, `targetFields`, `contextFields`, `targetFieldCount`, `studentCount`, `guidelineCount`, `learningCount`다. `label`은 30자, `value`는 80자로 자른다. 목록에 없는 키는 버린다.
- `guidelineIds`: 24자리 16진 ObjectId 문자열만 남기고 최대 30개.
- 정리한 결과를 직렬화했을 때 **4KB를 넘으면** `options`를 비우고 다시 잰다. 그래도 넘으면 null.
- **개인정보 원칙**
  - 학생 이름과 학생 id는 받지 않는다. 학생 선택은 `studentCount`(숫자 문자열)로만 저장한다.
  - 평가·기록 **항목 이름**(양식 라벨)은 이미 양식 정의에 있는 값이므로 `targetFields`/`contextFields`의 `value`에 쉼표로 이어 저장할 수 있다(80자 제한).
  - 서버는 `value`의 의미를 해석하지 않는다. 표시 전용이다.
- 잘못된 입력이어도 **요청을 실패시키지 않는다.** 설정 카드는 기록용이므로, 정리에 실패하면 null로 저장하고 `logger.warn("alter setup dropped: <이유>")`만 남긴다.
  - 따라서 **새 에러 키는 없다.** 프론트에 보여 줄 메시지도 없다.
  - 내부 이유 상수는 `ALTER_SETUP_INVALID`로 로그에만 쓴다.

### 2.5 저장 흐름 (`runAlter`, `appendAlterTurn`)

1. `runAlter`가 `req.body.setup`을 읽는다(구조 분해에 `setup: rawSetup = null` 추가).
2. `const setup = normalizeAlterSetup(rawSetup, { skill })`. 이 계산은 skill이 확정된 뒤(`skill = skill || SKILL_IDS.CHAT` 다음)에 한다.
3. 시작 저장 `appendAlterTurn({ …, setup, markWorking: true })`와 시작 저장 실패 뒤의 완료 저장(`userMessage`를 함께 저장하는 경우에만) 모두에 `setup`을 넘긴다.
4. `appendAlterTurn`은 `userMessage != null`일 때만 `Message.create({ …, setup: setup || null })`. assistant 메시지에는 넣지 않는다.
5. `persist === false`이면 저장하지 않는다(지금과 같다).
6. 응답(SSE `done` / JSON)에 정리된 `setup`을 **되돌려준다**(`setup: setup || null`).
   - 프론트는 이 값으로 화면의 요약 카드를 서버 값과 맞춘다. 서버가 잘라 낸 결과와 화면이 달라지지 않게 하기 위해서다.
   - 저장하지 않은 경우(`persist === false`)에도 정리값을 돌려준다.
- **권한과 DB**: 기존과 같다. `isLoggedIn`을 거치고, `req.user.academyId`로 연결하고, `getOwnedConversation`으로 본인 대화인지 검사한다. 새 경로가 없으므로 미들웨어 변경은 없다.
- **조회**: `listAlterMessages`는 수정하지 않는다. `.lean()` 행에 `setup`이 포함된다. `withPreviewUrls`는 `...row`를 펼치므로 `setup`이 유지되는지 테스트로 확인한다.

### 2.6 LLM history에서 제외

- **클라이언트**: `buildHistoryForSkill`은 `content`(와 첨부 라벨)만 보낸다. `setup`은 들어가지 않는다. 함수를 순수 파일로 옮기고, `setup`이 있는 메시지에서도 결과에 설정 문구가 없음을 테스트로 고정한다(§6).
- **서버**: HEAD에는 DB 기반 history가 없다. 그래도 앞으로를 위해 `alterSetup.js`에 `stripSetupForHistory(rows)`를 두지는 **않는다**(쓰는 곳이 없으면 과잉 설계다). 대신 다음을 남긴다.
  - `AlterMessage.js`의 `setup` 필드 JSDoc에 "LLM history·프롬프트에 넣지 않는다"를 적는다.
  - alter 스택 병합 때 서버 history 생성 코드가 있으면 `content`만 쓰는지 확인한다(§8 체크 항목).

### 2.7 API 계약 (프론트가 기다리는 것)

**요청** `POST /api/ai/alter` (기존 본문에 선택 필드 하나 추가)

```jsonc
{
  "season": "…", "skill": "evaluation-draft", "message": "…",
  "context": { … }, "history": [ … ], "conversationId": "…", "persist": true,
  "setup": {                       // 선택. 설정 카드로 시작할 때만
    "skill": "evaluation-draft",   // 위 skill과 같아야 함 (다르면 서버가 버림)
    "prepKind": "evaluation",
    "title": "평가 초안",
    "parts": ["항목 3", "학생 8", "빈 칸만"],
    "options": [
      { "key": "targetFields", "label": "작성 항목", "value": "성취도, 총평, 태도" },
      { "key": "scope", "label": "범위", "value": "빈 칸만" },
      { "key": "studentCount", "label": "학생", "value": "8" }
    ],
    "guidelineIds": ["6575…"]
  }
}
```

**응답**
- SSE `done` 이벤트 데이터와 JSON 응답에 `"setup": { …정리된 값… } | null`을 추가한다. 나머지 필드는 같다.

**조회** `GET /api/ai/alter/conversations/:id/messages`
- `role: "user"` 행에 `setup` 필드가 붙는다(없으면 null 또는 필드 없음).

**에러**
- 새 에러 키는 없다. `setup`이 잘못되면 서버가 조용히 버리고 실행은 계속한다.
- 기존 에러 키(`SEASON_REQUIRED`, `CONVERSATION_NOT_FOUND` 등)와 프론트 한국어 매핑(`MESSAGE.get`)은 그대로다.

**하위 호환**
- `setup`을 보내지 않는 이전 클라이언트, 보드 양식 AI 입력칸, 질문 모드는 지금과 같다.
- 이전 서버에 새 클라이언트가 `setup`을 보내도 서버가 무시하므로 문제없다. 그 경우 다시 열었을 때 카드만 보이지 않는다.

---

## 3. 프론트 변경 (frontend-dev)

### 3.1 "설정 기능"은 지금 어디에 있나 (조사 결과)

| # | 설정 화면 | 위치 (HEAD 기준) | 바뀐 뒤 |
|---|-----------|------------------|---------|
| S1 | 스킬 칩 줄 | `AlterPanel.tsx` 3586–3609행 `.skillDock > .skillRow`, `selectSkill()` 1127행 | **독에 남긴다.** 칩을 누르면 설정 카드가 대화에 나타난다. |
| S2 | 설정 펼치기/접기 | 3611–3619행 `.prepCollapseBtn`, `prepCollapsed`, `shouldDefaultCollapsePrep()` | 카드의 「바꾸기/접기」로 옮긴다. 기본 접힘 규칙은 그대로 쓴다(평가·기록·채점은 접힘). |
| S3 | 접힘 요약 칩 | 3621–3629행 `.prepSummaryRow`, `buildPrepSummaryParts()`(`draftUi.ts` 268행) | 카드 머리의 요약 줄로 옮긴다. 서버 `setup.parts`로도 보낸다. |
| S4 | 스킬별 설정 본문 | 3630–3734행 `.prepScroll` 안의 `SkillPrepDock`(1006행, prepKind 10종) | 카드 본문(children)에 **그대로** 넣는다. props는 바꾸지 않는다. |
| S5 | 지침·학습정보 선택 | `GuidelinePicker`, `GuidelinePickRow`, `useAlterGuidelineLibrary`(`GET /alter/skill-settings`) | S4 안에 있으므로 함께 옮겨진다. 선택한 id는 `setup.guidelineIds`로 보낸다. |
| S6 | 설명 팝오버와 구획 | `PrepHint`, `PrepHintRow`, `PrepSection`(`.prepCard`) | 그대로 쓴다. 카드 안에서는 테두리를 없앤다(§3.5). |
| S7 | 준비 안내 빈 상태 | 3500–3516행 `ChatEmptyState`("○○ 준비") | 없앤다. 카드의 인사말 줄이 대신한다. |
| S8 | 데이터 확대 | 컨텍스트 바 3459–3475행 | **그대로 둔다**(결정 4). |
| S9 | 모드 뱃지 | 3449행 `.modeBadge` | 그대로 둔다(새 디자인에서는 숨김 검토, 직전 단계 스타일). |
| S10 | 시작 버튼 | 입력창 보내기 `sendTitle={prepPrimaryLabel}`, 활성 조건 3775–3805행, `startSuggested()` 1944행 | 카드 주 버튼을 추가한다. 입력창 보내기도 그대로 동작한다. 두 곳은 같은 `canStartPrep`을 쓴다. |
| S11 | 헤더 | 목록: 「선택」, 「라이브러리」(페이지 이동), 전체 화면 / 대화: 「중단」, 전체 화면 | 설정 항목이 없으므로 바꾸지 않는다. |
| S12 | 쓰기 확인·예약 제안 카드 | **HEAD에 없다.** `origin/alter-stage1-write-confirm` ~ `origin/alter-feature-sweep` 스택에만 있다(`confirmationCard.ts`, `scheduleProposal.ts`, `.scheduleCard*`). `test-frontend`에는 배포됐고 399에는 미병합이다. | 후속 F7에서 AlterCard로 옮긴다. |

prepKind별 카드 내용:

| prepKind | 카드 제목 | 주 버튼 | 입력 필요 | `setup.options` 예 |
|----------|-----------|---------|-----------|--------------------|
| search | 검색 준비 | 검색 / 다시 검색 | 질문 필수 | seasonScope |
| syllabus | 수업 계획 초안 | 초안 작성 / 다시 작성 | 내용 또는 첨부 필수 | guidelineCount |
| evaluation | 평가 초안 | 초안 작성 | 선택 | targetFields, contextFields, scope, fillEmptyOnly, studentCount, guidelineCount |
| archive | 기록 초안 | 초안 작성 | 선택 | targetFields, contextFields, writeMode, scope, fillEmptyOnly, studentCount, guidelineCount |
| document | 문서 초안 | 초안 작성 | 새 작성이면 필수 | writeMode, docType, guidelineCount |
| document-review | 문서 점검 | 문서 점검 / 다시 점검 | 선택 | guidelineCount, learningCount |
| form-response | 응답 초안 | 초안 작성 | 새 작성이면 필수 | writeMode, targetFieldCount, fillEmptyOnly, guidelineCount |
| activity | 활동 초안 | 초안 작성 | 새 작성이면 필수 | writeMode, formType, guidelineCount |
| form | 양식 초안 | 초안 작성 | 새 작성이면 필수 | writeMode, formType, guidelineCount |
| assessment-grade | 채점 초안 | 채점 초안 작성 | 선택 | scope, fillEmptyOnly, studentCount |

### 3.2 설정 카드의 동작 (두 스타일 공통)

**대화 흐름 안의 위치**

```
[이전 메시지들 …]
[읽기 전용 설정 카드]   ← msg.setup 이 있는 사용자 메시지 바로 앞 (서버 저장, 다시 열어도 보임)
[나: 요청문]
[Alter: 결과 (브리핑 카드)]
[살아 있는 설정 카드]   ← inPrep && !isWorking 이면 맨 아래에 하나
[진행 타임라인 카드]    ← isWorking && steps.length > 0
```

- **살아 있는 카드는 하나뿐이다.** `messages`에 넣지 않고 메시지 목록 다음에 그린다. 스킬 칩을 바꾸면 카드 내용이 바뀐다. 시작하지 않은 설정은 저장하지 않는다.
- **작업 중에는 숨긴다.** 타임라인 카드로 대신한다. 결과가 오면 **접힌 상태로** 다시 나타나고 주 버튼은 「다시 작성」이 된다(`prepPrimaryLabel`이 이미 처리한다).
- **접힘**: 별 아이콘, 제목, 요약 칩, 「바꾸기」, 주 버튼.
- **펼침**: 위 요소에 본문 `SkillPrepDock`이 더해지고, 「바꾸기」 대신 「접기」가 보인다. 본문 높이 제한(`.prepScroll`)은 없앤다.
- **주 버튼**은 `startSuggested()`를 호출한다. `canStartPrep`이 false이면 비활성으로 두고 이유를 한 줄 보여 준다(`startBlockReason`).
- **입력창 보내기**는 지금과 같다. 두 경로 모두 `runSkill` 안에서 `setup`을 붙여 보낸다.
- **보조 버튼** 「그냥 질문할게요」(선택): `selectSkill("chat")`과 같다. 구현자가 판단하고 리뷰에서 확인한다.
- **스크롤**: 카드가 처음 나타나거나 펼쳐질 때 `scrollIntoView({ block: "nearest" })`. `prefers-reduced-motion`이면 `behavior: "auto"`.

**시작할 때 (`runSkill`)**

1. 검증(1480–1500행)을 통과한 뒤에만 `setup`을 만든다. 실패해서 `setError` 후 return하는 경우에는 만들지 않는다.
2. `const setup = prepKind ? buildSetupPayload({...}) : null`. 질문(챗봇) 모드는 null이다.
3. `userMsg`(1763행)에 `setup`을 넣고, 요청 본문 `JSON.stringify({ …, setup })`에도 넣는다.
4. 응답의 `setup`(SSE `done` 또는 JSON)이 오면 같은 id의 사용자 메시지 `setup`을 서버 값으로 바꾼다. 응답이 null이면 카드를 지운다(서버가 버린 경우).
5. `openConversation()`(1146행)의 행 매핑에 `setup: m.setup || null`을 추가한다.

### 3.3 새 파일과 순수 로직

| 파일 | 내용 |
|------|------|
| `alterUi/setupCard.ts` | 아래 항목들. |
| | `SETUP_CARD_TITLE: Record<NonNullable<PrepKind>, string>` |
| | `setupCardIntro(prepKind, hasResult)`: 해요체 인사말. 예: "평가 초안을 준비했어요. 아래 설정이 맞으면 「초안 작성」을 눌러 주세요." / "설정을 바꿔서 다시 해 볼까요?" |
| | `canStartPrep({...})`: 3775–3805행 `sendDisabled`/`sendActive` 식을 그대로 옮긴다. 입력창 두 prop도 이 함수를 쓰게 바꾼다(DRY). |
| | `startBlockReason({...})`: 비활성 이유 문구. |
| | `buildSetupPayload({ skill, prepKind, parts, …state })`: §2.7 형태로 만든다. 학생은 개수만 넣는다. 값은 서버와 같은 길이로 미리 자른다. |
| | `TAlterSetup` 타입: 서버 계약과 같다. |
| `alterUi/historyForSkill.ts` | `buildHistoryForSkill`과 의존 상수(`SKILL_LABEL`, `isDraftPrepSkill`)를 AlterPanel 186–230행에서 **동작 변경 없이** 옮긴다. `setup`을 쓰지 않음을 테스트로 고정한다. 상수를 옮기기 어렵다면 함수에 인자로 넘긴다(구현자 판단). |
| `layout/navbar/AlterStarIcon.tsx` | `Alter.tsx`의 `AlterIcon`(22–115행)을 그대로 옮겨 export한다. prop은 `working: boolean` 대신 `state: "idle" \| "working" \| "answer"`(`working` prop은 호환용으로 유지). navbar 버튼, 패널 헤더, 카드 머리, 타임라인에서 같이 쓴다. `answer`는 `.iconStarAnswer` 클래스로 별 세 개가 한 번만 순서대로 커진다(`alterStarPop`을 `1` 회 재생). 답변이 도착한 뒤 1.5초 동안 유지하고 idle로 돌아간다(타이머는 AlterPanel). `prefers-reduced-motion`이면 `<animate>`와 CSS 애니메이션을 모두 끈다(기존 `usePrefersReducedMotion` 재사용). |
| `alterUi/starState.ts` | `alterStarState({ isWorking, justAnswered })` 순수 함수. |
| `alterUi/AlterCard.tsx` | 공용 카드 틀. props: `tone: "setup" \| "confirm" \| "progress" \| "result"`, `title`, `starState?`, `summary?`, `children?`, `actions?`, `status?: "live" \| "done" \| "cancelled" \| "expired"`, `ariaLabel`, `toneClassName?`(스킬 톤). `<section aria-label data-tone data-status>`로 그린다. `status !== "live"`면 actions를 그리지 않는다. |
| `alterUi/SkillSetupCard.tsx` | `AlterCard tone="setup"`에 인사말, 요약 칩, 「바꾸기/접기」, 주 버튼, 비활성 이유를 더한다. 설정 본문은 `children`으로 받는다(SkillPrepDock 약 90개 props를 몰라도 된다). `readOnly`이면 버튼 없이 "이 설정으로 시작했어요"와 요약을 보여 준다. `options`가 있으면 접이식 "자세히"로 `label: value` 목록을 보여 준다. |
| `alterUi/StepTimelineCard.tsx` | `AlterCard tone="progress"`. 마지막 단계는 active, 나머지는 done. 기존 `.steps/.stepItem/.stepMark` 마크업을 옮긴다. 머리 문구는 "작업 중이에요 · N단계". `aria-live="polite"`는 유지한다. |
| `utils/aiUsageMeter.ts` | `remainingPercent(meter)`: 한도가 없으면 null, 있으면 `clamp(round((1 - used/limit) × 100), 0, 100)`. |

`ChatMessage` 타입(AlterPanel 110행)에 `setup?: TAlterSetup | null`을 추가한다. 클라이언트 전용 `kind`는 만들지 않는다.

### 3.4 AlterPanel 연결

1. 독(3586행): `prepCollapseBtn`, `prepSummaryRow`, `prepScroll` 세 블록을 **지운다**(두 스타일 모두). 칩 줄만 남긴다.
2. `const prepDock = <SkillPrepDock …/>`: 기존 props 블록을 변수 하나로 옮긴다.
3. 본문(3478행)
   - `messages.map`에서 `msg.role === "user" && msg.setup`이면 말풍선 앞에 `<SkillSetupCard readOnly setup={msg.setup} />`를 그린다(Fragment).
   - 메시지 목록 다음에 `inPrep && !isWorking`이면 살아 있는 `<SkillSetupCard …>{prepDock}</SkillSetupCard>`를 그린다.
   - 진행 단계(3561–3583행)는 `<StepTimelineCard steps={steps} />`로 바꾼다.
   - 준비 빈 상태(3500행)는 지운다.
4. `runSkill`과 `openConversation`: §3.2의 1–5.
5. 입력창 `sendDisabled`/`sendActive`는 `canStartPrep`으로 바꾼다(동작은 같다).
6. 헤더: 대화 화면 헤더 `leading`에 `<AlterStarIcon size={16} state={starState} />`를 넣는다. 목록 헤더의 `.iconStar` 마스크 span은 그대로 두어도 된다(구현자 판단). 부제 "진행 중"은 유지한다.
7. `Alter.tsx`는 `AlterStarIcon`을 import하도록 바꾼다(동작 같음).
8. 사용량(3738행)은 AlterPanel에서 바꾸지 않는다. AiUsageBar 안에서 처리한다.

> 상태 위치: AlterPanel 로컬 상태와 파생값만 쓴다. Context, Zustand, `useAPIv2.ts` 변경은 없다. Alter는 지금도 `fetch(alterApiBase()…)`를 직접 쓰므로 그 패턴을 따른다.

### 3.5 모양

#### 3.5.1 기본(classic) 스타일 — 두 스타일 공통, `Alter.module.scss` 본문에 추가

기존 `.prepCard`와 `.scheduleCard`(스택 브랜치)의 classic 문법에 맞춘다. 색은 토큰만 쓴다.

| 요소 | 클래스 | classic 모양 |
|------|--------|--------------|
| 카드 | `.alterCard` | 배경 `var(--component-color)`, 테두리 `var(--border-default)`(high-contrast 2px 자동), 반경 8px, padding `10px 12px`, 폭은 말풍선 wide와 같고 왼쪽 정렬, 위아래 간격 8px |
| 머리 | `.alterCardHead`, `.alterCardTitle`, `.alterCardSummary` | 별 16px + 제목 13px/700 `--accent-1`. 요약 칩은 기존 `.prepSummaryChip` 모양 재사용 |
| 인사말 | `.alterCardIntro` | 12px `--accent-2`, 머리 아래 4px |
| 본문 | `.alterCardBody` | 위 경계 `1px solid var(--border-default-color)`, padding-top 8px. 안의 `.prepCard`는 배경 `var(--background-color)`(카드와 구분되는 기존 값) |
| 액션 | `.alterCardActions` | 오른쪽 정렬, gap 8px. 주 버튼은 `var(--primary-color)` 배경에 흰 글자 대신 `var(--primary-contrast-color, #fff)`가 있는지 **확인 필요**(없으면 기존 `.applyBtn` 규칙 재사용). 보조 버튼은 기존 `.prepCollapseBtn` 알약 모양 재사용 |
| 비활성 이유 | `.alterCardReason` | 11px `--accent-3` |
| 읽기 전용 | `.alterCard[data-status="done"]` | 배경 `var(--background-color)`, 테두리 점선 `--border-default-color`, 상태 칩 "시작함" |
| 톤 | `[data-tone]` | classic에서는 막대 없이 제목 앞 별만 둔다 |
| 타임라인 | `.alterCard[data-tone="progress"] .steps` | 기존 `.steps` 규칙 그대로(✓/… 문자) |
| 포커스 | 모든 버튼 | `:focus-visible` outline 유지 |
| 별 상태 | `.iconStarAnswer .starPart` | `alterStarPop` 1회. `@media (prefers-reduced-motion: reduce)` 블록(144행)에 추가해 끈다 |

#### 3.5.2 새 디자인 전용 다듬기 — 기존 modern 블록에 추가

| # | 요소 | 목표 |
|---|------|------|
| 1 | 카드 | 배경 `--card-bg`, hairline(high-contrast는 `--border-default`), 반경 `--card-radius`, padding `12px 14px`. 왼쪽 3px 톤 막대 `box-shadow: inset 3px 0 0 <톤색>`: setup은 스킬 톤 글자색, progress는 `--primary-color`, result는 `--status-success`, confirm은 `--color-y4`(후속). 주 버튼은 알약, 보조 버튼은 hairline. |
| 2 | 카드 안 `.prepCard` | 테두리와 배경을 없애고 구획 사이 hairline과 간격 10px만 둔다. `.prepLabel` 12px/600 `--accent-2`. |
| 3 | 읽기 전용 | 배경 투명, 점선 hairline, 투명도 0.85 |
| 4 | 타임라인 | 세로선(`::before` 1px hairline)에 16px 원형 마크(직전 단계 #9). active 마크 테두리는 맥박 효과(reduced-motion이면 정지) |
| 5 | 결과 브리핑 | 넓은 말풍선 결과 카드에 `--status-success` 톤 막대. 반영 버튼은 주 버튼 문법 |
| 6 | 별 | 카드 머리 별 18px. working일 때 카드 머리 배경이 아주 옅게 `--chat-mine-bg`로 깜빡임(reduced-motion이면 없음). 구현 중 과하면 뺀다. |
| 7 | 독 | 칩 한 줄만 남으므로 padding을 줄인다 |
| 8 | **남은 사용량** | AiUsageBar.tsx에 `<span className={style.usageBarRemain}>남은 {n}%</span>`를 추가한다(`remainingPercent`가 null이면 생략). **classic에서는 `display: none`**, 새 디자인에서만 보인다. 왼쪽 "남은 72%"(13px/700, 경고 `--color-y4`, 초과 `--color-r4`), 오른쪽 "28 / 100 Alt"(11px `--accent-3`), 아래 4px 트랙은 지금처럼 **쓴 양**을 채운다(aria-label "오늘 AI Alt 사용률" 유지). **보드 양식 AI 입력칸(`FormAiChatField`)에도 같이 보인다.** |

### 3.6 쓰기 확인 카드 통일 (후속 F7)

- 이번에는 AlterCard 틀만 만든다. `status` 값은 `confirmationCardState()`와 1:1로 맞춘다(`pending`/`apply` → live, `consumed` → done, `cancelled` → cancelled, `expired` → expired).
- alter 스택이 399에 병합된 뒤 F7에서 다음을 한다.
  - `msg.confirmation`과 `msg.scheduleProposal` 마크업을 `<AlterCard tone="confirm">`로 바꾼다.
  - 문구를 "이대로 진행할까요?"로 바꾼다.
  - `.scheduleCard*` 규칙(하드코딩 fallback 색 포함)을 지운다.

### 3.7 접근성

- 카드는 `<section aria-label="평가 초안 설정">`. 비활성 주 버튼은 `aria-disabled`이고 이유를 `aria-describedby`로 연결한다.
- 「바꾸기/접기」는 `aria-expanded`와 `aria-controls`를 쓴다.
- 별은 `aria-hidden`이다. 상태는 헤더 부제와 타임라인 `aria-live`로 전달한다.
- 읽기 전용 카드에는 포커스할 버튼이 없다. 「자세히」는 `<details>`를 쓴다.
- 모든 움직임은 `prefers-reduced-motion`이면 멈춘다.

---

## 4. API 계약 요약

| 항목 | 내용 |
|------|------|
| 엔드포인트 | 새로 없음. `POST /api/ai/alter`, `GET /api/ai/alter/conversations/:id/messages` 확장 |
| 요청 | `setup?: { skill, prepKind, title, parts[], options[{key,label,value}], guidelineIds[] }` |
| 서버 처리 | `normalizeAlterSetup`: skill 일치, prepKind 허용 목록, 키 허용 목록, 길이·개수 제한, 4KB 상한. 어기면 null로 버리고 실행은 계속 |
| 저장 | 시작할 때 사용자 메시지의 `setup` 필드(`persist !== false`일 때) |
| 응답 | SSE `done`과 JSON에 정리된 `setup \| null` |
| 조회 | 사용자 메시지 행에 `setup` |
| 에러 키 | 새 키 없음 |
| 권한·DB | 기존 `isLoggedIn`, `conn[academyId]`, `getOwnedConversation` |
| 마이그레이션 | 없음(선택 필드) |
| LLM history | `setup`은 history에 들어가지 않는다(클라이언트는 `content`만 보내고, 서버 DB history는 없음) |

---

## 5. 작업 분할

| 단계 | 담당 | 내용 | 파일 | 선행/대기 |
|------|------|------|------|-----------|
| B1 | backend-dev | `normalizeAlterSetup`, 설정 카드 스킬 상수(`wantsSse`와 공유) + 테스트 | `services/alterSetup.js`, `controllers/ai.js`(상수 사용), `tests/services/normalizeAlterSetup.test.js` | — |
| B2 | backend-dev | `AlterMessage.setup` 스키마, `appendAlterTurn`에 `setup` 인자, `runAlter`의 읽기·저장·응답 반환 + 테스트 | `models/AlterMessage.js`, `services/alterConversations.js`, `controllers/ai.js`, `tests/services/appendAlterTurnSetup.test.js` | B1 |
| B3 | backend-dev | API 문서: 요청 `setup`, 응답 `setup`, 메시지 행 `setup` | `documentation/api-reference/ai.md` | B2 (documenter가 해도 됨) |
| F1 | frontend-dev | 순수 로직: `setupCard.ts`(`canStartPrep`, `startBlockReason`, `buildSetupPayload`, 제목·인사말, `TAlterSetup`), `historyForSkill.ts` 분리, `starState.ts`, `remainingPercent` + 테스트 | `alterUi/*.ts`, `utils/aiUsageMeter.ts` | **§2.7 계약만 있으면 시작 가능**(B와 병렬) |
| F2 | frontend-dev | `AlterStarIcon` 분리(+`answer` 상태), `AlterCard`, `SkillSetupCard`, `StepTimelineCard` + 렌더 테스트 | `layout/navbar/AlterStarIcon.tsx`, `Alter.tsx`, `alterUi/*.tsx`, `alterUi/index.ts` | F1 |
| F3 | frontend-dev | AlterPanel 연결(§3.4): 독 설정 영역 제거, 카드 렌더, `runSkill`의 `setup` 전송과 응답 반영, `openConversation` 매핑, `canStartPrep` 교체 | `AlterPanel.tsx` | F2. 실서버 확인은 **B2 완료 후** |
| F4 | frontend-dev | classic 카드 스타일(§3.5.1) + 별 `answer` 효과 | `Alter.module.scss` | F2 |
| F5 | frontend-dev | 새 디자인 다듬기(§3.5.2 #1–7) | `Alter.module.scss` modern 블록 | F4 |
| F6 | frontend-dev | 남은 %(§3.5.2 #8) | `components/ai/AiUsageBar.tsx`, `AiUsageBar.module.scss` | F1 |
| F7 | frontend-dev | (후속) 쓰기 확인·예약 제안 카드를 AlterCard로 | `AlterPanel.tsx`, `Alter.module.scss` | **alter 스택이 399에 병합된 뒤** |
| T | tester | §6 | — | B2, F3–F6 |
| R | reviewer | classic 회귀(보내기 조건), history 오염 없음, 개인정보(학생 이름·id 미저장), 길이 제한, 하드코딩 색 없음, reduced-motion, high-contrast | — | T |
| D | documenter | §7 | `documentation/user-guide/chat.md`, `api-reference/ai.md` | R |

**기다려야 하는 지점**
- 프론트는 **§2.7 계약 확정**만 있으면 F1–F6을 시작할 수 있다.
- 서버 저장과 다시 열기 확인(수동 시나리오 5)은 **B2가 끝나야** 할 수 있다.
- B2가 늦으면 F3은 응답에 `setup`이 없을 때(이전 서버) 화면 값을 그대로 두도록 이미 설계돼 있으므로 막히지 않는다.
- F7은 alter 스택 병합을 기다린다.

---

## 6. 테스트 계획

실행 명령
- 프론트: `cd frontend && CI=true yarn test --watchAll=false`
- 백엔드: `cd backend && yarn test -- tests/services/normalizeAlterSetup.test.js tests/services/appendAlterTurnSetup.test.js`
  - `yarn test` 기본 패턴은 `tests/APIs/userAPI/**`이므로 경로를 지정한다. 기존 `appendAlterTurnSkillSwitch.test.js`도 함께 실행한다.

### 백엔드

| 파일 | 케이스 |
|------|--------|
| `backend/tests/services/normalizeAlterSetup.test.js` | ① 객체가 아니거나 null → null. ② chat 스킬 → null. ③ `raw.skill !== skill` → null. ④ prepKind가 허용 목록 밖이거나 스킬과 짝이 맞지 않음 → null. ⑤ title 40자, parts 각 40자·최대 8개로 자름. ⑥ 허용 목록 밖 option key는 버림, 12개 제한, label 30자, value 80자. ⑦ guidelineIds 중 ObjectId 형식이 아닌 것은 버림, 30개 제한. ⑧ 4KB 초과 → options를 비운 결과, 그래도 넘으면 null. ⑨ 학생 이름 같은 임의 키(`studentNames`)는 결과에 없음. ⑩ 정상 입력은 그대로 통과(스냅샷 대신 명시적 비교). |
| `backend/tests/services/appendAlterTurnSetup.test.js` | `appendAlterTurnSkillSwitch.test.js`의 mock 패턴(AlterConversation, AlterMessage, Season, fileBucket)을 따른다. ① `userMessage`와 `setup`을 주면 user `create`에 `setup`이 들어간다. ② assistant `create`에는 `setup`이 없다. ③ `setup`을 생략하면 `setup: null`. ④ `userMessage == null`(완료 저장)이면 setup을 저장하지 않는다. ⑤ `messageCount` 증가는 기존과 같다. |
| (선택) `withPreviewUrls` | `listAlterMessages` 결과 행에 `setup`이 유지됨(`...row` 확인). 함수가 export되지 않았으므로 export 없이 `listAlterMessages`를 mock으로 검사하거나 리뷰로 대체한다(구현자 판단). |

컨트롤러(`runAlter`)는 기존 테스트가 없다. `setup` 읽기와 응답 반환은 리뷰와 수동 테스트로 확인한다.

### 프론트

`chatUi/ChatPanelShell.test.tsx`처럼 `react-dom/client` `createRoot` + `act` 방식을 따른다.

| 파일 | 케이스 |
|------|--------|
| `layout/navbar/alterUi/setupCard.test.ts` | ① `canStartPrep` 진리표(`it.each`, 10개 prepKind × 입력 유무 × 모드). 기존 삼항식 결과와 같아야 한다. ② `isWorking`/`attachUploading`/`usageLimitExceeded`/`isRefining` 중 하나라도 true → false. ③ `startBlockReason` 문구. ④ `buildSetupPayload`: 학생 이름·id가 없고 `studentCount`만 있다. 길이 자르기, `skill`과 `prepKind`가 짝을 이룬다. ⑤ 모든 prepKind에 제목이 있다. |
| `layout/navbar/alterUi/historyForSkill.test.ts` | ① 옮기기 전과 같은 결과(chat 12개, draft 8개, 이전 결과 요약). ② `setup`이 있는 메시지에서도 결과 `content`에 설정 문구(title, parts)가 없다. ③ 출력 객체 키는 `role`, `content`뿐이다. |
| `layout/navbar/alterUi/starState.test.ts` | working이 우선, 답변 직후 answer, 그 외 idle |
| `layout/navbar/alterUi/AlterCard.test.tsx` | `status="done"`이면 actions가 없다. `aria-label`, `data-tone`, `data-status` |
| `layout/navbar/alterUi/SkillSetupCard.test.tsx` | 접힘이면 요약과 「바꾸기」가 보이고 children은 숨는다. 클릭하면 `onToggle`, 펼침이면 children이 보이고 `aria-expanded=true`. 주 버튼 클릭 → `onStart` 1회. `canStart=false`면 비활성이고 이유가 보인다. `readOnly`면 버튼이 없고 "이 설정으로 시작했어요"가 보인다. options가 있으면 「자세히」 목록이 보인다. |
| `layout/navbar/alterUi/StepTimelineCard.test.tsx` | 마지막만 active, `aria-live="polite"`, 빈 배열이면 렌더하지 않음 |
| `layout/navbar/AlterStarIcon.test.tsx` | `state="working"` → `iconStarWorking` 클래스, `answer` → `iconStarAnswer`. reduced-motion(matchMedia mock)이면 `<animate>`가 없다 |
| `utils/aiUsageMeter.test.ts`(기존 파일에 추가) | `remainingPercent`: 한도 없음 → null, 0 → 100, 28/100 → 72, 초과 → 0, 반올림 |

### 수동 (localhost:3030, 백엔드 :8080)

기존 스타일(light)과 새 디자인(warm, light, dark, high-contrast)에서 확인한다.

1. 평가 화면 → 평가 칩 → 접힌 설정 카드 → 「바꾸기」 → 학생 선택 → 「초안 작성」 → 읽기 전용 카드 + 내 요청 → 타임라인 → 결과 → 접힌 카드(「다시 작성」).
2. 검색 칩: 질문이 없으면 카드 버튼이 비활성이고 이유가 보인다 → 입력 후 카드 버튼과 입력창 보내기 둘 다 동작한다.
3. 문서 화면: 새 작성과 다듬기 전환에 따라 버튼 활성이 바뀐다.
4. 시작 전 스킬 칩을 바꾸면 요약 카드가 남지 않는다.
5. **대화를 닫았다 다시 열면 읽기 전용 설정 카드가 그 요청 앞에 그대로 있다.** Mongo에서 해당 user 메시지의 `setup`을 확인하고, 학생 이름이 없는지 본다.
6. 이어서 보낸 요청의 `history`(DevTools 요청 본문)에 설정 문구가 없다.
7. 작업 중 「중단」 → 살아 있는 카드가 다시 나온다.
8. 기존 스타일에서 카드 테두리, 버튼, 포커스 링이 어색하지 않고 독에는 칩 줄만 있다.
9. 사용량: 새 디자인에서 "남은 N%"(한도 있음/없음/경고/초과), 보드 양식 AI 입력칸. 기존 스타일에서는 % 줄이 보이지 않는다.
10. OS "동작 줄이기"를 켜면 별 애니메이션과 타임라인 맥박이 멈춘다.
11. 전체 화면에서 카드가 본문 760px 안에 있다.
12. `setup`에 이상한 값(DevTools로 키 추가, 긴 문자열)을 넣어 보내도 실행은 성공하고, 저장값은 잘려 있다.

---

## 7. 문서 영향

| 파일 | 변경 |
|------|------|
| `documentation/user-guide/chat.md` §Alter「사용 방법」 2번 | 다시 쓴다: 스킬을 고르면 대화 안에 **설정 카드**가 나타난다. 요약이 맞으면 카드의 버튼(초안 작성, 검색 등)이나 보내기로 시작하고, 「바꾸기」로 옵션을 고친다. 시작한 설정은 대화에 남아 다시 열어도 보인다. |
| 같은 파일 §「Skill과 초안」 검색 문단 | "준비 칸에서" → "설정 카드에서" |
| 같은 파일 §「대화 목록」 | "요청마다 시작할 때의 설정 카드가 함께 저장됩니다" 한 줄 |
| 같은 파일(선택) | 새 디자인에서 입력창 위에 "남은 사용량 %"가 보인다는 한 줄. 사용량 설명 위치는 **확인 필요**(현재 chat.md에 사용량 바 설명이 없다) |
| `documentation/user-guide/evaluation.md`, `archive.md`, `courses.md`, `boards.md`, `docs.md` | Alter 언급은 "확인 후 반영" 수준이라 **수정 불필요**(grep 확인) |
| `documentation/api-reference/ai.md` | `POST /alter` 요청 `setup`(필드, 제한, 버림 규칙), 응답 `setup`, 메시지 조회 행 `setup` |
| `documentation/user-guide/settings.md` | 변경 없음 |

---

## 8. 위험 요소

| 위험 | 영향 | 대응 |
|------|------|------|
| **미병합 alter 스택과 충돌**: 약 30개 `origin/alter-*` 브랜치(끝은 `alter-feature-sweep`)가 `AlterPanel.tsx`를 +509~671행 바꿨다. 백엔드 `appendAlterTurn` 시그니처, `AlterMessage` 필드(`confirmation`, `scheduleProposal`), `runAlter`도 바꿨다. `test-frontend`에는 배포됐고 399에는 미병합이다. | 높음 | 로직과 마크업은 새 파일(`alterSetup.js`, `alterUi/*`)에 둔다. 기존 함수에는 인자 하나와 필드 하나만 더한다. 병합 때 다음을 확인한다: ① 스택에 추가된 `agent` 스킬이 설정 카드 스킬 목록에 들어갈지(기본: 넣지 않음) ② 서버 측 history 생성 코드가 `content`만 쓰는지 ③ `visibleSkillChips`와 독 변경 충돌 |
| classic 화면 변경 | 기존 사용자에게 보이는 변화 | 결정 1로 승인됨. classic 카드 스타일(§3.5.1)과 수동 8번으로 확인 |
| `canStartPrep` 리팩터링 회귀 | 보내기 버튼 활성 오류 | 진리표 테스트 |
| 개인정보가 `setup`에 들어감 | 학생 정보가 대화 기록에 중복 저장 | 클라이언트는 개수만 보내고, 서버는 키 허용 목록, 길이·크기 제한, 테스트 ⑨로 막는다 |
| `setup`이 LLM 문맥에 섞임 | 프롬프트 오염 | 사용자 메시지 하위 필드 + history는 `content`만 + 테스트 |
| 이전 서버와 새 클라이언트가 섞인 배포 | 다시 열면 카드 없음 | 응답에 `setup`이 없으면 화면 값을 유지한다. 서버를 먼저 배포한다 |
| 긴 설정(평가 학생 목록)이 대화 안에서 길어짐 | 결과가 밀려 올라감 | 결과 뒤에는 접힌 상태로 띄운다 |
| `AiUsageBar` 공유 | 보드 양식에도 % 표시 | 결정 6으로 승인됨 |
| 마이그레이션 | — | 없음 |

---

## 9. 결정 (2026-12-10 사용자 확인)

1. **설정 카드는 기존 스타일과 새 디자인 모두에 적용한다.** `designStyle` 분기는 두지 않는다. 입력창 위 독의 설정 영역은 두 스타일 모두에서 대화 속 카드로 바뀐다. classic 카드 스타일을 정의한다(§3.5.1). 타임라인, 브리핑 같은 세부 다듬기는 새 디자인 전용 SCSS로 둔다.
2. **설정 요약 카드는 서버에 저장한다.** 사용자 메시지에 `setup` 필드를 두고, 기존 `POST /api/ai/alter` 실행 안에서 서버가 정리해 저장한다. 새 엔드포인트와 마이그레이션은 없고, LLM history에서는 제외한다(§2).
3. **캐릭터는 기존 별 로고만 쓴다.** 눈 모양 얼굴(AlterAvatar)은 만들지 않는다. 별 상태 표시(`iconStarWorking`)를 다듬고 답변 상태(`iconStarAnswer`)를 더한다.
4. **「데이터 확대」는 컨텍스트 바에 그대로 둔다.**
5. **공용 카드 틀(AlterCard)만 지금 만든다.** 쓰기 확인·예약 제안 카드 통일은 alter 스택이 병합된 뒤 후속 작업(F7)으로 한다.
6. **사용량은 "남은 N%"를 크게, "N / M Alt"를 작게 보여 준다.** 막대는 쓴 양 기준이다. 보드 양식 AI 입력칸에도 같이 적용한다. 새 디자인 전용이며, 기존 스타일은 지금 표시를 유지한다.
7. **카드에 새로 들어가는 문구만 해요체로 쓴다.** 서버 답변 말투는 바꾸지 않는다.

---

## 10. 구현 중 결정 (2026-12-10, 문서화 시 기록)

계획과 달라진 점이다. 코드가 기준이다.

1. **결과 뒤 입력창은 질문(chat)으로 보낸다 (리뷰 수정).** §3.2는 "입력창 보내기는 지금과 같다"였지만, 이 설정의 결과가 이미 있으면 입력창 보내기는 결과에 대한 질문(`runSkill("chat", …)`, `askAboutResult`)이 된다. 다시 실행은 카드의 「다시 작성/다시 검색/다시 점검」으로만 한다. 판단은 `setupCard.ts`의 `composerAction()`(`none`/`send`/`startPrep`/`askChat`)이 하고, 결과 뒤 빈 입력은 `none`이라 Enter가 아무것도 하지 않는다. 입력창 안내 문구는 "결과에 대해 질문하세요 (다시 작성은 위 설정 카드에서)".
2. **`fillEmptyOnly` 표시 이름과 값을 바꿨다.** §2.7 예시의 `{ key: "scope", value: "빈 칸만" }` 대신, `scope`는 `미작성 행만`/`전체`, `fillEmptyOnly`는 label `빈 칸만`에 value `예` 또는 `아니요 · 종합 재작성`(평가)/`아니요 · 덮어쓰기 가능`(기록)/`아니요 · 덮어쓰기`(채점)를 쓴다. 응답 초안은 켜졌을 때만 `예`로 넣는다.
3. **백엔드에 선택지형 값 허용 목록이 생겼다.** `backend/src/services/alterSetup.js`의 `ALTER_SETUP_OPTION_VALUES`(`seasonScope`, `writeMode`, `scope`, `fillEmptyOnly`, `docType`, `formType`)에 없는 값은 그 option만 버린다. `*Count` 키는 숫자 문자열만 받는다. **프론트 `alterUi/setupCard.ts`의 `optionsFor`·`writeModeLabel`, `alterUi/draftUi.ts`의 문서·양식 종류 이름을 바꾸면 이 목록도 같이 바꿔야 한다.** 안 그러면 저장된 카드에서 그 항목이 조용히 빠진다. API 문서(`documentation/api-reference/ai.md`)의 허용값 표도 함께 고친다.
4. 카드 인사말은 §0의 "이렇게 준비했어요. 이대로 할까요?" 대신 `setupCardIntro()`의 "○○을 준비했어요. 설정이 맞으면 「주 버튼」을 눌러 주세요." / 검색 "학기 범위를 확인하고, 찾을 내용을 입력해 주세요." / 결과 뒤 "설정을 바꿔서 다시 해 볼까요?"를 쓴다. 「그냥 질문할게요」 보조 버튼은 넣었다(`selectSkill("chat")`).
