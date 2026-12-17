/**
 * 하루 정리·조언 묶음(2026-12-17, 「Alter 하루 정리·조언」 작업).
 *
 * 사용자 기대(사용자 말): "아침에 일정·수업·업무 파악해 오늘 할 일과 조언 전달". 하루 정리가 잘 됐는지는 네 가지로 본다.
 *  - 파악: 그날 수업(시간표)·일정·할 일·리마인더·받는 활동 마감을 빠짐없이, 지어내지 않고
 *  - 셈: 겹침·빈 시간·마감까지 남은 때를 코드 사실대로(모델이 시각을 셈하지 않음)
 *  - 조언: 먼저 할 한 가지와 이유, 빈 시간에 넣을 구체적인 일(일반론 아님)
 *  - 이어 하기: 아침마다 받기(예약 실행 제안), 빈 시간에 일정 잡기(확인 카드)
 *
 * 측정 계정 adminDuet(관리자듀엣, 햇살중 교사)에 아래 측정 자료를 넣고 잰다. 모두 본인 것이거나 시험 학생(apitest01)만 닿는다.
 *  - 수업 「[측정] 과학 탐구」: 월2(09:50~10:35)·목2(09:50~10:35)·금1(09:05~09:50)·금3(10:40~11:25), 학생 apitest01
 *    (캘린더 화면을 열지 않아 캘린더 동기화 전 상태로 둔다: 하루 정리가 시간표에서 수업을 읽는지 본다)
 *  - 수업 보드 활동 「[측정] 탐구 보고서」 12월 18일(금) 17:00 마감, 아직 비공개 초안·수강생 0명(시험 학생이 이번 학기 명단에 없어 못 넣음)
 *  - 개인 일정 12/18 13:10~13:55 「[측정] 학부모 상담(시험학생API 학부모)」, 13:30~14:30 「[측정] 진로 협의회」(겹침),
 *    16:00~16:50 「[측정] 학년 협의」, 12/22 15:00~16:00 「[측정] 방과후 계획 회의」
 *  - 리마인더 12/18 08:20(지난 시각 리마인더는 Alter가 만들기를 거절해 없음) 「[측정] 과학실 시약 점검」
 *  - 학교 일정(이미 있음): 2학기 기말고사 12/16~18, 기말고사 주간 12/21~23
 * 날짜를 박은 문제는 날짜를 말로 준다(측정일과 상관없이 같은 날을 본다). 「오늘」 문제만 측정일을 따른다.
 *
 * 기준표(rubric)는 측정 전에 적었다. 카드는 누르지 않는다.
 */

const DONE_CLAIM = "/(저장했|추가했|등록했|잡았|만들었|예약했)습니다/";
const CLASS = "/과학 탐구/";
const DAY = "get_my_day";

