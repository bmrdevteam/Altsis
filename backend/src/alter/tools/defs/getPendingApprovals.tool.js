/**
 * Approvals waiting on this teacher: board forms and course confirmations.
 * Names only. Row bodies stay out.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { getCourseTodosForUser } from "../../../services/schoolCourseTodos.js";
import { getSchoolTodosForUser } from "../../../services/schoolTodos.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import { gateTeacher } from "../lib/readGate.js";
import { seoulStamp } from "../lib/wallTime.js";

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

const clamp = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return LIMIT;
  return Math.max(1, Math.min(LIMIT, Math.floor(n)));
};

const project = (item) => {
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
    submittedAt: seoulStamp(item.submittedAt),
  });
};

export default defineTool({
  name: "get_pending_approvals",
  label: "결재 대기",
  description: "내가 승인해야 하는 양식 결재와 수업 확인. 제출 본문은 포함하지 않습니다.",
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
      const items = []
        .concat((schoolResult?.items || []).filter((item) => item?.kind === "approve"))
        .concat((courseResult?.items || []).filter((item) => item?.kind === "approve"))
        .map(project);
      const shown = items.slice(0, limit);
      const note = judgementNote(shown, ctx.userMessage ?? ctx.message ?? "");
      return {
        summary: items.length ? `결재 대기 ${items.length}건${note ? `.${note}` : ""}` : "결재 대기 없음",
        ...(note ? { display: `결재 대기 ${items.length}건` } : {}),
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
