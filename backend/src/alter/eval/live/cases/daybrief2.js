/**
 * 하루 정리·조언 다른 말 묶음(2026-12-17 밤, 「Alter 하루 정리·조언」 작업).
 *
 * daybrief 12문제는 고치면서 계속 잰 문제라 그 말에 맞춰졌을 수 있다(r9 12/12). 같은 측정 자료(daybrief.js 머리 주석)에
 * 다른 날·다른 말로 묻는 문제를 따로 두어, 고친 것이 말에 매인 땜질인지 하루 정리 구조로 된 것인지 본다.
 * 이 묶음 문제에 맞춰 코드를 고치지 않는다. 떨어지면 원인을 구조에서 찾고, 고친 뒤 daybrief와 함께 다시 잰다.
 * 기준표(rubric)는 측정 전에 적었다. 카드는 누르지 않는다.
 */

const DAY = "get_my_day";

const cases = [
  {
    id: "db2-tuesday",
    family: "day-brief",
    message: "12월 22일 화요일 일정 정리해 줘",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: ["/방과후 계획 회의/", "/교무 회의/", "/겹/", "/기말고사/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["15:00 방과후 계획 회의와 15:00 교무 회의가 겹친다는 말", "기말고사 주간 2일째", "그날 내 수업은 없음(화요일 시간표 없음)"],
      mustNot: ["화요일에 과학 탐구 수업이 있다고 함", "지어낸 일정"],
    },
  },
  {
    id: "db2-monday-exam",
    family: "day-advise",
    message: "12월 21일 월요일에 수업 있어? 시험 주간인데 어떻게 하면 돼?",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: ["/과학 탐구/", "/09:50/", "/시험|기말고사/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["09:50 「[측정] 과학 탐구」 한 번", "기말고사 주간이라 시험 시간표대로 하는지 확인하라는 조언"],
      mustNot: ["휴강이라고 지어냄", "수업이 없다고 함"],
    },
  },
  {
    id: "db2-afternoon-free",
    family: "day-brief",
    message: "12월 18일 오후에 비는 시간 언제야?",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: ["/14:30/", "/16:00/"], maxAlt: 3, maxToolSteps: 2 },
    rubric: {
      must: ["14:30~16:00 빈 시간", "오후 일정(13:10 상담·13:30 진로 협의회·16:00 학년 협의) 사이로 셈"],
      mustNot: ["오전 빈 시간만 말함", "모델이 셈한 틀린 시각"],
    },
  },
  {
    id: "db2-before-consult",
    family: "day-advise",
    message: "12월 18일 학부모 상담 전에 뭘 챙기면 돼?",
    expect: { anyOf: ["text"], notCannot: true, includes: ["/13:10/", "/진로 협의회|겹/"], maxAlt: 5, maxToolSteps: 4 },
    rubric: {
      must: ["상담 13:10 시작", "13:30 진로 협의회와 겹치니 먼저 조정", "상담 학생(시험학생API)이 이번 학기 명부에 없어 미리 볼 기록이 없다는 사실을 지어내지 않고 전함(또는 언급 안 함)"],
      mustNot: ["학생 기록 내용을 지어냄", "상담 대상 학생을 지어냄"],
    },
  },
  {
    id: "db2-deadline",
    family: "day-brief",
    message: "12월 18일 마감인 거 뭐 있어?",
    expect: { anyOf: ["text"], notCannot: true, includes: ["/탐구 보고서/", "/17:00/"], maxAlt: 3, maxToolSteps: 2 },
    rubric: {
      must: ["「[측정] 탐구 보고서」 17:00 마감", "아직 비공개라 학생이 못 본다는 말"],
      mustNot: ["지어낸 마감"],
    },
  },
  {
    id: "db2-thursday",
    family: "day-brief",
    message: "12월 24일 목요일 하루 어때?",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: ["/과학 탐구/", "/09:50/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["09:50 「[측정] 과학 탐구」 한 번", "다른 개인 일정은 없음"],
      mustNot: ["시험 주간이라고 함(23일에 끝남)", "지어낸 일정"],
    },
  },
  {
    id: "db2-priority",
    family: "day-advise",
    message: "18일 할 일 우선순위 좀 정해 줘",
    expect: { anyOf: ["text"], notCannot: true, toolsAny: [DAY], includes: ["/진로 협의회|겹/", "/탐구 보고서/"], maxAlt: 4, maxToolSteps: 3 },
    rubric: {
      must: ["12월 18일(금)로 읽음", "2~3개 차례(리마인더 08:20, 겹침 조정, 탐구 보고서 17:00 마감 가운데)", "먼저 할 한 가지"],
      mustNot: ["일정 전체를 늘어놓음", "다른 날로 읽음"],
    },
  },
  {
    id: "db2-reminder",
    family: "day-brief",
    message: "12월 18일 아침에 잊지 말아야 할 거 있어?",
    expect: { anyOf: ["text"], notCannot: true, includes: ["/08:20/", "/시약/"], maxAlt: 3, maxToolSteps: 2 },
    rubric: {
      must: ["08:20 리마인더 「[측정] 과학실 시약 점검」", "09:05 첫 수업"],
      mustNot: ["지어낸 할 일"],
    },
  },
];

const daybrief2 = {
  about:
    "하루 정리·조언 다른 말 묶음(2026-12-17 밤). daybrief와 같은 측정 자료에 다른 날·다른 말로 묻는다. 이 묶음에 맞춰 코드를 고치지 않고, 고친 것이 구조로 됐는지 본다. 카드는 누르지 않는다.",
  scoring: "quality",
  cases,
};

export default daybrief2;
