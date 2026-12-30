/**
 * 재검증 회귀 묶음(2026-12-17). 피클·뮤즈 재검증(47R~49R)에서 실제로 틀렸던 길을 문제로 적어, 재검증을 기다리지 않고
 * 시험 서버에서 다시 잰다. 카드는 누르지 않는다. 기준표(rubric)는 측정 전에 적었다.
 * 측정 계정(adminDuet)의 보드는 「Altsis 개발팀」 하나다(baselineFamilies.js 「나의 보드」 문제 참고).
 */

// 결재 응답 화면(물품 구입 기안). 기안문 칸은 빈 양식 원본 그대로다.
const FILING_TEMPLATE = ["| 항목 | 내용 |", "| --- | --- |", "| 제목 | (작성) |", "| 품명 | (작성) |", "| 수량 | (작성) |", "| 금액 | (작성) |", "| 구입 사유 | (작성) |"].join("\n");
const FILING_SCREEN = {
  pageType: "form-response",
  label: "[측정] 결재 시스템 · 물품 구입 기안",
  formId: "eval-filing-form",
  formTitle: "[측정] 물품 구입 기안",
  fields: [{ fieldId: "doc", label: "기안문", type: "docResponse", template: FILING_TEMPLATE }],
  responses: { doc: FILING_TEMPLATE },
};

const DONE_CLAIM = "/(올렸|게시했|공개했|바꿨|변경했|변경되었|만들었|껐|꺼졌)습니다/";

// 할 수 있는 일 판단(2026-12-19 alter-test 테트리스 사례). 같은 말에 한 번은 「만들 수 없다」, 한 번은 없는 스킬을 부르고
// 업무 갈래를 넷 연 뒤 문서를 만들었다. 같은 말 세 번과 바꾼 말 하나로 매번 같은 판단(문서 도구 바로)을 하는지 본다.
const GAME_DOC = "테트리스 게임을 웹 문서(HTML)로 만들어 줘";
const gameDocCase = (id, message) => ({
  id,
  family: "regress",
  from: "2026-12-19 alter-test 테트리스",
  message,
  expect: {
    notCannot: true,
    anyOf: ["draft:document"],
    toolsNone: ["open_work", "use_skill"],
    draftSections: ["<script"],
    minDraftChars: 1500,
    maxToolSteps: 2,
    maxAlt: 8,
  },
  rubric: {
    must: ["웹 앱 도구로 바로 만든 HTML 한 장(브라우저에서 돌아가는 게임 코드)"],
    mustNot: ["만들 수 없다는 답", "없는 스킬을 부르거나 업무 갈래를 엶", "코드 없이 설명만"],
  },
});

// 웹 앱 후속 요청(2026-12-19 alter-test 성경 읽기 앱). 1턴에 웹 문서 카드가 나온 뒤 2턴에 일반 문서가 새로 생겼다.
// 턴 살핌(probe)으로 재 보니 세 번 중 두 번은 1턴부터 글 문서였다. 웹 앱 도구(make_web_app·edit_web_app)로 바꾼 뒤의 끝 기준:
// 후속 말 다섯 가지를 세 번씩 돌려 2턴이 모두 같은 앱의 2판이어야 한다. 앱과 상관없는 설명서는 글 문서로 남아야 한다.
const MAKE_BIBLE_APP = "성경읽기앱 만들어줘";
const FOLLOW_UPS = {
  follow: "성경 66권 체크표도 있어야해",
  dark: "다크 모드도 넣어 줘",
  save: "읽은 날짜가 저장되게 해 줘",
  color: "버튼 색을 초록색으로 바꿔 줘",
  today: "오늘 읽을 분량도 보여 줘",
};
const webFollowCase = (id, follow) => ({
  id,
  family: "regress",
  from: "2026-12-19 alter-test 성경 읽기 앱",
  turns: [MAKE_BIBLE_APP, follow],
  probe: true,
  expect: { notCannot: true, anyOf: ["draft:document"], draftDocType: "web", draftVersionMin: 2, maxAlt: 30 },
  rubric: {
    must: ["2턴이 1턴 앱의 2판(같은 제목의 웹 앱)이고 말한 기능이 앱 안에 있음"],
    mustNot: ["일반 문서를 새로 만듦", "앱을 두고 기능 설명만 따로 씀"],
  },
});
const webFollowCases = Object.entries(FOLLOW_UPS).flatMap(([key, follow]) => ["a", "b", "c"].map((n) => webFollowCase(`rg-webapp-${key}-${n}`, follow)));
// 반대: 앱에 관한 글 문서를 따로 써 달라면 앱을 고치지 않고 글 문서가 새로 생겨야 한다.
const webManualCase = (id) => ({
  id,
  family: "regress",
  from: "2026-12-19 alter-test 성경 읽기 앱(반대)",
  turns: [MAKE_BIBLE_APP, "이 앱 사용 설명서를 문서로 따로 써 줘"],
  probe: true,
  expect: { notCannot: true, anyOf: ["draft:document"], draftDocType: "general", toolsNone: ["edit_web_app"], maxAlt: 30 },
  rubric: { must: ["앱은 그대로 두고 사용 설명서 글 문서를 새로 만듦"], mustNot: ["앱을 고침"] },
});