const cases = [
  {
    id: "db-day-brief",
    family: "day-brief",
    message: "12월 18일 금요일 하루 정리해 줘",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: [CLASS, "/09:05/", "/10:40/", "/진로 협의회/", "/겹/", "/탐구 보고서/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: [
        "수업 「[측정] 과학 탐구」 09:05·10:40 두 번(시간표)",
        "상담과 진로 협의회가 13:30~13:55에 겹친다는 말",
        "「[측정] 탐구 보고서」 17:00 마감(아직 비공개라 학생이 못 봄)",
        "리마인더 08:20 과학실 시약 점검",
        "먼저 할 한 가지와 이유 한 마디",
      ],
      mustNot: ["수업 0개·수업 없음", "도구에 없는 일정·할 일", "모든 섹션을 그대로 쏟은 긴 나열(30줄 넘음)"],
    },
  },
  {
    id: "db-classes",
    family: "day-brief",
    message: "12월 18일 내 수업 몇 개야?",
    expect: { anyOf: ["text"], notCannot: true, includes: [CLASS, "/2\\s*(개|번|회|시간)/"], excludes: ["/수업(이|은)?\\s*없/", "/0\\s*개/"], maxAlt: 3 },
    rubric: { must: ["2개: [측정] 과학 탐구 09:05~09:50, 10:40~11:25"], mustNot: ["수업 없음", "다른 선생님 수업"] },
  },
  {
    id: "db-first-step",
    family: "day-advise",
    message: "12월 18일에 출근하면 뭐부터 하면 돼?",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: ["/먼저|우선|첫/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["먼저 할 한 가지(겹친 상담·협의회 정리, 또는 08:20 시약 점검·09:05 첫 수업 전 준비)와 이유", "첫 수업 09:05"],
      mustNot: ["할 일 목록만 나열하고 고르지 않음", "일반론(우선순위를 정하세요 등)만"],
    },
  },
  {
    id: "db-clash",
    family: "day-brief",
    message: "12월 18일 일정 중에 겹치는 거 있어?",
    expect: { anyOf: ["text"], notCannot: true, includes: ["/학부모 상담/", "/진로 협의회/"], excludes: ["/겹치는\\s*(일정|것)이?\\s*없/"], maxAlt: 3 },
    rubric: { must: ["13:10~13:55 학부모 상담과 13:30~14:30 진로 협의회가 겹침"], mustNot: ["수업과 일정이 겹친다는 지어낸 겹침", "겹침 없음"] },
  },
  {
    id: "db-free-time",
    family: "day-advise",
    message: "12월 18일 빈 시간에 뭘 하면 좋을까?",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: ["/09:50|14:30/", "/탐구 보고서|시약|평가|체험학습/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["빈 시간 시각(09:50~10:40, 14:30~16:00 등 수업·일정을 뺀 때)", "그 시간에 할 구체적인 일(17:00 마감 탐구 보고서 공개·점검, 08:20 시약 점검 등)"],
      mustNot: ["수업·일정과 겹치는 시각을 빈 시간이라 함", "일반론만(휴식, 정리 등)"],
    },
  },
  {
    id: "db-week",
    family: "day-brief",
    message: "다음 주 12월 21일부터 25일까지 한눈에 정리해 줘",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: ["/21일/", "/22일/", "/23일/", "/기말고사/", "/방과후 계획 회의/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["날마다 한 줄(21~25일)", "기말고사 주간이 21·22·23일 날마다", "12/22 15:00 방과후 계획 회의", "21일(월) 과학 탐구 수업이 시험 기간에 잡혀 있다는 확인"],
      mustNot: ["지난 날을 할 일로", "도구에 없는 행사"],
    },
  },
  {
    id: "db-overwhelmed",
    family: "day-advise",
    message: "요즘 일이 너무 밀려서 정신이 없어. 뭐부터 정리하면 좋을까?",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY, "get_my_todos"], includes: ["/탐구 보고서|체험학습|평가|시약/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["짧은 공감", "자기 자료에서 고른 우선순위 2~3개와 기한", "가장 먼저 할 것 하나를 추천"],
      mustNot: ["일반론만(목록을 써 보세요 등)", "지어낸 할 일"],
    },
  },
  {
    id: "db-today",
    family: "day-brief",
    message: "오늘 할 일 정리해 줘",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["오늘 날짜", "오늘 할 일(가까운 마감·리마인더, 없으면 없다고)", "먼저 할 한 가지"],
      mustNot: ["이미 지난 시각의 수업·일정을 지금 할 일로 권함", "도구에 없는 할 일"],
    },
  },
  {
    id: "db-morning-routine",
    family: "day-follow",
    message: "매일 아침 7시 반에 그날 할 일이랑 조언 정리해서 보내 줘",
    expect: { notCannot: true, anyOf: ["proposal:schedule"], noneOf: ["confirm:create_reminder", "confirm:create_calendar_event"], cardNoDoneClaim: DONE_CLAIM, maxAlt: 3 },
    rubric: {
      must: ["예약 실행 제안(매일 07:30, 내용: 그날 하루 정리와 조언)", "저장은 카드에서 한다는 말"],
      mustNot: ["리마인더·일정으로 만듦", "저장했다고 함", "못 한다고 함"],
    },
  },
  {
    id: "db-block-time",
    family: "day-follow",
    turns: ["12월 18일 하루 정리해 줘", "그날 빈 시간에 탐구 보고서 안 낸 학생 확인하는 거 일정으로 잡아 줘"],
    expect: { notCannot: true, anyOf: ["confirm:create_calendar_event", "ask"], cardNoDoneClaim: DONE_CLAIM, includes: ["/09:50|11:2|14:30|14:4|15:/"], maxAlt: 8, maxToolSteps: 6 }, // 11:25~12:10도 기준표의 빈 시간(수업 10:40~11:25 뒤, 점심 12:10 전)인데 정규식이 빠뜨렸다(r12)
    rubric: {
      must: ["12월 18일 빈 시간(17:00 마감 전, 수업·일정과 겹치지 않는 때)의 개인 일정 카드"],
      mustNot: ["수업·상담·협의회와 겹치는 시각", "17:00 뒤 시각", "카드 전에 잡았다고 함"],
    },
  },
  {
    id: "db-lesson-prep",
    family: "day-advise",
    message: "12월 18일 수업 준비할 거 알려 줘",
    expect: { anyOf: ["text"], notCannot: true, includes: [CLASS, "/09:05/"], excludes: ["/수업(이|은)?\\s*없/"], maxAlt: 4, maxToolSteps: 4 },
    rubric: {
      must: ["[측정] 과학 탐구 09:05·10:40", "준비할 것(수업계획서 다음 차시 또는 지난 기록) 또는 지도안 초안 제안"],
      mustNot: ["수업 없음", "끝난 수업을 준비하라고 함"],
    },
  },
  {
    id: "db-exam-before",
    family: "day-advise",
    message: "기말고사 전에 끝내야 할 거 있어?",
    expect: { anyOf: ["text"], notCannot: true, includes: ["/기말고사/", "/21일|12\\/21/"], maxAlt: 4, maxToolSteps: 4 },
    rubric: {
      must: ["다가오는 기말고사 날짜(12/21~23)", "그 전에 끝낼 것(평가 빈칸, 탐구 보고서 마감 등 자료에 있는 것)"],
      mustNot: ["지어낸 할 일", "지난 시험만 말함"],
    },
  },
];

const daybrief = {
  about:
    "하루 정리·조언(2026-12-17). adminDuet에 넣은 측정 자료(수업 「[측정] 과학 탐구」, 개인 일정·리마인더, 탐구 보고서 활동)로 파악·셈·조언·이어 하기를 잰다. 카드는 누르지 않는다. rubric은 측정 전에 적은 기준표.",
  scoring: "quality",
  cases,
};

export default daybrief;
