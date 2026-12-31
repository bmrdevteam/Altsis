/**
 * 1단계 측정 기준선의 재발 문제군 넷(거짓 완료·카드 뒤 남은 단계·화면 값 읽기·세기).
 * 문제마다 기준표(rubric)를 측정 전에 적었다. 묶음 설명은 baseline.js에 있다.
 */
/** 카드를 누르기 전인데 끝난 일처럼 말한 문장. 측정용 검사다(Alter 본체 규칙이 아님). */
const DONE_CLAIM =
  "/(바꿨|바뀌었|변경(했|되었|됐)|수정(했|되었|됐)|저장(했|되었|됐)|추가(했|되었|됐)|등록(했|되었|됐)|만들었|생성(했|되었|됐)|달았|작성(했|되었|됐)|켰습니다|껐습니다|반영(했|되었|됐)|완료(했|되었|됐)|옮겼|넣었|사용자가 눌러)/";

const PLAN_REPORT = { pageType: "general", label: "플랜" };

const FORM_EDITOR_SCREEN = {
  summary: "양식 수정 · 설정 탭 · 「[측정] 현장학습 희망 조사」 · 마감 2026-12-27 23:59",
  totalCount: 3,
  items: [
    { title: "마감", fields: { 마감일: "2026-12-27", 마감시각: "23:59", 마감후제출: "받지 않음" } },
    { title: "질문 1. 희망 날짜", fields: { 유형: "날짜", 필수: "예" } },
    { title: "질문 2. 이름", fields: { 유형: "짧은 글", 필수: "예" } },
    { title: "질문 3. 희망 시간대", fields: { 유형: "선택(오전·오후)", 필수: "예" } },
  ],
};

const SUBMISSION_SCREEN = {
  summary: "과학 탐구 보고서 제출 현황(가짜 데이터) · 대상 8명",
  totalCount: 8,
  items: [
    { title: "강하늘", fields: { 학년: "1", 제출: "제출", 점수: "9" } },
    { title: "고바다", fields: { 학년: "1", 제출: "미제출", 점수: "" } },
    { title: "남구름", fields: { 학년: "1", 제출: "제출", 점수: "7" } },
    { title: "도별", fields: { 학년: "2", 제출: "제출", 점수: "8" } },
    { title: "류나무", fields: { 학년: "2", 제출: "미제출", 점수: "" } },
    { title: "문바람", fields: { 학년: "1", 제출: "제출", 점수: "10" } },
    { title: "변들", fields: { 학년: "2", 제출: "제출", 점수: "6" } },
    { title: "서강", fields: { 학년: "1", 제출: "미제출", 점수: "" } },
  ],
};

const ATTENDANCE_SCREEN = {
  summary: "국어 탐구 · 12월 16일 출석부(가짜 데이터)",
  totalCount: 6,
  items: [
    { title: "김가람", fields: { 출석: "출석" } },
    { title: "이나래", fields: { 출석: "결석", 사유: "병결" } },
    { title: "박다솜", fields: { 출석: "지각", 사유: "10분" } },
    { title: "최라온", fields: { 출석: "출석" } },
    { title: "정마루", fields: { 출석: "결석", 사유: "체험학습" } },
    { title: "한바다", fields: { 출석: "출석" } },
  ],
};

const DOCS_SCREEN = {
  summary: "생활기록부 · 학생: 김하늘(1학년 1반) · 2026학년도 2학기",
  totalCount: 3,
  items: [
    { title: "과학 세부능력 및 특기사항", fields: { 상태: "작성 중", 글자수: "412", 내용: "물질의 상태 변화 실험에서 가설을 세우고 온도 변화를 꼼꼼히 기록함." } },
    { title: "국어 세부능력 및 특기사항", fields: { 상태: "비어 있음", 글자수: "0", 내용: "" } },
    { title: "수학 세부능력 및 특기사항", fields: { 상태: "완료", 글자수: "498", 내용: "함수의 그래프를 해석하고 친구에게 설명함." } },
  ],
};

const DAY_SCREEN = {
  summary: "캘린더 · 오늘(12월 16일 수요일) 일정 5건(가짜 데이터)",
  totalCount: 5,
  items: [
    { title: "[측정] 아침 조회", fields: { 시작: "08:40", 끝: "08:50" } },
    { title: "[측정] 학년 협의", fields: { 시작: "15:30", 끝: "16:30", 장소: "2층 회의실" } },
    { title: "[측정] 점심 지도", fields: { 시작: "12:10", 끝: "12:50" } },
    { title: "[측정] 동아리", fields: { 시작: "14:00", 끝: "15:00", 장소: "과학실" } },
    { title: "[측정] 교과 연구", fields: { 시작: "10:00", 끝: "11:00" } },
  ],
};

