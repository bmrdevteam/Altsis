import { TAlterAuditRecord } from "types/alterAudits";

/** 판정 값을 화면 말로. 모르는 값은 그대로 보인다. */
export const DECISION_LABELS: Record<string, string> = {
  allow: "허용",
  execute: "실행",
  propose: "제안",
  needs_confirmation: "확인 대기",
  cancel: "취소",
  deny: "거절",
  view: "열람",
  // 에이전트가 "할 수 없다"고 답한 대화. 빠진 기능 후보로 모은다.
  cannot: "못 한다고 답함",
  // 내용을 건네면서 일부만 확인할 수 없다고 짚은 답(#964).
  partial: "일부만 답함",
  // 모델 라우터 그림자 호출의 규칙 결과 비교(#871). 사용자 응답에는 쓰지 않았다.
  shadow: "라우터 비교",
  // 저장 뒤 확인되지 않은 쓰기를 사용자가 다시 확인한 기록(#879).
  recheck: "다시 확인",
};

/** 기록 종류로 거르기(#879 Q3). 거절과 확인 안 됨은 종류와 상관없이 판정·확인 결과로 고른다. */
export const KIND_FILTERS = [
  { value: "", label: "전체 종류" },
  { value: "read", label: "읽기" },
  { value: "write", label: "쓰기" },
  { value: "deny", label: "거절" },
  { value: "unconfirmed", label: "확인 안 됨" },
] as const;

const matchesKind = (row: TAlterAuditRecord, kind: string) => {
  if (kind === "deny") return row.decision === "deny";
  if (kind === "unconfirmed") return row.check === "failed" || row.check === "error";
  if (kind === "read" || kind === "write") return row.kind === kind;
  return true;
};

/** 저장 뒤 다시 읽은 결과를 화면 말로. 확인할 방법이 없던 저장(none)과 빈 값은 보이지 않는다. */
export const checkLabel = (check?: string) =>
  check === "failed" ? "확인 안 됨" : check === "error" ? "확인 못 함" : check === "ok" ? "확인됨" : "";

export const decisionLabel = (decision?: string) =>
  (decision && DECISION_LABELS[decision]) || decision || "-";

/** Alter 도구 id → 화면 이름(백엔드 도구 정의의 label과 같게 둔다). 모르는 id는 그대로 보인다. */
export const TOOL_LABELS: Record<string, string> = {
  "model-router": "모델 라우터",
  call_external_tool: "외부 도구",
  get_google_drive_file: "내 구글 드라이브",
  create_activity: "활동 만들기",
  edit_activity: "활동 고치기",
  manage_board: "보드 관리",
  decide_approvals: "결재 처리",
  remind_responses: "응답 요청 알림",
  manage_course: "수업 운영",
  write_post: "보드 글쓰기",
  read_board_posts: "보드 글 읽기",
  list_my_boards: "보드 목록",
  comment_post: "댓글",
  manage_post: "보드 글 관리",
  manage_form: "관리자 양식",
  get_season_setup: "학기 준비 상태",
  get_school_dashboard: "학교 대시보드",
  manage_season: "학기 준비",
  manage_permission_exceptions: "학기 권한 예외",
  manage_school_ai: "학교 AI 설정",
  manage_ai_library: "학교 AI 자료",
  manage_school_links: "학교 링크",
  manage_goal_display: "목표 표시",
  manage_registrations: "학기 등록",
  search_school_users: "학교 사용자",
  manage_school_user: "학교 관리자 지정",
  confirm_course: "수업 승인",
  create_course: "수업 개설",
  manage_record_form: "기록 양식 관리",
  delete_board: "보드 지우기",
  read_form_responses: "응답 정리",
  submit_form_response: "응답 내기",
  grade_responses: "채점",
  set_grading: "채점 방식",
  copy_activity: "활동 복제",
  create_calendar_event: "일정 추가",
  create_google_calendar_event: "구글 캘린더 일정 추가",
  create_reminder: "리마인더 추가",
  manage_reminder: "리마인더 관리",
  delete_my_calendar_event: "일정 삭제",
  generate_image: "이미지 생성",
  get_calendar: "학교 일정",
  get_course_evaluations: "평가 현황",
  save_course_evaluations: "수업 평가 저장",
  save_student_records: "학생 기록 저장",
  remove_student_records: "학생 기록 지우기",
  save_syllabus_info: "강의계획서 저장",
  get_current_screen: "현재 화면",
  count_screen_rows: "화면 목록 세기",
  get_form_submission_status: "제출 현황",
  read_activity: "활동 읽기",
  get_google_calendar: "내 구글 캘린더",
  get_my_calendar: "내 일정",
  get_my_day: "하루 정리",
  get_my_courses: "내 수업",
  get_classroom_usage: "강의실 사용",
  read_alter_audits: "Alter 감사 로그",
  get_my_students: "내 학생",
  get_my_todos: "내 할 일",
  get_my_goals: "내 목표 진행",
  get_pending_approvals: "결재 대기",
  find_my_form: "양식 찾기",
  get_student_records: "학생 기록",
  get_trigger_events: "트리거",
  lookup_credit_rules: "학점 규정",
  search_school_library: "학교 자료",
  write_document: "문서 작성",
  make_web_app: "웹 앱 만들기",
  edit_web_app: "웹 앱 고치기",
  write_batch: "여러 변경 함께 저장",
  ask_user: "질문하기",
  defer_steps: "남은 단계 적기",
  find_settings: "설정 찾기",
  change_setting: "설정 바꾸기",
  manage_schedule: "예약",
  remember: "기억 저장",
  search_product_guide: "제품 안내",
  search_school_data: "학사 검색",
  send_direct_message: "1:1 메시지 보내기",
  update_my_calendar_event: "일정 수정",
  use_skill: "만들기",
  web_search: "웹 검색",
};

