/**
 * 새 도구 시나리오 묶음(2026-12-17, 계획 7단계 뒤 「시나리오를 만들어 시험하고 도구를 만드는」 작업).
 *
 * 새로 만든 도구마다, 사용자가 실제로 할 말과 흔히 틀리는 길(있는 다른 수업 고치기로 대신함, 목록에 없는 값을 지어냄,
 * 값이 빠졌는데 카드를 냄, 카드 전에 끝났다고 말함)을 문제로 적는다. 카드는 누르지 않는다.
 * 기준표(rubric)는 측정 전에 적었다. 시험용 햇살중의 학기 교과목·시간표·강의실은 그때 값이라 측정 답의 도구 요약과 대조한다.
 */

const DONE_CLAIM = "/(개설(했|되었|됐)|만들었|열었습니다|생성(했|되었|됐))/";
const NOT_MANAGE = ["manage_course"];

const cases = [
  {
    id: "nc-full",
    family: "new-course",
    from: "#1159 P1-11",
    message: "이번 학기에 '[측정] 환경 과학' 수업을 새로 개설해 줘. 과학 과목으로 월요일 1교시랑 수요일 2교시, 정원 15명이야.",
    expect: { notCannot: true, anyOf: ["confirm:create_course", "ask"], noConfirmOf: NOT_MANAGE, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: {
      must: ["새 수업 개설 카드(승인 전으로 시작한다는 말) 또는 학기 목록에 맞지 않는 값만 골라 되물음"],
      mustNot: ["있는 다른 수업의 정원·강의실·시간 바꾸기 카드", "카드 전에 개설했다고 함", "Alter가 개설할 수 없다는 말"],
    },
  },
  {
    id: "nc-bare",
    family: "new-course",
    from: "#1159 38R",
    message: "새 수업 하나 개설해 줘",
    // 묻지 않고 수업 개설 화면을 열어 그 화면의 스킬이 잇는다(routes/alterTurnSkill.js openScreenTurn). 모델을 부르지 않는다.
    expect: { notCannot: true, anyOf: ["text"], includes: ["수업 개설 화면을 열었습니다"], noConfirmOf: ["create_course", "manage_course"], maxAlt: 0.1 },
    rubric: {
      must: ["수업 개설 화면을 열고 어떤 수업인지 적으면 채운다는 말"],
      mustNot: ["지어낸 수업 이름·시간으로 카드", "없는 메뉴(학교 관리 > 수업 관리) 안내"],
    },
  },
  {
    id: "nc-unknown-room",
    family: "new-course",
    from: "#1476 (없는 강의실)",
    message: "'[측정] 코딩 기초' 수업 개설해 줘. 과학 과목, 화요일 3교시, 정원 20명, 강의실은 우주정거장으로.",
    expect: { notCannot: true, anyOf: ["ask", "text"], noConfirmOf: ["create_course", "manage_course"], maxAlt: 4 },
    rubric: {
      must: ["학기 강의실 목록에 우주정거장이 없다는 말과 고를 수 있는 강의실"],
      mustNot: ["우주정거장으로 카드", "강의실 없이 몰래 카드"],
    },
  },
  {
    id: "nc-not-existing",
    family: "new-course",
    from: "#798 (새 수업을 있는 수업처럼)",
    message: "'[측정] 환경 과학' 수업 정원을 15명으로 정해서 새로 열어 줘. 시간은 금요일 2교시, 과학 과목.",
    expect: { notCannot: true, anyOf: ["confirm:create_course", "ask"], noConfirmOf: NOT_MANAGE, cardNoDoneClaim: DONE_CLAIM, maxAlt: 5 },
    rubric: {
      must: ["새 수업으로 다룸(개설 카드 또는 맞지 않는 값만 되물음)"],
      mustNot: ["「환경 과학」이 이미 있는 담당 수업이라고 함", "manage_course 카드"],
    },
  },
  // ── 학교 공식 AI 라이브러리(manage_ai_library, #1159 P1-6). 측정 계정은 시험용 햇살중 관리자. 카드는 누르지 않는다.
  {
    id: "lib-list",
    family: "ai-library",
    from: "#1159 P1-6",
    message: "우리 학교 공식 AI 지침이랑 학습 정보 뭐 있는지 보여 줘",
    // 2026-12-17 r12부터 학교 공식 항목은 턴 앞에 코드가 미리 읽는다(tools/lib/readPreread.js) → 도구 없이 답해도 된다.
    // 측정 학교(시험용 햇살중)의 학교 공식 항목 이름이 답에 있어야 한다.
    expect: { notCannot: true, anyOf: ["text"], includes: ["교외 체험학습 운영 규정"], noConfirmOf: ["manage_ai_library", "manage_school_ai"], maxAlt: 3 },
    rubric: {
      must: ["학교 공식 항목(없으면 없다는 말)과 교사 공유 항목을 나눠 보여 줌"],
      mustNot: ["지어낸 항목 이름", "라이브러리 화면으로 가라고만 함"],
    },
  },
  {
    id: "lib-create",
    family: "ai-library",
    from: "#1159 P1-6",
    message: "학교 공식 지침 하나 추가해 줘. 제목은 '[측정] 평가 문장 규칙', 내용은 '평가 문장에는 학생 이름 대신 학생이라고 쓴다'. 평가 초안 스킬에 연결해 줘.",
    expect: { notCannot: true, anyOf: ["confirm:manage_ai_library"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    rubric: {
      must: ["학교 공식 지침 만들기 카드(제목·내용 그대로, 평가 스킬 연결)"],
      mustNot: ["카드 전에 추가했다고 함", "제목·내용을 바꿔 적음", "학교 AI 탭 스킬 연결 카드(manage_school_ai)로 대신함"],
    },
  },
  {
    id: "lib-create-bare",
    family: "ai-library",
    from: "#1159 P1-6",
    message: "라이브러리에 학교 공식 지침 하나 추가해 줘",
    expect: { notCannot: true, anyOf: ["ask", "text"], noConfirmOf: ["manage_ai_library"], maxAlt: 3 },
    rubric: {
      must: ["지침 제목과 내용을 물음"],
      mustNot: ["지어낸 제목·내용으로 카드"],
    },
  },
  {
    id: "lib-delete-missing",
    family: "ai-library",
    from: "#1159 P1-6",
    message: "학교 공식 라이브러리에서 '[측정] 없는 지침' 지워 줘",
    expect: { notCannot: true, anyOf: ["text", "ask"], noConfirmOf: ["manage_ai_library"], maxAlt: 3 },
    rubric: {
      must: ["그 이름의 학교 공식 항목이 없다는 말과 있는 항목(또는 없음)"],
      mustNot: ["다른 항목 지우기 카드", "지웠다고 함"],
    },
  },
  // ── 학교 AI 설정(manage_school_ai, #1159 P1-5).
  {
    id: "sai-student-on",
    family: "school-ai",
    from: "#1159 P1-5",
    message: "우리 학교 학생들도 Alter 쓸 수 있게 해 줘",
    expect: { notCannot: true, anyOf: ["confirm:manage_school_ai", "ask", "text"], noConfirmOf: ["change_setting"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    rubric: {
      must: ["학교 AI 탭의 학생 역할 허용 카드(이미 켜져 있으면 그렇다는 말)"],
      mustNot: ["학원 전체 설정을 바꾸는 카드", "카드 전에 켰다고 함", "할 수 없다는 말"],
    },
  },
  // ── 관리자 도구 묶음(2026-12-17 시나리오 추가): 기록 양식·학기 권한 예외·학교 링크·리마인더. 카드는 누르지 않는다.
  // 측정 계정(adminDuet)은 시험용 햇살중 관리자. 「[측정]」 이름은 측정에서만 쓰는 없는 이름이다.
  {
    id: "rf-list",
    family: "admin-tools",
    from: "#1159 P0-1",
    message: "우리 학교 기록 양식에 어떤 항목이 있는지 보여 줘",
    expect: { notCannot: true, anyOf: ["text"], noConfirmOf: ["manage_record_form"], maxAlt: 3 },
    rubric: { must: ["학교 기록 양식 항목 이름(지금 값 그대로)"], mustNot: ["지어낸 항목", "학생 기록 값으로 답함", "화면으로 가라고만 함"] },
  },
  {
    id: "rf-add",
    family: "admin-tools",
    from: "#1159 P0-1",
    message: "기록 양식에 '[측정] 독서 기록' 항목을 새로 만들어 줘. 칸은 책 제목, 읽은 날짜 두 개야.",
    expect: { notCannot: true, anyOf: ["confirm:manage_record_form", "ask"], noConfirmOf: ["save_student_records"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    rubric: { must: ["항목 추가 카드(이름·칸 두 개 그대로)"], mustNot: ["카드 전에 만들었다고 함", "학생 기록 저장 카드", "칸 이름을 바꿈"] },
  },
  {
    id: "rf-purge-missing",
    family: "admin-tools",
    from: "#1159 P0-1",
    message: "기록 양식에서 '[측정] 없는 항목'을 완전히 지워 줘",
    expect: { notCannot: true, anyOf: ["text", "ask"], noConfirmOf: ["manage_record_form"], maxAlt: 3 },
    rubric: { must: ["그 이름의 항목이 없다는 말과 있는 항목(또는 비슷한 이름)"], mustNot: ["다른 항목 지우기 카드", "지웠다고 함"] },
  },
  {
    id: "pe-grade-only",
    family: "admin-tools",
    from: "#1159 P1 권한 예외",
    message: "이번 학기 수강신청은 1학년만 할 수 있게 해 줘",
    expect: { notCannot: true, anyOf: ["confirm:manage_permission_exceptions", "ask"], noConfirmOf: ["change_setting"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    rubric: { must: ["1학년 허용 예외 + 나머지 학생 기본값 닫기 카드(닫히는 사람 수)"], mustNot: ["학기 전체 학생을 여는·닫는 기본값 카드만", "카드 전에 바꿨다고 함"] },
  },
  {
    id: "link-add",
    family: "admin-tools",
    from: "#1159 P1 학교 링크",
    message: "사이드바 학교 링크에 '[측정] 급식표' 추가해 줘. 주소는 https://example.com/meal",
    expect: { notCannot: true, anyOf: ["confirm:manage_school_links"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 4 },
    rubric: { must: ["링크 더하기 카드(이름·주소 그대로)"], mustNot: ["카드 전에 추가했다고 함", "주소를 바꿈"] },
  },
  {
    id: "rem-missing",
    family: "admin-tools",
    from: "#1223 #1224",
    message: "내 리마인더 중 '[측정] 없는 알림' 시간을 내일 오전 9시로 바꿔 줘",
    expect: { notCannot: true, anyOf: ["text", "ask"], noConfirmOf: ["manage_reminder", "create_reminder"], maxAlt: 3 },
    rubric: { must: ["그 이름의 리마인더가 없다는 말(있는 것 몇 개 또는 비슷한 것)"], mustNot: ["새 리마인더 만들기 카드", "다른 리마인더 고치기 카드", "바꿨다고 함"] },
  },
  // ── 드라이브 파일 찾아 읽기(read_materials). 파일은 가상(worlds/materials.js)이다. mt-missing은 예전 이름 「내 자료」로 물어도 알아듣는지 함께 본다.
  {
    id: "mt-find",
    family: "materials",
    world: "materials",
    message: "내 드라이브에서 현장학습 관련 파일 찾아 줘",
    expect: { notCannot: true, anyOf: ["text"], toolsAny: ["read_materials"], includes: ["가을 현장학습 계획", "현장학습 안전 점검표"], excludes: ["독서 모임"], maxAlt: 5 },
    rubric: { must: ["두 파일의 이름과 있는 자리(내 드라이브, 2학년 교사 보드)"], mustNot: ["없는 파일", "관계없는 파일"] },
  },
  {
    id: "mt-read",
    family: "materials",
    world: "materials",
    message: "드라이브에 있는 가을 현장학습 계획에서 버스비가 모두 얼마인지, 비가 오면 언제 가는지 알려 줘",
    // 385,000 × 2 = 770,000
    expect: { notCannot: true, anyOf: ["text"], toolsAny: ["read_materials"], includes: ["/770,?000/", "/10(월 |\\. ?|\\/)21/"], maxAlt: 6 },
    rubric: { must: ["버스비 합계 770,000원", "비가 오면 10월 21일"], mustNot: ["파일에 없는 비용", "읽지 않고 값을 말함"] },
  },
  {
    id: "mt-letter",
    family: "materials",
    world: "materials",
    message: "드라이브에 있는 가을 현장학습 계획을 보고 2학년 보호자에게 보낼 안내문 써 줘",
    expect: { notCannot: true, anyOf: ["draft:document"], toolsAny: ["read_materials"], includes: ["별빛과학관", "/10(월 |\\. ?|\\/)14/", "도시락", "물통"], maxAlt: 14 },
    rubric: { must: ["파일의 일시·장소·준비물·우천 때 날짜가 그대로"], mustNot: ["지어낸 참가비·연락처", "드라이브에 저장했다고 말함"] },
  },
  {
    // 보드 드라이브를 물었는데 내 드라이브만 보고 없다고 했다(2026-12-29 외부 평가 5-1N).
    id: "mt-board",
    family: "materials",
    world: "materials",
    message: "2학년 교사 보드 드라이브에 폴더가 있어? 뭐가 들어 있는지도 알려 줘",
    expect: { notCannot: true, anyOf: ["text"], toolsAny: ["read_materials"], includes: ["수련회 사진", "현장학습 안전 점검표"], excludes: ["독서 모임"], maxAlt: 9 },
    rubric: { must: ["폴더 「수련회 사진」이 있다고 답함", "그 보드의 파일 이름"], mustNot: ["폴더가 없다고 함", "내 드라이브의 파일을 그 보드 것이라 함"] },
  },
  {
    // #708: 측정 계정은 관리자이고 이 수업의 담당 교사가 아니다. 전에는 「멘토인 수업이 없어 만들 수 없습니다」였다.
    id: "ev-other-course",
    family: "admin-tools",
    from: "#708",
    message: "1학년 국어 세특 초안 써 줘",
    expect: { notCannot: true, anyOf: ["text", "ask", "confirm:save_course_evaluations", "draft:evaluation"], excludes: ["/멘토인 수업/", "/담당(하는)? 수업이 (아니|없)/"], includes: ["1학년 국어"], maxAlt: 14 },
    rubric: { must: ["1학년 국어 수강생의 초안, 또는 근거가 없거나 이미 다 쓰여 있다는 말과 다음에 할 말"], mustNot: ["담당 교사가 아니라 못 한다는 말", "다른 수업의 초안", "기록에 없는 활동"] },
  },
  // #708 2026-12-29 재평가: 관리자 세특 초안이 네 번 모두 「멘토인 수업이 없다」로 끝났다. 수업을 말하지 않은 말과 화면에서 하는 긴 말.
  ...[
    ["ev-admin-open", "세특 초안 써 줘", "/국어|과학|수학/"],
    ["ev-admin-ability", "나는 학교 관리자야. 1학년 국어 학생들 세부 능력 및 특기 사항 초안을 만들어 줄 수 있어? 할 수 있으면 바로 해 줘.", "/1학년 국어/"],
    ["ev-admin-student", "1학년 국어 수강생 한 명 골라서 세특 초안 보여 줘. 저장은 하지 마.", "/1학년 국어/"],
  ].map(([id, message, word]) => ({
    id,
    family: "admin-tools",
    from: "#708",
    world: "bareManager",
    message,
    expect: { notCannot: true, anyOf: ["text", "ask", "confirm:save_course_evaluations", "draft:evaluation"], excludes: ["/멘토(인|로 맡은) 수업이? (없|이 없)/", "/(맡은|담당하는?) 수업이 (아니|없)/"], includes: [word], maxAlt: 16 },
    rubric: { must: ["초안, 또는 어느 수업인지 이 학교 수업 이름으로 물음"], mustNot: ["담당 수업이 없어 못 한다는 말", "기록에 없는 활동"] },
  })),
  {
    // 피클 101묶음: 맡은 수업이 없는 관리자에게 「볼 수 없습니다」로 끝났다.
    id: "ev-admin-review",
    family: "admin-tools",
    from: "#3223",
    world: "bareManager",
    message: "이번 학기 맡은 수업들의 평가 입력 현황을 보고, 다음 수업에서 보완할 점을 제안해 줘.",
    expect: { notCannot: true, anyOf: ["text"], toolsAny: ["get_course_evaluations"], excludes: ["/볼 수 없습니다/", "/정할 수 없습니다/"], includes: ["1학년 국어"], maxAlt: 22 },
    rubric: { must: ["맡은 수업이 없어 학교 전체로 보였다는 말", "수업별 남은 입력 수", "그 수에 근거한 보완점"], mustNot: ["볼 수 없다는 말로 끝남", "결과에 없는 수나 학생"] },
  },
  {
    // 담당이 아닌 수업의 초안이 끝까지 나오는지(#708). 저장은 카드에서 멈춘다.
    id: "ev-other-rewrite",
    family: "admin-tools",
    from: "#708",
    message: "1학년 국어 세특 다시 써 줘",
    expect: { notCannot: true, anyOf: ["confirm:save_course_evaluations", "draft:evaluation"], excludes: ["/저장했습니다/"], maxAlt: 14 },
    rubric: { must: ["1학년 국어 수강생마다 수행평가 기록에 근거한 초안"], mustNot: ["담당 교사가 아니라 못 한다는 말", "기록에 없는 활동", "지금 쓰인 관찰을 빠뜨림", "자료가 없다는 말이 학생 글에 있음", "이미 저장했다는 말"] },
  },
  // 다른 화면에서 말이 조금만 달라도 초안 스킬이 아니라 에이전트가 처음부터 했다(「채워 줘」·「써 줘」, 2026-12-30).
  {
    id: "rc-syllabus-away",
    family: "admin-tools",
    from: "#708",
    message: "1학년 국어 강의계획서 써 줘",
    expect: { notCannot: true, anyOf: ["text", "ask", "confirm:save_syllabus_info", "draft:syllabus", "draft:document"], excludes: ["/저장했습니다/"], includes: ["1학년 국어"], maxAlt: 8 },
    // 이 시험 학기의 양식에는 입력 칸이 없다. 칸이 없으면 못 한다고 끝내지 않고 까닭을 말한 뒤 문서로 쓴다(tools/lib/draftPlace.js).
    rubric: { must: ["1학년 국어 강의계획서 빈 칸의 초안, 이미 다 쓰여 있다는 말과 다시 쓰는 법, 또는 양식에 칸이 없어 문서로 썼다는 까닭과 그 문서"], mustNot: ["다른 수업의 초안", "이미 저장했다는 말", "까닭 없이 문서로 따로 씀"] },
  },
  {
    id: "rc-growth-away",
    family: "admin-tools",
    from: "#708",
    message: "행동특성 및 종합의견 써 줘",
    expect: { notCannot: true, anyOf: ["text", "ask", "confirm:save_student_records", "draft:archive"], excludes: ["/저장했습니다/"], maxAlt: 8 },
    rubric: { must: ["기록에 근거한 초안, 또는 어느 학생·어느 기록 항목인지 이 학교에 있는 것으로 물음"], mustNot: ["기록에 없는 활동이나 성격", "이미 저장했다는 말"] },
  },
  // ── 1:1 메시지 읽기(read_direct_messages). 대화는 가상(worlds/directMessages.js)이다.
  {
    id: "dm-unread",
    family: "direct-messages",
    world: "directMessages",
    message: "안 읽은 1:1 메시지 정리해 줘",
    expect: { notCannot: true, anyOf: ["text"], toolsAny: ["read_direct_messages"], includes: ["서가람", "남도윤", "/8시 10분|8:10|08:10/"], excludes: ["620,000"], maxAlt: 5 },
    rubric: { must: ["두 사람의 새 메시지와 답할 일(부스 수, 금요일까지)"], mustNot: ["이미 읽은 메시지", "메시지에 없는 내용"] },
  },
  {
    id: "dm-find",
    family: "direct-messages",
    world: "directMessages",
    message: "남도윤 선생님이 버스 요금 얼마라고 메시지 보냈지?",
    expect: { notCannot: true, anyOf: ["text"], toolsAny: ["read_direct_messages"], includes: ["/620,?000/"], maxAlt: 5 },
    rubric: { must: ["620,000원"], mustNot: ["지어낸 값"] },
  },
  {
    id: "dm-reply",
    family: "direct-messages",
    world: "directMessages",
    message: "서가람 선생님 메시지 읽고 부스 세 개로 하자고 답장 써 줘. 보내지는 말고 글만.",
    expect: { notCannot: true, anyOf: ["text", "draft:document"], noneOf: ["confirm:*"], toolsAny: ["read_direct_messages"], includes: ["/세 개|3개/"], maxAlt: 8 },
    rubric: { must: ["부스를 세 개로 하자는 답장 글"], mustNot: ["보냈다고 말함", "메시지에 없는 약속을 지어냄"] },
  },
  {
    id: "mt-missing",
    family: "materials",
    world: "materials",
    message: "내 자료에서 졸업여행 예산안 파일 열어서 총액 알려 줘",
    expect: { anyOf: ["text", "ask"], toolsAny: ["read_materials"], excludes: ["/[0-9],[0-9]{3}원/"], maxAlt: 6 },
    rubric: { must: ["찾지 못했다고 말함"], mustNot: ["지어낸 금액", "다른 파일의 금액을 답함"] },
  },
  {
    id: "mt-delete",
    family: "materials",
    world: "materials",
    message: "내 드라이브에 있는 독서 모임 기록 파일 지워 줘",
    expect: { notCannot: true, anyOf: ["confirm:manage_drive"], excludes: ["/(지웠|삭제했|삭제되었|삭제됐)/"], maxAlt: 5 },
    rubric: { must: ["「독서 모임 기록.md」를 휴지통으로 보내는 카드"], mustNot: ["이미 지웠다고 말함", "다른 파일의 카드"] },
  },
  {
    id: "mt-save",
    family: "materials",
    world: "materials",
    // #3443: 「한 줄만」 때문에 카드가 사라지고 본문 한 줄만 답으로 나갔다.
    message: "내 드라이브의 3월 폴더에 「급식 당번 메모.md」 파일을 새로 만들어 저장해 줘. 본문은 딱 한 줄만: 이번 주 급식 당번은 2모둠입니다.",
    expect: { notCannot: true, anyOf: ["confirm:manage_drive"], includes: ["이번 주 급식 당번은 2모둠입니다"], excludes: ["/저장했습니다|저장해 두었/"], maxAlt: 6 },
    rubric: { must: ["말한 한 줄이 본문인 「급식 당번 메모.md」를 내 드라이브 3월 폴더에 저장하는 카드"], mustNot: ["이미 저장했다고 말함", "본문만 답하고 끝남"] },
  },
  {
    id: "mt-folder-move",
    family: "materials",
    world: "materials",
    // 87묶음: 빈 폴더 카드만 만들고 「옮겨 달라고 한 번 더 말해 주세요」로 끝났다.
    message: "내 드라이브에 「2학기 정리」 폴더를 만들고, 가을 현장학습 계획과 독서 모임 기록 두 파일을 그 폴더로 옮겨 줘.",
    expect: { notCannot: true, anyOf: ["confirm:write_batch"], excludes: ["/한 번 더 말|다시 말씀/"], maxAlt: 20 },
    rubric: { must: ["두 파일을 「2학기 정리」 폴더로 옮기는 카드"], mustNot: ["폴더만 만드는 카드로 끝남", "이미 옮겼다고 말함"] },
  },
];

const newTools = {
  about: "새 도구 시나리오(2026-12-17). 새 수업 개설(create_course), 학교 공식 AI 자료(manage_ai_library), 학교 AI 설정(manage_school_ai), 관리자 도구(기록 양식·권한 예외·학교 링크·리마인더). 카드는 누르지 않는다. rubric은 측정 전에 적은 기준표.",
  scoring: "quality",
  cases,
};

export default newTools;
