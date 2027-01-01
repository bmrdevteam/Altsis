/**
 * 활동(양식)에 들어온 응답을 문항별로 세어 정리한다. 읽기만 한다.
 *
 * "설문 결과 정리해 줘", "퀴즈에서 많이 틀린 문항", "학생들이 서술형에 뭐라고 썼어?"는 응답 시트를 열어
 * 하나씩 세야 했다(2026-12-12 네 기둥 평가: 응답 읽고 정리 닿지 않음). 범위는 제출 현황과 같다
 * (내가 맡거나 관리하는 수업 보드, 기록 전체를 이미 보는 교사 보드). 행은 화면의 응답 목록 API
 * (altSheetRows.find)를 같은 사용자로 불러 받아, 보이는 칸·행 범위가 화면과 같다. 세기는 코드가 한다.
 */

import { readParts } from "../../core/sayLine.js";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { AlterError } from "../../core/errors.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardRead } from "../lib/boardWork.js";
import { notInEvent } from "../lib/chatOnly.js";
import { clip } from "../lib/compact.js";
import { callController } from "../lib/controllerCall.js";
import { gateTeacher } from "../lib/readGate.js";
import { resultLines } from "../lib/gradeSheet.js";
import { gradingLines, gradingMode } from "../lib/gradingPlan.js";
import { digestResponses } from "../lib/responseDigest.js";
import { pickReadableForm } from "../lib/readableForm.js";
import { responseEditRule } from "../lib/responseEditRule.js";
import { projectFormStatus, targetFacts } from "../lib/submissionStatus.js";

const ROW_CAP = 500;

const input = z
  .object({
    activity: z.string().trim().max(120).optional().describe("활동(양식) 이름. 비우면 지금 화면의 활동"),
    question: z
      .union([z.number().int().min(1).max(200), z.string().trim().min(1).max(200)])
      .optional()
      .describe("한 문항만 자세히 볼 때 번호 또는 문항 글"),
  })
  .strict();

const fail = (summary) => ({ summary, error: summary });

/**
 * 제출 현황 한 줄(get_form_submission_status와 같은 셈). "응답 수와 미응답자"를 함께 물으면 응답 정리만 부르고
 * "제출된 응답 없음"으로 끝내 미응답자 명단이 빠졌다(#1246). 응답을 읽는 결과에 누가 안 냈는지를 같이 둔다.
 */
const statusLine = async (ctx, form, board) => {
  try {
    const status = await (ctx.deps?.formStatus || projectFormStatus)(ctx.academyId, form, board);
    const extra = targetFacts(status || {});
    if (!status?.total) return extra ? `\n제출 현황: ${extra} 미응답자를 물었으면 이 사실을 그대로 답하세요.` : "";
    const missing = status.missingCount
      ? ` · 미제출 ${status.missingCount}명${status.missingNames?.length ? `: ${status.missingNames.join(", ")}${status.truncated ? " 외" : ""}` : ""}`
      : " · 미제출 없음";
    const byClass = Object.entries(status.missingByClass || {});
    const listed = byClass.map(([name, names]) => `${name}: ${names.join(", ") || "모두 냄"}`).join(" / ");
    const classes = byClass.length === 1 ? `낼 사람은 모두 ${byClass[0][0]} 학생이고 다른 반에는 낼 사람이 없습니다.` : listed && `반별 미제출: ${listed}.`;
    return `\n제출 현황(대상 ${status.total}명): 제출 ${status.submittedCount}명${missing}.${classes ? ` ${classes}` : ""}${extra ? ` ${extra}` : ""} 미응답자를 물었으면 이 명단을 그대로 답하세요.`;
  } catch (err) {
    logger.error(`alter read_form_responses status: ${err.message}`);
    return "";
  }
};

/**
 * 채점 기준은 응답과 상관없이 활동에 정해져 있다. 응답이 없다고 "채점 기준을 알 수 없다"고 답하지 않게 함께 준다
 * (2026-12-12 햇살중 측정: "광합성 퀴즈 채점 기준 알려 줘" → 응답이 없어 기준을 확인할 수 없다고 답함).
 */
const gradingNote = (form, name = "") =>
  gradingMode(form) === "none" ? "" : `\n${name}채점 기준(응답과 상관없이 활동에 정해진 값):\n${gradingLines(form).join("\n")}`;

/** 활동 안내문(「정기고사 기간에는 신청할 수 없습니다」). 신청을 받아 줄지 묻는 말의 답이 여기 적혀 있는데 응답만 주어, 규정을 찾지 못했다고 답했다(2026-12-31). */
const GUIDE_CHARS = 400;
const guideNote = (form) => {
  const text = clip(String(form.description || "").replace(/<[^<>]*>/g, " ").replace(/\s+/g, " ").trim(), GUIDE_CHARS);
  return text ? `\n활동 안내문: ${text}` : "";
};

