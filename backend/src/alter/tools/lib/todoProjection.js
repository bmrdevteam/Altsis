import { clip, compact } from "./compact.js";
import { seoulParts, seoulStamp } from "./wallTime.js";
import { count, stated } from "../../core/counts.js";

const EMPTY_COURSE_TITLE_CAP = 5;

const SCHOOL_KIND = {
  grade: "채점",
  approve: "결재",
  outgoing: "진행 중 결재",
  unsubmitted: "보드 양식 미제출",
};

const COURSE_KIND = {
  approve: "수업 확인",
  confirmPending: "다른 선생님 확인 대기",
  evaluation: "평가",
};

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 저장된 시각 → 한국 날짜 "11월 25일(수)". 올해가 아니면 해를 붙인다. 값이 없으면 undefined. */
export const seoulDay = (value, now = new Date(), at = undefined) => {
  const t = timeOf(value);
  if (t == null) return undefined;
  const [year, month, day] = seoulParts(new Date(t), at).date.split("-").map(Number);
  const weekday = WEEK[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const thisYear = Number(seoulParts(now, at).date.slice(0, 4));
  return `${year !== thisYear ? `${year}년 ` : ""}${month}월 ${day}일(${weekday})`;
};

/**
 * 보드 할 일이 언제부터·언제까지인지 한 마디. 급한 차례의 근거라 답에 함께 가야 한다.
 * 9차 측정: "마감이 가까운 보드 채점"이라 했지만 채점 할 일에는 마감이 없고, 날짜가 답에 없어 근거를 확인할 수 없었다.
 */
export const todoWhen = (item, now = new Date(), at = undefined) => {
  if (item?.kind === "unsubmitted") {
    const day = seoulDay(item?.closeAt, now, at);
    return day ? `마감 ${day}` : undefined;
  }
  if (item?.kind === "grade") {
    const day = seoulDay(item?.oldestSubmittedAt ?? item?.submittedAt, now, at);
    return day ? `${day} 제출부터 기다림` : undefined;
  }
  if (item?.kind === "approve" || item?.kind === "outgoing") {
    const day = seoulDay(item?.submittedAt, now, at);
    return day ? `${day} 올라옴` : undefined;
  }
  return undefined;
};

/** 채점 할 일 하나에서 기다리는 제출 수. 없으면 undefined. */
const pendingOf = (item) => {
  const n = Number(item?.pendingCount ?? String(item?.progress ?? "").trim());
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** 보드 할 일의 진행 값을 뜻이 드러나는 말로. 값이 없으면 undefined. */
export const todoDetail = (item) => {
  const progress = String(item?.progress ?? "").trim();
  if (item?.kind === "grade") {
    const n = pendingOf(item);
    return n ? `채점할 제출 ${n}건` : undefined;
  }
  if (!progress) return undefined;
  if (item?.kind === "approve" || item?.kind === "outgoing") return `결재 ${progress}단계`;
  if (item?.kind === "unsubmitted") return `제출 ${progress}회`;
  return undefined;
};

/**
 * 답이 꼭 전해야 할 보드 할 일 사실: 채점 대기의 보드·양식과 건수(차례대로 최대 3개).
 * 6차에는 "우주정거장 — 프로젝트 쿼터 보고서(4건)"처럼 있던 이름과 건수가 7차에는 "보드 2건"으로 뭉개졌다.
 */
export const boardTodoFacts = (items = [], now = new Date(), at = undefined) => {
  const grades = (items || []).filter((item) => item?.kind === "grade");
  const lines = grades
    .map((item) => {
      const where = [clip(item?.boardTitle, 40), clip(item?.formTitle, 60)].filter(Boolean).join(" — ");
      const detail = todoDetail(item);
      const when = todoWhen(item, now, at);
      return where && detail ? stated(where, `${detail}${when ? `, ${when}` : ""}`) : null;
    })
    .filter(Boolean);
  // 양식이 둘 이상이면 제출 합계를 먼저 둔다. 답 첫 문장이 양식 수("채점 2건")만 말하고 아래에 4건·2건을
  // 늘어놓으면 숫자가 어긋나 보였다(2026-12-11 9차). 합은 코드가 양식별 수에서 센다(core/counts).
  const parts = grades.map((item) => ({ label: clip(item?.formTitle || item?.boardTitle, 40) || "양식", n: Number(item?.pendingCount ?? item?.progress) || 0 }));
  const total = parts.reduce((sum, part) => sum + part.n, 0);
  const head = grades.length > 1 && total ? [count({ what: "채점할 제출", n: total, unit: "건", basis: `양식 ${grades.length}개` })] : [];
  return [...head, ...lines].slice(0, 3);
};

export const projectSchoolTodo = (item, at) =>
  compact({
    source: "board",
    kind: item?.kind,
    waitingOnOthers: isWaitingOnOthers(item) || undefined,
    label: SCHOOL_KIND[item?.kind] || clip(item?.kind, 40),
    board: clip(item?.boardTitle, 80),
    form: clip(item?.formTitle, 80),
    field: clip(item?.fieldLabel, 40),
    step: clip(item?.stepLabel, 40),
    respondent: clip(item?.respondentName, 40),
    // progress는 종류마다 뜻이 달라(채점: 기다리는 제출 수, 결재: 단계, 미제출: 낸 횟수/필요 횟수)
    // 모델이 "진행 2"처럼 옮겼다(2026-12-11 7차 측정). 뜻을 붙인 말로 바꿔 내보낸다.
    detail: todoDetail(item),
    pending: item?.kind === "grade" ? pendingOf(item) : undefined,
    due: seoulStamp(item?.closeAt, false, at),
    submittedAt: seoulStamp(item?.submittedAt, false, at),
    waitingSince: item?.kind === "grade" ? seoulStamp(item?.oldestSubmittedAt, false, at) : undefined,
  });

/**
 * resolveEvalStatus codes are easy to misread ("없음" = no enrolled students).
 * Plain labels go to the model. Courses with no students are not evaluation
 * todos; get_my_todos reports them only as emptyCourses.
 */
export const EVAL_STATUS_LABEL = {
  없음: "수강생 없음",
  대기: "평가 기간 전",
  평가중: "평가 입력 필요",
  완료: "평가 완료",
};

/** Same skip as the sidebar badge: no enrolled students means no evaluation todo. */
export const isEmptyEnrollmentEval = (item) =>
  item?.kind === "evaluation" && item?.evalStatus === "없음";

/**
 * Pull evaluation rows with no students out of the todo list.
 * Duplicate syllabus ids count once. Titles are capped for the model.
 */
export const partitionCourseTodos = (items) => {
  const todos = [];
  const titles = [];
  const seen = new Set();
  for (const item of items || []) {
    if (!isEmptyEnrollmentEval(item)) {
      todos.push(item);
      continue;
    }
    const id = String(item?.syllabusId || "").trim();
    const title = clip(item?.syllabusTitle, 80);
    const key = id || (title ? `title:${title}` : `untitled:${seen.size}`);
    if (seen.has(key)) continue;
    seen.add(key);
    if (title) titles.push(title);
  }
  return { todos, count: seen.size, titles: titles.slice(0, EMPTY_COURSE_TITLE_CAP) };
};

/**
 * 내가 할 일이 아니라 다른 사람을 기다리는 항목. 내가 개설한 수업의 담당 교사 확인(confirmPending)과
 * 내가 올린 결재의 진행(outgoing)이다. 2026-12-11 하루 평가: 관리자가 개설한 다른 선생님 수업 4개가
 * "수업 확인 대기"로 '오늘 챙길 일'에 나열됐다. 차례 목록에서 빼고 한 줄로만 센다.
 */
export const isWaitingOnOthers = (item) => item?.kind === "confirmPending" || item?.kind === "outgoing";

/** 다른 사람을 기다리는 항목을 한 줄로. 없으면 "". */
export const waitingLine = (boardItems = [], courseItems = []) => {
  const outgoing = (boardItems || []).filter((item) => item?.kind === "outgoing").length;
  const confirm = (courseItems || []).filter((item) => item?.kind === "confirmPending").length;
  const parts = [
    outgoing ? `내가 올린 결재 진행 중 ${outgoing}건` : "",
    confirm ? `담당 선생님 확인을 기다리는 수업 ${confirm}개` : "",
  ].filter(Boolean);
  // 도구 말의 "나"를 모델이 자기("제가 처리할 일이 아닙니다")로 옮겼다(2026-12-12 측정). 사용자를 선생님으로 적는다.
  return parts.length ? `다른 사람을 기다리는 것(선생님 차례 아님): ${parts.join(", ")}` : "";
};

export const projectCourseTodo = (item) =>
  compact({
    source: "course",
    kind: item?.kind,
    waitingOnOthers: isWaitingOnOthers(item) || undefined,
    label: COURSE_KIND[item?.kind] || clip(item?.kind, 40),
    classTitle: clip(item?.syllabusTitle, 80),
    evalStatus: clip(EVAL_STATUS_LABEL[item?.evalStatus] || item?.evalStatus, 40),
    // 같은 항목이 수업마다 다른 차례로 나오지 않게 가나다순으로 둔다(9차 측정).
    missing: Array.isArray(item?.missingEvalLabels)
      ? item.missingEvalLabels
          .map((label) => clip(label, 40))
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b, "ko"))
          .slice(0, 8)
      : undefined,
  });

