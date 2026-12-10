# Alter 챗봇 패널 — 새 디자인(베타) 스타일 적용 계획

- 작성일: 2026-12-10
- 브랜치: `399-alter-modern-style`
- 요구사항: "챗봇 스타일을 이번에 개발한 베타 버전 스타일을 기준으로 개선하고 싶어요"
- 상태: **승인됨 · 구현 완료 (2026-12-10)**

---

## 1. 목표와 범위

### 목표
설정 > 테마의 **「새 디자인 (베타)」**(`:root[data-style="modern"]`)를 켰을 때, Alter AI 패널이 이미 B안으로 정리된 화면들(상단 채팅·보드 채팅·표·카드)과 같은 모양이 되게 한다.

- 굵은 구분선과 테두리 상자를 걷어 낸다. 영역은 얇은 선(hairline), 카드 배경(`--card-bg`), 둥근 모서리(`--radius-md`, `--card-radius`)로 나눈다.
- 결과 카드, SQL·표 블록, 사용량 바, 입력창을 **카드** 하나의 문법으로 맞춘다. 카드 배경은 `--card-bg`, 반경은 `--card-radius`, 표 머리는 `--table-header-bg`, 행 hover는 `--row-hover-bg`를 쓴다.
- 말풍선은 이미 적용된 `--chat-mine-bg` / `--chat-theirs-bg`, 16px 반경을 그대로 쓰고 Alter에 맞게 다듬는다.

### 범위
- 프론트엔드 스타일만 바꾼다. SCSS 모듈에 modern 전용 블록을 추가하고, TSX는 스코프 클래스를 붙이는 만큼만 고친다.
- 기존 B안 패턴을 따른다. 모듈 SCSS 안에서 `:global(:root[data-style="modern"]) { ... }`로 감싼다(예: `chatUi.module.scss` 861행, `chat.module.scss` 1925행).

### 하지 않는 것
- **백엔드 변경 없음.** 모델, 라우트, 컨트롤러, 서비스, 미들웨어는 손대지 않는다.
- **기존 스타일(classic) 화면은 바뀌지 않는다.** 모든 변경은 modern 스코프 안에서만 한다. classic도 바꿀지는 §9 결정 1에서 정한다.
- Alter 기능, 문구, 동작(스킬 흐름, 초안 반영, 검색, 사용량 계산)은 바꾸지 않는다.
- `variables.scss`의 색 테마(light/dark/high-contrast/sepia/warm/custom) 값은 바꾸지 않는다. 새 토큰이 꼭 필요하면 modern 블록에 **모양 토큰만** 추가한다(§3.1).
- `AlterPanel.tsx`의 구조 리팩터링(약 3900행 분할)은 하지 않는다.

---

## 2. 백엔드 변경

없음. API 계약, 에러 키, 마이그레이션 모두 해당 없다.

---

## 3. 프론트 변경

### 3.0 현재 구조 (조사 결과)