export default defineTool({
  name: "read_form_responses", mcp: "off", studentData: true,
  label: "응답 정리",
  activity: "응답 세는 중",
  description:
    "활동(설문·퀴즈·신청서)에 들어온 응답을 문항별로 세어 줍니다: 보기별 인원, 숫자 평균, 퀴즈 점수·정답률, 서술 답 원문. 제출·미제출 명단도 함께 줍니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  // 학생 이름과 답 원문이 나오므로 남이 보낸 글로 도는 이벤트 실행에는 주지 않는다(학생 명단과 같다).
  promptHints: ["활동 응답 정리·결과는 read_form_responses입니다."],
  include: (deps = {}) => notInEvent(deps) && wantsBoardRead(deps, "form", "approval"),
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return gate.error;
    try {
      const chosen = await pickReadableForm(ctx, rawArgs.activity);
      if (chosen.error) return { ...fail(chosen.error), ...(chosen.code ? { code: chosen.code } : {}) };
      if (chosen.none) {
        const grading = (chosen.pairs || []).slice(0, 3).map((pair) => gradingNote(pair.form, `「${pair.form?.title}」 `)).join("");
        return { summary: `${chosen.none}${grading}`, respondents: 0 };
      }
      const lead = chosen.note ? `${chosen.note}\n` : "";
      const { form, board } = chosen.pair;
      const find = ctx.deps?.findSheetRows || (await import("../../../controllers/altSheetRows.js")).find;
      const body = await callController(find, {
        user: ctx.user,
        query: { form: String(form._id) },
        label: "응답 불러오기",
        forbidden: "이 활동의 응답을 볼 권한이 없습니다.",
      });
      const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, ROW_CAP);
      const where = `「${board?.name || "보드"}」 보드의 「${form.title}」${form.isDraft ? "(비공개)" : ""}`;
      const whereOf = { board: String(board?.name || "보드"), form: String(form.title) };
      // 「내 응답 고칠 수 있어?」를 설정 값으로 단정하게 응답 수정 규칙을 같이 싣는다(#1159 37R ⑤).
      const status = `${form.isDraft ? "" : await statusLine(ctx, form, board)}\n${responseEditRule(form, undefined, ctx).line}${guideNote(form)}`;
      if (!rows.length) {
        // 응답이 없는 까닭이 비공개면 그 사실을 함께 준다(측정: "응답 없음"만 답해 다음 할 일이 빠졌다).
        const why = form.isDraft ? " 비공개 활동이라 학생에게 아직 보이지 않습니다. 공개는 사용자가 원할 때 change_setting(activity.visibility)으로 합니다." : "";
        return { summary: readParts(`${lead}${where}에 아직 제출된 응답이 없습니다.${why}${status}${gradingNote(form)}`, `${where}에 아직 제출된 응답이 없습니다`, [["read.responsesNone", whereOf], form.isDraft ? ["read.draftMark"] : ""]), respondents: 0 };
      }
      const digest = digestResponses({ form, rows, question: rawArgs.question, said: ctx.userMessage ?? ctx.message ?? "" });
      if (digest.error) return fail(digest.error);
      const count = digest.people === rows.length ? `${rows.length}명` : `${rows.length}개(${digest.people}명)`;
      return {
        summary: readParts(`${lead}${where} 제출 응답 ${count}${body.rows.length > ROW_CAP ? `(앞 ${ROW_CAP}개만 셈)` : ""}입니다. 수는 코드가 센 값이니 그대로 쓰고, 서술 답은 비슷한 것끼리 묶어 요약하세요.${status}\n${[...digest.lines, ...resultLines(form, rows)].join("\n")}`, `${where} 제출 응답 ${count}${body.rows.length > ROW_CAP ? `(앞 ${ROW_CAP}개만 셈)` : ""}입니다`, [digest.people === rows.length ? ["read.responses", { ...whereOf, n: rows.length }] : ["read.responsesRows", { ...whereOf, rows: rows.length, people: digest.people }], form.isDraft ? ["read.draftMark"] : "", body.rows.length > ROW_CAP ? ["read.responsesCapped", { n: ROW_CAP }] : ""]),
        respondents: rows.length,
        ...(digest.quiz ? { quiz: digest.quiz } : {}),
      };
    } catch (err) {
      if (err instanceof AlterError) return fail(err.message);
      logger.error(`alter read_form_responses: ${err.message}`);
      return fail("응답을 불러오지 못했습니다.");
    }
  },
});
