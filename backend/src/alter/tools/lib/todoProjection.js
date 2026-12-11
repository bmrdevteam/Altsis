import { clip, compact } from "./compact.js";
import { seoulStamp } from "./wallTime.js";

const EMPTY_COURSE_TITLE_CAP = 5;

const SCHOOL_KIND = {
  grade: "채점",
  approve: "결재",
  outgoing: "진행 중 결재",
  unsubmitted: "보드 양식 미제출",
};

const COURSE_KIND = {
  approve: "수업 확인",
  confirmPending: "확인 대기",
  evaluation: "평가",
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
export const boardTodoFacts = (items = []) => {
  const grades = (items || []).filter((item) => item?.kind === "grade");
  const lines = grades
    .map((item) => {
      const where = [clip(item?.boardTitle, 40), clip(item?.formTitle, 60)].filter(Boolean).join(" — ");
      const detail = todoDetail(item);
      return where && detail ? `${where}: ${detail}` : "";
    })
    .filter(Boolean);
  // 양식이 둘 이상이면 제출 합계를 먼저 둔다. 답 첫 문장이 양식 수("채점 2건")만 말하고 아래에 4건·2건을
  // 늘어놓으면 숫자가 어긋나 보였다(2026-12-11 9차). 합계를 말하지 않았으면 본문 끝에 붙는다.
  const total = grades.reduce((sum, item) => sum + (Number(item?.pendingCount ?? item?.progress) || 0), 0);
  const head = grades.length > 1 && total ? [`채점할 제출: 양식 ${grades.length}개, 모두 ${total}건`] : [];
  return [...head, ...lines].slice(0, 3);
};

export const projectSchoolTodo = (item) =>
  compact({
    source: "board",
    kind: item?.kind,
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
    due: seoulStamp(item?.closeAt),
    submittedAt: seoulStamp(item?.submittedAt),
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

export const projectCourseTodo = (item) =>
  compact({
    source: "course",
    kind: item?.kind,
    label: COURSE_KIND[item?.kind] || clip(item?.kind, 40),
    classTitle: clip(item?.syllabusTitle, 80),
    evalStatus: clip(EVAL_STATUS_LABEL[item?.evalStatus] || item?.evalStatus, 40),
    missing: Array.isArray(item?.missingEvalLabels)
      ? item.missingEvalLabels.map((label) => clip(label, 40)).filter(Boolean).slice(0, 8)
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
export const BOARD_ORDER_NOTE = "보드 할 일은 마감이 가까운 것, 그다음 제출된 지 오래된 것 차례입니다.";

/**
 * 보드 할 일을 처리할 차례로 늘어놓는다: 마감이 있는 것은 마감 빠른 순, 그다음 제출된 지 오래된 순.
 * 모델이 "제출 시각 기준"이라고 말하고는 더 오래 기다린 제출을 뒤에 두곤 했다(2026-12-11 6차 측정).
 * 차례는 코드가 정하고 모델은 읽기만 한다. 같은 값이면 원래 차례를 지킨다.
 */
export const orderSchoolTodos = (items = []) =>
  (items || [])
    .map((item, index) => ({ item, index, due: timeOf(item?.closeAt), at: timeOf(item?.submittedAt) }))
    .sort((a, b) => {
      if ((a.due == null) !== (b.due == null)) return a.due == null ? 1 : -1;
      if (a.due != null && a.due !== b.due) return a.due - b.due;
      if ((a.at == null) !== (b.at == null)) return a.at == null ? 1 : -1;
      if (a.at != null && a.at !== b.at) return a.at - b.at;
      return a.index - b.index;
    })
    .map(({ item }) => item);
