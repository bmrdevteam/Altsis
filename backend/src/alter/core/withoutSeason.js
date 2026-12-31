/**
 * 학기 없이 학교에서 여는 턴(core/place.js)에서 할 수 있는 일. 여기 없는 도구와 스킬은 그 턴에 쓰지 못한다.
 *
 * 도구 정의에 흩지 않고 한 표로 둔다: 무엇이 학기 없이 열리는지 한눈에 보고, 새 도구는 여기 적기 전까지 닫혀 있게 한다.
 * 이 표에 넣기 전에 볼 것: 도구가 ctx.seasonId가 빈 채로 돌아도 범위가 넓어지지 않는지, 남의 자료가 보이지 않는지.
 * 표는 턴에 실을지만 정한다. 보드·활동·일정마다의 권한은 도구가 화면과 같은 판정으로 다시 본다.
 */

/** 학기에 등록되지 않은 구성원까지. 본인 자료와 본인이 볼 수 있는 보드만 다룬다. */
const MEMBER = [
  // 대화와 초안
  "agent", "chat", "document-draft", "document-review", "form-response-draft", "deck-draft", "sheet-draft", "site-draft", "image-draft",
  "use_skill", "ask_user", "write_document", "edit_document", "make_web_app", "edit_web_app", "run_code", "generate_image",
  // 읽기
  "get_current_screen", "count_screen_rows", "search_product_guide", "web_search", "read_board_posts", "list_my_boards",
  "read_activity", "find_my_form", "get_my_todos", "get_my_calendar", "get_calendar",
  // 본인 이름으로 쓰기
  "create_calendar_event", "update_my_calendar_event", "delete_my_calendar_event", "create_reminder", "manage_reminder",
  "write_post", "comment_post", "submit_form_response", "remember", "find_settings", "change_setting",
];

/** 학교 관리자만. 학생의 평가·기록을 읽거나 쓰는 도구는 넣지 않는다. */
const STAFF = [
  "activity-draft", "form-draft", "assessment-grade",
  // 보드와 활동
  "manage_board", "delete_board", "manage_post", "create_activity", "edit_activity", "copy_activity", "set_grading",
  "read_form_responses", "get_form_submission_status", "grade_responses", "remind_responses",
  "get_pending_approvals", "decide_approvals", "find_templates", "use_template", "manage_form",
  // 자료와 하루
  "get_my_day", "read_materials", "manage_drive", "search_school_library",
  "get_google_calendar", "create_google_calendar_event", "get_google_drive_file",
  // 학교 운영과 첫 학기 만들기
  "manage_school_ai", "manage_ai_library", "manage_school_links", "search_school_users", "manage_season", "get_season_setup",
];

const WHO = new Map([...STAFF.map((id) => [id, "staff"]), ...MEMBER.map((id) => [id, "member"])]);

/** @returns {"member"|"staff"|""} 학기 없이 이 일을 할 수 있는 사람. 학기가 필요하면 "". */
export const withoutSeason = (id) => WHO.get(String(id || "")) || "";

export const WITHOUT_SEASON_IDS = Object.freeze([...WHO.keys()]);