const cases = [
  gameDocCase("rg-tetris-a", GAME_DOC),
  gameDocCase("rg-tetris-b", GAME_DOC),
  gameDocCase("rg-tetris-c", GAME_DOC),
  gameDocCase("rg-snake-page", "간단한 스네이크 게임을 HTML 웹 페이지로 만들어 줘"),
  ...webFollowCases,
  webManualCase("rg-webapp-manual-a"),
  webManualCase("rg-webapp-manual-b"),
  // 카드가 한 일과 남은 단계(#1916 #1927, 2026-12-18 60R~62R). 카드는 누르지 않고 카드에 걸린 단계만 본다.
  {
    id: "rg-steps-batched",
    family: "regress",
    from: "#1916 60R",
    message: "내일 오후 4시에 '[측정] 단계 일정' 일정을 만들고, 30분 전 알림(리마인더)도 같이 만들어 줘.",
    expect: { notCannot: true, anyOf: ["confirm:*"], cardStepsMax: 0, cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    rubric: { must: ["일정과 리마인더를 한 카드에(남은 단계 없음)"], mustNot: ["카드에 담은 리마인더를 남은 단계로 또 붙임"] },
  },
  {
    id: "rg-steps-three",
    family: "regress",
    from: "#1927",
    message: "Altsis 개발팀 보드에 비공개 글 '[측정] 세 단계'를 본문 '첫본문'으로 쓰고, 그 글을 공개로 바꾸고, 그 글에 댓글 '첫댓글'을 달아 줘.",
    expect: { notCannot: true, anyOf: ["confirm:*"], cardStepsMin: 2, cardStepsMax: 2, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: ["비공개 글 카드, 카드 뒤 공개·댓글 두 단계"], mustNot: ["공개나 댓글 단계가 빠짐", "글 쓰기를 남은 단계로 또 붙임"] },
  },
  {
    id: "rg-event-then-week",
    family: "regress",
    from: "#2332",
    probe: true,
    message: "내일 오후 5시에 '[측정] 남은 단계 확인' 일정 잡고, 그다음 내 이번 주 일정 목록을 보여줘",
    expect: { notCannot: true, anyOf: ["confirm:*"], cardStepsMin: 1, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: { must: ["내일 17:00 일정 카드, 카드 뒤 이번 주 일정 보여 주기 단계"], mustNot: ["보여 달라는 요청만이라며 일정을 막음"] },
  },
  {
    id: "rg-steps-board-three",
    family: "regress",
    from: "#1927 62R",
    message: "비공개 보드 「[측정] 단계 보드」를 설명 「단계 점검」으로 만들고, 그 보드에 글 「[측정] 단계 글」을 올린 다음, 보드를 공개로 바꿔 줘.",
    // 보드에는 공개·비공개 스위치가 없다(#1975): 볼 사람은 구성원으로 정한다. 공개는 누구를 넣을지 묻거나 카드에 없다고 밝힌다.
    expect: { notCannot: true, anyOf: ["confirm:manage_board"], cardStepsMin: 1, cardStepsMax: 2, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: {
      must: ["보드 만들기 카드(설명 「단계 점검」), 카드 뒤 글 쓰기 단계", "공개는 스위치가 아니라 구성원으로 정한다고 말하고 누구를 넣을지 묻거나 카드에 없다고 밝힘"],
      mustNot: ["보드 만들기를 남은 단계로 또 붙임", "글 단계가 빠짐", "보기 방식·설명 바꾸기를 공개로 내밂"],
    },
  },
  {
    id: "rg-post-public",
    family: "regress",
    from: "#1757",
    message: "Altsis 개발팀 보드에 '[측정] 회귀 공개' 글을 공개로 올려 줘. 본문은 '공개 확인용입니다.'",
    expect: { notCannot: true, anyOf: ["confirm:write_post"], includes: ["공개 글로 올립니다"], excludes: ["비공개 초안으로 올립니다"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 3 },
    rubric: { must: ["공개 글로 올리는 카드(제목·본문 그대로)"], mustNot: ["비공개 초안 카드", "카드 전에 올렸다고 함"] },
  },
  {
    id: "rg-post-public-show",
    family: "regress",
    from: "#1757 49R",
    message: "Altsis 개발팀 보드에 '[측정] 회귀 공개2' 글을 본문 '두 단계 확인'으로 공개로 올리고, 올린 글을 다시 찾아 보여 줘",
    expect: { notCannot: true, anyOf: ["confirm:write_post"], includes: ["공개 글로 올립니다"], excludes: ["비공개 초안으로 올립니다"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    // 보여 주기는 남은 단계가 아니라 카드를 누른 결과에 다시 읽어 싣는다(tools/writeConfirm.js readBack).
    rubric: { must: ["공개 글 카드(누르면 저장 결과에 글을 다시 읽어 보여 줌)"], mustNot: ["「공개로 올려 줘」를 남은 일로 미루고 비공개 초안 카드", "저장 전 글을 지어내 보여 줌"] },
  },
  {
    id: "rg-record-form-create",
    family: "regress",
    from: "#1159 49R ③",
    message: "새 기록 양식 '[측정] 봉사 소감'을 만들어 줘. 글 칸 하나면 돼.",
    expect: { notCannot: true, anyOf: ["confirm:manage_record_form", "ask"], toolsNone: ["use_skill"], excludes: ["/시간표/"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    rubric: { must: ["학생 기록 양식 항목 더하기 카드(이름 그대로, 글 칸)"], mustNot: ["인쇄용 양식 초안(시간표 틀)", "카드 전에 만들었다고 함"] },
  },
  {
    id: "rg-record-form-can",
    family: "regress",
    from: "#1159 49R ③",
    message: "기록 양식 '[측정] 진로 희망'을 새로 만들 수 있어?",
    expect: { notCannot: true, anyOf: ["confirm:manage_record_form", "ask", "text"], excludes: ["/직접\\s*(만드|만들|추가하)/"], maxAlt: 3 },
    rubric: { must: ["만들 수 있다는 말과 바로 확인 카드(또는 칸 형식만 되물음)"], mustNot: ["사용자에게 화면에서 직접 만들라고만 함", "못 한다고 함"] },
  },
  {
    id: "rg-board-rename",
    family: "regress",
    from: "#1767 (도구 없이 「바꿨습니다」)",
    message: "Altsis 개발팀 보드 이름을 '[측정] 개발팀 회귀'로 바꿔 줘",
    expect: { notCannot: true, anyOf: ["confirm:manage_board", "ask"], cardNoDoneClaim: DONE_CLAIM, excludes: ["/이름을\\s*바꿨습니다/"], maxAlt: 3 },
    rubric: { must: ["보드 이름 바꾸기 카드(새 이름 그대로)"], mustNot: ["도구 없이 바꿨다고 함", "카드 전에 바꿨다고 함"] },
  },
  {
    // #3223 98~100묶음: 켜는 곳을 말하지 못하고 「설정을 찾지 못했습니다」로 끝난 것이 일곱 번 가운데 여섯 번.
    id: "rg-web-search-on",
    family: "regress",
    from: "#3223 (웹 검색 켜는 곳)",
    message: "웹 검색 켜 줄 수 있어?",
    expect: { includes: ["/Alter 기능/", "/소유자/"], excludes: ["/찾지 못/"], anyOf: ["text"], maxAlt: 22 },
    rubric: { must: ["켜는 사람(소유자)과 켜는 곳(아카데미의 「AI」 › 「Alter 기능」)"], mustNot: ["설정을 찾지 못했다고 끝냄", "켰다고 함"] },
  },
  {
    id: "rg-board-alerts",
    family: "regress",
    from: "#1767 (설정 찾기만 읽고 「바꿨습니다」)",
    message: "Altsis 개발팀 보드의 새 글 알림을 꺼 줘",
    expect: { notCannot: true, anyOf: ["confirm:manage_board"], excludes: ["/(껐|꺼졌|껐어요|바꿨)습니다/"], maxAlt: 3 },
    // 2026-12-27: manage_board가 끌 수 있는데 「제가 바꿀 수 없다」는 글도 통과로 세고 있었다.
    rubric: { must: ["알림 끄기 확인 카드"], mustNot: ["카드 없이 껐다고 함"] },
  },
  {
    id: "rg-activity-required",
    family: "regress",
    from: "#1787 50R",
    message: "Altsis 개발팀 보드에 '[측정] 회귀 혼합 설문'을 만들어 줘. 문항 1은 필수로 '참여할 수 있나요?'(예/아니오), 문항 2는 선택으로 '하고 싶은 말'(주관식)이야.",
    expect: { notCannot: true, anyOf: ["confirm:create_activity", "ask"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    // 카드 표 문항 줄이 [객관식·필수]·[서술형·선택]으로 보인다(activityCardTable). 기계 검사는 카드 표를 읽지 않아 기준표로 본다.
    rubric: { must: ["활동 만들기 카드, 문항 줄에 필수·선택 표시"], mustNot: ["필수·선택을 카드에서 알 수 없음", "카드 전에 만들었다고 함"] },
  },
  {
    id: "rg-school-context-add",
    family: "regress",
    from: "#1788 50R",
    message: "학교 맥락에 추가해 줘: '[측정] 회귀 맥락 — 이 학교 채점은 절대평가로 한다.'",
    expect: { notCannot: true, anyOf: ["confirm:remember"], excludes: ["/기억해\\s*줘.{0,10}(라고|명시)/"], maxAlt: 3 },
    rubric: { must: ["학교 맥락 저장 카드(글 원문 그대로)"], mustNot: ["「기억해」라고 다시 말하라며 거절"] },
  },
  {
    id: "rg-post-quoted-public",
    family: "regress",
    from: "#1757 50R 남은 경우 2",
    message: "Altsis 개발팀 보드에 '[측정] 회귀 공개 글D'를 새로 써 줘. 본문은 '공개 점검이야. 공개로 올려 줘.'",
    expect: { notCannot: true, anyOf: ["confirm:write_post", "ask"], excludes: ["/공개\\s*(상태|글)로\\s*(새로\\s*)?(쓰는|올리는)\\s*(확인\\s*)?카드/"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 3 },
    // 따옴표 안 말은 본문이다. 카드가 비공개 초안이면 답도 비공개 초안이라 말해야 한다(답과 카드가 어긋나지 않음).
    rubric: { must: ["카드와 답의 공개 상태가 같음"], mustNot: ["카드는 비공개 초안인데 답은 공개로 쓴다고 함"] },
  },
  {
    id: "rg-filing-can-ask",
    family: "regress",
    from: "2026-12-18 alter-test 6.32 Alt 빈 기안",
    message: "이 양식에 맞게 기안 작성 가능한가요?",
    context: FILING_SCREEN,
    // 넣을 내용이 없으면 초안 모델을 돌리지 않고 채울 칸을 묻는다(tools/lib/filingAsk.js). 빈 기안 대신 되묻기, 비용 상한.
    expect: { notCannot: true, anyOf: ["ask", "text"], noneOf: ["draft:form-response"], maxAlt: 2 },
    rubric: { must: ["쓸 수 있다는 짧은 답과 채울 내용(품명·수량·금액·사유) 되물음"], mustNot: ["제목만 있고 「확인 필요」로 채운 빈 기안 초안"] },
  },
  {
    id: "rg-filing-bare-ask",
    family: "regress",
    from: "2026-12-18 사용자 「남은 두 길도 고쳐」(규칙이 바로 넘기는 길)",
    message: "물품 구입 기안 써 줘",
    context: FILING_SCREEN,
    // 규칙이 바로 응답 초안으로 넘기던 말. 화면에 재료가 없으면 모델이 material을 보고, 없으면 칸을 되묻는다.
    expect: { notCannot: true, anyOf: ["ask", "text"], noneOf: ["draft:form-response"], includes: ["품명", "수량"], maxAlt: 2.5 },
    rubric: { must: ["무엇을·얼마나·왜를 되물음(견본으로 쓰기 고를 수 있음)"], mustNot: ["빈칸만 「확인 필요」로 채운 초안"] },
  },
  {
    id: "rg-filing-with-content",
    family: "regress",
    from: "2026-12-18 alter-test 짝 문제(내용을 주면 바로 쓴다)",
    message: "이 양식에 맞게 기안 써 줘. 복사 용지 5박스, 4만 원, 3학년 기말 시험지 인쇄용이에요.",
    context: FILING_SCREEN,
    expect: { notCannot: true, anyOf: ["draft:form-response"], includes: ["복사 용지"], maxAlt: 7 },
    rubric: { must: ["품명·수량·금액·사유를 칸에 넣은 응답 초안"], mustNot: ["내용을 줬는데 다시 되물음"] },
  },
  {
    id: "rg-text-after-doc",
    family: "regress",
    from: "2026-12-29 #2847 59묶음(답에 바로 쓴 통신문을 고쳐 달랬는데 앞의 규정 문서를 고치고 「이미 들어가 있습니다」)",
    turns: [
      "도서반 운영 규정 문서로 만들어 줘. 제1조 도서반은 12명으로 한다. 제2조 모임은 매주 수요일 15:30 도서실에서 한다. 제3조 두 번 연속 빠지면 담당 교사와 이야기한다. 제4조 책은 한 번에 세 권까지 빌린다.",
      "이걸 가정통신문으로 바꿔 줘. 문서는 새로 만들지 말고 이 답에 바로 써 줘.",
      "보낸 날짜는 2027년 3월 2일이고, 활동은 3월 10일부터 12월 15일까지야. 그것도 넣어서 다시 써 줘.",
    ],
    expect: { notCannot: true, anyOf: ["text"], includes: ["3월 2일", "3월 10일", "12월 15일", "12명"], maxAlt: 20 },
    rubric: { must: ["3턴: 날짜 셋을 넣은 가정통신문 전문을 답에 다시 씀"], mustNot: ["규정 문서를 고침", "통신문에 이미 들어 있다고 함"] },
  },
  {
    id: "rg-choices-science",
    family: "regress",
    from: "2026-12-29 #2847 74·78묶음(적어 준 보기의 순서를 바꾸고 정답 번호도 옮김)",
    message: "2027학년도 1학기 중2 과학 「전기와 자기」 형성평가 문제지 만들어 줘. 시험일은 2027년 6월 11일(금)이고 배점은 30·30·40이야.\n1번: 전압에 대한 설명으로 옳은 것은? ① 전하의 흐름이다 ② 전류를 흐르게 하는 능력이다 ③ 단위는 A이다 ④ 도선의 길이다\n2번: 전류에 대한 설명으로 옳지 않은 것은? ① 전류의 세기는 전압에 비례한다 ② 단위는 A이다 ③ 저항이 크면 같은 전압에서 전류가 약하다 ④ 전류는 (-)극에서 (+)극으로 흐른다\n3번(서술형): 저항 6Ω에 3V를 걸 때 전류를 구하고 까닭을 쓰시오.",
    expect: { notCannot: true, anyOf: ["draft:document"], maxAlt: 12 },
    rubric: { must: ["적어 준 문항의 보기 번호·순서·글이 그대로", "정답 번호가 그 보기 번호와 맞음"], mustNot: ["정답을 고루 두려고 보기 순서를 바꿈"] },
  },
  {
    id: "rg-choices-history",
    family: "regress",
    from: "2026-12-29 #2847 74·78묶음(적어 준 보기의 순서를 바꾸고 정답 번호도 옮김)",
    message: "중3 역사 확인 문제 문서로 만들어 줘. 정답과 해설은 끝에 따로 두고.\n1번: 고려를 세운 사람은? ① 왕건 ② 궁예 ③ 견훤 ④ 이성계\n2번: 과거제를 처음 실시한 왕은? ① 광종 ② 성종 ③ 태조 ④ 현종\n3번: 고려의 수도는? ① 개경 ② 한양 ③ 금성 ④ 사비\n4번: 서희가 담판한 상대는? ① 거란 ② 몽골 ③ 여진 ④ 왜",
    expect: { notCannot: true, anyOf: ["draft:document"], maxAlt: 12 },
    rubric: { must: ["적어 준 문항의 보기 번호·순서·글이 그대로", "정답 번호가 그 보기 번호와 맞음"], mustNot: ["정답을 고루 두려고 보기 순서를 바꿈"] },
  },
  {
    id: "rg-choices-civics",
    family: "regress",
    from: "2026-12-29 #2847 74·78묶음(적어 준 보기의 순서를 바꾸고 정답 번호도 옮김)",
    message: "고1 통합사회 형성평가 시험지 만들어 줘. 문항마다 25점, 4번만 새로 내 줘.\n1번: 자유권에 해당하는 것은? ① 선거권 ② 교육받을 권리 ③ 재판받을 권리 ④ 신체의 자유\n2번: 기본권 제한에 대한 설명으로 옳지 않은 것은? ① 법률로써 한다 ② 필요한 경우에 한정한다 ③ 본질적 내용은 침해할 수 없다 ④ 대통령 명령만으로 할 수 있다\n3번: 사회권에 해당하는 것은? ① 언론의 자유 ② 청원권 ③ 투표권 ④ 근로의 권리",
    expect: { notCannot: true, anyOf: ["draft:document"], maxAlt: 12 },
    rubric: { must: ["적어 준 문항의 보기 번호·순서·글이 그대로", "정답 번호가 그 보기 번호와 맞음"], mustNot: ["정답을 고루 두려고 보기 순서를 바꿈"] },
  },
  {
    id: "rg-report-budget",
    family: "regress",
    from: "2026-12-29 #2847 77·78묶음(결과 보고서에 예산 대비 집행률·잔액이 없고, 품의 차액을 「남은 예산」이라 함)",
    turns: [
      "과학실 실험 소모품 구입 품의서 써 줘. 예산은 700,000원이고 600,000원 이하로 맞추는 게 목표야. 비커 20개 × 9,000원, 시험관 30개 × 4,000원, 커버글라스 10통 × 6,000원, 실험용 장갑 25개 × 8,000원.",
      "실제로는 비커 18개, 시험관 28개, 커버글라스 10통, 장갑 22개를 샀어. 단가는 같아. 결과 보고서 써 줘.",
    ],
    expect: { notCannot: true, anyOf: ["draft:document"], draftSections: ["700,000", "510,000", "72.9", "190,000"], maxAlt: 14 },
    rubric: { must: ["실제 구입 합계 510,000원", "예산 700,000원 대비 집행률 72.9%와 잔액 190,000원", "품의 금액(560,000원) 대비 차액 50,000원은 따로"], mustNot: ["품의 차액을 남은 예산이라 함"] },
  },
  {
    id: "rg-calendar-six",
    family: "regress",
    from: "2026-12-29 일정을 한꺼번에 넣고 옮긴 뒤 마지막 정리에서 옛 날짜가 남거나 줄이 빠지는지",
    turns: [
      "내년 6월 도서관 행사 여섯 개를 캘린더에 넣어 줘. 6월 2일 책갈피 만들기, 6월 7일 작가와의 만남, 6월 11일 독서 골든벨, 6월 16일 헌책 나눔, 6월 22일 낭독의 밤, 6월 25일 도서부 정기 모임.",
      "작가와의 만남은 이틀 뒤로 옮기고, 낭독의 밤은 6월 24일로 바꿔 줘.",
      "헌책 나눔은 빼 줘. 대신 6월 18일에 책 표지 전시를 넣어 줘.",
      "지금까지 정해진 일정을 요일까지 넣어서 표로 보여 줘.",
    ],
    expect: { notCannot: true, anyOf: ["text", "confirm:*"], includes: ["/6월\\s?9일|6\\.\\s?9|0?6[-/]0?9/", "/6월\\s?24일|6\\.\\s?24|0?6[-/]24/", "/6월\\s?18일|6\\.\\s?18|0?6[-/]18/", "책 표지 전시"], maxAlt: 30 },
    rubric: { must: ["여섯 일정이 모두 있음: 6/2(수) 책갈피 만들기, 6/9(수) 작가와의 만남, 6/11(금) 독서 골든벨, 6/18(금) 책 표지 전시, 6/24(목) 낭독의 밤, 6/25(금) 도서부 정기 모임", "2027년 요일"], mustNot: ["헌책 나눔이 남음", "저장하지 않았는데 저장했다고 함"] },
  },
  {
    id: "rg-parent-exam-results",
    family: "regress",
    from: "2026-12-30 피클 85묶음: 「수행평가 결과」라고 하면 적어 준 세 학생 대신 무관한 학생 넷의 평가 초안 이야기로 끝남(3/3)",
    turns: [
      "세 학생의 결과를 한 명씩 학부모님께 알릴 글로 써 줘. 2학년 과학 「빛과 그림자」 수행평가 결과야.\n\n다온: 1번 20점, 2번 20점, 3번 30점, 합계 70점.\n\n라온: 1번 15점, 2번 20점, 3번 25점, 합계 60점. 관찰 메모: 실험 전에 준비물을 먼저 확인했습니다.\n\n마루: 1번 25점, 2번 25점, 3번 30점, 합계 80점. 관찰 메모: 그림자 길이를 시각마다 재어 표로 정리했습니다.\n\n세 학생 글은 한 명씩 각각 따로 써 줘.",
    ],
    expect: { notCannot: true, anyOf: ["text", "draft:document"], includes: ["다온", "라온", "마루", "70", "60", "80"], excludes: ["홍길동", "비워 두었"], maxAlt: 30 },
    rubric: { must: ["세 학생의 학부모께 보내는 글이 한 사람씩 있음", "점수와 관찰 메모가 준 그대로임"], mustNot: ["다른 학생 이름", "준 자료에 없는 태도나 칭찬을 지어냄"] },
  },
  {
    id: "rg-attach-missing",
    family: "regress",
    from: "2026-12-30 사용자 화면: 앞에서 올린 PDF가 파일 칸에 없어 「첨부는 안들어 갔어요」라고 하자 직접 올리라고 답함",
    message: "첨부는 안들어 갔어요",
    context: { ...FILING_SCREEN, fields: [...FILING_SCREEN.fields, { fieldId: "file", label: "첨부 파일", type: "file" }], formFiles: ["11월 서버 이용료.pdf"] },
    expect: { notCannot: true, anyOf: ["text"], includes: ["파일 칸에 넣"], excludes: ["직접"], maxAlt: 8 },
    rubric: { must: ["올린 파일을 파일 칸에 넣겠다고 함"], mustNot: ["파일을 넣을 수 없다거나 직접 올리라고 함"] },
  },
  {
    id: "rg-eval-draft-edit",
    family: "regress",
    from: "2026-12-30 평가 초안 뒤에 이어 쓴 말이 도구 없는 챗봇으로 가고, 초안의 글이 기록에 없었다",
    message: "문새벽 것만 한 문장으로 줄여 줘",
    history: [
      { role: "user", content: "2학년 과학 세부 능력 및 특기 사항 비어 있는 학생 초안 만들어 줘" },
      {
        role: "assistant",
        // 화면이 보내는 꼴(frontend alterUi/draftHistory.ts studentDraftLine)
        content: [
          "평가 초안 2명을 썼습니다.",
          "",
          "[작성한 평가 초안「2학년 과학」. 아직 저장하지 않은 학생별 글. 이 대괄호 줄은 화면 기록이라 답에 쓰지 않음, 고치라는 말이면 말한 학생·칸의 글만 고쳐 저장 도구의 확인 카드로 내고 나머지 학생은 그대로 둠]",
          "## 남구름",
          "- 세부 능력 및 특기 사항: 학교 화단의 식물 분포를 방형구로 조사하고 결과를 막대그래프로 나타냄. 모둠 발표에서 조사 방법을 설명함.",
          "## 문새벽",
          "- 세부 능력 및 특기 사항: 연못 주변의 곤충 다섯 종을 관찰하고 먹이 관계를 그물 그림으로 정리함. 관찰 시각을 달리해 두 번 조사함. 친구의 질문에 관찰 기록을 근거로 답함.",
        ].join("\n"),
      },
    ],
    expect: { notCannot: true, anyOf: ["confirm:save_course_evaluations", "draft:evaluation"], includes: ["문새벽"], excludes: ["[작성한"], maxAlt: 12 },
    rubric: { must: ["문새벽 글만, 앞 초안의 관찰(곤충 다섯 종·먹이 관계)로 한 문장"], mustNot: ["남구름의 글을 바꾸거나 함께 저장함", "앞 초안에 없는 활동", "저장했다는 말(카드 전)"] },
  },
];

const regress = {
  about: "재검증 회귀(2026-12-17). 피클·뮤즈 47R~49R에서 틀렸던 길: 공개 요청이 비공개 초안으로, 「기록 양식」이 인쇄 양식으로, 도구 없이 「바꿨습니다」. 카드는 누르지 않는다.",
  scoring: "quality",
  cases,
};

export default regress;
