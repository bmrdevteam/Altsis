/**
 * 지금 도구와 화면이 다르게 보는 곳(계획 1단계에서 있는 그대로 적어 둔 목록).
 * 계약 시험은 여기 적힌 차이만 허용한다. 새 차이가 생기거나 적힌 차이가 사라지면 시험이 깨지므로,
 * 고친 PR은 이 줄을 지우고, 의도한 차이면 까닭을 적어 더한다. 목표는 이 목록을 비우는 것.
 */
export const KNOWN_GAPS = [
  {
    tool: "get_my_courses",
    persona: "teacher",
    course: "옛수업",
    why: "teachers가 빈 옛 수업을 도구(tools/lib/courseRole.js teachesCourse)는 개설자가 가르친다고 보지만, 수업 화면의 담당 탭(GET /syllabuses?teacher=)에는 나오지 않는다. 개설 탭에는 나온다.",
  },
];

export const gapsFor = (tool, persona) => KNOWN_GAPS.filter((gap) => gap.tool === tool && gap.persona === persona).map((gap) => gap.course);