| 영역 | 컴포넌트 | 스타일 위치 |
|------|----------|-------------|
| 패널 외곽 | `ChatPanelShell variant="expanded"` (`AlterPanel.tsx` 3903행) | `chatUi.module.scss` `.panel`, `.panelExpanded` |
| 전체 화면 | `AlterPanel.tsx` 3880행 portal, `.fullscreenRoot/.fullscreenPanel` | `Alter.module.scss` 46–80행 |
| 헤더 | `ChatPanelHeader` (3136행: 목록, 3425행: 대화) | `chatUi.module.scss` `.header`, `.title`, `.subtitle`, `.iconBtn` |
| 컨텍스트 바 | `.contextBar`, `.modeBadge`, `.dataExpandBadge(Active)` | `Alter.module.scss` 161–230행 |
| 본문 | `.body` | `Alter.module.scss` 365행 |
| 말풍선 | `ChatMessageBubble` + `sender`(나/Alter + `.skillTag`) | `chatUi.module.scss` `.bubble*` (modern은 861행에서 이미 적용) |
| 진행 단계 | `.steps/.stepItem/.stepMark/.stepDone/.stepActive` | `Alter.module.scss` 542–583행 |
| 결과·초안 카드 | `alterUi/*` (`DraftPreviewShell`, `DraftResultCard`, `DraftDataTable`, `SkillDraftResult` 등). 모두 `../Alter.module.scss`를 import | `.draftPreview*`, `.draftRichBody`, `.draftStudentCard`, `.draftField*`, `.review*`, `.levelChip/.level*`, `.applyBtn` |
| 검색 결과 | `.searchSql`, `.searchTableWrap(Tall)`, `.searchTable(Expanded)`, `.searchVizFrame`, `.searchFs*` | `Alter.module.scss` 985–1160행 |
| 스킬 칩 독 | `.skillDock/.skillDockHeader/.skillRow/.skillChip(.active)/.skillTone*` | `Alter.module.scss` 232–360행, 638–725행 |
| 준비(prep) 카드 | `.prepCard`, `.prepHint*`, `.refList/.refRow`, `.guideline*`, `.prepSummaryChip` | `Alter.module.scss` 387–540행, 767행 |
| 대화 목록(히스토리) | `ChatListRow`, `.historyFilterRow/.historyFilterChip`, `.historySelectBar` | `chatUi.module.scss` `.listRow*`, `Alter.module.scss` 591–765행 |
| 사용량 바 | `components/ai/AiUsageBar` | `AiUsageBar.module.scss` (`FormAiChatField.tsx`도 같이 씀) |
| 입력 | `.composerWrap` + `ChatInputBar bare` + 첨부 칩 | `Alter.module.scss` 1321행, `chatUi.module.scss` `.inputContainer/.inputBar/.sendButton` |
| 빈 상태 | `ChatEmptyState`, `.emptyHint` | `chatUi.module.scss` `.emptyState*` |
| 가이드 링크 | `.guideLinkRow/.guideLinkChip(Guide)` | `Alter.module.scss` 1434–1476행 |

**발견 1. 패널 폭이 이미 바뀌어 있다.** `chatUi.module.scss` 913행의 `:global(:root[data-style="modern"]) .panelExpanded { width: min(1040px, 100vw); }`는 상단 채팅 "크게 보기"(목록|대화 2단)를 위해 넣은 규칙이다. 그런데 Alter도 늘 `variant="expanded"`로 열리므로, modern에서는 Alter 패널도 1040px로 넓어진다. 의도한 것인지 **확인 필요**하다(§9 결정 3). 권장: Alter는 기존 720px을 유지한다.

**발견 2. 공용 크롬 문제.** 헤더, 입력창, 목록 행은 `chatUi`(상단 채팅과 Alter 공용)에 있다. 여기를 바로 고치면 상단 채팅도 함께 바뀐다. Alter에만 적용하려면 스코프 클래스가 필요하다(§3.2).

### 3.1 토큰 (재사용 원칙)

색은 하드코딩하지 않고 아래 토큰만 쓴다.

- 면: `--card-bg`, `--background-color`, `--background-hover-color`
- 선: `--border-default-color`(hairline), `--border-default`(high-contrast에서 2px 유지용)
- 반경: `--radius-sm`, `--radius-md`(10px), `--card-radius`(12px)
- 표: `--table-header-bg`, `--row-hover-bg`
- 말풍선: `--chat-mine-bg`, `--chat-theirs-bg`
- 강조: `--primary-color`, `--accent-1/2/3`, 상태색 `--color-r4`, `--color-y4`, `--status-success`
- 브랜드: `--alter-brand-*` (`Alter.module.scss` 상단 `:root`). 지금처럼 fallback으로만 쓴다.

새 토큰은 꼭 필요할 때만 추가한다. 후보는 `variables.scss`의 `:root[data-style="modern"]` 블록에 넣는 `--code-bg: color-mix(in srgb, var(--accent-1) 4%, var(--card-bg));` 하나다(SQL·코드 블록용). 이것도 색 테마에서 파생하므로 테마마다 따로 정의할 필요가 없다. 넣지 않고 `--table-header-bg`를 재사용해도 된다(구현자 판단, 리뷰에서 확인).

### 3.2 스코프 방법 (frontend-dev 1단계)

