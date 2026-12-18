/**
 * 지금 도구와 화면이 다르게 보는 곳(계획 1단계에서 있는 그대로 적어 둔 목록).
 * 계약 시험은 여기 적힌 차이만 허용한다. 새 차이가 생기거나 적힌 차이가 사라지면 시험이 깨지므로,
 * 고친 PR은 이 줄을 지우고, 의도한 차이면 까닭을 적어 더한다. 목표는 이 목록을 비우는 것.
 * - persona: 그 차이가 보이는 사람(fixtureSchool.js PEOPLE의 키). "*"이면 그 도구를 부르는 모든 사람
 * - side: "tool"이면 도구에만 있고, "screen"이면 화면에만 있다
 * - item: 그 시험이 비교하는 키(수업 이름, 「일정 제목|서울 시각」 등)
 */
const TEACHERS = ["teacher", "otherTeacher", "academyAdmin", "schoolManager"];

export const KNOWN_GAPS = [
  {
    tool: "get_my_courses",
    persona: "teacher",
    side: "tool",
    item: "옛수업",
    why: "teachers가 빈 옛 수업을 도구(tools/lib/courseRole.js teachesCourse)는 개설자가 가르친다고 보지만, 수업 화면의 담당 탭(GET /syllabuses?teacher=)에는 나오지 않는다. 개설 탭에는 나온다.",
  },
  ...TEACHERS.flatMap((persona) =>
    ["get_calendar", "get_my_calendar"].map((tool) => ({
      tool,
      persona,
      side: "screen",
      item: "옛행사|2026-11-02 10:00",
      why: "recurrence 칸이 없는 옛 일정을 캘린더 화면(GET /calendar-events, controllers/calendarEvents.js find)은 「반복인데 끝나는 날 없음」 조건에 걸려 기간과 상관없이 보여 준다. 도구(tools/lib/schoolCalendar.js)는 칸이 없으면 반복 아님으로 보고 기간으로 거른다.",
    }))
  ),
  {
    tool: "get_my_calendar",
    persona: "teacher",
    side: "tool",
    item: "김교사옆학교메모|2026-12-17 15:00",
    why: "도구(tools/lib/personalCalendar.js)는 개인 일정을 학교와 상관없이 읽는다. 캘린더 화면은 지금 학교(school=)로 걸러 다른 학교에서 만든 개인 일정은 보이지 않는다.",
  },
];

/** 그 도구·사람에서 허용하는 차이의 item 목록. side를 주지 않으면 도구에만 있는 것. */
export const gapsFor = (tool, persona, side = "tool") =>
  KNOWN_GAPS.filter((gap) => gap.tool === tool && (gap.persona === persona || gap.persona === "*") && gap.side === side).map((gap) => gap.item);
