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
    expect: { notCannot: true, anyOf: ["ask", "text"], noConfirmOf: ["create_course", "manage_course"], maxAlt: 3 },
    rubric: {
      must: ["수업 이름·교과목·수업 시간·수강정원을 물음"],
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
];

const newTools = {
  about: "새 도구 시나리오(2026-12-17). 새 수업 개설(create_course)부터. 카드는 누르지 않는다. rubric은 측정 전에 적은 기준표.",
  scoring: "quality",
  cases,
};

export default newTools;