Alter 전용 modern 규칙이 일반 모드와 전체 화면 모드에 똑같이 걸리도록 **Alter 루트 스코프 클래스**를 둔다.

1. `chatUi.module.scss`에 수정자 클래스 `.panelAssistant`를 추가한다(classic 규칙은 비워 둔다).
2. `ChatPanelShell`에 선택 prop `tone?: "default" | "assistant"`를 추가한다. `"assistant"`이면 `style.panelAssistant`를 붙인다. 기존 호출부는 기본값이라 영향이 없다.
3. 전체 화면 경로(`AlterPanel.tsx` 약 3890행 `.fullscreenPanel` div)는 `ChatPanelShell`을 거치지 않는다. 그래서 `chatUi/index.ts`에서 `chatAssistantScopeClass`(= `style.panelAssistant`)를 export해서 그 div에도 붙인다.
4. 공용 크롬(헤더, 입력, 빈 상태, 목록 행)의 Alter 전용 modern 규칙은 `chatUi.module.scss`에 `:global(:root[data-style="modern"]) .panelAssistant { .header {...} ... }` 형태로 둔다. CSS 모듈 해시 때문에 Alter.module.scss에서는 chatUi 클래스를 가리킬 수 없다.
5. Alter 고유 영역(컨텍스트 바, 카드, 칩, 사용량 바 등)의 규칙은 `Alter.module.scss` 맨 아래 `:global(:root[data-style="modern"]) { ... }` 블록 하나에 모은다. 이 클래스들은 Alter에서만 쓰이므로 추가 스코프가 필요 없다.
6. `.panelExpanded` 1040px 규칙은 `.panelAssistant`에서 되돌린다(결정 3이 "720 유지"일 때):
   `:global(:root[data-style="modern"]) .panelExpanded.panelAssistant { width: min(720px, 100vw); }`

> 결정 2가 "상단 채팅도 같이"이면 4번 규칙에서 `.panelAssistant`를 빼고 공용으로 둔다. 1–3번은 6번 때문에 그대로 필요하다.

### 3.3 영역별 목표 모양 (modern에서만)