export const normalizeTodoScope = (value) => {
  const scope = String(value || "all").trim().toLowerCase();
  if (scope === "school" || scope === "board" || scope === "boards") return "school";
  if (scope === "course" || scope === "courses") return "course";
  return "all";
};

const timeOf = (value) => {
  const t = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
};

/** 보드 할 일 차례를 설명하는 한 줄. 모델이 이 차례를 그대로 쓰게 결과에 함께 준다. */
export const BOARD_ORDER_NOTE =
  "보드 할 일은 마감이 있는 것을 마감 순으로, 그다음 가장 오래 기다린 것부터입니다. 차례를 물으면 ordered를 번호·날짜 그대로 옮기고 근거를 지어 붙이지 마세요.";

/**
 * 보드 할 일을 처리할 차례로 늘어놓는다: 마감이 있는 것은 마감 빠른 순, 그다음 제출된 지 오래된 순.
 * 모델이 "제출 시각 기준"이라고 말하고는 더 오래 기다린 제출을 뒤에 두곤 했다(2026-12-11 6차 측정).
 * 차례는 코드가 정하고 모델은 읽기만 한다. 같은 값이면 원래 차례를 지킨다.
 */
export const orderSchoolTodos = (items = []) =>
  (items || [])
    // 채점은 가장 오래 기다린 제출로 잰다. submittedAt은 그 양식의 가장 최근 제출이라, 그것으로 재면
    // 오래 밀린 양식이 늦게 들어온 제출 하나 때문에 뒤로 갔다.
    .map((item, index) => ({
      item,
      index,
      due: timeOf(item?.closeAt),
      at: timeOf(item?.oldestSubmittedAt ?? item?.submittedAt),
    }))
    .sort((a, b) => {
      if ((a.due == null) !== (b.due == null)) return a.due == null ? 1 : -1;
      if (a.due != null && a.due !== b.due) return a.due - b.due;
      if ((a.at == null) !== (b.at == null)) return a.at == null ? 1 : -1;
      if (a.at != null && a.at !== b.at) return a.at - b.at;
      return a.index - b.index;
    })
    .map(({ item }) => item);

