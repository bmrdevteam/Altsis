/**
 * 사용자 정의 스킬에 넣을 수 있는 도구. 읽기 도구만 이름으로 고정한다.
 * 저장·예약·외부 호출(웹 검색, 이미지 생성) 도구와 use_skill은 넣을 수 없다.
 * 목록에 새 도구를 넣을 때는 그 도구가 교사용 읽기 도구인지 계약 테스트가 확인한다.
 */

export const CUSTOM_SKILL_TOOLS = Object.freeze([
  "get_my_todos",
  "get_calendar",
  "get_my_courses",
  "get_my_students",
  "get_course_evaluations",
  "get_student_records",
  "get_pending_approvals",
  "get_form_submission_status",
  "search_school_data",
  "lookup_credit_rules",
  "search_product_guide",
  "get_current_screen",
]);

const allowed = new Set(CUSTOM_SKILL_TOOLS);

export const isCustomSkillTool = (name) => allowed.has(String(name || ""));