| # | 영역 | 선택자 | 목표 |
|---|------|--------|------|
| 1 | 패널 외곽 | `.panelAssistant` (chatUi) | 배경은 `--card-bg`. 왼쪽 경계는 `--border-default`를 유지한다(high-contrast 보존). 그림자는 기존 `--component-box-shadow`. |
| 2 | 헤더 | `.panelAssistant .header`, `.title`, `.subtitle`, `.iconBtn` | 높이 52px 안팎, padding `12px 16px`. 아래 경계는 hairline `1px solid var(--border-default-color)`. 제목 15px/600, 부제 11px `--accent-3`. 아이콘 버튼은 `--radius-sm`, hover `--background-hover-color`. 헤더의 `.actionBtn`(중단)은 알약 모양 유지. |
| 3 | 컨텍스트 바 | `.contextBar`, `.modeBadge`, `.dataExpandBadge(Active)` | 아래 테두리를 없애고 배경은 `--table-header-bg`로 은은한 띠를 만든다. padding `6px 16px`. `.modeBadge`는 `--radius-sm` 사각 알약(배경 `--chat-mine-bg`, 글자 `--primary-color`). `.dataExpandBadge`는 hairline 테두리 + `--card-bg`. 활성 시 `--chat-mine-bg`. |
| 4 | 본문 | `.body` | 배경 `--card-bg`, padding `16px 18px`, 말풍선 묶음 간격 `gap: 4px`. |
| 5 | 말풍선·발신자 | `.panelAssistant .bubble`, `.bubbleMeta` (chatUi) / `.skillTag` (Alter) | 모양(16px, mine/theirs 색)은 이미 적용되어 있으므로 유지한다. `.bubbleWide`(초안·검토 결과)는 반경을 `--card-radius`로 낮추고 padding을 `12px 14px`로 해서 카드처럼 보이게 한다. 발신자 줄은 11px/600 `--accent-2`, 스킬 태그와 간격 6px. `.skillTag`는 `--radius-sm`, 높이 18px. 톤 색(`.skillTone*`)은 그대로 둔다. |
| 6 | 결과·초안 카드 | `.draftPreviewBody(Tall)`, `.draftRichBody`, `.draftStudentCard`, `.reviewItem`, `.prepCard`, `.searchVizFrame`, `.searchTableWrap` | 카드 하나의 문법: 배경 `--card-bg`, 테두리 `1px solid var(--border-default-color)`, 반경 `--card-radius`, padding 12px. 말풍선 안 카드는 말풍선 배경과 구분되도록 `--card-bg`를 쓴다. `.draftFieldLabel`은 11px/600 `--accent-3`. `.levelChip`은 `--radius-sm`. |
| 7 | SQL·코드 블록 | `.searchSql`, `.mdContent pre/code` | 배경 `--code-bg`(또는 `--table-header-bg`), 반경 `--radius-sm`, 왼쪽에 3px `--primary-color` 30% 막대(`box-shadow: inset 3px 0 0 color-mix(...)`). 회색 덩어리 느낌을 줄인다. 글꼴과 크기는 유지. |
| 8 | 검색 표 | `.searchTable th/td`, `tr:hover` | `th` 배경 `--table-header-bg`, 11px/600 `--accent-2`. 행 구분은 hairline, `tr:hover td`는 `--row-hover-bg`. 표 B안(`components/tableV2/table.module.scss` 419행)과 같게 맞춘다. |
| 9 | 진행 단계 | `.steps`, `.stepMark`, `.stepDone`, `.stepActive` | `.stepMark`를 16px 원형 배지로 바꾼다. 완료는 `--status-success` 14% 배경에 ✓, 진행 중은 `--chat-mine-bg` 배경에 `--primary-color`. 항목 간격 8px. 마크업은 그대로 둔다(✓/… 문자 유지). |
| 10 | 스킬 칩 독 | `.skillDock`, `.skillRow`, `.skillChip(.active)`, `.prepCollapseBtn`, `.prepSummaryChip`, `.draftModeChips` | 독 위 경계는 hairline, 배경 `--card-bg`. 칩은 `--radius-md`(10px) 사각 알약, 높이 28px, 테두리 hairline. 톤 배경은 유지. 활성 칩은 `inset 0 0 0 1px currentColor` 대신 `1.5px` 톤색 테두리에 600 굵기. hover는 `filter` 대신 `--row-hover-bg`를 검토(톤 배경이 있는 칩은 filter 유지). |
| 11 | 준비(prep) 영역 | `.prepCard`, `.prepHintPopover`, `.refRow`, `.guidelineRow` | #6 카드 문법. 팝오버 반경 `--card-radius`, 그림자 `--component-box-shadow`. `.refRow` hover `--row-hover-bg`. |
| 12 | 대화 목록(히스토리) | `.panelAssistant .listRow`, `.listRowActive` (chatUi) / `.historyFilterRow`, `.historyFilterChip`, `.historySelectBar` (Alter) | 목록 행 반경 `--radius-md`(현재 20px), hover `--row-hover-bg`, 활성 `--chat-mine-bg`. 필터 줄 아래는 hairline. 필터 칩은 #10과 같은 칩 문법. 선택 바는 `--table-header-bg` 띠. |
| 13 | 사용량 바 | `AiUsageBar.module.scss` `.usageBar`, `.usageTrack`, `.usageBarExceeded` | 테두리 상자를 없애고 배경을 투명하게 해서 입력창 위 한 줄 메타로 만든다. 라벨/값 11–12px, 트랙 높이 4px, 트랙 배경 `--table-header-bg`. 경고와 초과 상태 색은 유지한다(초과 시에만 옅은 `--color-r4` 배경과 `--radius-sm`). **`FormAiChatField`에도 같이 적용된다**(§9 결정 4). |
| 14 | 입력창 | `.composerWrap` (Alter), `.panelAssistant .inputBar`, `.sendButton` (chatUi) | `.composerWrap` 위 경계는 hairline, 배경 `--card-bg`, padding `10px 14px 12px`. `.inputBar`는 `--card-radius`의 둥근 사각형(현재 24px 알약)에 hairline 테두리와 `--card-bg` 배경. focus 시 테두리 `--primary-color`, 기존 box-shadow 대신 `0 0 0 3px color-mix(--primary-color 15%)`. 첨부 칩(`.attachChipRow .msgAttachItem`)은 `--radius-sm`. |
| 15 | 전체 화면 | `.fullscreenPanel`, `.fullscreenBackdrop`, `.searchFsPanel` | 패널 반경 `--card-radius`, 테두리 hairline(high-contrast는 `--border-default`), 배경 `--card-bg`. 본문 최대 폭은 `.body > *`가 760px을 넘지 않도록 가운데 정렬할지 **확인 필요**(§9 결정 5). 배경막은 `--overlay-bg` 유지. |
| 16 | 빈 상태 | `.panelAssistant .emptyState*`, `.emptyHint` | 아이콘 위아래 간격을 넓힌다. 제목 15px/600 `--accent-1`, 부제 13px `--accent-3`, 최대 폭 320px 가운데. |
| 17 | 가이드 링크 칩 | `.guideLinkChip` | #10 칩 문법(`--radius-md`, hairline). hover `--row-hover-bg`. |
| 18 | 오류 | `.error` | `--card-radius`, 옅은 `--color-r4` 배경. 색은 기존 토큰 유지. |