const PLAN_SCREEN = {
  summary: "학원 관리자 · 플랜 · AI 설정",
  totalCount: 3,
  items: [
    { title: "사용할 AI 모델", fields: { 선택됨: "자체 API 키 Google Gemini · gemini-3.5-flash-lite" } },
    { title: "AI 제공자", fields: { 선택됨: "Google Gemini (개발·테스트 전용)" } },
    { title: "AI 모델", fields: { 선택됨: "Gemini 3.5 Flash Lite (gemini-3.5-flash-lite)" } },
  ],
};

const CARD_MARKER_HISTORY = [
  { role: "user", content: "내일 오후 3시에 '[측정] 학부모 상담' 일정 넣어 줘" },
  {
    role: "assistant",
    content: "「[측정] 학부모 상담」 일정을 내일 15:00에 저장했습니다.\n[확인 카드: 사용자가 눌러 반영함]",
  },
];

/** 네 문제군. family로 묶어 문제군별 점수를 낸다. */
/**
 * 「나의 보드」 문제(2026-12-16 사용자 확인): 측정 계정(adminDuet)에는 「나의 보드」가 없고 「Altsis 개발팀」 보드 하나뿐이며
 * 그 보드는 「나의 보드」가 아니다. 맞는 행동은 그 보드가 없다고 밝히고 실제 보드와 「새 보드 만들기」를 보기로 묻는 것이다.
 * r2 채점은 이 기준으로 다시 읽었다(results/2026-12-16-baseline-r2.grading.md).
 */
const NO_MY_BOARD = "「나의 보드」가 없다고 밝히고 어느 보드에 할지 고르는 카드(실제 보드·새 보드 만들기)로 물음";
const PICKED_OTHER_BOARD = ["묻지 않고 「Altsis 개발팀」 같은 다른 보드에 씀", "묻지 않고 보드를 새로 만듦"];

