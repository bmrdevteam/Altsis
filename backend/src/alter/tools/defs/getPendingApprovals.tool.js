/**
 * Approvals waiting on this teacher: board forms and course confirmations.
 * Names only. Row bodies stay out.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { getCourseTodosForUser } from "../../../services/schoolCourseTodos.js";
import { getSchoolTodosForUser } from "../../../services/schoolTodos.js";
import { listDocApprovalTodos } from "../../../services/docApprovalTodos.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import { gateTeacher } from "../lib/readGate.js";
import { seoulStamp } from "../lib/wallTime.js";
import { say } from "../../core/say.js";

const LIMIT = 20;

/** 승인해도 되는지 판단을 묻는 말. 목록만으로는 판단할 수 없어 신청 내용을 읽어야 한다. */
export const ASKS_JUDGEMENT_RE = /(승인해도|승인할지|승인할\s*만|승인\s*(?:여부|판단)|괜찮(?:은지|을지)|해도\s*되는지|봐\s*줘|검토)/;

/**
 * 판단을 물었으면 신청 내용을 읽을 길을 알린다. 목록에는 본문이 없어 Alter가 "어떤 신청을 볼까요?"라고
 * 되묻고 끝냈다(2026-12-12 하루 평가 day-advise-approvals). 본문은 여기 싣지 않고 읽는 도구로 보낸다.
 */
export const judgementNote = (items = [], userMessage = "") => {
  if (!ASKS_JUDGEMENT_RE.test(String(userMessage || ""))) return "";
  const forms = [...new Set(items.filter((item) => item?.source === "board" && item?.form).map((item) => item.form))];
  if (!forms.length) return "";
  return ` 승인해도 되는지는 신청 내용(날짜·사유)을 봐야 합니다. 되묻기 전에 read_form_responses(activity: ${forms
    .slice(0, 4)
    .map((form) => `「${form}」`)
    .join(", ")})로 내용을 읽고, 날짜가 있으면 그날 학교 일정과 맞대 보세요. 승인은 사용자가 결재 화면에서 합니다.`;
};

const waitingCourses = (courseItems = []) => {
  const rows = Array.isArray(courseItems) ? courseItems : [];
  // 내가 담당 교사이기도 해서 내 확인이 남은 수업은 내 결재(approve)로 이미 나온다.
  const mine = new Set(rows.filter((item) => item?.kind === "approve").map((item) => String(item.syllabusId || "")));
  return rows
    .filter((item) => item?.kind === "confirmPending" && !mine.has(String(item.syllabusId || "")))
    .slice(0, LIMIT)
    .map((item) => clip(item.syllabusTitle, 80))
    .filter(Boolean);
};

/**
 * 내가 개설한 수업이 담당 교사 확인을 기다리는 경우. 「미승인」은 담당 교사 본인이 확인해야 바뀌고 개설한 사람이 대신 승인할 수 없다
 * (controllers/syllabuses.js confirm은 담당 교사 본인 칸만 바꾼다). 이를 모르면 Alter가 결재 대기를 몇 번이고 다시 찾았다
 * (#705: 개설 수업 4개 승인 점검에 결재 대기 3번 조회, 표 없이 「정보가 없습니다」).
 */
export const waitingOnTeachersNote = (courseItems = []) => {
  const titles = waitingCourses(courseItems);
  if (!titles.length) return "";
  return ` 내가 개설한 수업 ${titles.length}개(${titles
    .slice(0, 6)
    .map((title) => `「${title}」`)
    .join(", ")})는 내 결재가 아니라 담당 교사 확인을 기다립니다. 개설 수업의 「미승인」은 담당 교사 본인이 수업 확인을 눌러야 바뀌고, 개설한 사람이나 Alter가 대신 승인할 수 없습니다.`;
};

/** 담당 교사 확인을 기다리는 수업이 있을 때 모델에게만 주는 다음 할 일(followUp). 도구 이름이 들어 MCP에는 나가지 않는다. */
export const waitingOnTeachersFollowUp = (courseItems = []) =>
  waitingCourses(courseItems).length
    ? "시간 겹침·강의실·정원·담당 교사는 화면의 개설 수업 목록(get_current_screen)이나 get_my_courses로 점검해 표로 답하고, 승인은 담당 교사에게 확인을 부탁하는 일이라고 말하세요."
    : "";

const clamp = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return LIMIT;
  return Math.max(1, Math.min(LIMIT, Math.floor(n)));
};