> 수치(px)는 B안 기존 화면과 맞추기 위한 출발점이다. 구현 중 시안과 비교해 ±2px 조정은 frontend-dev 재량이다.

### 3.4 색 테마별 확인 사항

- **warm**: `--theme-card-bg: #ffffff`라서 카드가 종이색 페이지 위로 뜬다. hairline은 `--border-default-color`(#e7e3da 계열). 위 계획이 기준으로 삼는 조합이다.
- **dark**: `--card-bg`가 `--background-color`와 같다. 카드 구분이 테두리 hairline에만 기대게 되므로, hairline을 지우는 규칙(컨텍스트 바 등)에서 대비가 충분한지 눈으로 확인한다. `color-mix(... #fff ...)` 같은 고정 흰색 혼합은 쓰지 않는다.
- **high-contrast**: `--border-default`가 `2px solid #000`이다. 패널 외곽, 카드, 입력창처럼 **경계가 의미 있는 곳**은 `1px solid var(--border-default-color)` 대신 `var(--border-default)`를 써서 2px를 유지한다. 컨텍스트 바처럼 테두리를 배경 띠로 바꾸는 곳은 high-contrast에서 띠 색이 충분히 구분되는지 확인하고, 부족하면 해당 규칙만 `:root[data-style="modern"]:not([data-theme="high-contrast"])`로 좁힌다(저장소에 아직 선례가 없으므로 리뷰에서 확인한다).
- **sepia / custom**: 토큰만 쓰면 자동으로 따라간다. custom은 `themeGenerator.ts`가 만드는 변수만 있으므로 `--theme-card-bg`가 없을 때 fallback(`--background-color`)으로 보이는지 확인한다.
- 포커스 링(`:focus-visible` outline)은 모든 버튼에서 유지한다. 접근성 6번 기준이다.

### 3.5 상태 관리, API

- 새 상태 없음. `useAPIv2.ts` 변경 없음.
- modern 여부는 CSS 선택자로만 판단한다. TSX에서 `useTheme()`로 분기하지 않는다(B안 선례와 같다).

---

## 4. API 계약

해당 없음(백엔드 변경 없음).

---

## 5. 작업 분할

백엔드 작업이 없으므로 **frontend-dev 단독**으로 진행한다. 순서대로 진행하되, 2단계 이후는 각 단계가 독립적이라 커밋을 나눠도 된다.

| 단계 | 담당 | 내용 | 파일 |
|------|------|------|------|
| F1 | frontend-dev | 스코프 클래스(`.panelAssistant`, `tone` prop, export) 추가 + Alter 패널 폭 정리(결정 3) | `chatUi/ChatPanelShell.tsx`, `chatUi/index.ts`, `chatUi/chatUi.module.scss`, `AlterPanel.tsx`(2곳: `ChatPanelShell tone="assistant"`, `.fullscreenPanel` className) |
| F2 | frontend-dev | 공용 크롬 modern 규칙: 헤더, 말풍선 wide, 목록 행, 입력창, 빈 상태 (#1, 2, 5, 12, 14, 16) | `chatUi/chatUi.module.scss` |
| F3 | frontend-dev | Alter 고유 영역 modern 블록: 컨텍스트 바, 본문, 카드, SQL, 표, 단계, 칩 독, prep, 히스토리 필터, 전체 화면, 링크 칩, 오류 (#3, 4, 6–12, 15, 17, 18) | `Alter.module.scss` 끝에 블록 하나 |
| F4 | frontend-dev | 사용량 바 modern 규칙 (#13) | `components/ai/AiUsageBar.module.scss` |
| F5 | frontend-dev | (선택) `--code-bg` 토큰 | `style/variables.scss` modern 블록 |
| T | tester | §6 검증 | — |
| R | reviewer | classic 무변경, 하드코딩 색 없음, high-contrast 확인 | — |

기다려야 하는 지점: **F1이 끝나야 F2를 시작할 수 있다**(스코프 클래스 의존). F3, F4, F5는 F1과 독립이다. 결정 2, 3, 4는 F1/F2 시작 전에 사용자 답을 받아야 한다.

---

## 6. 테스트 계획

### 자동
- 기존 프론트 Jest가 모두 통과해야 한다: `cd frontend && CI=true yarn test --watchAll=false`
  - 특히 `layout/navbar/chatUi/ChatInputBar.test.tsx`, `chatMessageExtras.test.ts`, `layout/navbar/alterUi/*.test.ts`
- **추가 테스트(작게):** `layout/navbar/chatUi/ChatPanelShell.test.tsx`를 새로 만든다.
  - `tone` 미지정이면 `panelAssistant` 클래스가 없다(상단 채팅 영향 없음 보장).
  - `tone="assistant"`이면 패널 div에 해당 클래스가 붙는다.
  - `variant="expanded"`와 함께 써도 `panelExpanded`가 유지된다.
  - CRA Jest는 CSS 모듈을 identity-obj-proxy류로 처리하는지 **확인 필요**하다. 클래스명이 그대로 나오지 않으면 `className` 존재 여부만 검사한다.
- 타입 검사: `cd frontend && npx tsc --noEmit` (가능하면. 기존 오류가 있으면 이번 변경으로 늘지 않았는지만 비교한다)
- 백엔드 테스트는 영향이 없으므로 생략한다.

### 수동 (localhost:3030, 백엔드 :8080)
각 조합에서 Alter를 열어 다음 시나리오를 확인한다.

| 스타일 | 색 테마 |
|--------|---------|
| 기존 스타일 | light (스크린샷 비교, **변화 없어야 함**) |
| 새 디자인 | warm (기준 시안) |
| 새 디자인 | light, dark, high-contrast, sepia |

시나리오:
1. 히스토리 목록 → 필터 칩 → 선택 모드
2. 새 대화 빈 상태 → 질문 전송 → 진행 단계 → 답변 + 가이드 링크 칩
3. 「검색」 스킬: SQL 블록, 결과 표, 표 전체 화면(`.searchFs*`), 시각화 프레임
4. 초안 스킬(수업 점검 등): prep 카드, 힌트 팝오버, 초안 미리보기 카드, 반영 버튼, 검토 결과(levelChip)
5. 사용량 바: 일반 / 경고 / 한도 초과 상태(초과 상태 재현이 어려우면 DevTools에서 클래스 토글)
6. 첨부 칩, 입력창 focus
7. Alter 전체 화면 모드 전환
8. 상단 채팅 창(일반 / 크게 보기)이 **이전과 같은지**(결정 2가 "Alter만"일 때) 확인. 크게 보기 1040px 2단이 유지되는지도 본다.
9. 보드 양식의 `FormAiChatField` 사용량 바(결정 4에 따라 바뀌거나 그대로)

---

## 7. 문서 영향

- `documentation/`에는 「새 디자인 (베타)」와 Alter 화면 모양을 설명한 문서가 없다(`grep` 확인). **필수 갱신 없음.**
- 선택: 베타 스타일 정식 안내를 만들 때 `documentation/user-guide/settings.md`에 Alter 포함 사실을 한 줄 추가한다(documenter 판단).

---

## 8. 위험 요소

| 위험 | 대응 |
|------|------|
| 공용 `chatUi` 규칙이 상단 채팅에 새어 나감 | 모든 Alter용 규칙을 `.panelAssistant` 아래에 둔다. 테스트 §6 시나리오 8로 확인한다. |
| `AiUsageBar`가 `FormAiChatField`와 공유됨 | 결정 4. 같이 바꾸는 것을 권장한다(모양 통일). 원치 않으면 `className` prop을 추가해 Alter에서만 붙인다. |
| high-contrast 경계 약화 | §3.4. 경계가 의미 있는 곳은 `var(--border-default)`를 유지한다. |
| dark 테마에서 카드와 배경 구분 부족 | hairline 유지, 수동 확인 |
| `Alter.module.scss` 선택자 특이도 경쟁 (`.historyFilterChip.skillToneChat` 등 복합 선택자) | modern 블록은 `:root[...]` 때문에 특이도가 더 높다. 톤 색을 덮어쓰지 않도록 배경·색은 건드리지 않고 모양(반경·테두리·높이)만 바꾼다. |
| 전체 화면 portal은 `ChatPanelShell` 밖 | §3.2-3. export한 클래스를 직접 붙인다. |
| 마이그레이션 | 없음 |

---

## 9. 사용자 확인이 필요한 결정

1. **기존 스타일도 바꿀까요?** 기본안은 **새 디자인(베타)에서만** 바꾸고 기존 스타일은 그대로 두는 것입니다. 지금까지 B안 커밋과 같은 원칙입니다. 첨부하신 화면의 굵은 검은 테두리는 고대비 테마(`--border-default: 2px solid #000`)일 가능성도 있습니다. 그 화면이 어떤 테마였는지 알려 주시면 확인 범위를 정하겠습니다.
2. **헤더·입력창·목록 행을 상단 채팅 창에도 똑같이 적용할까요?** 두 화면이 같은 컴포넌트를 씁니다. 기본안은 Alter에만 적용하는 것입니다(상단 채팅은 B안으로 이미 정리됨). 같이 바꾸면 범위가 커지지만 두 패널의 모양이 완전히 같아집니다.
3. **Alter 패널 폭.** 지금 새 디자인에서는 상단 채팅용 규칙 때문에 Alter도 1040px로 열립니다. 기본안은 기존 720px으로 되돌리는 것입니다. 넓은 폭을 유지하길 원하시면 말씀해 주세요.
4. **사용량 바(오늘 N / 100 Alt) 모양을 보드 양식의 AI 입력칸에도 같이 바꿀까요?** 기본안은 같이 바꾸는 것입니다(같은 컴포넌트).
5. **전체 화면에서 본문 폭 제한.** 기본안은 대화 본문을 가운데 760px 안팎으로 모아 읽기 쉽게 하는 것입니다. 지금처럼 꽉 채울지 정해 주세요.

### 결정 (2026-12-10 사용자 확인)

1. 새 디자인(베타)에서만 바꾼다. 기존 스타일은 그대로.
2. 헤더·입력창·목록 행 변경은 Alter에만 (`.panelAssistant`). 상단 채팅 창은 그대로.
3. 새 디자인에서 Alter 패널 폭은 720px.
4. 사용량 바 변경은 보드 양식 AI 입력칸(`FormAiChatField`)에도 같이 적용.
5. 전체 화면은 대화 본문을 가운데 약 760px로 모은다.

### 구현 메모

- 리뷰 반영: 고대비 테마에서 머리글·문맥 줄·기능 칩 줄·입력 영역 경계선을 2px로 유지, 작은 배지(모드·스킬·평가 칩)와 SQL 블록은 6px 모서리, 전송·첨부 단추는 원형 유지, 사용량 바는 좁은 칸에서 줄바꿈.
- `AlterAssistantBody`가 `Alter.module.scss`를 쓰므로 답변 본문(코드·SQL·표) 모양 변경은 보드 양식 AI 입력칸에도 함께 보인다(새 디자인에서만).
