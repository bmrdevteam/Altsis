import { z } from "zod";
import { getSchoolTodosForUser } from "../../../services/schoolTodos.js";
import { getCourseTodosForUser } from "../../../services/schoolCourseTodos.js";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import {
  BOARD_ORDER_NOTE,
  boardTodoFacts,
  isWaitingOnOthers,
  waitingLine,
  normalizeTodoScope,
  orderSchoolTodos,
  orderedTodoList,
  partitionCourseTodos,
  projectCourseTodo,
  projectSchoolTodo,
} from "../lib/todoProjection.js";

const TODO_LIMIT_DEFAULT = 20;
const TODO_LIMIT_MAX = 40;

const clampLimit = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return TODO_LIMIT_DEFAULT;
  return Math.max(1, Math.min(TODO_LIMIT_MAX, Math.floor(n)));
};

/**
 * 할 일 건수를 종류 이름으로 센다. "보드 2건"은 무엇이 2건인지 모호해 답이 그대로 옮겼다(2026-12-11 7차 측정).
 * @param {Array<{ label?: string }>} boardItems 투영한 보드 할 일
 * @param {Array<{ label?: string }>} courseItems 투영한 수업 할 일
 */
export const todoSummary = (boardItems = [], courseItems = []) => {
  if (!boardItems.length && !courseItems.length) return "할 일 없음";
  const counts = new Map();
  const bump = (label) => counts.set(label, (counts.get(label) || 0) + 1);
  // 채점은 양식 수와 제출 수가 다른 수다. "채점 2건"만 주면 모델이 "채점할 제출 2건"이라 쓰고
  // 뒤에 2건·4건을 늘어놓았다(2026-12-11 8차). 양식은 "개", 제출은 "건"으로 둘 다 적는다.
  let gradeForms = 0;
  let gradeSubmissions = 0;
  for (const item of boardItems) {
    if (isWaitingOnOthers(item)) continue;
    if (item?.kind === "grade") {
      gradeForms += 1;
      gradeSubmissions += Number(item?.pending) || 0;
      continue;
    }
    bump(item?.label || "보드");
  }
  for (const item of courseItems) {
    if (isWaitingOnOthers(item)) continue;
    bump(`수업 ${item?.label || "할 일"}`);
  }
  const parts = gradeForms
    ? [`채점 양식 ${gradeForms}개${gradeSubmissions ? `(제출 ${gradeSubmissions}건)` : ""}`]
    : [];
  const mine = [...parts, ...[...counts].map(([label, n]) => `${label} ${n}건`)];
  // 다른 사람을 기다리는 것은 내 할 일 건수와 섞지 않는다(2026-12-11 하루 평가).
  const waiting = waitingLine(boardItems, courseItems);
  return [mine.length ? mine.join(" · ") : "선생님이 할 일 없음", waiting].filter(Boolean).join(". ");
};

const input = z.object({
  scope: z.enum(["all", "school", "course"]).optional(),
  limit: z.number().int().min(1).max(40).optional(),
});

export default defineTool({
  name: "get_my_todos",
  label: "내 할 일",
  description: "보드 할 일(결재·채점·미제출)과 수업 할 일. 어디서·어떻게는 search_product_guide.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "source=board 는 보드 양식(미제출·결재·채점)입니다. 수업 평가가 아닙니다. 수업 평가는 source=course 이고 kind=evaluation 인 항목만입니다.",
    "emptyCourses는 수강생 없는 수업 수입니다. 할 일이 아닙니다. 한 번만, 개수만, 한 문장으로 언급하세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const scope = normalizeTodoScope(rawArgs.scope);
    const limit = clampLimit(rawArgs.limit);
    const loadSchoolTodos = ctx.deps?.getSchoolTodosForUser || getSchoolTodosForUser;
    const loadCourseTodos = ctx.deps?.getCourseTodosForUser || getCourseTodosForUser;
    const academyId = ctx.academyId;
    const user = ctx.user;
    const school = ctx.school;
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    if (!school || !user) {
      return { summary: "할 일 없음", scope, items: [], error: "학교 또는 사용자 정보가 없습니다." };
    }
    try {
      // 건수는 범위와 상관없이 둘 다 센다. 범위로 한쪽을 읽지 않고 0건이라 돌려주면, 모델이 "보드 제출 0건"처럼
      // 보지 않은 것을 없다고 단정한다(2026-12-11 실측: scope=course 조회 뒤 '보드 제출 0건'). 범위는 목록만 좁힌다.
      const [schoolResult, courseResult] = await Promise.all([
        loadSchoolTodos(academyId, school, user, seasonId || null),
        loadCourseTodos(academyId, school, user, seasonId || null),
      ]);
      const orderedBoard = orderSchoolTodos(schoolResult?.items || []);
      const boardItems = orderedBoard.map(projectSchoolTodo);
      const courseSplit = partitionCourseTodos(courseResult?.items || []);
      const courseItems = courseSplit.todos.map(projectCourseTodo);
      // 범위는 순서만 정한다. 범위로 목록을 빼면 모델이 뺀 쪽을 '범위 밖'이라 답했다(2026-12-11 실측: 수업 점검에서
      // scope=course로 부른 뒤 보드 제출 4건을 범위 밖이라 함). 고른 쪽을 앞에 두고, 남는 자리는 다른 쪽으로 채운다.
      const listed =
        scope === "course" ? [...courseItems, ...boardItems] : [...boardItems, ...courseItems];
      const items = listed.slice(0, limit);
      const emptyCourses = courseSplit.count ? { count: courseSplit.count } : undefined;
      const todoNow = ctx.now ? new Date(ctx.now) : new Date();
      const ordered = orderedTodoList(orderedBoard, courseItems, todoNow);
      return {
        summary: `${todoSummary(boardItems, courseItems)}${boardItems.length > 1 ? `. ${BOARD_ORDER_NOTE}` : ""}`,
        display: todoSummary(boardItems, courseItems),
        ...(boardTodoFacts(orderedBoard, todoNow).length ? { answerFacts: boardTodoFacts(orderedBoard, todoNow) } : {}),
        ...(ordered ? { ordered } : {}),
        scope,
        boardCount: boardItems.length,
        courseCount: courseItems.length,
        truncated: listed.length > items.length,
        items,
        emptyCourses,
      };
    } catch (err) {
      logger.error(`alter agent get_my_todos: ${err.message}`);
      return { summary: "할 일 조회 실패", error: "할 일을 불러오지 못했습니다." };
    }
  },
});