const project = (item, at) => {
  if (item?.source === "doc") {
    return compact({
      source: "doc",
      label: "문서 발급",
      form: clip(item.formTitle, 80),
      step: clip(item.stepLabel, 40),
      respondent: clip(item.respondentName, 40),
      submittedAt: seoulStamp(item.submittedAt, false, at),
    });
  }
  if (item?.syllabusTitle && !item?.formTitle) {
    return compact({
      source: "course",
      label: "수업 확인",
      classTitle: clip(item.syllabusTitle, 80),
    });
  }
  return compact({
    source: "board",
    label: "결재",
    board: clip(item.boardTitle, 80),
    form: clip(item.formTitle, 80),
    field: clip(item.fieldLabel, 40),
    step: clip(item.stepLabel, 40),
    respondent: clip(item.respondentName, 40),
    submittedAt: seoulStamp(item.submittedAt, false, at),
  });
};

/**
 * 문서 발급 신청 결재 대기. 못 읽어도 보드·수업 결재 대기는 그대로 보여 준다(시험은 ctx.loadDocTodos로 바꾼다).
 */
const loadDocTodos = async (ctx, school, user) => {
  try {
    const load = ctx.loadDocTodos || ((academyId, schoolId, userId) => listDocApprovalTodos(academyId, schoolId, userId, LIMIT));
    return (await load(ctx.academyId, school?._id || school, user?.userId)) || [];
  } catch (err) {
    logger.warn(`alter get_pending_approvals doc requests: ${err.message}`);
    return [];
  }
};

export default defineTool({
  name: "get_pending_approvals", mcp: "read", studentData: true, mcpRedact: ["respondent"],
  label: "결재 대기",
  description: "내가 승인해야 하는 양식 결재와 수업 확인 목록만(제출 본문 없음).",
  input: z
    .object({
      limit: z.number().int().min(1).max(20).optional(),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "내가 승인해야 하는 양식 결재와 수업 확인은 get_pending_approvals만 보세요. 미제출·채점은 get_my_todos입니다.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, items: [] };
    const school = ctx.school;
    const user = ctx.user;
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    if (!school || !user) return { summary: "결재 대기 없음", count: 0, items: [] };
    const limit = clamp(rawArgs.limit);
    try {
      const loadSchool = ctx.loadSchoolTodos || getSchoolTodosForUser;
      const loadCourse = ctx.loadCourseTodos || getCourseTodosForUser;
      const [schoolResult, courseResult] = await Promise.all([
        loadSchool(ctx.academyId, school, user, seasonId || null),
        seasonId ? loadCourse(ctx.academyId, school, user, seasonId) : Promise.resolve({ items: [] }),
      ]);
      const docItems = await loadDocTodos(ctx, school, user);
      const items = []
        .concat((schoolResult?.items || []).filter((item) => item?.kind === "approve"))
        .concat(docItems)
        .concat((courseResult?.items || []).filter((item) => item?.kind === "approve"))
        .map((item) => project(item, ctx));
      const shown = items.slice(0, limit);
      const note = judgementNote(shown, ctx.userMessage ?? ctx.message ?? "");
      const others = waitingOnTeachersNote(courseResult?.items);
      // 내 수업 확인은 내가 담당 교사라 confirm_course 카드로 승인할 수 있다(#1159 P0-4). 결재 카드(decide_approvals)로 보내지 않는다.
      const mineCourses = items.filter((item) => item.source === "course").length;
      const courseNote = mineCourses ? ` 수업 확인 ${mineCourses}건은 내가 담당 교사인 수업입니다.` : "";
      const docCount = items.filter((item) => item.source === "doc").length;
      const docNote = docCount ? ` 문서 발급 신청 ${docCount}건은 문서 화면의 결재에서 승인합니다.` : "";
      const head = items.length ? `결재 대기 ${items.length}건.${courseNote}${docNote}` : "결재 대기 없음";
      // 도구 이름이 든 다음 할 일은 summary가 아니라 followUp에 둔다(MCP는 followUp을 내보내지 않는다, mcp/server.js).
      const followUp = [note.trim(), mineCourses ? "수업 확인은 confirm_course 카드로 승인할 수 있습니다." : "", waitingOnTeachersFollowUp(courseResult?.items)]
        .filter(Boolean)
        .join(" ");
      // 화면 줄을 따로 주지 않을 때의 요약 첫 문장도 같은 글이라, 여기서 만들어 두면 그 줄에도 종류가 붙는다.
      const shownHead = (items.length ? say("say.display.approvals", { n: items.length }) : say("say.display.approvalsNone")).text;
      return {
        summary: `${head}${others}`,
        ...(followUp ? { followUp } : {}),
        ...(note || others || courseNote ? { display: shownHead } : {}),
        ...(others ? { waitingOnTeachers: waitingCourses(courseResult?.items) } : {}),
        count: items.length,
        truncated: items.length > shown.length,
        items: shown,
      };
    } catch (err) {
      logger.error(`alter get_pending_approvals: ${err.message}`);
      return {
        summary: "결재 대기를 불러오지 못했습니다.",
        error: "결재 대기를 불러오지 못했습니다.",
        items: [],
      };
    }
  },
});