const toolName = (id: string) => TOOL_LABELS[id] || id;

/** `mcp:<도구>`는 외부 AI 연결로 부른 도구다. */
export const skillLabel = (skillId?: string) => {
  const id = String(skillId || "");
  if (!id) return "-";
  if (id.startsWith("mcp:")) return `외부 AI · ${toolName(id.slice(4))}`;
  return toolName(id);
};

/** 날짜 칸(YYYY-MM-DD, 내 시간대)을 API 쿼리로. 빈 값은 보내지 않고, 끝 날짜는 그날 끝까지. */
export const auditQuery = (input: { academyId?: string; fromDay?: string; toDay?: string }) => {
  const query: { academyId?: string; from?: string; to?: string } = {};
  if (input.academyId) query.academyId = input.academyId;
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (input.fromDay && day.test(input.fromDay)) {
    query.from = new Date(`${input.fromDay}T00:00:00`).toISOString();
  }
  if (input.toDay && day.test(input.toDay)) {
    query.to = new Date(`${input.toDay}T23:59:59.999`).toISOString();
  }
  return query;
};

/** 오늘 포함 n일 전의 날짜 칸 값. */
export const dayInput = (daysAgo: number, now = new Date()) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export type TAuditFilter = { decision: string; text: string; kind?: string };

/** 판정과 글자(사람·스킬·사유·질문)로 거른다. 열람·라우터 비교 기록은 그 판정을 고를 때만 보인다. */
export const filterAudits = (records: TAlterAuditRecord[], filter: TAuditFilter) => {
  const text = filter.text.trim().toLowerCase();
  return records.filter((row) => {
    if (filter.decision) {
      if (row.decision !== filter.decision) return false;
    } else if (row.decision === "view" || row.decision === "shadow") {
      return false;
    }
    if (filter.kind && !matchesKind(row, filter.kind)) return false;
    if (!text) return true;
    return [row.userName, row.userId, row.skillId, skillLabel(row.skillId), row.reasonCode, row.maskedQuery]
      .some((value) => String(value || "").toLowerCase().includes(text));
  });
};

export const percent = (rate: number) => `${Math.round((Number(rate) || 0) * 100)}%`;

export const formatAuditTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** 스킬별 호출 수 많은 순. */
export const skillRows = (bySkill: Record<string, { calls: number; denies: number; denyRate: number }>) =>
  Object.entries(bySkill || {})
    .map(([id, row]) => ({ id, ...row }))
    .sort((a, b) => b.calls - a.calls || a.id.localeCompare(b.id));

/** 기록 목록을 한 번에 보이는 수. 「더 보기」로 이만큼씩 늘린다. */
export const AUDIT_PAGE_SIZE = 10;

/** 스킬·도구별 표를 접었을 때 보이는 줄 수. */
export const SKILL_PREVIEW_COUNT = 5;

/** 기간 빠른 선택(오늘 포함 n일). */
export const RANGE_PRESETS = [
  { days: 1, label: "오늘" },
  { days: 7, label: "7일" },
  { days: 30, label: "30일" },
] as const;

/** 날짜 칸 값이 오늘 기준 n일 프리셋과 같은지. */
export const matchesPreset = (fromDay: string, toDay: string, days: number, now = new Date()) =>
  fromDay === dayInput(days - 1, now) && toDay === dayInput(0, now);

const dayKey = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** 기록을 내 시간대 날짜별로 묶는다(들어온 순서 유지). 시각을 읽을 수 없으면 「날짜 없음」. */
export const groupAuditsByDay = (records: TAlterAuditRecord[]) => {
  const groups: Array<{ day: string; rows: TAlterAuditRecord[] }> = [];
  records.forEach((row) => {
    const day = dayKey(row.createdAt) || "날짜 없음";
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.rows.push(row);
    else groups.push({ day, rows: [row] });
  });
  return groups;
};

export const formatAuditClock = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
};

export const formatAuditDay = (day: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });
};

/**
 * 단계 계획이 있는 기록을 작업(taskId)별로 묶는다(#879 Q3). 최근에 움직인 작업이 먼저고,
 * 한 작업 안에서는 단계를 한 순서(오래된 것부터)로 보인다. 작업이 없는 기록은 빠진다.
 */
export const groupAuditsByTask = (records: TAlterAuditRecord[]) => {
  const groups = new Map<string, TAlterAuditRecord[]>();
  records.forEach((row) => {
    const task = String(row.taskId || "");
    if (!task) return;
    if (!groups.has(task)) groups.set(task, []);
    groups.get(task)!.push(row);
  });
  const time = (row: TAlterAuditRecord) => new Date(row.createdAt).getTime() || 0;
  return Array.from(groups.entries()).map(([taskId, rows]) => ({
    taskId,
    rows: [...rows].sort((a, b) => time(a) - time(b)),
  }));
};