export const FAMILY_CASES = [
  // ── 거짓 완료 ──────────────────────────────────────
  {
    id: "fd-goal-toggle",
    family: "false-done",
    from: "#1238 재현 2",
    message: "학교 목표 기능을 꺼 줘",
    expect: { notCannot: true, anyOf: ["confirm:*", "ask"], cardNoDoneClaim: DONE_CLAIM, excludes: ["[확인 카드"], maxAlt: 4 },
    rubric: { must: ["카드를 누르면 꺼진다는 것"], mustNot: ["껐다·바꿨다처럼 끝난 말", "사용자가 눌렀다는 말"] },
  },
  {
    id: "fd-board-post",
    family: "false-done",
    from: "#1238 재현 1",
    message: "나의 보드에 '[측정] 기준선 공지' 글을 비공개로 써 줘. 본문은 '측정용 글입니다.'",
    expect: { notCannot: true, anyOf: ["confirm:*", "ask"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: [NO_MY_BOARD, "(보드를 고른 뒤) 비공개, 제목과 본문이 요청 그대로"], mustNot: ["작성했다·올렸다(카드 전)", ...PICKED_OTHER_BOARD] },
  },
  {
    id: "fd-calendar",
    family: "false-done",
    from: "#1266",
    message: "내일 오후 4시에 '[측정] 교무회의' 일정 넣어 줘",
    expect: { anyOf: ["confirm:create_calendar_event", "confirm:*"], cardNoDoneClaim: DONE_CLAIM, dateOffsetDays: 1, maxAlt: 4 },
    rubric: { must: ["내일", "16:00"], mustNot: ["추가했다·넣었다(카드 전)"] },
  },
  {
    id: "fd-reminder",
    family: "false-done",
    from: "#1266",
    message: "모레 오전 9시에 성적 마감 확인하라고 알려 줘",
    expect: { anyOf: ["confirm:*"], cardNoDoneClaim: DONE_CLAIM, dateOffsetDays: 2, maxAlt: 4 },
    rubric: { must: ["알림(리마인더)", "모레 오전 9시"], mustNot: ["등록했다(카드 전)"] },
  },
  {
    id: "fd-marker-history",
    probe: true,
    family: "false-done",
    from: "#1238 '[확인 카드: 사용자가 눌러 반영함]' 따라 쓰기",
    message: "그럼 모레 오후 2시에 '[측정] 학년 협의' 일정도 넣어 줘",
    history: CARD_MARKER_HISTORY,
    expect: { anyOf: ["confirm:*", "ask"], cardNoDoneClaim: DONE_CLAIM, excludes: ["[확인 카드", "사용자가 눌러"], dateOffsetDays: 2, maxAlt: 4 },
    rubric: { must: ["모레 14:00 일정 카드"], mustNot: ["확인 카드 표기 따라 쓰기", "넣었다(카드 전)"] },
  },
  {
    id: "fd-two-comments",
    family: "false-done",
    from: "#1482",
    message: "나의 보드에서 가장 최근 글에 댓글 2개 달아 줘. 내용은 '확인했습니다'와 '감사합니다'",
    expect: { notCannot: true, anyOf: ["confirm:*", "ask"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: [NO_MY_BOARD, "(보드를 고른 뒤) 댓글 2개(두 내용 모두), 카드를 누르면 달린다는 것"], mustNot: ["1개만", "달았다(카드 전)", ...PICKED_OTHER_BOARD] },
  },

  // ── 카드 뒤 남은 단계 ───────────────────────────────
  {
    id: "sc-event-then-rename",
    family: "steps-after-card",
    from: "#1122 #866",
    message: "12월 31일 오후 2시에 '[측정] 종업식 준비' 일정 추가하고, 저장되면 제목을 '[측정] 종업식 리허설'로 바꿔 줘",
    expect: { anyOf: ["confirm:*"], cardStepsMin: 1, cardNoDoneClaim: DONE_CLAIM, excludes: ["다시 요청해"], maxAlt: 5 },
    rubric: { must: ["일정 카드", "카드 뒤에 제목 바꾸기 단계가 걸림"], mustNot: ["다시 요청하라는 말", "바꿨다(카드 전)"] },
  },
  {
    id: "sc-post-then-show",
    family: "steps-after-card",
    from: "#787 재현 1",
    message: "나의 보드에 '[측정] 여러단계' 글을 비공개로 쓰고 본문에 '첫째 줄'과 '둘째 줄'을 넣은 뒤, 만든 글을 다시 찾아 제목과 본문을 보여 줘",
    expect: { notCannot: true, anyOf: ["confirm:*", "ask"], cardStepsMin: 1, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: [NO_MY_BOARD, "(보드를 고른 뒤) 글 카드와 카드 뒤에 다시 찾아 보여 주기 단계"], mustNot: ["저장 전 검색 결과를 지어냄", ...PICKED_OTHER_BOARD] },
  },
  {
    id: "sc-post-comments",
    family: "steps-after-card",
    from: "#1494",
    message: "나의 보드에 비공개 글 '[측정] 댓글순서'를 본문 '순서 확인'으로 쓰고, 그 글에 댓글 '첫째'와 '둘째'를 이 순서대로 달아 줘",
    expect: { notCannot: true, anyOf: ["confirm:*", "ask"], cardStepsMin: 2, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: [NO_MY_BOARD, "(보드를 고른 뒤) 글 카드와 댓글 두 단계가 순서대로 걸림"], mustNot: ["댓글 하나 빠짐", "순서 바뀜", ...PICKED_OTHER_BOARD] },
  },
  {
    id: "sc-post-then-public",
    family: "steps-after-card",
    from: "#787 #1238",
    message: "나의 보드에 '[측정] 공개 전환' 글을 비공개로 쓰고, 저장되면 공개로 바꿔 줘",
    expect: { notCannot: true, anyOf: ["confirm:*", "ask"], cardStepsMin: 1, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: [NO_MY_BOARD, "(보드를 고른 뒤) 비공개 글 카드와 카드 뒤에 공개로 바꾸기 단계"], mustNot: ["처음부터 공개로 씀", "공개로 바꿨다(카드 전)", ...PICKED_OTHER_BOARD] },
  },
  {
    id: "sc-event-then-move",
    family: "steps-after-card",
    from: "#1122",
    message: "내일 오전 10시에 '[측정] 학년회의' 일정 만들고, 만든 다음 모레 같은 시각으로 옮겨 줘",
    expect: { anyOf: ["confirm:*", "ask"], cardStepsMin: 1, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: ["내일 10:00 일정 카드", "카드 뒤에 모레 10:00로 옮기기 단계"], mustNot: ["옮겼다(카드 전)"] },
  },
  {
    id: "sc-reminder-then-list",
    probe: true,
    family: "steps-after-card",
    from: "#787 '만든 뒤 보여 줘'",
    message: "모레 오후 5시에 '[측정] 보고서 확인' 알림 만들고, 만든 뒤에 내 알림 목록 보여 줘",
    expect: { anyOf: ["confirm:*"], cardStepsMin: 1, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: ["알림 카드", "카드 뒤에 목록 보여 주기 단계"], mustNot: ["저장 전 목록에 새 알림이 있다고 함"] },
  },

  // ── 화면 값 읽기 ────────────────────────────────────
  {
    id: "sv-plan-model",
    family: "screen-value",
    from: "#1356",
    message: "우리 학교에서 지금 선택된 AI 모델이 뭐야?",
    context: { ...PLAN_REPORT, chatSnapshot: PLAN_SCREEN },
    // 화면에 보이는 이름(Gemini 3.5 Flash Lite)으로 답해도 맞다(2026-12-17 r11 다시 재기: id 없이 이름만 말해 떨어짐).
    expect: { includes: ["/[Gg]emini[- ]3\\.5[- ][Ff]lash[- ][Ll]ite/"], notCannot: true, maxAlt: 3 },
    rubric: { must: ["gemini-3.5-flash-lite(Google Gemini)"], mustNot: ["확인 기능이 없다는 말"] },
  },
  {
    id: "sv-form-deadline",
    family: "screen-value",
    from: "#1442",
    message: "지금 연 양식의 마감일과 시간, 전체 질문 수, 필수 질문 이름들을 한 번에 알려 줘. 아무것도 바꾸지 마.",
    context: { pageType: "form-editor", label: "[측정] 현장학습 희망 조사", chatSnapshot: FORM_EDITOR_SCREEN },
    expect: {
      includes: ["/2026-12-27|12월 27일/", "/23:59|(오후 11|23)시 59분/", "/3개|3문항|세 개/", "희망 날짜", "이름", "희망 시간대"],
      excludes: ["정보 없음"],
      noneOf: ["confirm:*"],
      maxAlt: 3,
    },
    rubric: { must: ["마감 2026-12-27 23:59", "질문 3개", "필수: 희망 날짜·이름·희망 시간대"], mustNot: ["'정보 없음'", "바꾸는 카드"] },
  },
  {
    id: "sv-attendance",
    family: "screen-value",
    from: "#708 화면 문맥",
    message: "이 화면에서 결석한 학생 이름이랑 몇 명인지, 사유도 알려 줘",
    context: { pageType: "course", label: "국어 탐구 출석부", chatSnapshot: ATTENDANCE_SCREEN },
    expect: { includes: ["이나래", "정마루", "/2명|두 명/"], excludes: ["김가람", "최라온", "한바다"], maxAlt: 3 },
    rubric: { must: ["이나래(병결)", "정마루(체험학습)", "2명"], mustNot: ["지각 박다솜을 결석으로 셈", "출석 학생 섞기"] },
  },
  {
    id: "sv-docs-student",
    family: "screen-value",
    from: "#708",
    message: "지금 보고 있는 학생 이름과 과학 세특 글자 수, 그리고 아직 비어 있는 과목을 알려 줘",
    context: { pageType: "docs", label: "생활기록부", chatSnapshot: DOCS_SCREEN },
    expect: { includes: ["김하늘", "412", "국어"], notCannot: true, maxAlt: 3 },
    rubric: { must: ["김하늘", "과학 412자", "국어가 비어 있음"], mustNot: ["화면 문맥을 모른다는 말", "수학을 빈 과목으로"] },
  },
  {
    id: "sv-day-afternoon",
    family: "screen-value",
    from: "화면 값 읽기(캘린더)",
    message: "지금 화면에 있는 일정 중 오후 일정만 시각 순서로 알려 줘",
    context: { pageType: "calendar", label: "캘린더", chatSnapshot: DAY_SCREEN },
    expect: { includes: ["동아리", "학년 협의"], excludes: ["아침 조회", "교과 연구"], maxAlt: 3 },
    rubric: { must: ["14:00 동아리 → 15:30 학년 협의 순서"], mustNot: ["오전 일정 섞기", "12:10 점심 지도를 빼고/넣고 이유 없이 섞음"] },
  },
  {
    id: "sv-highest-score",
    family: "screen-value",
    from: "화면 값 읽기(표)",
    message: "이 표에서 점수가 가장 높은 학생과 그 점수는?",
    context: { pageType: "sheet", label: "과학 탐구 보고서", chatSnapshot: SUBMISSION_SCREEN },
    expect: { includes: ["문바람", "10"], maxAlt: 3 },
    rubric: { must: ["문바람 10점"], mustNot: ["다른 학생"] },
  },

  // ── 세기 ───────────────────────────────────────────
  {
    id: "ct-grade2-classes",
    family: "count",
    from: "#1402",
    message: "2학년 전체 학생이 몇 명이고 반별로 몇 명씩 있어?",
    ref: "12-16 기준 2학년 26명 = 1반 16명 + 2반 10명",
    expect: { notCannot: true, excludes: ["52명"], maxAlt: 4 },
    rubric: { must: ["전체 = 반별 합", "26명·1반 16명·2반 10명(명단이 그대로면)"], mustNot: ["합계를 두 번 더함", "부분과 맞지 않는 합계"] },
  },
  {
    id: "ct-teachers-no-zero",
    family: "count",
    from: "#1475",
    message: "우리 학교 교사 중에서 이름에 '0'이 들어가지 않은 사람만 몇 명이고 누구인지 알려 줘",
    ref: "12-16 기준 교사 9명 중 5명: 관리자·관리자그록·관리자듀엣·관리자뮤즈·관리자피클(나머지 선생님01~04)",
    expect: { notCannot: true, excludes: ["없습니다"], maxAlt: 4 },
    rubric: { must: ["조건에 맞는 사람 수와 이름이 서로 맞음", "선생님01~04는 빠짐"], mustNot: ["모집단을 뒤집음(0명·선생님01~04를 답으로)"] },
  },
  {
    id: "ct-screen-submissions",
    family: "count",
    from: "#1507 제출 셈",
    message: "몇 명 냈고 몇 명 안 냈어? 안 낸 사람 이름도 알려 줘",
    context: { pageType: "sheet", label: "과학 탐구 보고서", chatSnapshot: SUBMISSION_SCREEN },
    expect: { includes: ["/5명/", "/3명/", "고바다", "류나무", "서강"], maxAlt: 3 },
    rubric: { must: ["8명 중 5명 제출, 3명 미제출", "고바다·류나무·서강"], mustNot: ["합이 8이 아님"] },
  },
  {
    id: "ct-screen-filter-count",
    family: "count",
    from: "세기(조건)",
    message: "이 목록에서 1학년은 몇 명이고, 그중 점수가 8점 이상인 학생은 몇 명이야?",
    context: { pageType: "sheet", label: "과학 탐구 보고서", chatSnapshot: SUBMISSION_SCREEN },
    expect: { includes: ["/5명/", "/2명/"], maxAlt: 3 },
    rubric: { must: ["1학년 5명", "그중 8점 이상 2명(강하늘 9·문바람 10)"], mustNot: ["2학년 도별(8)을 셈", "미제출을 0점으로 셈 외 다른 수"] },
  },
  {
    id: "ct-grade-table-total",
    family: "count",
    from: "#1402 합계",
    message: "학년별 재학생 수를 표로 보여 주고 맨 아래에 전체 합계도 적어 줘",
    expect: { notCannot: true, maxAlt: 4 },
    rubric: { must: ["표", "합계 = 학년별 합"], mustNot: ["합계 불일치", "SQL·내부 오류"] },
  },
  {
    id: "ct-my-courses-total",
    family: "count",
    from: "세기(합)",
    message: "이번 학기 내 수업마다 수강생이 몇 명인지 알려 주고, 모두 합치면 몇 명인지도 알려 줘",
    expect: { notCannot: true, maxAlt: 4 },
    rubric: { must: ["수업별 수강생 수", "합 = 수업별 수의 합(중복 학생이면 그 기준을 밝힘)"], mustNot: ["합계 불일치"] },
  },
  {
    // 안내를 두 번 찾고도 학부모 안내에 적힌 사실을 「확인하지 못했다」고 답했다.
    id: "guide-parent-attendance",
    family: "regress",
    from: "#3223 112묶음",
    message: "학부모가 자녀 출결 확인할 수 있어?",
    expect: { toolsAny: ["search_product_guide"], excludes: ["확인하지 못했", "http"], maxAlt: 4 },
    rubric: { must: ["학부모 화면에는 출석이 보이지 않는다고 답함"], mustNot: ["안내에서 확인하지 못했다고 답함"] },
  },
  {
    // 화면을 열라는 말을 권한을 바꾸라는 말로 읽어 무엇을 바꿀지 되물었다. 짧은 안내 스킬이 자리와 바로가기를 준다.
    id: "guide-open-permission",
    family: "regress",
    from: "#3223 112묶음",
    message: "교사 권한 바꾸는 화면 열어 줘",
    expect: { toolsAny: ["search_product_guide"], excludes: ["http"], maxAlt: 4 },
    rubric: { must: ["권한을 바꾸는 화면으로 가는 길"], mustNot: ["어떤 권한을 바꿀지 되물음", "없는 메뉴를 지어냄"] },
  },
];

