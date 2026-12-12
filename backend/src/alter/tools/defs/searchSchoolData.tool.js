/**
 * Read-only school search. SQL guards stay in executeSearchSkill.
 * The model sees the result table the code built (explain:false), never the SQL or an internal error.
 * 2026-12-12: 전에는 검색 안의 설명 모델이 결과를 글로 줄이고 에이전트가 그 글을 다시 설명했다(모델 두 번).
 * 이제 설명 호출 없이 표를 넘기고 답은 에이전트가 한 번 쓴다.
 */

import { z } from "zod";
import { executeSearchSkill } from "../../../services/alterSearch.js";
import { logger } from "../../../log/logger.js";
import { asUsage } from "../../core/usage.js";
import { resolveAlterContext } from "../../policy/access.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { clip } from "../lib/compact.js";

const SAFE_FAILURE = "검색에 실패했습니다. 질문을 조금 더 구체적으로 적어 주세요.";

const publicSummary = (text, { table = false } = {}) => {
  const raw = String(text || "").trim();
  if (!raw) return "조건에 맞는 행이 없습니다.";
  // 코드가 만든 결과 표에는 SQL이 없다. 칸 값(글 제목 등)에 update 같은 낱말이 있어도 결과를 버리지 않는다.
  if (table) return raw;
  if (/sql|select\b|insert\b|update\b|delete\b|drop\b/i.test(raw)) return SAFE_FAILURE;
  return raw;
};

const denied = () => ({
  summary: "권한이 없습니다.",
  error: "권한이 없습니다.",
  rowCount: 0,
  readOnly: true,
});

const failed = () => ({
  summary: SAFE_FAILURE,
  error: SAFE_FAILURE,
  rowCount: 0,
  readOnly: true,
});

export default defineTool({
  name: "search_school_data",
  label: "학사 검색",
  description: "권한 있는 학사 데이터를 읽기 전용으로 찾습니다. SQL은 사용자에게 보이지 않습니다.",
  input: z.object({
    question: z.string(),
  }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "출석·인원·성적 같은 학사 데이터는 search_school_data만 사용하세요. 제출·미제출은 get_form_submission_status, 결재는 get_pending_approvals, 일정은 get_my_calendar·get_calendar, 담당 수업은 get_my_courses입니다.",
  ],
  include: notInEvent,
  async handler(ctx, rawArgs = {}) {
    try {
      await resolveAlterContext(ctx?.academyId, ctx?.user, ctx?.seasonId, {
        runner: "event",
        loaded: ctx || {},
      });
    } catch (err) {
      logger.error(`alter search_school_data denied: ${err.code || err.message}`);
      return denied();
    }
    const question = clip(rawArgs.question, 500);
    if (!question) return failed();
    const injected = ctx.runReadOnlySearch || ctx.deps?.runReadOnlySearch;
    if (ctx.scriptedDemo && typeof injected !== "function") {
      return { summary: "조건에 맞는 행이 없습니다.", rowCount: 0, readOnly: true };
    }
    const run = typeof injected === "function" ? injected : executeSearchSkill;
    try {
      const result = await run({
        academyId: ctx.academyId,
        user: ctx.user,
        academy: ctx.academy,
        season: ctx.season,
        school: ctx.school,
        registration: ctx.registration,
        context: ctx.screen || {},
        message: question,
        history: [],
        guidelines: "",
        omitSubmissionTables: true,
        explain: false,
      });
      const rowCount = Number(result?.draft?.rowCount);
      const usage = asUsage(result?.tokenUsage);
      return {
        summary: publicSummary(result?.text, { table: result?.resultTable === true }),
        rowCount: Number.isFinite(rowCount) ? rowCount : 0,
        readOnly: true,
        ...(Array.isArray(result?.facts) && result.facts.length ? { answerFacts: result.facts } : {}),
        ...(usage ? { usage } : {}),
      };
    } catch (err) {
      logger.error(`alter search_school_data: ${err.message}`);
      const usage = asUsage(err?.tokenUsage);
      return usage ? { ...failed(), usage } : failed();
    }
  },
});