const COURSE_EVAL_CAP = 6;

/**
 * 할 일을 처리할 차례대로 번호 목록으로 만든다. 차례와 날짜는 코드가 정하고 모델은 옮기기만 한다.
 * 9차 측정: "급한 순서로" 물었는데 답이 차례의 근거(마감·기다린 날)를 지어내거나 빼고, 번호와 글머리표가 섞였다.
 * 보드 할 일(마감 순, 그다음 오래 기다린 순) 뒤에 수업 할 일을 둔다. 수업 평가는 기한 정보가 없어 한 줄로 묶는다.
 * 할 일이 둘보다 적으면 목록이 필요 없어 ""를 준다.
 * @param {object[]} orderedBoard orderSchoolTodos로 늘어놓은 보드 할 일(원래 값)
 * @param {object[]} courseItems projectCourseTodo로 투영한 수업 할 일
 */
export const todoLines = (orderedBoard = [], courseItems = [], now = new Date(), at = undefined) => {
  const lines = [];
  for (const item of orderedBoard || []) {
    if (isWaitingOnOthers(item)) continue;
    const label = SCHOOL_KIND[item?.kind] || clip(item?.kind, 40) || "할 일";
    const where = [item?.boardTitle, item?.formTitle]
      .map((x) => clip(x, 60))
      .filter(Boolean)
      .map((x) => `「${x}」`)
      .join(" ");
    const detail = todoDetail(item);
    const when = todoWhen(item, now, at);
    const tail = [detail, when].filter(Boolean).join(", ");
    lines.push(`${label}: ${where || "보드 양식"}${tail ? ` ${tail}` : ""}`);
  }
  const evals = (courseItems || []).filter((item) => item?.kind === "evaluation");
  for (const item of courseItems || []) {
    if (item?.kind === "evaluation" || isWaitingOnOthers(item)) continue;
    lines.push(`${item?.label || "수업 할 일"}: 「${item?.classTitle || "수업"}」`);
  }
  if (evals.length) {
    const named = evals
      .slice(0, COURSE_EVAL_CAP)
      .map((item) => `${item?.classTitle || "수업"}${item?.missing?.length ? `(${item.missing.join("·")})` : ""}`);
    const more = evals.length > COURSE_EVAL_CAP ? ` 외 ${evals.length - COURSE_EVAL_CAP}개` : "";
    lines.push(`수업 평가 입력 ${evals.length}개 수업: ${named.join(", ")}${more}`);
  }
  return lines;
};

export const orderedTodoList = (orderedBoard = [], courseItems = [], now = new Date(), at = undefined) => {
  const lines = todoLines(orderedBoard, courseItems, now, at);
  if (lines.length < 2) return "";
  return lines.map((line, i) => `${i + 1}. ${line}`).join("\n");
};
