/**
 * Who has submitted a class form. Counts, and names only when the sheet
 * already shows them. Login ids stay out.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { gateTeacher } from "../lib/readGate.js";
import { asObjectId, loadSubmissionStatus } from "../lib/submissionStatus.js";
import { adminFormNoResponses } from "../lib/adminForms.js";
import { loadMissingActivities } from "../lib/missingActivities.js";
import { targetAsk } from "../lib/targets.js";

export default defineTool({
  name: "get_form_submission_status", mcp: "off", studentData: true,
  label: "제출 현황",
  description: "담당 수업과 내가 기록을 보는 교사 보드의 제출·미제출 인원. 양식 이름으로 찾습니다. 답안과 로그인 아이디는 포함하지 않습니다.",
  input: z
    .object({
      query: z.string().optional().describe("양식 또는 보드 이름. 말하지 않았으면 비움"),
      formId: z.string().optional(),
      boardId: z.string().optional(),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "양식 제출·미제출 인원은 get_form_submission_status입니다. 사용자가 말한 양식이나 보드 이름을 query에 넣으세요. 식별 번호는 사용자에게 묻거나 답에 쓰지 마세요.",
    "맡거나 관리하는 수업과, 기록 전체를 이미 보는 교사 보드만 나옵니다. 다른 교사 수업은 없다고 말하세요.",
    "후보가 여러 개면 양식 이름만 알려 고르게 하세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, forms: [] };
    const formId = asObjectId(rawArgs.formId);
    let boardId = asObjectId(rawArgs.boardId);
    const query = String(rawArgs.query || "").trim().slice(0, 120);
    if ((rawArgs.formId || rawArgs.boardId) && !formId && !boardId && !query) {
      return { summary: "양식을 찾을 수 없습니다.", error: "양식을 찾을 수 없습니다.", forms: [] };
    }
    // 관리자 양식(시간표·강의계획서·출력 틀)은 응답을 받지 않는다. 이름 없이 그 양식 화면에서 물으면 바로 그 사실을 준다(#1184).
    if (!formId && !boardId && !query) {
      const admin = await adminFormNoResponses(ctx, "");
      if (admin) return { ...admin, forms: [] };
      boardId = asObjectId(ctx.pageContext?.boardId); // 이름 없이 물으면 연 보드(보드 화면·메시지 창)의 활동
    }
    try {
      const unnamed = formId || boardId || query ? null : await (ctx.loadMissingActivities || loadMissingActivities)(ctx);
      if (unnamed) return unnamed;
      const load = ctx.loadSubmissionStatus || loadSubmissionStatus;
      const result = await load({
        academyId: ctx.academyId,
        user: ctx.user,
        school: ctx.school,
        formId,
        boardId,
        query,
      });
      // 활동에서 찾지 못한 이름이 관리자 양식이면 "찾을 수 없다" 대신 응답 기능이 없는 양식이라고 준다(#1184).
      if (result?.error && !(result.forms || []).length && !formId && !boardId) {
        const admin = await adminFormNoResponses(ctx, query);
        if (admin) return { ...admin, forms: [] };
      }
      // 같은 이름 양식이 여럿이면 보기마다 양식 id가 달린 고르기 카드를 도구가 바로 만든다(lib/formChoice.js).
      if (result?.choice) {
        const { choice, ...rest } = result;
        const ask = targetAsk(ctx, { choice });
        return ask ? { ...rest, ask } : rest;
      }
      return result;
    } catch (err) {
      logger.error(`alter get_form_submission_status: ${err.message}`);
      return {
        summary: "제출 현황을 불러오지 못했습니다.",
        error: "제출 현황을 불러오지 못했습니다.",
        forms: [],
      };
    }
  },
});
